-- =============================================================================================
-- UniPass v3 · 0006 · Redemption log — the core asset (append-only, monthly partitions)
-- Fixes carried from the audits:
--   * RESTRICT toward tenants (a school/partner delete can no longer wipe history).
--   * Erasure nulls member_id and nothing requires it (V34 / DATA-ARCH §3.2 #1).
--   * One status column; cancellation fields tied to it by CHECK (§3.2 risk #3).
--   * Composite FKs make school/partner/benefit/staff/member mutually consistent (§1.9 #1).
--   * Location FK nulls only the location on delete (§3.2 #2).
-- =============================================================================================

create table if not exists app.redemptions (
  id                uuid not null default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  school_id         uuid not null references app.schools (id) on delete restrict,
  partner_id        uuid not null references app.partners (id) on delete restrict,
  location_id       uuid,
  benefit_id        uuid,
  member_id         uuid,
  -- Snapshots: history stays meaningful after erasure (D58).
  member_kind       app.member_kind,
  member_code       text,
  staff_id          uuid not null,
  method            app.redemption_method not null,
  status            app.redemption_status not null,
  deny_reason       app.deny_reason,
  purchase_amount   numeric(10,2) check (purchase_amount >= 0),
  discount_amount   numeric(10,2) not null default 0 check (discount_amount >= 0),
  saved_amount      numeric(10,2) not null default 0 check (saved_amount >= 0),
  value_mode        app.value_mode,
  photo_confirmed   boolean not null default false,
  courtesy          boolean not null default false,
  courtesy_reason   app.deny_reason,
  cancelled_by      uuid,
  cancelled_at      timestamptz,
  cancel_reason     text check (length(cancel_reason) between 3 and 280),
  -- Reserved for offline mode (D19); unused in the MVP.
  offline_validated boolean not null default false,
  synced_at         timestamptz,
  primary key (id, created_at),
  foreign key (location_id) references app.partner_locations (id) on delete set null,
  foreign key (benefit_id, school_id, partner_id) references app.benefits (id, school_id, partner_id) on delete restrict,
  foreign key (member_id, school_id) references app.members (id, school_id) on delete set null (member_id),
  foreign key (staff_id, partner_id) references app.partner_staff (id, partner_id) on delete restrict,
  foreign key (cancelled_by, partner_id) references app.partner_staff (id, partner_id) on delete restrict,
  constraint redemptions_deny_reason check ((status = 'denied') = (deny_reason is not null)),
  constraint redemptions_cancellation check (
    (status = 'cancelled') = (cancelled_at is not null) and
    (cancelled_at is null) = (cancelled_by is null) and
    (cancelled_at is null) = (cancel_reason is null)
  ),
  constraint redemptions_cancelled_after check (cancelled_at is null or cancelled_at >= created_at),
  constraint redemptions_used_has_benefit check (status not in ('approved', 'cancelled') or benefit_id is not null),
  constraint redemptions_courtesy check (
    (courtesy = (courtesy_reason is not null)) and
    (not courtesy or status in ('approved', 'cancelled')) and
    (courtesy_reason is null or courtesy_reason in ('aluno_suspenso', 'carteirinha_vencida'))
  ),
  constraint redemptions_photo_confirmed check (status not in ('approved', 'cancelled') or photo_confirmed)
) partition by range (created_at);

-- Indexes on the parent propagate to every partition.
create index if not exists redemptions_id_idx on app.redemptions (id);
create index if not exists redemptions_limit_engine_idx on app.redemptions (member_id, benefit_id, created_at desc) where status = 'approved';
create index if not exists redemptions_member_idx on app.redemptions (member_id, created_at desc);
create index if not exists redemptions_benefit_idx on app.redemptions (benefit_id);
create index if not exists redemptions_school_idx on app.redemptions (school_id, created_at desc);
create index if not exists redemptions_partner_idx on app.redemptions (partner_id, created_at desc);
create index if not exists redemptions_staff_idx on app.redemptions (staff_id, created_at desc);
create index if not exists redemptions_location_idx on app.redemptions (location_id) where location_id is not null;
create index if not exists redemptions_cancelled_by_idx on app.redemptions (cancelled_by) where cancelled_by is not null;

-- One courtesy per member, ever — released if that use is cancelled (US8.4). A separate table
-- because a unique index on a partitioned table must include the partition key.
create table if not exists app.courtesy_grants (
  member_id             uuid primary key references app.members (id) on delete cascade,
  redemption_id         uuid not null,
  redemption_created_at timestamptz not null,
  granted_at            timestamptz not null default now(),
  foreign key (redemption_id, redemption_created_at) references app.redemptions (id, created_at) on delete cascade
);

-- Every counter lookup, including misses (anti-enumeration). Purged after 90 days.
create table if not exists app.redemption_attempts (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  partner_id   uuid not null references app.partners (id) on delete cascade,
  staff_id     uuid not null,
  input_digest text not null check (input_digest ~ '^[0-9a-f]{64}$'),
  method       app.redemption_method not null,
  found        boolean not null,
  ip           inet,
  foreign key (staff_id, partner_id) references app.partner_staff (id, partner_id) on delete cascade
);
create index if not exists redemption_attempts_staff_idx on app.redemption_attempts (staff_id, created_at desc);
create index if not exists redemption_attempts_partner_idx on app.redemption_attempts (partner_id, created_at desc);
create index if not exists redemption_attempts_created_idx on app.redemption_attempts (created_at);

-- ---------------------------------------------------------------------------------------------
-- Monthly partition management (used for redemptions and audit_logs). Run daily; creating a
-- partition that already exists is a no-op. A DEFAULT partition catches anything outside the
-- prepared range so inserts never fail.
-- ---------------------------------------------------------------------------------------------
create or replace function app_private.ensure_monthly_partitions(p_table text, p_months_ahead int default 3)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', now() - interval '1 month')::date;
  v_last date := date_trunc('month', now() + make_interval(months => p_months_ahead))::date;
  v_name text;
begin
  if p_table not in ('redemptions', 'audit_logs') then
    raise exception 'unsupported partitioned table %', p_table;
  end if;
  execute format('create table if not exists app.%I partition of app.%I default', p_table || '_default', p_table);
  while v_month <= v_last loop
    v_name := format('%s_y%sm%s', p_table, to_char(v_month, 'YYYY'), to_char(v_month, 'MM'));
    if to_regclass('app.' || v_name) is null then
      execute format('create table app.%I partition of app.%I for values from (%L) to (%L)',
        v_name, p_table, v_month, (v_month + interval '1 month')::date);
    end if;
    v_month := (v_month + interval '1 month')::date;
  end loop;
end;
$$;

select app_private.ensure_monthly_partitions('redemptions', 12);
