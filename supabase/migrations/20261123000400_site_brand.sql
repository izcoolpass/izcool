-- =============================================================================================
-- D130 + D131 · Marketing site content edited by the super admin, and one icon per address.
--
-- `app.site_settings` is ONE row (id = 1): a single document of text overrides (`content`), the
-- image references (`images`) and a `revision` for optimistic concurrency. One row because the
-- site is one document: it is read whole on every page, saved whole, and the revision check is a
-- single compare-and-set. Only text saves bump `revision`; image changes do not, so uploading a
-- picture never makes a text form that is open in another tab stale.
-- `app.brand_icons` has one row per slot (app, admin, test, marketing): the storage prefix of the
-- five PNG sizes produced by the server.
-- Both tables are server-only: RLS on, no policy, no grant (same as the legal drafts, D126). The
-- site reads them through a privileged reader and the admin writes through a use case that checks
-- super admin and re-checks it inside the transaction.
-- The private `site-assets` bucket holds the re-encoded files; only the server writes and reads it,
-- and `/api/site-assets` and `/api/brand-icon` serve them with long cache headers (public content).
-- =============================================================================================

create table if not exists app.site_settings (
  id         smallint primary key default 1 check (id = 1),
  content    jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 32768),
  images     jsonb not null default '{}'::jsonb check (jsonb_typeof(images) = 'object' and pg_column_size(images) <= 8192),
  revision   integer not null default 0 check (revision >= 0),
  updated_by uuid references app.accounts (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists site_settings_updated_by_idx on app.site_settings (updated_by) where updated_by is not null;

alter table app.site_settings enable row level security;
revoke all on app.site_settings from public, anon, authenticated;

insert into app.site_settings (id) values (1) on conflict (id) do nothing;

create table if not exists app.brand_icons (
  slot        text primary key check (slot in ('app', 'admin', 'test', 'marketing')),
  file_prefix text not null check (file_prefix ~ '^brand/(app|admin|test|marketing)/[0-9a-f-]{36}$'),
  updated_by  uuid references app.accounts (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index if not exists brand_icons_updated_by_idx on app.brand_icons (updated_by) where updated_by is not null;

alter table app.brand_icons enable row level security;
revoke all on app.brand_icons from public, anon, authenticated;

do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema unavailable: bucket site-assets not created';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('site-assets', 'site-assets', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
end;
$$;
