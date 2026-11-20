-- =============================================================================================
-- UniPass v3 · 0005 · Partners (outside the tenant), partnerships (N:M), offers
-- =============================================================================================

create table if not exists app.partner_categories (
  id         text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name       text not null check (length(name) between 2 and 60),
  icon       text not null check (icon ~ '^[a-z0-9-]{2,40}$'),
  sort_order smallint not null default 0
);

create table if not exists app.partners (
  id          uuid primary key default gen_random_uuid(),
  trade_name  text not null check (length(trade_name) between 2 and 80),
  legal_name  text check (length(legal_name) between 2 and 160),
  cnpj        text unique check (cnpj ~ '^\d{14}$'),
  category_id text not null references app.partner_categories (id) on delete restrict,
  description text check (length(description) <= 600),
  logo_path   text check (logo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'),
  cover_path  text check (cover_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'),
  phone       text check (phone ~ '^\+[1-9]\d{7,14}$'),
  whatsapp    text check (whatsapp ~ '^\+[1-9]\d{7,14}$'),
  instagram   text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  website     text check (website ~ '^https://[^\s]{3,200}$'),  -- V24: no javascript:/data: links
  avg_ticket  numeric(10,2) check (avg_ticket > 0 and avg_ticket <= 100000),
  status      app.partner_status not null default 'pending',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint partners_media_owner check (
    (logo_path is null or split_part(logo_path, '/', 1) = id::text) and
    (cover_path is null or split_part(cover_path, '/', 1) = id::text)
  )
);
create index if not exists partners_category_idx on app.partners (category_id);
create index if not exists partners_status_idx on app.partners (status);

alter table app.role_assignments drop constraint if exists role_assignments_partner_fk;
alter table app.role_assignments add constraint role_assignments_partner_fk foreign key (partner_id) references app.partners (id) on delete restrict;

create table if not exists app.partner_locations (
  id            uuid primary key default gen_random_uuid(),
  partner_id    uuid not null references app.partners (id) on delete cascade,
  label         text not null check (length(label) between 2 and 60),
  address       text not null check (length(address) between 5 and 200),
  city          text not null check (length(city) between 2 and 80),
  state         char(2) not null check (state ~ '^[A-Z]{2}$'),
  postal_code   text check (postal_code ~ '^\d{8}$'),
  lat           numeric(9,6) check (lat between -90 and 90),
  lng           numeric(9,6) check (lng between -180 and 180),
  -- {"mon":[["09:00","18:00"]], ...} — validated by the app (zod), shape-checked here.
  opening_hours jsonb not null default '{}'::jsonb check (jsonb_typeof(opening_hours) = 'object'),
  is_primary    boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint partner_locations_id_partner_key unique (id, partner_id)
);
create unique index if not exists partner_locations_primary_key on app.partner_locations (partner_id) where is_primary;
create index if not exists partner_locations_partner_idx on app.partner_locations (partner_id);

-- Attendants: no login, identified by a 4-digit PIN at the counter (D14). The PIN is stored as
-- HMAC(key, partner_id‖pin) computed by the app; unique among ACTIVE staff of a store (V11).
create table if not exists app.partner_staff (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references app.partners (id) on delete restrict,
  location_id     uuid,
  display_name    extensions.citext not null check (length(display_name) between 2 and 60),
  pin_digest      text not null check (pin_digest ~ '^[0-9a-f]{64}$'),
  status          app.staff_status not null default 'active',
  failed_attempts smallint not null default 0 check (failed_attempts >= 0),
  locked_until    timestamptz,
  last_used_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (location_id, partner_id) references app.partner_locations (id, partner_id) on delete set null (location_id),
  constraint partner_staff_name_key unique (partner_id, display_name),
  constraint partner_staff_id_partner_key unique (id, partner_id)
);
create unique index if not exists partner_staff_active_pin_key on app.partner_staff (partner_id, pin_digest) where status = 'active';
create index if not exists partner_staff_location_idx on app.partner_staff (location_id) where location_id is not null;

create table if not exists app.partnerships (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references app.schools (id) on delete restrict,
  partner_id  uuid not null references app.partners (id) on delete restrict,
  status      app.partnership_status not null default 'pending',
  invited_by  uuid references app.accounts (id) on delete set null,
  accepted_by uuid references app.accounts (id) on delete set null,
  started_at  timestamptz,
  ended_at    timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint partnerships_school_partner_key unique (school_id, partner_id),
  constraint partnerships_composite_key unique (id, school_id, partner_id)
);
create index if not exists partnerships_partner_status_idx on app.partnerships (partner_id, status);
create index if not exists partnerships_school_status_idx on app.partnerships (school_id, status);
create index if not exists partnerships_invited_by_idx on app.partnerships (invited_by) where invited_by is not null;
create index if not exists partnerships_accepted_by_idx on app.partnerships (accepted_by) where accepted_by is not null;

create table if not exists app.benefits (
  id               uuid primary key default gen_random_uuid(),
  partnership_id   uuid not null,
  school_id        uuid not null,
  partner_id       uuid not null,
  title            text not null check (length(title) between 3 and 80),
  description      text check (length(description) <= 600),
  terms            text check (length(terms) <= 1000),
  offer_type       app.offer_type not null default 'permanente',
  discount_type    app.discount_type not null,
  discount_value   numeric(10,2),
  audience         app.benefit_audience not null default 'todos',
  limit_rule       app.limit_rule not null default 'per_day',
  limit_qty        smallint not null default 1 check (limit_qty between 1 and 999),
  limit_scope      app.limit_scope not null default 'member',
  cooldown_hours   integer check (cooldown_hours between 1 and 8760),
  valid_weekdays   smallint[] not null default '{0,1,2,3,4,5,6}',
  valid_from_time  time,
  valid_to_time    time,
  starts_at        timestamptz,
  ends_at          timestamptz,
  max_redemptions  integer check (max_redemptions > 0),
  redemptions_count integer not null default 0 check (redemptions_count >= 0),
  approval_status  app.review_status not null default 'pending',
  status           app.benefit_status not null default 'active',
  created_by       uuid references app.accounts (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- The offer always belongs to the same school and partner as its partnership (tenant-safe FK).
  foreign key (partnership_id, school_id, partner_id) references app.partnerships (id, school_id, partner_id) on delete restrict,
  constraint benefits_composite_key unique (id, school_id, partner_id),
  constraint benefits_weekdays check (cardinality(valid_weekdays) between 1 and 7 and valid_weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  constraint benefits_time_window check (valid_from_time is null or valid_to_time is null or valid_from_time < valid_to_time),
  constraint benefits_date_window check (starts_at is null or ends_at is null or starts_at < ends_at),
  constraint benefits_cooldown check (limit_rule <> 'cooldown' or cooldown_hours is not null),
  constraint benefits_pool check (limit_rule <> 'total_pool' or max_redemptions is not null),
  constraint benefits_stock check (max_redemptions is null or redemptions_count <= max_redemptions),
  constraint benefits_discount check (
    case discount_type
      when 'percent' then discount_value between 1 and 100
      when 'fixed'   then discount_value > 0 and discount_value <= 100000
      else discount_value is null
    end
  ),
  constraint benefits_flash_window check (offer_type <> 'relampago' or (starts_at is not null and ends_at is not null))
);
create index if not exists benefits_partnership_idx on app.benefits (partnership_id);
create index if not exists benefits_catalog_idx on app.benefits (school_id, audience) where status = 'active' and approval_status = 'approved';
create index if not exists benefits_partner_idx on app.benefits (partner_id, status);
create index if not exists benefits_created_by_idx on app.benefits (created_by) where created_by is not null;

do $$
declare t text;
begin
  foreach t in array array['partners','partner_locations','partner_staff','partnerships','benefits'] loop
    execute format('drop trigger if exists %1$s_set_updated_at on app.%1$I', t);
    execute format('create trigger %1$s_set_updated_at before update on app.%1$I for each row execute function app_private.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------------------------

-- CNPJ can be set once. Status only changes through app.set_partner_status (super admin, audited).
create or replace function app_private.partners_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.cnpj is not null and new.cnpj is distinct from old.cnpj then
    raise exception 'cnpj is immutable once set' using errcode = 'P0001', hint = 'cnpj_immutable';
  end if;
  if new.status is distinct from old.status and current_setting('app.partner_status_change', true) is distinct from 'allowed' then
    raise exception 'partner status changes only through set_partner_status' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists partners_guard on app.partners;
create trigger partners_guard before update on app.partners for each row execute function app_private.partners_guard();

-- Exactly one primary location: the first becomes primary; promoting one demotes the others.
create or replace function app_private.partner_locations_primary()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from app.partner_locations where partner_id = new.partner_id and id <> new.id) then
    new.is_primary := true;
  end if;
  if new.is_primary then
    update app.partner_locations set is_primary = false where partner_id = new.partner_id and id <> new.id and is_primary;
  end if;
  return new;
end;
$$;
drop trigger if exists partner_locations_primary on app.partner_locations;
create trigger partner_locations_primary before insert or update of is_primary on app.partner_locations for each row execute function app_private.partner_locations_primary();

-- Partnership lifecycle (ported from v2 `partnerships_guard`, plus the acceptance path for an
-- existing partner — V04). A NULL auth.uid() is the privileged server (system transitions).
create or replace function app_private.partnerships_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_is_school boolean;
  v_is_partner boolean;
begin
  if new.school_id <> old.school_id or new.partner_id <> old.partner_id then
    raise exception 'partnership parties are immutable' using errcode = 'P0001';
  end if;
  if new.status is not distinct from old.status then
    return new;
  end if;
  if v_actor is not null then
    v_is_school := new.school_id in (select app.administered_school_ids());
    v_is_partner := new.partner_id in (select app.owned_partner_ids());
    if not (
      (old.status = 'pending' and new.status = 'active' and v_is_partner) or
      (old.status = 'active' and new.status = 'paused' and (v_is_partner or v_is_school)) or
      (old.status = 'paused' and new.status = 'active' and v_is_school) or
      (new.status = 'ended' and v_is_school) or
      (old.status = 'ended' and new.status = 'pending' and v_is_school)
    ) then
      raise exception 'transition % → % not allowed for this actor', old.status, new.status using errcode = '42501', hint = 'partnership_transition';
    end if;
    if old.status = 'pending' and new.status = 'active' then
      new.accepted_by := v_actor;
    end if;
  end if;
  if new.status = 'active' and new.started_at is null then
    new.started_at := now();
  end if;
  new.ended_at := case when new.status = 'ended' then now() else null end;
  return new;
end;
$$;
drop trigger if exists partnerships_guard on app.partnerships;
create trigger partnerships_guard before update on app.partnerships for each row execute function app_private.partnerships_guard();

-- Offer rules (ported from v2 `benefits_enforce_school_rules`): approval follows the school's mode
-- and the monthly cap on non-permanent offers is counted under a lock on the partnership row,
-- in the SCHOOL's time zone (V23 — v2 hard-coded America/Sao_Paulo).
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
drop trigger if exists benefits_enforce_rules on app.benefits;
create trigger benefits_enforce_rules before insert or update on app.benefits for each row execute function app_private.benefits_enforce_rules();

-- Partner status: super admin only, reason required to pause/block, audited (US1.2).
create or replace function app.set_partner_status(p_partner_id uuid, p_status app.partner_status, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before app.partner_status;
begin
  if not app.is_super_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status in ('paused', 'blocked') and (p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 280) then
    raise exception 'a reason (3–280 chars) is required' using errcode = 'P0001', hint = 'reason_required';
  end if;
  select status into strict v_before from app.partners where id = p_partner_id for update;
  perform set_config('app.partner_status_change', 'allowed', true);
  update app.partners set status = p_status where id = p_partner_id;
  perform set_config('app.partner_status_change', '', true);
  perform app.write_audit('partner.status', 'partner', p_partner_id, null, p_partner_id,
    jsonb_build_object('status', v_before), jsonb_build_object('status', p_status), p_reason);
end;
$$;
grant execute on function app.set_partner_status(uuid, app.partner_status, text) to authenticated;
