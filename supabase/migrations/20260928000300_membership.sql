-- =============================================================================================
-- UniPass v3 · 0003 · Membership: card holders (class-table inheritance, D30)
-- CPF is never stored in clear (D72): `cpf_digest` = HMAC-SHA256 computed by the app (lookup key),
-- `cpf_ciphertext` = AES-256-GCM "kid:iv:ciphertext:tag" produced by the app (display/export).
-- =============================================================================================

create table if not exists app.members (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references app.schools (id) on delete restrict,
  kind           app.member_kind not null,
  member_code    text not null unique check (member_code ~ '^[A-Z0-9]{2,6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$'),
  -- One card per school per person (D49). Never writable by `authenticated` (V01): linking happens
  -- only in activation/invite use cases on the privileged connection.
  account_id     uuid references app.accounts (id) on delete set null,
  full_name      text not null check (length(full_name) between 3 and 120),
  cpf_digest     text not null check (cpf_digest ~ '^[0-9a-f]{64}$'),
  cpf_ciphertext text not null check (length(cpf_ciphertext) between 20 and 400),
  birth_date     date not null check (birth_date >= date '1900-01-01'),
  email          extensions.citext check (length(email) <= 254),
  phone          text check (phone ~ '^\+[1-9]\d{7,14}$'),
  status         app.member_status not null default 'active',
  valid_until    date,
  activated_at   timestamptz,
  -- End of the enrollment/employment link: drives the 12-month retention clock (D56).
  closed_at      timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint members_id_school_key unique (id, school_id),
  constraint members_id_school_kind_key unique (id, school_id, kind),
  constraint members_school_cpf_key unique (school_id, cpf_digest),
  -- Employees have no card expiry: the link ends with `dismissed` (D48).
  constraint members_employee_no_expiry check (kind <> 'employee' or valid_until is null),
  constraint members_dismissed_is_employee check (status <> 'dismissed' or kind = 'employee'),
  constraint members_graduated_not_employee check (status <> 'graduated' or kind <> 'employee')
);
create unique index if not exists members_school_account_key on app.members (school_id, account_id) where account_id is not null;
create unique index if not exists members_school_email_key on app.members (school_id, email) where email is not null;
-- The counter looks members up by CPF across partnered schools: this index is the hot path
-- (DATA-ARCH §3.1 #1 — v2 did a sequential scan here).
create index if not exists members_cpf_digest_idx on app.members (cpf_digest);
create index if not exists members_account_idx on app.members (account_id) where account_id is not null;
create index if not exists members_school_kind_name_idx on app.members (school_id, kind, full_name);
create index if not exists members_school_status_idx on app.members (school_id, status);
create index if not exists members_retention_idx on app.members (closed_at) where closed_at is not null;

create table if not exists app.member_photos (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null,
  school_id        uuid not null,
  storage_path     text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'),
  status           app.photo_status not null default 'pending',
  rejection_reason text check (rejection_reason in ('rosto_nao_visivel','foto_de_grupo','oculos_escuros','bone_ou_chapeu','baixa_qualidade','com_filtro','conteudo_improprio','nao_e_a_pessoa')),
  rejection_note   text check (length(rejection_note) <= 280),
  reviewed_by      uuid references app.accounts (id) on delete set null,
  reviewed_at      timestamptz,
  is_current       boolean not null default true,
  created_at       timestamptz not null default now(),
  foreign key (member_id, school_id) references app.members (id, school_id) on delete cascade,
  constraint member_photos_rejection_reason check ((status = 'rejected') = (rejection_reason is not null)),
  constraint member_photos_path_owner check (split_part(storage_path, '/', 1) = member_id::text)
);
create unique index if not exists member_photos_current_key on app.member_photos (member_id) where is_current;
create index if not exists member_photos_queue_idx on app.member_photos (school_id, created_at) where is_current and status = 'pending';
create index if not exists member_photos_reviewed_by_idx on app.member_photos (reviewed_by) where reviewed_by is not null;

create table if not exists app.student_details (
  member_id       uuid primary key,
  school_id       uuid not null,
  kind            app.member_kind not null default 'student' check (kind = 'student'),
  enrollment_code text check (length(enrollment_code) <= 60),
  course          text check (length(course) <= 120),
  class_group     text check (length(class_group) <= 60),
  source          app.record_source not null default 'manual',
  external_id     text check (length(external_id) <= 80),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (member_id, school_id, kind) references app.members (id, school_id, kind) on delete cascade
);
create unique index if not exists student_details_external_key on app.student_details (school_id, external_id) where external_id is not null;

create table if not exists app.employee_details (
  member_id   uuid primary key,
  school_id   uuid not null,
  kind        app.member_kind not null default 'employee' check (kind = 'employee'),
  job_title   text check (length(job_title) <= 80),
  department  text check (length(department) <= 80),
  source      app.record_source not null default 'manual',
  external_id text check (length(external_id) <= 80),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (member_id, school_id, kind) references app.members (id, school_id, kind) on delete cascade
);
create unique index if not exists employee_details_external_key on app.employee_details (school_id, external_id) where external_id is not null;

create table if not exists app.activation_codes (
  member_id   uuid primary key,
  school_id   uuid not null,
  code_digest text not null unique check (code_digest ~ '^[0-9a-f]{64}$'),
  created_by  uuid references app.accounts (id) on delete set null,
  expires_at  timestamptz not null default now() + interval '30 days',
  used_at     timestamptz,
  created_at  timestamptz not null default now(),
  foreign key (member_id, school_id) references app.members (id, school_id) on delete cascade
);
create index if not exists activation_codes_created_by_idx on app.activation_codes (created_by) where created_by is not null;

create table if not exists app.change_requests (
  id                         uuid primary key default gen_random_uuid(),
  school_id                  uuid not null,
  member_id                  uuid not null,
  requester_account_id       uuid not null references app.accounts (id) on delete cascade,
  field                      app.change_field not null,
  -- The requested value is PII (a name or a CPF): encrypted by the app like the member CPF.
  requested_value_ciphertext text not null check (length(requested_value_ciphertext) between 20 and 600),
  status                     app.review_status not null default 'pending',
  reason                     text check (length(reason) <= 280),
  reviewed_by                uuid references app.accounts (id) on delete set null,
  reviewed_at                timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  foreign key (member_id, school_id) references app.members (id, school_id) on delete cascade,
  constraint change_requests_rejection_reason check (status <> 'rejected' or reason is not null)
);
create index if not exists change_requests_member_idx on app.change_requests (member_id);
create index if not exists change_requests_requester_pending_idx on app.change_requests (requester_account_id) where status = 'pending';
create index if not exists change_requests_school_pending_idx on app.change_requests (school_id, created_at) where status = 'pending';
create index if not exists change_requests_reviewed_by_idx on app.change_requests (reviewed_by) where reviewed_by is not null;

create table if not exists app.import_jobs (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references app.schools (id) on delete restrict,
  kind        app.import_kind not null,
  mode        app.import_mode not null,
  status      app.import_status not null,
  filename    text check (length(filename) <= 200),
  total       integer not null default 0 check (total >= 0),
  created     integer not null default 0 check (created >= 0),
  updated     integer not null default 0 check (updated >= 0),
  reactivated integer not null default 0 check (reactivated >= 0),
  unchanged   integer not null default 0 check (unchanged >= 0),
  closed      integer not null default 0 check (closed >= 0),
  suspended   integer not null default 0 check (suspended >= 0),
  failed      integer not null default 0 check (failed >= 0),
  created_by  uuid references app.accounts (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint import_jobs_employee_no_full_sync check (kind <> 'employee' or mode = 'upsert')
);
create index if not exists import_jobs_school_idx on app.import_jobs (school_id, created_at desc);
create index if not exists import_jobs_created_by_idx on app.import_jobs (created_by) where created_by is not null;

-- Errors carry the line and a message, never raw row values (no PII in logs, V13).
create table if not exists app.import_job_errors (
  id      bigint generated always as identity primary key,
  job_id  uuid not null references app.import_jobs (id) on delete cascade,
  line    integer not null check (line > 0),
  field   text check (length(field) <= 60),
  message text not null check (length(message) <= 300)
);
create index if not exists import_job_errors_job_idx on app.import_job_errors (job_id);

-- Retention tombstone: "existed and was erased on <date>", without keeping the CPF (D59).
create table if not exists app.member_erasures (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references app.schools (id) on delete restrict,
  cpf_digest  text not null check (cpf_digest ~ '^[0-9a-f]{64}$'),
  member_code text not null,
  kind        app.member_kind not null,
  reason      app.erasure_reason not null,
  erased_by   uuid references app.accounts (id) on delete set null,
  erased_at   timestamptz not null default now(),
  constraint member_erasures_school_cpf_key unique (school_id, cpf_digest)
);
create index if not exists member_erasures_erased_by_idx on app.member_erasures (erased_by) where erased_by is not null;

do $$
declare t text;
begin
  foreach t in array array['members','student_details','employee_details','change_requests'] loop
    execute format('drop trigger if exists %1$s_set_updated_at on app.%1$I', t);
    execute format('create trigger %1$s_set_updated_at before update on app.%1$I for each row execute function app_private.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Member triggers
-- ---------------------------------------------------------------------------------------------

-- Code = school prefix + 5 chars from the unambiguous alphabet (CSPRNG), retried on collision.
create or replace function app_private.members_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_candidate text;
begin
  select member_code_prefix into strict v_prefix from app.schools where id = new.school_id;
  for attempt in 1..25 loop
    v_candidate := v_prefix || '-' || app_private.random_code(5);
    if not exists (select 1 from app.members where member_code = v_candidate) then
      new.member_code := v_candidate;
      return new;
    end if;
  end loop;
  raise exception 'could not allocate a unique member code for school %', new.school_id using errcode = 'P0001';
end;
$$;
drop trigger if exists members_assign_code on app.members;
create trigger members_assign_code before insert on app.members for each row execute function app_private.members_before_insert();

-- Plan cap: active students + employees ≤ member_limit. The school row is locked so two concurrent
-- inserts cannot both pass the check (DATA-ARCH §3.2 #10). Dependents do not count.
create or replace function app_private.members_enforce_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int;
  v_count int;
begin
  if new.kind = 'dependent' or new.status <> 'active' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'active' then
    return new;
  end if;
  select member_limit into strict v_limit from app.schools where id = new.school_id for update;
  select count(*) into v_count from app.members
   where school_id = new.school_id and kind in ('student', 'employee') and status = 'active' and id <> new.id;
  if v_count >= v_limit then
    raise exception 'member limit reached (%/%)', v_count, v_limit using errcode = 'P0001', hint = 'member_limit_reached';
  end if;
  return new;
end;
$$;
drop trigger if exists members_enforce_cap on app.members;
create trigger members_enforce_cap before insert or update of status on app.members for each row execute function app_private.members_enforce_cap();

-- `closed_at` follows the status: set when the link ends, cleared on reactivation.
create or replace function app_private.members_track_closed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('cancelled', 'graduated', 'dismissed') then
    new.closed_at := coalesce(new.closed_at, now());
  else
    new.closed_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists members_track_closed on app.members;
create trigger members_track_closed before insert or update of status on app.members for each row execute function app_private.members_track_closed();

-- Only one current photo per member: a new upload retires the previous one (history is kept).
create or replace function app_private.member_photos_retire_previous()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update app.member_photos set is_current = false where member_id = new.member_id and is_current and id <> new.id;
  return new;
end;
$$;
drop trigger if exists member_photos_retire_previous on app.member_photos;
create trigger member_photos_retire_previous before insert on app.member_photos for each row execute function app_private.member_photos_retire_previous();

-- Moderation is one-way (pending → approved | rejected) and stamps the reviewer from the session.
create or replace function app_private.member_photos_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if old.status <> 'pending' then
      raise exception 'photo already reviewed' using errcode = 'P0001', hint = 'photo_already_reviewed';
    end if;
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists member_photos_review on app.member_photos;
create trigger member_photos_review before update on app.member_photos for each row execute function app_private.member_photos_review();

-- At most 5 pending change requests per member (v2 rule).
create or replace function app_private.change_requests_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from app.change_requests where member_id = new.member_id and status = 'pending') >= 5 then
    raise exception 'too many pending change requests' using errcode = 'P0001', hint = 'change_request_cap';
  end if;
  return new;
end;
$$;
drop trigger if exists change_requests_cap on app.change_requests;
create trigger change_requests_cap before insert on app.change_requests for each row execute function app_private.change_requests_cap();

-- Helper for RLS: the caller's own member cards (active account only).
create or replace function app.my_member_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select m.id from app.members m
    join app.accounts a on a.id = m.account_id and a.status = 'active'
   where m.account_id = (select auth.uid());
$$;

-- Schools where the caller holds a card (for the member catalog and school branding).
create or replace function app.member_school_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select distinct m.school_id from app.members m
    join app.accounts a on a.id = m.account_id and a.status = 'active'
   where m.account_id = (select auth.uid());
$$;

grant execute on function app.my_member_ids(), app.member_school_ids() to authenticated;
