-- =============================================================================================
-- UniPass v3 · 0011 · Member catalog visibility
-- The member branch of `benefits_read` checked partnerships/partners in a subquery evaluated under
-- the MEMBER's RLS, and members cannot read partnerships, so the catalog was always empty
-- (caught by tests/integration/rls-isolation.test.ts). The check moves into a definer helper.
-- =============================================================================================

-- Partnerships whose offers the caller's cards may see: active partnership, active partner, at a
-- school where the caller holds a card.
create or replace function app.catalog_partnership_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select ps.id from app.partnerships ps
    join app.partners p on p.id = ps.partner_id
   where ps.status = 'active' and p.status = 'active'
     and ps.school_id in (select app.member_school_ids());
$$;

drop policy if exists benefits_read on app.benefits;
create policy benefits_read on app.benefits for select to authenticated
  using (partner_id in (select app.owned_partner_ids())
         or school_id in (select app.readable_school_ids())
         or (status = 'active' and approval_status = 'approved' and partnership_id in (select app.catalog_partnership_ids())));

-- Re-apply the function allowlist with the new helper.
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
    'app.catalog_partnership_ids', 'app.is_valid_cpf', 'app.write_audit', 'app.mark_notifications_read', 'app.set_partner_status'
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
