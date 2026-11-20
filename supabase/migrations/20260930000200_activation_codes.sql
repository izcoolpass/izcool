-- =============================================================================================
-- izcool pass v3 · 0015 · Printable activation codes in bulk (US3.5, D87)
-- Sessions still have NO access to `app.activation_codes`. Staff issue codes only through
-- `app.issue_activation_codes`, which picks the eligible cards and stores the digests in ONE
-- statement: active card, no account yet, in a school the caller manages. The app generates the
-- plaintext, keeps only its HMAC here, and shows the plaintext once.
-- =============================================================================================

create or replace function app.issue_activation_codes(
  p_school_id   uuid,
  p_kind        app.member_kind,
  p_class_group text,
  p_replace     boolean,
  p_digests     text[]
)
returns table (ord integer, member_id uuid, full_name text, member_code text, detail text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_count integer;
begin
  if p_school_id is null or p_school_id not in (select app.managed_school_ids()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_kind not in ('student', 'employee') then
    raise exception 'codes are issued to students and employees only' using errcode = 'P0001', hint = 'invalid_kind';
  end if;
  if coalesce(cardinality(p_digests), 0) = 0 or cardinality(p_digests) > 500 then
    raise exception 'between 1 and 500 codes per batch' using errcode = 'P0001', hint = 'batch_size';
  end if;
  if exists (select 1 from unnest(p_digests) d where d is null or d !~ '^[0-9a-f]{64}$') then
    raise exception 'malformed code digest' using errcode = 'P0001', hint = 'bad_digest';
  end if;

  return query
  with eligible as (
    select m.id, m.full_name, m.member_code,
           nullif(case when m.kind = 'student' then concat_ws(' · ', sd.course, sd.class_group)
                       else concat_ws(' · ', ed.job_title, ed.department) end, '') as detail,
           row_number() over (order by m.full_name, m.id)::integer as ord
      from app.members m
      left join app.student_details sd on sd.member_id = m.id
      left join app.employee_details ed on ed.member_id = m.id
      left join app.activation_codes ac on ac.member_id = m.id
     where m.school_id = p_school_id and m.kind = p_kind and m.status = 'active' and m.account_id is null
       and (p_class_group is null or sd.class_group = p_class_group)
       -- Without `p_replace`, a code already handed out (unused, not expired) stays valid.
       and (p_replace or ac.member_id is null or ac.used_at is not null or ac.expires_at <= now())
     order by m.full_name, m.id
     limit cardinality(p_digests)
  ),
  written as (
    insert into app.activation_codes as ac (member_id, school_id, code_digest, created_by, expires_at, used_at, created_at)
    select e.id, p_school_id, p_digests[e.ord], (select auth.uid()), now() + interval '30 days', null, now()
      from eligible e
    on conflict on constraint activation_codes_pkey do update
       set code_digest = excluded.code_digest, created_by = excluded.created_by, expires_at = excluded.expires_at,
           used_at = null, created_at = excluded.created_at
    returning ac.member_id
  )
  select e.ord, e.id, e.full_name, e.member_code, e.detail
    from eligible e join written w on w.member_id = e.id
   order by e.ord;

  get diagnostics v_count = row_count;
  perform app.write_audit('activation_codes.issue', 'school', p_school_id, p_school_id, null, null,
    jsonb_build_object('kind', p_kind, 'class_group', p_class_group, 'replace', p_replace, 'issued', v_count), null);
end;
$$;

-- The allowlist gains the new session entry point (mirror: tests/integration/db-privileges.test.ts).
create or replace function app_private.lock_down_functions()
returns void
language plpgsql
set search_path = ''
as $$
declare
  f record;
  allowed constant text[] := array[
    'app.current_account_is_active', 'app.has_role', 'app.is_super_admin', 'app.managed_school_ids',
    'app.administered_school_ids', 'app.readable_school_ids', 'app.administered_network_ids', 'app.owned_partner_ids',
    'app.my_member_ids', 'app.member_school_ids', 'app.my_household_member_ids', 'app.visible_partner_ids',
    'app.catalog_partnership_ids', 'app.is_valid_cpf', 'app.write_audit', 'app.mark_notifications_read', 'app.set_partner_status',
    'app.my_session_context', 'app.issue_activation_codes'
  ];
begin
  for f in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('app', 'app_private') and p.prokind = 'f'
  loop
    execute format('revoke execute on function %I.%I(%s) from public, anon, authenticated', f.nspname, f.proname, f.args);
    if f.nspname || '.' || f.proname = any (allowed) then
      execute format('grant execute on function %I.%I(%s) to authenticated', f.nspname, f.proname, f.args);
    end if;
  end loop;
end;
$$;

select app_private.lock_down_functions();
