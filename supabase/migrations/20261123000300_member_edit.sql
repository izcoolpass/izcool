-- =============================================================================================
-- D128 · Editing a member after registration.
--
-- 1. A member may also ask to correct their BIRTH DATE (new value of app.change_field). Applying an
--    approved request is done by the application inside the review transaction (like name and CPF).
--    The new value is not used in this file: a new enum value cannot be used in the transaction that
--    adds it.
-- 2. app.member_edit_history(member): the "Alterações" card. Reads the audit trail of ONE member of a
--    school the caller manages (coordination, secretaria or super admin). A function (security
--    definer) because the audit_logs policy only lets coordination and the super admin read the
--    table, and the secretaria must see the history of the cards they edit. It returns the author's
--    name and role, never an e-mail, an IP or a CPF (the audit stores the CPF masked).
-- =============================================================================================

alter type app.change_field add value if not exists 'birth_date';

create or replace function app.member_edit_history(p_member uuid)
returns table (
  entry_id     uuid,
  occurred_at  timestamptz,
  action       text,
  actor_name   text,
  actor_role   text,
  before_value jsonb,
  after_value  jsonb,
  reason       text
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.created_at, l.action, a.full_name,
         case
           when exists (select 1 from app.role_assignments ra
                         where ra.account_id = l.actor_account_id and ra.role = 'super_admin' and ra.status = 'active')
             then 'super_admin'
           else (select ra.role::text from app.role_assignments ra
                  where ra.account_id = l.actor_account_id and ra.school_id = l.school_id
                  order by (ra.status = 'active') desc, ra.created_at desc limit 1)
         end,
         l.before, l.after, l.justification
    from app.members m
    join app.audit_logs l on l.entity = 'member' and l.entity_id = m.id and l.school_id = m.school_id
    left join app.accounts a on a.id = l.actor_account_id
   where m.id = p_member
     and m.school_id in (select app.managed_school_ids())
     and (l.action in ('member.update', 'support.member_update')
          or (l.action = 'member.change_request' and l.after ->> 'status' = 'approved'))
   order by l.created_at desc, l.seq desc
   limit 20
$$;

-- Same allowlist as 20261121000300, plus app.member_edit_history(uuid).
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
    'app.member_edit_history(uuid)'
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

select app_private.lock_down_functions();
