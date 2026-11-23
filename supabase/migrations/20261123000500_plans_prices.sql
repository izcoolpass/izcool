-- =============================================================================================
-- D132 · Plans and prices configured by the super admin (configuration only, no billing).
--
-- * app.plans gets a short site description and a shape check on `features` ({ "bullets": [text, ...] }, up to 8).
-- * app.platform_prices: ONE row with the platform-level values (dependent pack price, free dependents,
--   pack size) and the global switch that lets the site show prices (default OFF, D124).
--   Server-only: no session policy, no grant. The admin writes through the privileged connection
--   with the super-admin check and the audit row inside one transaction.
-- Changing a plan never touches schools.member_limit (each school keeps its own copy).
-- =============================================================================================

alter table app.plans
  add column if not exists description text check (description is null or length(description) <= 160);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'plans_features_bullets_shape' and conrelid = 'app.plans'::regclass) then
    alter table app.plans add constraint plans_features_bullets_shape check (
      not (features ? 'bullets')
      or (jsonb_typeof(features -> 'bullets') = 'array' and jsonb_array_length(features -> 'bullets') <= 8)
    );
  end if;
end $$;

create table if not exists app.platform_prices (
  id                    boolean primary key default true check (id),
  show_public_prices    boolean not null default false,
  dependent_pack_price  numeric(10,2) check (dependent_pack_price is null or dependent_pack_price >= 0),
  free_dependents       smallint not null default 2 check (free_dependents between 0 and 4),
  pack_size             smallint not null default 2 check (pack_size between 1 and 4),
  updated_by            uuid references app.accounts (id) on delete set null,
  updated_at            timestamptz not null default now(),
  constraint platform_prices_max_dependents check (free_dependents + pack_size <= 4)
);
create index if not exists platform_prices_updated_by_idx on app.platform_prices (updated_by) where updated_by is not null;

insert into app.platform_prices (id) values (true) on conflict (id) do nothing;

alter table app.platform_prices enable row level security;
revoke all on app.platform_prices from public, anon, authenticated;

drop trigger if exists platform_prices_set_updated_at on app.platform_prices;
create trigger platform_prices_set_updated_at before update on app.platform_prices
  for each row execute function app_private.set_updated_at();

select app_private.lock_down_functions();
