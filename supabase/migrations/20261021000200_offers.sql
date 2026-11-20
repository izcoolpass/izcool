-- =============================================================================================
-- izcool pass v3 · 0029 · Offers: the four launch types, moderation with a reason (D103)
-- 1. `benefits.review_note / reviewed_by / reviewed_at`: why the school refused an offer and who decided.
-- 2. `benefits_enforce_rules` (as 0025) plus, for sessions:
--      * only permanente, relampago, aniversario and primeira_visita can be created for now;
--      * aniversario is once a year per person and primeira_visita once ever (limits forced);
--      * relampago lasts at most 14 days and cannot start its window already over;
--      * a moderator changes approval_status and review_note only, a refusal needs a reason (3-280),
--        and the DB stamps who decided and when;
--      * an offer the school refused goes back to review when the store edits it, in either mode,
--        so a refusal cannot be dodged by a tiny edit.
-- =============================================================================================

alter table app.benefits
  add column if not exists review_note text check (length(review_note) between 3 and 280),
  add column if not exists reviewed_by uuid references app.accounts (id) on delete set null,
  add column if not exists reviewed_at timestamptz;
create index if not exists benefits_reviewed_by_idx on app.benefits (reviewed_by) where reviewed_by is not null;

grant update (review_note) on app.benefits to authenticated;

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
  v_content_changed boolean;
begin
  v_by_partner := v_actor is not null and new.partner_id in (select app.owned_partner_ids());
  select st.promo_approval_mode, st.monthly_promo_cap, s.time_zone into v_mode, v_cap, v_tz
    from app.schools s join app.school_settings st on st.school_id = s.id where s.id = new.school_id;

  -- Offer types and their fixed rules apply to every session write (the privileged server is trusted).
  if v_actor is not null and (tg_op = 'INSERT' or new.offer_type is distinct from old.offer_type) then
    if new.offer_type not in ('permanente', 'relampago', 'aniversario', 'primeira_visita') then
      raise exception 'offer type not available yet' using errcode = 'P0001', hint = 'offer_type_unavailable';
    end if;
  end if;
  if v_actor is not null and v_by_partner then
    if new.offer_type = 'aniversario' and (new.limit_rule <> 'per_year' or new.limit_qty <> 1 or new.limit_scope <> 'member') then
      raise exception 'a birthday offer is once a year per person' using errcode = 'P0001', hint = 'offer_limit_fixed';
    end if;
    if new.offer_type = 'primeira_visita' and (new.limit_rule <> 'once_ever' or new.limit_qty <> 1 or new.limit_scope <> 'member') then
      raise exception 'a first-visit offer is once per person' using errcode = 'P0001', hint = 'offer_limit_fixed';
    end if;
    if new.offer_type = 'relampago' then
      if new.ends_at - new.starts_at > interval '14 days' then
        raise exception 'a flash offer lasts at most 14 days' using errcode = 'P0001', hint = 'flash_too_long';
      end if;
      if (tg_op = 'INSERT' or new.ends_at is distinct from old.ends_at) and new.ends_at <= now() then
        raise exception 'a flash offer cannot already be over' using errcode = 'P0001', hint = 'flash_in_past';
      end if;
    end if;
  end if;

  if v_by_partner then
    if tg_op = 'INSERT' then
      new.approval_status := case when v_mode = 'manual' then 'pending'::app.review_status else 'approved'::app.review_status end;
      new.created_by := v_actor;
      new.redemptions_count := 0;
      new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
    else
      if new.approval_status is distinct from old.approval_status
         or new.review_note is distinct from old.review_note
         or new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at then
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
      v_content_changed := (
        new.title, new.description, new.terms, new.offer_type, new.discount_type, new.discount_value, new.audience,
        new.limit_rule, new.limit_qty, new.limit_scope, new.cooldown_hours, new.valid_weekdays, new.valid_from_time, new.valid_to_time,
        new.starts_at, new.ends_at, new.max_redemptions
      ) is distinct from (
        old.title, old.description, old.terms, old.offer_type, old.discount_type, old.discount_value, old.audience,
        old.limit_rule, old.limit_qty, old.limit_scope, old.cooldown_hours, old.valid_weekdays, old.valid_from_time, old.valid_to_time,
        old.starts_at, old.ends_at, old.max_redemptions
      );
      -- Manual mode: an approved offer goes back to review when its terms change. Either mode: a
      -- refused offer must be reviewed again after an edit.
      if v_content_changed and ((v_mode = 'manual' and old.approval_status = 'approved') or old.approval_status = 'rejected') then
        new.approval_status := 'pending';
        new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
      end if;
    end if;
  elsif v_actor is not null and tg_op = 'UPDATE' then
    -- A moderator changes the decision and nothing else.
    if (to_jsonb(new) - 'approval_status' - 'review_note' - 'reviewed_by' - 'reviewed_at' - 'updated_at')
       is distinct from (to_jsonb(old) - 'approval_status' - 'review_note' - 'reviewed_by' - 'reviewed_at' - 'updated_at') then
      raise exception 'moderators may only change approval_status' using errcode = '42501';
    end if;
    if new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at then
      raise exception 'the reviewer is recorded by the database' using errcode = '42501';
    end if;
    if new.approval_status is distinct from old.approval_status then
      if new.approval_status = 'rejected' and (new.review_note is null or char_length(btrim(new.review_note)) < 3) then
        raise exception 'a refusal needs a reason' using errcode = 'P0001', hint = 'review_note_required';
      end if;
      if new.approval_status <> 'rejected' then
        new.review_note := null;
      end if;
      new.reviewed_by := v_actor;
      new.reviewed_at := now();
    elsif new.review_note is distinct from old.review_note then
      raise exception 'the note belongs to a decision' using errcode = 'P0001', hint = 'review_note_without_decision';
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

select app_private.lock_down_functions();
