-- =============================================================================================
-- izcool pass v3 · 0025 · Database defense in depth (security audit 2026-10-19, D99)
-- 1. Member-level data (cards, photos, details, change requests, dependents, validations) is read
--    by school staff and the member's household only. A network admin no longer reaches it through
--    RLS; the network panel gets COUNTS from two definer functions scoped to its own networks.
-- 2. Nobody decides a correction of their own card (as photos already, D89). Status changes of an
--    own card are refused by the app (a DB trigger would also block system cascades).
-- 3. A benefit's type is fixed after creation, so the monthly promotion cap (D70) cannot be dodged.
-- 4. role_assignments: a session insert must name itself as `granted_by`.
-- 5. Partitions of redemptions/audit_logs: RLS on and every grant revoked (they are only read
--    through the parent, whose policies apply), also for partitions created later.
-- 6. The function allowlist matches exact signatures again (a new overload is never granted).
-- =============================================================================================

-- 1a. Member-level reads: staff of the school (managed_school_ids, super admin included) or household.
drop policy if exists members_read on app.members;
create policy members_read on app.members for select to authenticated
  using (school_id in (select app.managed_school_ids()) or id in (select app.my_household_member_ids()));
drop policy if exists member_photos_read on app.member_photos;
create policy member_photos_read on app.member_photos for select to authenticated
  using (school_id in (select app.managed_school_ids()) or member_id in (select app.my_household_member_ids()));
drop policy if exists student_details_read on app.student_details;
create policy student_details_read on app.student_details for select to authenticated
  using (school_id in (select app.managed_school_ids()) or member_id in (select app.my_member_ids()));
drop policy if exists employee_details_read on app.employee_details;
create policy employee_details_read on app.employee_details for select to authenticated
  using (school_id in (select app.managed_school_ids()) or member_id in (select app.my_member_ids()));
drop policy if exists change_requests_read on app.change_requests;
create policy change_requests_read on app.change_requests for select to authenticated
  using (school_id in (select app.managed_school_ids()) or requester_account_id = (select auth.uid()));
drop policy if exists dependent_slots_read on app.dependent_slots;
create policy dependent_slots_read on app.dependent_slots for select to authenticated
  using (school_id in (select app.managed_school_ids()) or holder_member_id in (select app.my_member_ids()));
drop policy if exists dependent_links_read on app.dependent_links;
create policy dependent_links_read on app.dependent_links for select to authenticated
  using (school_id in (select app.managed_school_ids()) or member_id in (select app.my_household_member_ids()));
drop policy if exists redemptions_read on app.redemptions;
create policy redemptions_read on app.redemptions for select to authenticated
  using (partner_id in (select app.owned_partner_ids())
         or school_id in (select app.managed_school_ids())
         or member_id in (select app.my_household_member_ids()));

-- 1b. Network panel counts per unit (D94/D95): cards, activation, photo queue and validations since
--     `p_since`. Only schools of networks the caller administers; never a row about a person.
create or replace function app.network_unit_counts(p_since timestamptz, p_stale_before timestamptz)
returns table (school_id uuid, members bigint, activated bigint, students bigint, employees bigint,
               photos_pending bigint, stale_photos bigint, redemptions bigint, savings numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select id from app.schools where network_id in (select app.administered_network_ids())
  ),
  mem as (
    select m.school_id, count(*) filter (where m.status = 'active') as members,
           count(*) filter (where m.status = 'active' and m.account_id is not null) as activated,
           count(*) filter (where m.status = 'active' and m.kind = 'student') as students,
           count(*) filter (where m.status = 'active' and m.kind = 'employee') as employees
      from app.members m where m.school_id in (select id from s) group by m.school_id
  ),
  ph as (
    select p.school_id, count(*) as photos_pending, count(*) filter (where p.submitted_at < p_stale_before) as stale_photos
      from app.member_photos p
     where p.school_id in (select id from s) and p.status = 'pending' and p.is_current
     group by p.school_id
  ),
  red as (
    select r.school_id, count(*) as redemptions, sum(r.saved_amount) as savings
      from app.redemptions r
     where r.school_id in (select id from s) and r.status = 'approved' and r.created_at >= p_since
     group by r.school_id
  )
  select s.id, coalesce(mem.members, 0), coalesce(mem.activated, 0), coalesce(mem.students, 0), coalesce(mem.employees, 0),
         coalesce(ph.photos_pending, 0), coalesce(ph.stale_photos, 0), coalesce(red.redemptions, 0), coalesce(red.savings, 0)
    from s
    left join mem on mem.school_id = s.id
    left join ph on ph.school_id = s.id
    left join red on red.school_id = s.id;
$$;

-- 1c. Validations since `p_since` per unit, store and benefit (D96), for the same networks.
create or replace function app.network_partner_usage(p_since timestamptz)
returns table (school_id uuid, partner_id uuid, benefit_id uuid, redemptions bigint, savings numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select r.school_id, r.partner_id, r.benefit_id, count(*), sum(r.saved_amount)
    from app.redemptions r
   where r.school_id in (select id from app.schools where network_id in (select app.administered_network_ids()))
     and r.status = 'approved' and r.created_at >= p_since
   group by r.school_id, r.partner_id, r.benefit_id;
$$;

-- 2. Change requests: the decision trigger also refuses the reviewer's own household.
create or replace function app_private.change_requests_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'pending' then
    raise exception 'change request already decided' using errcode = 'P0001', hint = 'already_decided';
  end if;
  if new.status is distinct from old.status then
    if (select auth.uid()) is not null and new.member_id in (select app.my_household_member_ids()) then
      raise exception 'nobody decides a correction of their own card' using errcode = '42501', hint = 'own_card';
    end if;
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

-- 3. Benefits rules (as 0012) + the offer type is fixed after creation for the partner.
create or replace function app_private.benefits_enforce_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_mode app.promo_approval_mode;
  v_cap smallint;
  v_tz text;
  v_count int;
  v_by_partner boolean;
begin
  v_by_partner := v_actor is not null and new.partner_id in (select app.owned_partner_ids());
  select st.promo_approval_mode, st.monthly_promo_cap, s.time_zone into v_mode, v_cap, v_tz
    from app.schools s join app.school_settings st on st.school_id = s.id where s.id = new.school_id;

  if v_by_partner then
    if tg_op = 'INSERT' then
      new.approval_status := case when v_mode = 'manual' then 'pending'::app.review_status else 'approved'::app.review_status end;
      new.created_by := v_actor;
      new.redemptions_count := 0;
    else
      if new.approval_status is distinct from old.approval_status then
        raise exception 'partners cannot change approval' using errcode = '42501';
      end if;
      if new.redemptions_count is distinct from old.redemptions_count then
        raise exception 'redemptions_count is maintained by the counter' using errcode = '42501';
      end if;
      -- D70/D99: the monthly promotion cap is counted when a benefit is created, so its type is fixed;
      -- turning a permanent benefit into a promotion would dodge the cap. Create a new one instead.
      if new.offer_type is distinct from old.offer_type then
        raise exception 'offer type cannot change after creation' using errcode = 'P0001', hint = 'offer_type_fixed';
      end if;
      if v_mode = 'manual' and old.approval_status = 'approved' and (
        new.title, new.description, new.terms, new.offer_type, new.discount_type, new.discount_value, new.audience,
        new.limit_rule, new.limit_qty, new.limit_scope, new.valid_weekdays, new.valid_from_time, new.valid_to_time, new.starts_at, new.ends_at
      ) is distinct from (
        old.title, old.description, old.terms, old.offer_type, old.discount_type, old.discount_value, old.audience,
        old.limit_rule, old.limit_qty, old.limit_scope, old.valid_weekdays, old.valid_from_time, old.valid_to_time, old.starts_at, old.ends_at
      ) then
        new.approval_status := 'pending';
      end if;
    end if;
  elsif v_actor is not null and tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'approval_status' - 'updated_at') is distinct from (to_jsonb(old) - 'approval_status' - 'updated_at') then
      raise exception 'moderators may only change approval_status' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' and new.offer_type <> 'permanente' and v_cap is not null then
    perform 1 from app.partnerships where id = new.partnership_id for update;
    select count(*) into v_count from app.benefits b
     where b.partnership_id = new.partnership_id and b.offer_type <> 'permanente'
       and date_trunc('month', b.created_at at time zone v_tz) = date_trunc('month', now() at time zone v_tz);
    if v_count >= v_cap then
      raise exception 'monthly promotion cap reached (%)', v_cap using errcode = 'P0001', hint = 'monthly_promo_cap';
    end if;
  end if;
  return new;
end;
$$;

-- 4. role_assignments: who granted is the session itself (privileged writes bypass RLS).
drop policy if exists role_assignments_insert on app.role_assignments;
create policy role_assignments_insert on app.role_assignments for insert to authenticated
  with check (granted_by = (select auth.uid())
              and ((select app.is_super_admin())
                   or (role = 'school_staff' and school_id in (select app.administered_school_ids()))));

-- 5. Partitions: locked down now and whenever a new one is created.
create or replace function app_private.lock_down_partitions(p_table text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_part record;
begin
  if p_table not in ('redemptions', 'audit_logs') then
    raise exception 'unsupported partitioned table %', p_table;
  end if;
  for v_part in
    select c.relname from pg_inherits i join pg_class c on c.oid = i.inhrelid
     where i.inhparent = ('app.' || p_table)::regclass
  loop
    execute format('alter table app.%I enable row level security', v_part.relname);
    execute format('revoke all on app.%I from public, anon, authenticated', v_part.relname);
  end loop;
end;
$$;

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
  perform app_private.lock_down_partitions(p_table);
end;
$$;

select app_private.lock_down_partitions('redemptions');
select app_private.lock_down_partitions('audit_logs');

-- 6. Allowlist by exact signature (as 0010), with every function sessions call today.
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
    -- Session use cases
    'app.is_valid_cpf(text)', 'app.write_audit(text,text,uuid,uuid,uuid,jsonb,jsonb,text)',
    'app.mark_notifications_read(uuid[])', 'app.set_partner_status(uuid,app.partner_status,text)',
    'app.my_session_context(uuid)', 'app.issue_activation_codes(uuid,app.member_kind,text,boolean,text[])',
    'app.network_school_staff(uuid)',
    'app.network_unit_counts(timestamp with time zone,timestamp with time zone)',
    'app.network_partner_usage(timestamp with time zone)'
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
