-- =============================================================================================
-- izcool pass v3 · 0023 · Who to contact at a unit, for the network panel (D94)
-- The network admin reads its schools (readable_school_ids) but not their staff: accounts and
-- role_assignments stay closed to it, on purpose. This function opens exactly one thing: name,
-- email, role and account status of the active coordination and secretaria of ONE school of a
-- network the caller administers. Nothing else of the account (phone, preferences, MFA) leaves.
-- =============================================================================================

create or replace function app.network_school_staff(p_school_id uuid)
returns table (account_id uuid, full_name text, email text, role app.app_role, account_status app.account_status)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_school_id is null or not exists (
    select 1 from app.schools s
     where s.id = p_school_id and s.network_id in (select app.administered_network_ids())
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
    select a.id, a.full_name, a.email::text, ra.role, a.status
      from app.role_assignments ra
      join app.accounts a on a.id = ra.account_id
     where ra.school_id = p_school_id
       and ra.status = 'active'
       and ra.role in ('school_admin', 'school_staff')
     order by ra.role, a.full_name;
end;
$$;

-- Allowlist: network admins call network_school_staff from the unit page.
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
    'app.my_session_context', 'app.issue_activation_codes', 'app.network_school_staff'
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
