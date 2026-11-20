-- =============================================================================================
-- UniPass v3 · 0012 · Hardening (Phase 2 security-review follow-ups)
-- 1. Offer moderation: only school ADMINS (not staff) of the offer's school may update a benefit,
--    and a non-owner session may change `approval_status` only — never the offer's content.
-- 2. write_audit: a session may only tag an entry with a school/partner inside its own reach.
-- 3. Household reach: a holder sees dependents only while the link is pending or approved.
-- =============================================================================================

-- 1a. Policy: owners edit, school admins moderate.
drop policy if exists benefits_update on app.benefits;
create policy benefits_update on app.benefits for update to authenticated
  using (partner_id in (select app.owned_partner_ids()) or school_id in (select app.administered_school_ids()))
  with check (partner_id in (select app.owned_partner_ids()) or school_id in (select app.administered_school_ids()));

-- 1b. Rules trigger: same as 0005, plus the moderator branch (content is frozen for moderators).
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

-- 2. write_audit with a scope guard. System work (no auth.uid(), privileged connection) is trusted;
--    a session may only reference schools it can read or holds a card at, and partners it can see.
create or replace function app.write_audit(
  p_action text, p_entity text, p_entity_id uuid, p_school_id uuid, p_partner_id uuid,
  p_before jsonb, p_after jsonb, p_justification text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_prev text;
  v_seq bigint;
  v_now timestamptz := clock_timestamp();
  v_actor uuid := (select auth.uid());
  v_ip inet := nullif(current_setting('app.request_ip', true), '')::inet;
  v_hash text;
begin
  if v_actor is not null then
    if not app.current_account_is_active() then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if p_school_id is not null and p_school_id not in (
         select app.readable_school_ids() union select app.member_school_ids()) then
      raise exception 'audit school outside caller scope' using errcode = '42501';
    end if;
    if p_partner_id is not null and p_partner_id not in (select app.visible_partner_ids()) then
      raise exception 'audit partner outside caller scope' using errcode = '42501';
    end if;
  end if;

  -- Serialize the chain: the lock is held until commit, so `seq` order = commit order.
  perform pg_advisory_xact_lock(hashtext('app.audit_logs.chain'));
  select row_hash into v_prev from app.audit_logs order by seq desc limit 1;
  v_prev := coalesce(v_prev, repeat('0', 64));
  v_seq := nextval('app.audit_logs_seq');
  v_hash := encode(extensions.digest(concat_ws('|',
    v_prev, v_seq, extract(epoch from v_now), v_actor, p_school_id, p_partner_id, p_action, p_entity, p_entity_id,
    p_before::text, p_after::text, p_justification), 'sha256'), 'hex');
  insert into app.audit_logs (created_at, seq, actor_account_id, school_id, partner_id, action, entity, entity_id, before, after, justification, ip, prev_hash, row_hash)
  values (v_now, v_seq, v_actor, p_school_id, p_partner_id, p_action, p_entity, p_entity_id, p_before, p_after, p_justification, v_ip, v_prev, v_hash);
end;
$$;

-- 3. Household: rejected or removed dependents drop out of the holder's reach.
create or replace function app.my_household_member_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select app.my_member_ids()
  union
  select l.member_id from app.dependent_links l
   where l.status in ('pending', 'approved') and l.holder_member_id in (select app.my_member_ids());
$$;

-- `create or replace` keeps grants, but re-run the allowlist so the invariant is explicit.
select app_private.lock_down_functions();
