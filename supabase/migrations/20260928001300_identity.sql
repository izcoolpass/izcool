-- =============================================================================================
-- UniPass v3 · 0013 · Identity & access (Phase 3)
-- 1. `app.my_session_context(session_id)`: everything the route guard needs in ONE round trip —
--    the caller's account, whether their Auth session still exists (revocation is immediate even
--    though access tokens live up to 1 h), active role assignments and member cards.
-- 2. `app_private.activation_claims`: a printed-code activation waiting for the email to be
--    verified (V08). The member is bound only when the owner of the inbox completes the flow.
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
               'scope_name', coalesce(n.name, s.name, p.trade_name, 'UniPass'))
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

create table if not exists app_private.activation_claims (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  member_id  uuid not null,
  school_id  uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  foreign key (member_id, school_id) references app.members (id, school_id) on delete cascade
);
create index if not exists activation_claims_member_idx on app_private.activation_claims (member_id, school_id);
create index if not exists activation_claims_expires_idx on app_private.activation_claims (expires_at);
alter table app_private.activation_claims enable row level security;
revoke all on app_private.activation_claims from public, anon, authenticated;

-- Daily maintenance also drops activation claims nobody completed.
create or replace function app_private.daily_maintenance()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts int;
  v_events int;
  v_hits int;
  v_outbox int;
  v_claims int;
begin
  perform app_private.ensure_monthly_partitions('redemptions', 3);
  perform app_private.ensure_monthly_partitions('audit_logs', 3);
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
                            'outbox', v_outbox, 'activation_claims', v_claims);
end;
$$;

-- Allowlist: sessions call my_session_context on every request.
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
    'app.my_session_context'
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
