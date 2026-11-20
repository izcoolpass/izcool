-- =============================================================================================
-- UniPass v3 · 0002 · Tenancy + identity (accounts, role assignments, consents) + authz helpers
-- =============================================================================================

-- ---------------------------------------------------------------------------------------------
-- Tenancy
-- ---------------------------------------------------------------------------------------------
create table if not exists app.plans (
  id            text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name          text not null check (length(name) between 2 and 60),
  max_members   integer not null check (max_members > 0),
  monthly_price numeric(10,2) not null check (monthly_price >= 0),
  features      jsonb not null default '{}'::jsonb check (jsonb_typeof(features) = 'object'),
  is_public     boolean not null default true,
  sort_order    smallint not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists app.networks (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 2 and 120),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  status     app.network_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app.schools (
  id                 uuid primary key default gen_random_uuid(),
  network_id         uuid references app.networks (id) on delete restrict,
  plan_id            text not null references app.plans (id) on delete restrict,
  name               text not null check (length(name) between 3 and 120),
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  cnpj               text unique check (cnpj ~ '^\d{14}$'),
  city               text check (length(city) <= 80),
  state              char(2) check (state ~ '^[A-Z]{2}$'),
  member_code_prefix text not null unique check (member_code_prefix ~ '^[A-Z0-9]{2,6}$'),
  -- Per-school override, copied from the plan at creation (DATA-ARCH §3.3 "copied config").
  member_limit       integer not null check (member_limit > 0),
  time_zone          text not null default 'America/Sao_Paulo' check (time_zone ~ '^[A-Za-z_]+(/[A-Za-z_+-]+)*$'),
  status             app.school_status not null default 'trial',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists schools_network_idx on app.schools (network_id) where network_id is not null;
create index if not exists schools_plan_idx on app.schools (plan_id);
create index if not exists schools_status_idx on app.schools (status);

-- 1:1 operational + white-label settings the school admin may edit (the commercial fields on
-- `schools` are super-admin only).
create table if not exists app.school_settings (
  school_id               uuid primary key references app.schools (id) on delete cascade,
  logo_path               text check (logo_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'),
  brand_color             text not null default '#C8102E' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  free_dependents         smallint not null default 2 check (free_dependents between 0 and 4),
  paid_slots              smallint not null default 2 check (paid_slots between 0 and 4),
  dependent_billing_cycle app.billing_cycle not null default 'monthly',
  value_capture_mode      app.value_capture_mode not null default 'estimated',
  promo_approval_mode     app.promo_approval_mode not null default 'auto',
  monthly_promo_cap       smallint not null default 4 check (monthly_promo_cap >= 0),
  weekly_push_cap         smallint not null default 2 check (weekly_push_cap >= 0),
  whatsapp_number         text check (whatsapp_number ~ '^\+[1-9]\d{7,14}$'),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (free_dependents + paid_slots <= 4)
);

-- ---------------------------------------------------------------------------------------------
-- Identity: an account is a login; what it may do comes from role assignments (back-office)
-- and from the member cards linked to it (D64). One person can be staff at one school and a
-- student at another.
-- ---------------------------------------------------------------------------------------------
create table if not exists app.accounts (
  id                 uuid primary key references auth.users (id) on delete cascade,
  full_name          text not null check (length(full_name) between 2 and 120),
  email              extensions.citext not null unique check (length(email) <= 254),
  email_verified_at  timestamptz,
  phone              text check (phone ~ '^\+[1-9]\d{7,14}$'),
  status             app.account_status not null default 'invited',
  notification_prefs jsonb not null default '{"promotions": true, "school_notices": true, "photo_moderation": true}'::jsonb
                     check (jsonb_typeof(notification_prefs) = 'object'),
  mfa_required       boolean not null default false,
  last_seen_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists accounts_status_idx on app.accounts (status) where status <> 'active';

create table if not exists app.role_assignments (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references app.accounts (id) on delete cascade,
  role        app.app_role not null,
  network_id  uuid references app.networks (id) on delete restrict,
  school_id   uuid references app.schools (id) on delete restrict,
  partner_id  uuid,  -- FK added with app.partners (migration 0005)
  status      app.assignment_status not null default 'active',
  granted_by  uuid references app.accounts (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Exactly the scope the role needs; anything else is rejected (fail-closed, V01/S1 lesson).
  constraint role_assignments_scope_check check (
    case role
      when 'super_admin'   then network_id is null and school_id is null and partner_id is null
      when 'network_admin' then network_id is not null and school_id is null and partner_id is null
      when 'school_admin'  then school_id is not null and network_id is null and partner_id is null
      when 'school_staff'  then school_id is not null and network_id is null and partner_id is null
      when 'partner_owner' then partner_id is not null and network_id is null and school_id is null
      else false
    end
  )
);
create unique index if not exists role_assignments_unique_scope on app.role_assignments
  (account_id, role, coalesce(network_id, school_id, partner_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists role_assignments_account_idx on app.role_assignments (account_id) where status = 'active';
create index if not exists role_assignments_school_idx on app.role_assignments (school_id) where school_id is not null;
create index if not exists role_assignments_network_idx on app.role_assignments (network_id) where network_id is not null;
create index if not exists role_assignments_partner_idx on app.role_assignments (partner_id) where partner_id is not null;
create index if not exists role_assignments_granted_by_idx on app.role_assignments (granted_by) where granted_by is not null;

create table if not exists app.legal_documents (
  doc_type              app.consent_doc not null,
  version               text not null check (version ~ '^\d{4}-\d{2}-\d{2}(\.\d+)?$'),
  body_hash             text not null check (body_hash ~ '^[0-9a-f]{64}$'),
  published_at          timestamptz not null default now(),
  requires_reacceptance boolean not null default false,
  primary key (doc_type, version)
);

-- Proof of consent must outlive the account (LGPD): on erasure the account link is nulled but the
-- subject digest and document version stay (DATA-ARCH §3.2 #14).
create table if not exists app.consents (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid references app.accounts (id) on delete set null,
  subject_digest text not null check (length(subject_digest) = 64),
  school_id      uuid references app.schools (id) on delete set null,
  doc_type       app.consent_doc not null,
  version        text not null,
  accepted_at    timestamptz not null default now(),
  ip             inet,
  user_agent     text check (length(user_agent) <= 400),
  foreign key (doc_type, version) references app.legal_documents (doc_type, version) on delete restrict
);
create unique index if not exists consents_unique_acceptance on app.consents (account_id, doc_type, version) where account_id is not null;
create index if not exists consents_school_idx on app.consents (school_id) where school_id is not null;
create index if not exists consents_doc_idx on app.consents (doc_type, version);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['plans','networks','schools','school_settings','accounts','role_assignments'] loop
    execute format('drop trigger if exists %1$s_set_updated_at on app.%1$I', t);
    execute format('create trigger %1$s_set_updated_at before update on app.%1$I for each row execute function app_private.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Authorization helpers used by RLS. SECURITY DEFINER so policies can consult assignment tables
-- without granting SELECT on them; every helper first requires an ACTIVE account, so suspension
-- takes effect on the next statement (V09) — no waiting for a JWT to expire.
-- `(select auth.uid())` is evaluated once per statement (Supabase RLS performance guidance).
-- ---------------------------------------------------------------------------------------------
create or replace function app.current_account_is_active()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from app.accounts a where a.id = (select auth.uid()) and a.status = 'active');
$$;

create or replace function app.has_role(p_role app.app_role)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from app.role_assignments ra
      join app.accounts a on a.id = ra.account_id and a.status = 'active'
     where ra.account_id = (select auth.uid()) and ra.role = p_role and ra.status = 'active'
  );
$$;

create or replace function app.is_super_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select app.has_role('super_admin'); $$;

-- Schools where the caller is school_admin or school_staff (or every school for super admin).
create or replace function app.managed_school_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select s.id from app.schools s where app.is_super_admin()
  union
  select ra.school_id from app.role_assignments ra
    join app.accounts a on a.id = ra.account_id and a.status = 'active'
   where ra.account_id = (select auth.uid()) and ra.status = 'active'
     and ra.role in ('school_admin', 'school_staff');
$$;

-- Schools where the caller is school_admin (configuration, partners, access links).
create or replace function app.administered_school_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select s.id from app.schools s where app.is_super_admin()
  union
  select ra.school_id from app.role_assignments ra
    join app.accounts a on a.id = ra.account_id and a.status = 'active'
   where ra.account_id = (select auth.uid()) and ra.status = 'active' and ra.role = 'school_admin';
$$;

-- Read-only reach: managed schools plus every school of a network the caller administers.
create or replace function app.readable_school_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select app.managed_school_ids()
  union
  select s.id from app.schools s
    join app.role_assignments ra on ra.network_id = s.network_id and ra.role = 'network_admin' and ra.status = 'active'
    join app.accounts a on a.id = ra.account_id and a.status = 'active'
   where ra.account_id = (select auth.uid());
$$;

create or replace function app.administered_network_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select n.id from app.networks n where app.is_super_admin()
  union
  select ra.network_id from app.role_assignments ra
    join app.accounts a on a.id = ra.account_id and a.status = 'active'
   where ra.account_id = (select auth.uid()) and ra.status = 'active' and ra.role = 'network_admin';
$$;

create or replace function app.owned_partner_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select ra.partner_id from app.role_assignments ra
    join app.accounts a on a.id = ra.account_id and a.status = 'active'
   where ra.account_id = (select auth.uid()) and ra.status = 'active' and ra.role = 'partner_owner';
$$;

grant execute on function
  app.current_account_is_active(), app.has_role(app.app_role), app.is_super_admin(),
  app.managed_school_ids(), app.administered_school_ids(), app.readable_school_ids(),
  app.administered_network_ids(), app.owned_partner_ids()
to authenticated;
