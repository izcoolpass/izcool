-- =============================================================================================
-- izcool pass v3 · 0014 · Platform scope name comes from the app brand (D34, D86)
-- `app.my_session_context` returned the literal platform name for roles without a tenant scope
-- (super admin). It now returns null there; the app fills in `brand.name`, so renaming the
-- platform never needs a migration.
-- =============================================================================================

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
       where m.account_id = a.id), '[]'::jsonb))
  from app.accounts a
  where a.id = (select auth.uid());
$$;
