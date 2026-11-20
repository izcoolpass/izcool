-- =============================================================================================
-- izcool pass v3 · 0016 · An activation claim pins the code it was started with (US2.3, V08)
-- Completing an activation used to accept ANY live code of the member, so a claim started with a
-- slip that staff had since replaced still bound the card and consumed the NEW slip. The claim now
-- stores the digest of the code typed at `/ativar`, and binding matches it.
-- Open claims (24 h each) carry no digest: they are dropped, and those people start `/ativar` again.
-- =============================================================================================

delete from app_private.activation_claims;

alter table app_private.activation_claims
  add column if not exists code_digest text not null check (code_digest ~ '^[0-9a-f]{64}$');
