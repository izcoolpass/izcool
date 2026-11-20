-- =============================================================================================
-- izcool pass v3 · 0024 · Yearly partitions and a 5-year retention for redemptions and audit_logs (D97)
-- Monthly partitions were sized for tables far bigger than ours (~40k validations a month at 10k
-- members): one table per month, forever, with no purge. Now:
-- 1. `redemptions` and `audit_logs` are partitioned by YEAR (`<table>_y2026`) plus a DEFAULT.
--    Existing rows are moved as they are (ids, timestamps and the audit hash chain unchanged).
-- 2. The daily job keeps this year and the next ready, and drops a year once it ended 5 years ago:
--    data is kept at least 5 years (between 5 and 6). Dropping a whole partition is instant.
-- 3. The audit chain stays verifiable after a purge: before a year of audit_logs is dropped, its
--    last row_hash is stored as an anchor, and verify_audit_chain starts from the latest anchor.
-- =============================================================================================

-- 3a. Anchors of the audit chain left behind by purges. Never read by sessions.
create table if not exists app_private.audit_chain_anchors (
  seq          bigint primary key,
  row_hash     text not null check (row_hash ~ '^[0-9a-f]{64}$'),
  purged_year  smallint not null,
  created_at   timestamptz not null default now()
);
alter table app_private.audit_chain_anchors enable row level security;
revoke all on app_private.audit_chain_anchors from public, anon, authenticated;

-- 1. Yearly partition management. Creating one that exists is a no-op; the DEFAULT partition
--    catches anything outside the prepared range so inserts never fail.
create or replace function app_private.ensure_yearly_partitions(p_table text, p_from_year int, p_to_year int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int;
  v_name text;
begin
  if p_table not in ('redemptions', 'audit_logs') then
    raise exception 'unsupported partitioned table %', p_table;
  end if;
  execute format('create table if not exists app.%I partition of app.%I default', p_table || '_default', p_table);
  for v_year in p_from_year .. p_to_year loop
    v_name := format('%s_y%s', p_table, v_year);
    if to_regclass('app.' || v_name) is null then
      execute format('create table app.%I partition of app.%I for values from (%L) to (%L)',
        v_name, p_table, make_date(v_year, 1, 1), make_date(v_year + 1, 1, 1));
    end if;
  end loop;
end;
$$;

-- 2. Drops every yearly partition of `p_table` whose year ended `p_keep_years` or more years before
--    `p_today`, and deletes the DEFAULT partition's rows older than that. Returns the years dropped.
create or replace function app_private.purge_expired_partitions(p_table text, p_keep_years int default 5, p_today date default current_date)
returns int[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cutoff timestamptz := make_date(extract(year from p_today)::int - p_keep_years, 1, 1);
  v_part record;
  v_year int;
  v_dropped int[] := '{}';
begin
  if p_table not in ('redemptions', 'audit_logs') then
    raise exception 'unsupported partitioned table %', p_table;
  end if;
  if p_keep_years < 5 then
    raise exception 'retention below 5 years is not allowed (D97)' using errcode = 'P0001';
  end if;

  for v_part in
    select c.relname from pg_inherits i
      join pg_class c on c.oid = i.inhrelid
     where i.inhparent = ('app.' || p_table)::regclass and c.relname ~ ('^' || p_table || '_y[0-9]{4}$')
     order by c.relname
  loop
    v_year := substring(v_part.relname from '([0-9]{4})$')::int;
    continue when make_date(v_year + 1, 1, 1) > v_cutoff;

    if p_table = 'audit_logs' then
      -- Keep the chain verifiable: the newest row about to go becomes the anchor.
      execute format('insert into app_private.audit_chain_anchors (seq, row_hash, purged_year)
                        select seq, row_hash, %s from app.%I order by seq desc limit 1
                        on conflict (seq) do nothing', v_year, v_part.relname);
    else
      -- A courtesy grant points at its redemption; it goes with it (member data is long gone, D56).
      delete from app.courtesy_grants where redemption_created_at < make_date(v_year + 1, 1, 1);
    end if;
    -- Detach first: a partition referenced by a foreign key (courtesy_grants) cannot be dropped directly.
    execute format('alter table app.%I detach partition app.%I', p_table, v_part.relname);
    execute format('drop table app.%I', v_part.relname);
    v_dropped := v_dropped || v_year;
  end loop;

  if p_table = 'audit_logs' then
    insert into app_private.audit_chain_anchors (seq, row_hash, purged_year)
      select seq, row_hash, extract(year from created_at)::int from app.audit_logs_default
       where created_at < v_cutoff order by seq desc limit 1
      on conflict (seq) do nothing;
    delete from app.audit_logs_default where created_at < v_cutoff;
  else
    delete from app.courtesy_grants where redemption_created_at < v_cutoff;
    delete from app.redemptions_default where created_at < v_cutoff;
  end if;
  return v_dropped;
end;
$$;

-- 3b. Verification starts from the latest anchor (or the genesis hash when nothing was purged).
create or replace function app_private.verify_audit_chain()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r record;
  v_prev text;
  v_from bigint;
begin
  select a.row_hash, a.seq into v_prev, v_from from app_private.audit_chain_anchors a order by a.seq desc limit 1;
  v_prev := coalesce(v_prev, repeat('0', 64));
  for r in select * from app.audit_logs where seq > coalesce(v_from, 0) order by seq loop
    if r.prev_hash <> v_prev or r.row_hash <> encode(extensions.digest(concat_ws('|',
         r.prev_hash, r.seq, extract(epoch from r.created_at), r.actor_account_id, r.school_id, r.partner_id, r.action, r.entity, r.entity_id,
         r.before::text, r.after::text, r.justification), 'sha256'), 'hex') then
      return r.seq;
    end if;
    v_prev := r.row_hash;
  end loop;
  return null;
end;
$$;

-- 4. Move both tables from monthly to yearly partitions. The rows are copied out, the monthly
--    partitions dropped, the yearly ones created, and the rows copied back unchanged.
do $$
declare
  v_table text;
  v_part record;
  v_from int;
  v_now int := extract(year from now())::int;
begin
  create temporary table moved_courtesy on commit drop as select * from app.courtesy_grants;
  delete from app.courtesy_grants;

  foreach v_table in array array['redemptions', 'audit_logs'] loop
    execute format('create temporary table %I on commit drop as select * from app.%I', 'moved_' || v_table, v_table);
    execute format('select coalesce(extract(year from min(created_at))::int, %s) from %I', v_now, 'moved_' || v_table) into v_from;
    for v_part in
      select c.relname from pg_inherits i join pg_class c on c.oid = i.inhrelid
       where i.inhparent = ('app.' || v_table)::regclass
    loop
      execute format('alter table app.%I detach partition app.%I', v_table, v_part.relname);
      execute format('drop table app.%I', v_part.relname);
    end loop;
    perform app_private.ensure_yearly_partitions(v_table, least(v_from, v_now), v_now + 1);
    execute format('insert into app.%I select * from %I', v_table, 'moved_' || v_table);
  end loop;

  insert into app.courtesy_grants select * from moved_courtesy;
end;
$$;

-- 2b. The old monthly helper is gone; the daily job prepares years and purges expired ones.
drop function if exists app_private.ensure_monthly_partitions(text, int);

create or replace function app_private.daily_maintenance()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int := extract(year from now())::int;
  v_attempts int;
  v_events int;
  v_hits int;
  v_outbox int;
  v_claims int;
  v_redemptions int[];
  v_audit int[];
begin
  perform app_private.ensure_yearly_partitions('redemptions', v_year, v_year + 1);
  perform app_private.ensure_yearly_partitions('audit_logs', v_year, v_year + 1);
  v_redemptions := app_private.purge_expired_partitions('redemptions');
  v_audit := app_private.purge_expired_partitions('audit_logs');
  delete from app.redemption_attempts where created_at < now() - interval '90 days';
  get diagnostics v_attempts = row_count;
  delete from app.security_events where last_seen_at < now() - interval '90 days';
  get diagnostics v_events = row_count;
  delete from app.rate_limit_hits where window_start < now() - interval '1 day';
  get diagnostics v_hits = row_count;
  delete from app.outbox where status = 'sent' and processed_at < now() - interval '30 days';
  get diagnostics v_outbox = row_count;
  delete from app_private.activation_claims where expires_at < now();
  get diagnostics v_claims = row_count;
  return jsonb_build_object('attempts', v_attempts, 'security_events', v_events, 'rate_limit_hits', v_hits,
                            'outbox', v_outbox, 'activation_claims', v_claims,
                            'redemption_years_dropped', to_jsonb(v_redemptions), 'audit_years_dropped', to_jsonb(v_audit));
end;
$$;

-- New app_private functions start with PUBLIC execute; the allowlist revokes it (unchanged list).
select app_private.lock_down_functions();
