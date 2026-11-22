-- =============================================================================================
-- D120 · Two-step verification of the super admin: recovery codes.
--
-- The TOTP factor itself lives in Supabase Auth (auth.mfa_factors). This table keeps the ten
-- single-use recovery codes of an account as keyed digests only (HMAC-SHA256, domain "mfa_recovery"),
-- so a database leak never reveals a usable code. Sessions have NO access at all (RLS on, no policy,
-- no grant): only the privileged connection reads or writes it, inside the use case's transaction.
-- =============================================================================================

create table if not exists app.mfa_recovery_codes (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references app.accounts (id) on delete cascade,
  code_digest text not null check (code_digest ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now(),
  used_at     timestamptz,
  unique (account_id, code_digest)
);
create index if not exists mfa_recovery_codes_account_idx on app.mfa_recovery_codes (account_id);

alter table app.mfa_recovery_codes enable row level security;
revoke all on app.mfa_recovery_codes from public, anon, authenticated;
