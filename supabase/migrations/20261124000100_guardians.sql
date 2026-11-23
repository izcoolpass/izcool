-- =============================================================================================
-- D134 · Responsável: a parent/guardian account opens a STUDENT's card.
--
-- app.guardianships links a guardian ACCOUNT to a student card of one school. It is not a dependent
-- (no card, no slot). Rules held by the database:
--   * only students (composite FK on kind), the school of the link is the member's school;
--   * at most 2 live links (invited + active) per student (trigger, under a lock on the member row);
--   * never two live links of one student to the same account (partial unique index);
--   * a revoked link is final (needs a reason); access also ends on the student's 18th birthday in
--     the school's time zone, or when the card is no longer active/suspended. Nothing to run: the
--     helper only returns wards that are still open.
-- Writes are made by the app on the privileged connection after it checked the school scope (the
-- guardian account may be created in the same transaction); sessions only READ (RLS below).
-- =============================================================================================

create table if not exists app.guardianships (
  id                  uuid primary key default gen_random_uuid(),
  school_id           uuid not null,
  member_id           uuid not null,
  member_kind         app.member_kind not null default 'student' check (member_kind = 'student'),
  guardian_account_id uuid not null references app.accounts (id) on delete cascade,
  guardian_name       text not null check (char_length(guardian_name) between 2 and 120),
  relationship        text not null check (relationship in ('mother', 'father', 'legal_guardian', 'other')),
  status              text not null default 'invited' check (status in ('invited', 'active', 'revoked')),
  created_by          uuid references app.accounts (id) on delete set null,
  activated_at        timestamptz,
  revoked_at          timestamptz,
  revoked_by          uuid references app.accounts (id) on delete set null,
  revoke_reason       text check (revoke_reason is null or char_length(revoke_reason) between 3 and 280),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  foreign key (member_id, school_id, member_kind) references app.members (id, school_id, kind) on delete cascade,
  constraint guardianships_revoked_shape check ((status = 'revoked') = (revoked_at is not null) and (status = 'revoked') = (revoke_reason is not null)),
  constraint guardianships_active_shape check (status <> 'active' or activated_at is not null)
);
create unique index if not exists guardianships_live_pair_key on app.guardianships (member_id, guardian_account_id) where status in ('invited', 'active');
create index if not exists guardianships_member_idx on app.guardianships (member_id);
create index if not exists guardianships_school_idx on app.guardianships (school_id);
create index if not exists guardianships_guardian_idx on app.guardianships (guardian_account_id) where status <> 'revoked';
create index if not exists guardianships_created_by_idx on app.guardianships (created_by) where created_by is not null;
create index if not exists guardianships_revoked_by_idx on app.guardianships (revoked_by) where revoked_by is not null;

drop trigger if exists guardianships_set_updated_at on app.guardianships;
create trigger guardianships_set_updated_at before update on app.guardianships
  for each row execute function app_private.set_updated_at();

-- At most 2 live links per student; a revoked link never comes back.
create or replace function app_private.guardianships_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'revoked' then
      raise exception 'a revoked guardianship is final' using errcode = 'P0001', hint = 'guardianship_revoked';
    end if;
    if (new.member_id, new.school_id, new.guardian_account_id) is distinct from (old.member_id, old.school_id, old.guardian_account_id) then
      raise exception 'a guardianship cannot be moved' using errcode = 'P0001', hint = 'guardianship_fixed';
    end if;
    return new;
  end if;
  perform 1 from app.members where id = new.member_id for update;
  if new.status <> 'revoked'
     and (select count(*) from app.guardianships g where g.member_id = new.member_id and g.status in ('invited', 'active')) >= 2 then
    raise exception 'a student has at most 2 guardians' using errcode = 'P0001', hint = 'guardian_limit';
  end if;
  return new;
end;
$$;
drop trigger if exists guardianships_guard on app.guardianships;
create trigger guardianships_guard before insert or update on app.guardianships
  for each row execute function app_private.guardianships_guard();

alter table app.guardianships enable row level security;
revoke all on app.guardianships from public, anon, authenticated;
grant select on app.guardianships to authenticated;
drop policy if exists guardianships_read on app.guardianships;
create policy guardianships_read on app.guardianships for select to authenticated
  using (school_id in (select app.managed_school_ids()) or guardian_account_id = (select auth.uid()));

-- A ward is open to a session when: the link is ACTIVE, the student card is active or suspended, and the
-- student is still under 18 in the school's own calendar day (the 18th birthday ends it).
create or replace function app_private.ward_is_open(p_status text, p_member_status app.member_status, p_birth date, p_time_zone text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status = 'active'
     and p_member_status in ('active', 'suspended')
     and (now() at time zone p_time_zone)::date < (p_birth + interval '18 years')::date;
$$;

create or replace function app.my_guarded_member_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
    from app.guardianships g
    join app.accounts a on a.id = g.guardian_account_id and a.status = 'active'
    join app.members m on m.id = g.member_id and m.school_id = g.school_id and m.kind = 'student'
    join app.schools s on s.id = m.school_id
   where g.guardian_account_id = (select auth.uid())
     and app_private.ward_is_open(g.status, m.status, m.birth_date, s.time_zone);
$$;

-- The school's list on the student page. Staff of the school only; the app masks the e-mail before showing it.
create or replace function app.member_guardians(p_member uuid)
returns table (id uuid, guardian_name text, email text, relationship text, status text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.guardian_name, a.email::text, g.relationship, g.status, g.created_at
    from app.guardianships g
    join app.accounts a on a.id = g.guardian_account_id
   where g.member_id = p_member
     and g.status <> 'revoked'
     and g.school_id in (select app.managed_school_ids())
   order by g.created_at, g.id;
$$;

-- Wards count as the guardian's household (D99): readable, the photo and request flows apply, and nobody
-- moderates or approves anything of a card in their own household.
create or replace function app.my_household_member_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select app.my_member_ids()
  union
  select l.member_id from app.dependent_links l
   where l.status in ('pending', 'approved') and l.holder_member_id in (select app.my_member_ids())
  union
  select app.my_guarded_member_ids();
$$;

-- Schools the caller belongs to (branding, catalog): also the schools of the open wards.
create or replace function app.member_school_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select m.school_id from app.members m
    join app.accounts a on a.id = m.account_id and a.status = 'active'
   where m.account_id = (select auth.uid())
  union
  select m.school_id from app.members m where m.id in (select app.my_guarded_member_ids());
$$;

-- A guardian files corrections for an open ward (the requester is recorded: requester_account_id).
drop policy if exists change_requests_insert on app.change_requests;
create policy change_requests_insert on app.change_requests for insert to authenticated
  with check (requester_account_id = (select auth.uid())
              and (member_id in (select app.my_member_ids()) or member_id in (select app.my_guarded_member_ids()))
              and status = 'pending');

-- The ward's enrollment details (course, class) are shown to the guardian as to the holder.
drop policy if exists student_details_read on app.student_details;
create policy student_details_read on app.student_details for select to authenticated
  using (school_id in (select app.managed_school_ids())
         or member_id in (select app.my_member_ids())
         or member_id in (select app.my_guarded_member_ids()));

-- The session context lists the open wards as a third profile kind (`guardians`).
create or replace function app.my_session_context(p_session_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'account', jsonb_build_object(
      'id', a.id, 'full_name', a.full_name, 'email', a.email, 'status', a.status, 'mfa_required', a.mfa_required),
    'session_live', exists (select 1 from auth.sessions s where s.id = p_session_id and s.user_id = a.id),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ra.id, 'role', ra.role, 'network_id', ra.network_id, 'school_id', ra.school_id, 'partner_id', ra.partner_id,
               'scope_name', coalesce(n.name, s.name, p.trade_name))
             order by ra.created_at)
        from app.role_assignments ra
        left join app.networks n on n.id = ra.network_id
        left join app.schools s on s.id = ra.school_id
        left join app.partners p on p.id = ra.partner_id
       where ra.account_id = a.id and ra.status = 'active'), '[]'::jsonb),
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'kind', m.kind, 'status', m.status, 'school_id', m.school_id, 'scope_name', s.name)
             order by m.created_at)
        from app.members m
        join app.schools s on s.id = m.school_id
       where m.account_id = a.id), '[]'::jsonb),
    'guardians', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'member_id', m.id, 'school_id', m.school_id, 'status', m.status,
               'first_name', split_part(m.full_name, ' ', 1), 'scope_name', s.name)
             order by g.created_at)
        from app.guardianships g
        join app.members m on m.id = g.member_id and m.school_id = g.school_id and m.kind = 'student'
        join app.schools s on s.id = m.school_id
       where g.guardian_account_id = a.id
         and app_private.ward_is_open(g.status, m.status, m.birth_date, s.time_zone)), '[]'::jsonb))
  from app.accounts a
  where a.id = (select auth.uid());
$$;

-- Same allowlist as 20261123000300 (latest definition), plus app.my_guarded_member_ids() and app.member_guardians(uuid) (D134).
create or replace function app_private.lock_down_functions()
returns void
language plpgsql
set search_path = ''
as $$
declare
  f record;
  allowed constant text[] := array[
    -- RLS helpers (called from policies as the session role)
    'app.current_account_is_active()', 'app.has_role(app.app_role)', 'app.is_super_admin()',
    'app.managed_school_ids()', 'app.administered_school_ids()', 'app.readable_school_ids()',
    'app.administered_network_ids()', 'app.owned_partner_ids()', 'app.my_member_ids()',
    'app.member_school_ids()', 'app.my_household_member_ids()', 'app.visible_partner_ids()',
    'app.catalog_partnership_ids()',
    -- Generated column app.accounts.email_canonical (evaluated as the writing role, D114)
    'app.canonical_email(text)',
    -- Session use cases
    'app.is_valid_cpf(text)', 'app.write_audit(text,text,uuid,uuid,uuid,jsonb,jsonb,text)',
    'app.mark_notifications_read(uuid[])', 'app.set_partner_status(uuid,app.partner_status,text)',
    'app.my_session_context(uuid)', 'app.issue_activation_codes(uuid,app.member_kind,text,boolean,text[])',
    'app.network_school_staff(uuid)',
    'app.network_unit_counts(timestamp with time zone,timestamp with time zone)',
    'app.network_partner_usage(timestamp with time zone)',
    'app.member_edit_history(uuid)',
    'app.my_guarded_member_ids()', 'app.member_guardians(uuid)'
  ];
begin
  for f in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args,
           format('%s.%s(%s)', n.nspname, p.proname,
             (select string_agg(format_type(t, null), ',') from unnest(p.proargtypes) t)) as signature
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('app', 'app_private') and p.prokind = 'f'
  loop
    execute format('revoke execute on function %I.%I(%s) from public, anon, authenticated', f.nspname, f.proname, f.args);
    if f.signature = any (allowed) then
      execute format('grant execute on function %I.%I(%s) to authenticated', f.nspname, f.proname, f.args);
    end if;
  end loop;
end;
$$;


-- ---------------------------------------------------------------------------------------------
-- LGPD erasure (D100): erase_member deletes the logins left with no card and no role. A person who
-- is a live guardian of another student is not an orphan. Copy of 20261020000300 plus that check.
-- ---------------------------------------------------------------------------------------------
create or replace function app_private.erase_member(p_member_id uuid, p_reason app.erasure_reason, p_actor uuid, p_justification text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member app.members%rowtype;
  v_ids uuid[];
  v_paths text[];
  v_accounts uuid[];
  v_orphans uuid[];
  v_account uuid;
  v_card record;
  v_justification text := nullif(btrim(coalesce(p_justification, '')), '');
begin
  -- Internal guard: a human actor must be an active super admin; no actor means the retention job.
  if p_actor is not null and not exists (
       select 1 from app.role_assignments ra
         join app.accounts a on a.id = ra.account_id and a.status = 'active'
        where ra.account_id = p_actor and ra.role = 'super_admin' and ra.status = 'active') then
    raise exception 'only a super admin erases members' using errcode = '42501';
  end if;
  if v_justification is not null and char_length(v_justification) > 500 then
    raise exception 'justification too long' using errcode = 'P0001', hint = 'justification_invalid';
  end if;
  if p_reason = 'data_subject_request' then
    if p_actor is null then
      raise exception 'a data subject request is erased by a person' using errcode = 'P0001', hint = 'actor_required';
    end if;
    if v_justification is null or char_length(v_justification) < 3 then
      raise exception 'a data subject request needs a justification' using errcode = 'P0001', hint = 'justification_invalid';
    end if;
  end if;

  select * into v_member from app.members where id = p_member_id for update;
  if not found then
    raise exception 'member not found' using errcode = 'P0001', hint = 'member_not_found';
  end if;
  if p_reason = 'retention' and (
       v_member.status not in ('cancelled', 'graduated', 'dismissed')
       or v_member.closed_at is null
       or v_member.closed_at >= app_private.retention_cutoff(current_date)) then
    raise exception 'retention period is not over' using errcode = 'P0001', hint = 'retention_not_due';
  end if;

  -- The card plus, for a holder, every dependent attached to its slots (any link status).
  select array_agg(x.id order by x.id) into v_ids from (
    select v_member.id as id
    union
    select l.member_id from app.dependent_links l where l.holder_member_id = v_member.id
  ) x;
  perform 1 from app.members where id = any (v_ids) order by id for update;

  -- Files still in the bucket; the app deletes them once this transaction commits.
  select coalesce(array_agg(p.storage_path order by p.storage_path), '{}') into v_paths
    from app.member_photos p where p.member_id = any (v_ids) and p.file_deleted_at is null;

  -- Login accounts behind the erased cards; the ones left with no card and no role go too (below).
  select coalesce(array_agg(distinct m.account_id), '{}') into v_accounts
    from app.members m where m.id = any (v_ids) and m.account_id is not null;

  -- D59: "existed and was erased on <date>". A person erased before, re-registered and erased
  -- again keeps one tombstone per school, refreshed.
  insert into app.member_erasures (school_id, cpf_digest, member_code, kind, reason, erased_by)
  select m.school_id, m.cpf_digest, m.member_code, m.kind, p_reason, p_actor from app.members m where m.id = any (v_ids)
  on conflict (school_id, cpf_digest) do update
     set member_code = excluded.member_code, kind = excluded.kind, reason = excluded.reason,
         erased_by = excluded.erased_by, erased_at = now();

  -- BIZ-6: the history keeps no code that the tombstone could re-link to the person (D58).
  update app.redemptions set member_code = null where member_id = any (v_ids) and member_code is not null;

  -- No PII in the audit: the card id, its kind and the reason.
  for v_card in select m.id, m.school_id, m.kind from app.members m where m.id = any (v_ids) order by m.id loop
    perform app.write_audit('member.erase', 'member', v_card.id, v_card.school_id, null, null,
      jsonb_build_object('kind', v_card.kind, 'reason', p_reason, 'with_holder', v_card.id <> v_member.id), v_justification);
  end loop;

  -- Dependents first: their links hold the holder's slots (RESTRICT). Everything else cascades,
  -- and redemptions.member_id is set null by its FK.
  delete from app.members where id = any (v_ids) and id <> v_member.id;
  delete from app.members where id = v_member.id;

  -- The login account (name and e-mail) of someone left with no card and no role is personal data
  -- too. The app deletes the Auth user after the commit, which cascades to app.accounts. Never the
  -- person who is erasing.
  select coalesce(array_agg(a.id order by a.id), '{}') into v_orphans from unnest(v_accounts) as a(id)
   where a.id is distinct from p_actor
     and not exists (select 1 from app.members m where m.account_id = a.id)
     and not exists (select 1 from app.role_assignments ra where ra.account_id = a.id)
     -- D134: an account that is a live guardian of another student keeps its login.
     and not exists (select 1 from app.guardianships g where g.guardian_account_id = a.id and g.status in ('invited', 'active'));
  foreach v_account in array v_orphans loop
    perform app.write_audit('account.erase', 'account', v_account, null, null, null, jsonb_build_object('reason', p_reason), v_justification);
  end loop;

  return jsonb_build_object('erased', cardinality(v_ids), 'photo_paths', to_jsonb(v_paths), 'account_ids', to_jsonb(v_orphans));
end;
$$;

select app_private.lock_down_functions();
