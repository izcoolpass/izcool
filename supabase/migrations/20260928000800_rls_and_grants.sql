-- =============================================================================================
-- UniPass v3 · 0008 · Row-level security + column grants (default deny)
-- The `authenticated` role is what the server uses for user-scoped work (claims set per
-- transaction). Rules:
--   * No table is reachable without an explicit GRANT; `anon` gets nothing.
--   * Every policy is `to authenticated` AND carries an ownership/tenant predicate (no BOLA).
--   * UPDATE policies have both USING and WITH CHECK.
--   * Column grants decide WHICH fields a session may write; triggers guard transitions.
--   * Privileged system work (Auth, counter engine, retention) runs as the table owner.
-- =============================================================================================

do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'app' and c.relkind in ('r', 'p') and not c.relispartition loop
    execute format('alter table app.%I enable row level security', t.relname);
    execute format('revoke all on app.%I from public, anon, authenticated', t.relname);
  end loop;
end;
$$;

-- Helper: drop-and-create keeps the migration re-runnable.
create or replace function app_private.reset_policies(p_table text)
returns void language plpgsql set search_path = '' as $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'app' and tablename = p_table loop
    execute format('drop policy %I on app.%I', p.policyname, p_table);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Reference data (readable by any signed-in account)
-- ---------------------------------------------------------------------------------------------
select app_private.reset_policies(t) from unnest(array['plans', 'partner_categories', 'legal_documents']) t;
grant select on app.plans, app.partner_categories, app.legal_documents to authenticated;
create policy plans_read on app.plans for select to authenticated using (true);
create policy partner_categories_read on app.partner_categories for select to authenticated using (true);
create policy legal_documents_read on app.legal_documents for select to authenticated using (true);

-- ---------------------------------------------------------------------------------------------
-- Tenancy
-- ---------------------------------------------------------------------------------------------
select app_private.reset_policies('networks');
grant select on app.networks to authenticated;
grant insert (name, slug, status), update (name, slug, status) on app.networks to authenticated;
create policy networks_read on app.networks for select to authenticated
  using (id in (select app.administered_network_ids())
         or id in (select s.network_id from app.schools s where s.id in (select app.readable_school_ids())));
create policy networks_insert on app.networks for insert to authenticated with check ((select app.is_super_admin()));
create policy networks_update on app.networks for update to authenticated
  using ((select app.is_super_admin())) with check ((select app.is_super_admin()));

select app_private.reset_policies('schools');
grant select on app.schools to authenticated;
grant insert (network_id, plan_id, name, slug, cnpj, city, state, member_code_prefix, member_limit, time_zone, status),
      update (network_id, plan_id, name, cnpj, city, state, member_limit, time_zone, status)
   on app.schools to authenticated;
create policy schools_read on app.schools for select to authenticated
  using (id in (select app.readable_school_ids())
         or id in (select app.member_school_ids())
         or id in (select p.school_id from app.partnerships p where p.partner_id in (select app.owned_partner_ids())));
create policy schools_insert on app.schools for insert to authenticated with check ((select app.is_super_admin()));
create policy schools_update on app.schools for update to authenticated
  using ((select app.is_super_admin())) with check ((select app.is_super_admin()));

select app_private.reset_policies('school_settings');
grant select on app.school_settings to authenticated;
grant insert (school_id, logo_path, brand_color, free_dependents, paid_slots, dependent_billing_cycle, value_capture_mode, promo_approval_mode, monthly_promo_cap, weekly_push_cap, whatsapp_number),
      update (logo_path, brand_color, free_dependents, paid_slots, dependent_billing_cycle, value_capture_mode, promo_approval_mode, monthly_promo_cap, weekly_push_cap, whatsapp_number)
   on app.school_settings to authenticated;
create policy school_settings_read on app.school_settings for select to authenticated
  using (school_id in (select app.readable_school_ids()) or school_id in (select app.member_school_ids()));
create policy school_settings_insert on app.school_settings for insert to authenticated with check ((select app.is_super_admin()));
create policy school_settings_update on app.school_settings for update to authenticated
  using (school_id in (select app.administered_school_ids())) with check (school_id in (select app.administered_school_ids()));

-- Commercial settings (dependent policy, caps, approval mode) are super-admin only; the school admin
-- edits branding and operations (v2 schools_guard_self_update).
create or replace function app_private.school_settings_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not app.is_super_admin() and (
       new.free_dependents, new.paid_slots, new.dependent_billing_cycle, new.promo_approval_mode, new.monthly_promo_cap, new.weekly_push_cap
     ) is distinct from (
       old.free_dependents, old.paid_slots, old.dependent_billing_cycle, old.promo_approval_mode, old.monthly_promo_cap, old.weekly_push_cap
     ) then
    raise exception 'commercial settings are managed by the platform' using errcode = '42501';
  end if;
  if new.logo_path is not null and split_part(new.logo_path, '/', 1) <> new.school_id::text then
    raise exception 'logo must live in the school folder' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists school_settings_guard on app.school_settings;
create trigger school_settings_guard before update on app.school_settings for each row execute function app_private.school_settings_guard();

-- ---------------------------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------------------------
select app_private.reset_policies('accounts');
grant select on app.accounts to authenticated;
grant update (phone, notification_prefs, last_seen_at) on app.accounts to authenticated;
create policy accounts_read on app.accounts for select to authenticated
  using (id = (select auth.uid())
         or (select app.is_super_admin())
         or id in (select m.account_id from app.members m where m.school_id in (select app.managed_school_ids()) and m.account_id is not null)
         or id in (select ra.account_id from app.role_assignments ra where ra.school_id in (select app.administered_school_ids())));
create policy accounts_update_self on app.accounts for update to authenticated
  using (id = (select auth.uid()) and (select app.current_account_is_active()))
  with check (id = (select auth.uid()));

select app_private.reset_policies('role_assignments');
grant select on app.role_assignments to authenticated;
grant insert (account_id, role, network_id, school_id, partner_id, granted_by), update (status) on app.role_assignments to authenticated;
create policy role_assignments_read on app.role_assignments for select to authenticated
  using (account_id = (select auth.uid())
         or (select app.is_super_admin())
         or school_id in (select app.administered_school_ids())
         or partner_id in (select app.owned_partner_ids()));
-- A school admin may manage staff of their own school; everything else is the super admin's.
create policy role_assignments_insert on app.role_assignments for insert to authenticated
  with check ((select app.is_super_admin())
              or (role = 'school_staff' and school_id in (select app.administered_school_ids())));
create policy role_assignments_update on app.role_assignments for update to authenticated
  using ((select app.is_super_admin()) or (role = 'school_staff' and school_id in (select app.administered_school_ids())))
  with check ((select app.is_super_admin()) or (role = 'school_staff' and school_id in (select app.administered_school_ids())));

select app_private.reset_policies('consents');
grant select on app.consents to authenticated;
create policy consents_read on app.consents for select to authenticated
  using (account_id = (select auth.uid()) or (select app.is_super_admin()));

-- ---------------------------------------------------------------------------------------------
-- Membership. `account_id`, `kind`, `school_id` and `member_code` are never updatable here (V01, V10).
-- ---------------------------------------------------------------------------------------------
select app_private.reset_policies('members');
grant select on app.members to authenticated;
grant insert (school_id, kind, full_name, cpf_digest, cpf_ciphertext, birth_date, email, phone, valid_until, status),
      update (full_name, cpf_digest, cpf_ciphertext, birth_date, email, phone, valid_until, status)
   on app.members to authenticated;
create policy members_read on app.members for select to authenticated
  using (school_id in (select app.readable_school_ids()) or id in (select app.my_household_member_ids()));
create policy members_insert on app.members for insert to authenticated
  with check (school_id in (select app.managed_school_ids()) and kind in ('student', 'employee'));
create policy members_update on app.members for update to authenticated
  using (school_id in (select app.managed_school_ids())) with check (school_id in (select app.managed_school_ids()));

select app_private.reset_policies('member_photos');
grant select on app.member_photos to authenticated;
grant insert (member_id, school_id, storage_path), update (status, rejection_reason, rejection_note) on app.member_photos to authenticated;
create policy member_photos_read on app.member_photos for select to authenticated
  using (school_id in (select app.readable_school_ids()) or member_id in (select app.my_household_member_ids()));
create policy member_photos_insert on app.member_photos for insert to authenticated
  with check (member_id in (select app.my_household_member_ids()));
create policy member_photos_review on app.member_photos for update to authenticated
  using (school_id in (select app.managed_school_ids())) with check (school_id in (select app.managed_school_ids()));

select app_private.reset_policies(t) from unnest(array['student_details', 'employee_details']) t;
grant select on app.student_details, app.employee_details to authenticated;
grant insert (member_id, school_id, enrollment_code, course, class_group, source, external_id),
      update (enrollment_code, course, class_group, external_id) on app.student_details to authenticated;
grant insert (member_id, school_id, job_title, department, source, external_id),
      update (job_title, department, external_id) on app.employee_details to authenticated;
create policy student_details_read on app.student_details for select to authenticated
  using (school_id in (select app.readable_school_ids()) or member_id in (select app.my_member_ids()));
create policy student_details_write on app.student_details for insert to authenticated with check (school_id in (select app.managed_school_ids()));
create policy student_details_update on app.student_details for update to authenticated
  using (school_id in (select app.managed_school_ids())) with check (school_id in (select app.managed_school_ids()));
create policy employee_details_read on app.employee_details for select to authenticated
  using (school_id in (select app.readable_school_ids()) or member_id in (select app.my_member_ids()));
create policy employee_details_write on app.employee_details for insert to authenticated with check (school_id in (select app.managed_school_ids()));
create policy employee_details_update on app.employee_details for update to authenticated
  using (school_id in (select app.managed_school_ids())) with check (school_id in (select app.managed_school_ids()));

select app_private.reset_policies('change_requests');
grant select on app.change_requests to authenticated;
grant insert (school_id, member_id, requester_account_id, field, requested_value_ciphertext), update (status, reason) on app.change_requests to authenticated;
create policy change_requests_read on app.change_requests for select to authenticated
  using (school_id in (select app.readable_school_ids()) or requester_account_id = (select auth.uid()));
create policy change_requests_insert on app.change_requests for insert to authenticated
  with check (requester_account_id = (select auth.uid()) and member_id in (select app.my_member_ids()) and status = 'pending');
create policy change_requests_review on app.change_requests for update to authenticated
  using (school_id in (select app.managed_school_ids())) with check (school_id in (select app.managed_school_ids()));

create or replace function app_private.change_requests_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if old.status <> 'pending' then
      raise exception 'change request already decided' using errcode = 'P0001', hint = 'already_decided';
    end if;
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists change_requests_review on app.change_requests;
create trigger change_requests_review before update on app.change_requests for each row execute function app_private.change_requests_review();

select app_private.reset_policies(t) from unnest(array['import_jobs', 'import_job_errors']) t;
grant select on app.import_jobs, app.import_job_errors to authenticated;
grant insert (school_id, kind, mode, status, filename, total, created, updated, reactivated, unchanged, closed, suspended, failed, created_by) on app.import_jobs to authenticated;
grant insert (job_id, line, field, message) on app.import_job_errors to authenticated;
create policy import_jobs_read on app.import_jobs for select to authenticated using (school_id in (select app.managed_school_ids()));
create policy import_jobs_insert on app.import_jobs for insert to authenticated
  with check (school_id in (select app.managed_school_ids()) and created_by = (select auth.uid()));
create policy import_job_errors_read on app.import_job_errors for select to authenticated
  using (job_id in (select j.id from app.import_jobs j where j.school_id in (select app.managed_school_ids())));
create policy import_job_errors_insert on app.import_job_errors for insert to authenticated
  with check (job_id in (select j.id from app.import_jobs j where j.school_id in (select app.managed_school_ids())));

select app_private.reset_policies('member_erasures');
grant select on app.member_erasures to authenticated;
create policy member_erasures_read on app.member_erasures for select to authenticated using ((select app.is_super_admin()));

-- ---------------------------------------------------------------------------------------------
-- Dependents (writes happen through the request function and staff decisions)
-- ---------------------------------------------------------------------------------------------
select app_private.reset_policies(t) from unnest(array['dependent_slots', 'dependent_links']) t;
grant select on app.dependent_slots, app.dependent_links to authenticated;
grant update (status, rejection_reason) on app.dependent_links to authenticated;
create policy dependent_slots_read on app.dependent_slots for select to authenticated
  using (school_id in (select app.readable_school_ids()) or holder_member_id in (select app.my_member_ids()));
create policy dependent_links_read on app.dependent_links for select to authenticated
  using (school_id in (select app.readable_school_ids()) or member_id in (select app.my_household_member_ids()));
create policy dependent_links_decide on app.dependent_links for update to authenticated
  using (school_id in (select app.managed_school_ids())) with check (school_id in (select app.managed_school_ids()));

-- ---------------------------------------------------------------------------------------------
-- Partners and offers
-- ---------------------------------------------------------------------------------------------
-- Visible to: the owner, the super admin, staff of partnered schools, and members of schools with
-- an ACTIVE partnership with an ACTIVE partner (catalog). Contact data is public business info.
create or replace function app.visible_partner_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select app.owned_partner_ids()
  union
  select p.id from app.partners p where app.is_super_admin()
  union
  select ps.partner_id from app.partnerships ps where ps.school_id in (select app.readable_school_ids())
  union
  select ps.partner_id from app.partnerships ps join app.partners p on p.id = ps.partner_id
   where ps.status = 'active' and p.status = 'active' and ps.school_id in (select app.member_school_ids());
$$;
grant execute on function app.visible_partner_ids() to authenticated;

select app_private.reset_policies('partners');
grant select on app.partners to authenticated;
grant update (trade_name, legal_name, cnpj, category_id, description, logo_path, cover_path, phone, whatsapp, instagram, website, avg_ticket) on app.partners to authenticated;
create policy partners_read on app.partners for select to authenticated using (id in (select app.visible_partner_ids()));
create policy partners_update_owner on app.partners for update to authenticated
  using (id in (select app.owned_partner_ids())) with check (id in (select app.owned_partner_ids()));

select app_private.reset_policies('partner_locations');
grant select, delete on app.partner_locations to authenticated;
grant insert (partner_id, label, address, city, state, postal_code, lat, lng, opening_hours, is_primary),
      update (label, address, city, state, postal_code, lat, lng, opening_hours, is_primary) on app.partner_locations to authenticated;
create policy partner_locations_read on app.partner_locations for select to authenticated using (partner_id in (select app.visible_partner_ids()));
create policy partner_locations_insert on app.partner_locations for insert to authenticated with check (partner_id in (select app.owned_partner_ids()));
create policy partner_locations_update on app.partner_locations for update to authenticated
  using (partner_id in (select app.owned_partner_ids())) with check (partner_id in (select app.owned_partner_ids()));
create policy partner_locations_delete on app.partner_locations for delete to authenticated using (partner_id in (select app.owned_partner_ids()));

-- The PIN digest is never readable by a session (column grant excludes it).
select app_private.reset_policies('partner_staff');
grant select (id, partner_id, location_id, display_name, status, failed_attempts, locked_until, last_used_at, created_at, updated_at) on app.partner_staff to authenticated;
grant insert (partner_id, location_id, display_name, pin_digest), update (location_id, display_name, pin_digest, status) on app.partner_staff to authenticated;
create policy partner_staff_read on app.partner_staff for select to authenticated using (partner_id in (select app.owned_partner_ids()));
create policy partner_staff_insert on app.partner_staff for insert to authenticated with check (partner_id in (select app.owned_partner_ids()));
create policy partner_staff_update on app.partner_staff for update to authenticated
  using (partner_id in (select app.owned_partner_ids())) with check (partner_id in (select app.owned_partner_ids()));

select app_private.reset_policies('partnerships');
grant select on app.partnerships to authenticated;
grant insert (school_id, partner_id, status, invited_by), update (status) on app.partnerships to authenticated;
create policy partnerships_read on app.partnerships for select to authenticated
  using (school_id in (select app.readable_school_ids()) or partner_id in (select app.owned_partner_ids()));
-- Inviting an EXISTING partner creates a pending partnership the partner must accept (V04).
create policy partnerships_insert on app.partnerships for insert to authenticated
  with check (school_id in (select app.administered_school_ids()) and status = 'pending' and invited_by = (select auth.uid()));
create policy partnerships_update on app.partnerships for update to authenticated
  using (school_id in (select app.administered_school_ids()) or partner_id in (select app.owned_partner_ids()))
  with check (school_id in (select app.administered_school_ids()) or partner_id in (select app.owned_partner_ids()));

select app_private.reset_policies('benefits');
grant select on app.benefits to authenticated;
grant insert (partnership_id, school_id, partner_id, title, description, terms, offer_type, discount_type, discount_value, audience, limit_rule, limit_qty, limit_scope, cooldown_hours, valid_weekdays, valid_from_time, valid_to_time, starts_at, ends_at, max_redemptions, status),
      update (title, description, terms, offer_type, discount_type, discount_value, audience, limit_rule, limit_qty, limit_scope, cooldown_hours, valid_weekdays, valid_from_time, valid_to_time, starts_at, ends_at, max_redemptions, status, approval_status)
   on app.benefits to authenticated;
create policy benefits_read on app.benefits for select to authenticated
  using (partner_id in (select app.owned_partner_ids())
         or school_id in (select app.readable_school_ids())
         or (school_id in (select app.member_school_ids()) and status = 'active' and approval_status = 'approved'
             and exists (select 1 from app.partnerships ps join app.partners p on p.id = ps.partner_id
                          where ps.id = partnership_id and ps.status = 'active' and p.status = 'active')));
create policy benefits_insert on app.benefits for insert to authenticated
  with check (partner_id in (select app.owned_partner_ids())
              and exists (select 1 from app.partnerships ps where ps.id = partnership_id and ps.status = 'active'));
-- Owners edit their offers; school staff moderate (approval) — the rules trigger stops owners
-- from touching approval_status and redemptions_count.
create policy benefits_update on app.benefits for update to authenticated
  using (partner_id in (select app.owned_partner_ids()) or school_id in (select app.managed_school_ids()))
  with check (partner_id in (select app.owned_partner_ids()) or school_id in (select app.managed_school_ids()));

-- ---------------------------------------------------------------------------------------------
-- Redemption facts: read-only for sessions; written only by the counter functions.
-- ---------------------------------------------------------------------------------------------
select app_private.reset_policies('redemptions');
grant select on app.redemptions to authenticated;
create policy redemptions_read on app.redemptions for select to authenticated
  using (partner_id in (select app.owned_partner_ids())
         or school_id in (select app.readable_school_ids())
         or member_id in (select app.my_household_member_ids()));

-- ---------------------------------------------------------------------------------------------
-- Ops
-- ---------------------------------------------------------------------------------------------
select app_private.reset_policies('notifications');
grant select on app.notifications to authenticated;
create policy notifications_read on app.notifications for select to authenticated using (account_id = (select auth.uid()));

select app_private.reset_policies('audit_logs');
grant select on app.audit_logs to authenticated;
create policy audit_logs_read on app.audit_logs for select to authenticated
  using ((select app.is_super_admin()) or school_id in (select app.administered_school_ids()));

select app_private.reset_policies('security_events');
grant select, update (resolved_at, resolved_by) on app.security_events to authenticated;
create policy security_events_read on app.security_events for select to authenticated using ((select app.is_super_admin()));
create policy security_events_resolve on app.security_events for update to authenticated
  using ((select app.is_super_admin())) with check ((select app.is_super_admin()) and (resolved_by is null or resolved_by = (select auth.uid())));

select app_private.reset_policies(t) from unnest(array['subscriptions', 'payments']) t;
grant select on app.subscriptions, app.payments to authenticated;
create policy subscriptions_read on app.subscriptions for select to authenticated using ((select app.is_super_admin()));
create policy payments_read on app.payments for select to authenticated using ((select app.is_super_admin()));

-- No session access at all: activation_codes, courtesy_grants, redemption_attempts, outbox,
-- rate_limit_hits, webhook_events (RLS on, no grants, no policies).

-- Sequences used by identity columns are not needed by sessions.
revoke all on all sequences in schema app from public, anon, authenticated;
