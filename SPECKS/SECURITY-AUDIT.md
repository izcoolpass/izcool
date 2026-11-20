# izcool pass v2 — Application & Cloud Security Audit (9 Golden Rules)

> Snapshot date: 2026-09-26 · Builds on [ARCHITECTURE-AUDIT.md](ARCHITECTURE-AUDIT.md), [DATA-ARCHITECTURE.md](DATA-ARCHITECTURE.md) and [API-AND-SECURITY-AUDIT.md](API-AND-SECURITY-AUDIT.md).
> **Scope:** first-party source (`src/`), configuration (`next.config.ts`, `supabase/config.toml`, `.github/workflows/ci.yml`, `.claude/settings.local.json`, `package.json`), the 40 SQL migrations (RLS, RPCs, storage policies), `supabase/seed.sql` and the tests.
> **Excluded:** `node_modules/` (read only to confirm a library default), `.next/`, lockfiles, media.
> **Method:** static review. Nothing was run against a live database or the hosted Supabase/Vercel projects. **[STATIC]** marks findings that follow from the code but were not reproduced. **[INFERRED]** marks hosted-project settings that cannot be seen from the repo.
> **Severity:**
>
> - **CRITICAL:** remote takeover of privileged accounts or cross-tenant data.
> - **HIGH:** account takeover or broad data exposure under realistic conditions.
> - **MED:** exploitable with preconditions, or a missing defense-in-depth layer.
> - **LOW:** hardening or hygiene.

---

## 1. Security Baseline Scorecard

| # | Golden rule | Status | Score (0–5) | One-line verdict |
| --- | --- | --- | --- | --- |
| 1 | Zero trust & strict access control | 🟡 **Partial** | 2.5 | Strong layering (middleware, `requireProfile`, RLS, RPC guards, fail-closed route map), but **a CRITICAL escalation from school admin to super admin (V01)**, overly broad RLS write policies, and suspended users keep direct PostgREST access until their token expires. |
| 2 | Input sanitization & injection defense | 🟢 **Implemented** (minor gaps) | 4.0 | Zod on almost every action, DB CHECK constraints as a second layer, PostgREST filter-injection escaping, no raw SQL, no `dangerouslySetInnerHTML`, CSV formula neutralization. Gaps: unvalidated dates and unbounded reasons. |
| 3 | Cryptographic hygiene & secret isolation | 🟡 **Partial** | 3.5 | No committed keys, service key is `server-only`, HMAC with a Vault pepper, AES-256-GCM counter cookie, private photo bucket with signed URLs. Gaps: counter-cookie key falls back to the service key, a known seed password, and CPF stored in plaintext. |
| 4 | Authentication & session integrity | 🟡 **Partial** | 2.5 | Server-validated `getUser()`, invite-only accounts, generic errors, session revocation on password change. Gaps: **Supabase auth cookies are not `HttpOnly` or `Secure` and last 400 days**, no MFA for privileged roles, a password-change bypass (`acceptInvite`), and unverified activation emails. |
| 5 | Bot, scraping & automated abuse defense | 🟡 **Partial** | 3.0 | DB-backed sliding-window limits on every public auth flow, counter anti-enumeration, export throttling. Missing: CAPTCHA or proof-of-work, edge rate limiting, throttling on direct PostgREST calls, `robots.txt`. The limiter fails open. |
| 6 | AI & LLM guardrails | ⚪ **N/A in product** / 🟡 **Partial for AI dev agents** | — / 3.0 | No LLM in the product. AI coding agents are governed by `AGENTS.md` (production passphrase, forbidden actions), but the agent allowlist `Bash(npm run *)` includes `db:push`. |
| 7 | Supply chain & dependency hygiene | 🟡 **Partial** | 2.5 | Lockfile + `npm ci`, exact `next` pin, `overrides`, install-script allowlist, pinned Supabase CLI. Missing: Dependabot/Renovate, SCA/`npm audit`, CodeQL, secret scanning, SHA-pinned actions. Two imported packages are undeclared. |
| 8 | Defense in depth & boundary security | 🟡 **Partial** | 3.0 | HSTS (prod), `nosniff`, `X-Frame-Options: DENY`, COOP, Permissions-Policy, magic-byte sniffing for photos, bucket size and MIME limits. **CSP is report-only** with `unsafe-inline`/`unsafe-eval`. Upload checks can be bypassed through the direct Storage API. EXIF stripping is client-side only. |
| 9 | Resilient error handling & audit logging | 🟡 **Partial** | 3.5 | Structured `security_events` with fingerprint deduplication, digest correlation, masked identifiers, 90-day retention, audit trail on critical mutations. Gaps: **PII can leak into logs** through DB error `details`, audit writes are not transactional and their errors are ignored, and `audit_logs` has no retention limit. |

**Overall posture: 3.0 / 5 (a solid engineering baseline, with a few high-impact authorization and session gaps).** The team clearly thinks adversarially: most controls carry written threat rationale. Almost every serious gap sits at the **seam between the app's TypeScript rules and what Supabase (PostgREST, GoTrue, Storage) allows directly**.

---

## 2. Implemented Security Controls (keep these in the rebuild)

### Rule 1: Access control

- **Three-layer authorization:**
  1. The edge middleware applies a prefix → role map (`src/lib/roles.ts`), fails closed for unmapped routes, and uses real `403` rewrites.
  2. `requireProfile(roles)` runs in every layout, page and action (`src/lib/auth.ts`), is cached per request, and **throws on a DB error instead of treating it as "logged out"**.
  3. **RLS is enabled on all 30 tables.** Helper functions are `SECURITY DEFINER` with `search_path` pinned (`auth_role`, `auth_school_id`, `can_read_school`, `is_own_member`, `partner_serves_school`).
- **Tenant integrity in the schema:** composite FKs `(id, school_id)` stop cross-tenant child rows. A per-role CHECK on `profiles` requires the right tenant column (`else false`).
- **Column-level guard triggers** for self-service writes: `members_guard_owner_update`, `profiles_guard_owner_update`, `schools_guard_self_update`, `partners_guard_owner_update`, `partnerships_guard`, `benefits_enforce_school_rules`.
- **BOLA defenses in actions:**
  - Reads go through the caller's RLS before any service-role write (`inviteStudent`, `reviewPhoto`).
  - Writes add an explicit `.eq("partner_id"|"school_id", own)`.
  - Updates are race-safe (`.is("profile_id", null)`, `WHERE approval_status = 'pending'`).
- **The counter only sees members of schools it has a partnership with.** Anything else is reported as "not found".
- **RPC surface hardening:** `EXECUTE` is revoked from `public`/`anon` by default, and privileged RPCs are granted to `service_role` only (`activation_*`, `security_*`, purges).
- A **test suite for RLS isolation and coverage**, plus `tests/client-boundary.test.ts`, which blocks the admin client from reaching client components.

### Rule 2: Input

- Zod schemas for every form (`src/lib/validation.ts`, `activation.ts`, `recovery.ts`, `partner-profile.ts`, `school-config.ts`, `catalog.ts`). RPC responses are validated at the boundary (`counter-payload.ts`, the activation verdict schema).
- **PostgREST filter-injection fix:** two-layer escaping in `src/lib/supabase/filters.ts` (`containsValue`) for `.or()` expressions.
- **No raw SQL from the app.** RPCs take typed parameters. Dynamic SQL exists only in the migrations (`format('%s', regprocedure)`, Vault `execute … using`).
- **XSS:** React escaping, no `dangerouslySetInnerHTML`, React 19 blocks `javascript:` URLs, and websites are normalized to `https://` in `normalizeWebsite`.
- **CSV injection neutralized:** `csvCell` prefixes values that start with `= + - @ \t \r` (`src/lib/csv.ts`).
- **Open redirect prevention:** `safeReturnPath()` rejects `//`, `\`, schemes and control characters (used by login, `/auth/confirm` and the telemetry actions).
- **Import sanitization:** at most 5,000 rows, allowlisted fields, 200-character cells (`sanitizeImportRows`).
- A second layer of **DB CHECK constraints** (CPF domain, member code format, benefit rules, change-request value shape).

### Rule 3: Crypto and secrets

- **No private keys, service keys, JWTs or gateway tokens are committed.** `.env*` is git-ignored and only `.env.example` is tracked.
- The service-role client is wrapped in `import "server-only"`, lint-restricted, and `serverEnv()` throws when called in the browser.
- **HMAC-SHA256 with a pepper stored in Supabase Vault** (`identifier_digest`) for CPF lookups, activation codes and rate-limit keys. The pepper and digest functions are revoked from every app role.
- **Activation codes are stored as hashes** and shown in plaintext exactly once. **PINs are bcrypt** hashes (`crypt(…, gen_salt('bf'))`).
- **Counter shift cookie:** AES-256-GCM (authenticated encryption), 12-byte random IV, 30 min idle and 12 h absolute expiry, `HttpOnly`, `Secure` (prod), `SameSite=Strict`.
- **Member photos:** private bucket, signed URLs valid for 10 min, generated only for a projected verdict, and the path is validated by a regex before signing.
- Maintenance bypass token: at least 24 characters, **constant-time comparison**, and swapped for an `HttpOnly` cookie so it does not stay in the URL or `Referer`.

### Rule 4: Authentication and sessions

- `supabase.auth.getUser()` (server-validated) is used everywhere instead of `getSession()`.
- Invite-only accounts (`enable_signup=false`). Invite links are exchanged **on the server** (`/auth/confirm` with `token_hash`), and the OTP types are allowlisted.
- **Generic login and reset responses**, so accounts cannot be enumerated.
- Self-service password change requires the current password, is rate limited, is audited, and **signs out all other sessions**. The recovery flow requires a link login less than 30 minutes old (`recentLinkLogin`).
- Suspended accounts are signed out by the middleware (`403`). Logout also clears the counter cookie and the session-only cookie.
- "Remember me" off turns the auth cookies into session cookies, re-applied on every token refresh.
- Refresh-token rotation is on (`config.toml`; mirrored in the hosted project **[INFERRED]**).

### Rule 5: Automated abuse

- `security_rate_limit` RPC: a sliding-window estimator keyed by `HMAC(bucket:key)`, with separate per-account and per-IP policies:
  - login: 8 per account and 120 per IP per 15 min
  - password reset: 3 per account and 20 per IP per hour
  - `/auth/confirm`: 120 per IP per 10 min
  - export: 10 per 5 min
  - photo upload: 10 per hour
  - password change: 5 per 15 min
  - telemetry: 20–30 per IP per 10 min
- Activation throttle inside the RPC: 10 failures per IP per 15 min and 5 failures per CPF per hour. Counter PIN throttle: 10 failures per partner per 15 min.
- **Counter anti-scraping:** every lookup is logged as an HMAC. More than 120 lookups per hour or 5 misses per 15 min blocks the attendant and raises an alert (`counter.scan_blocked`, `rate_limit.counter_scan`, severity critical).
- `429` with `Retry-After` for API callers and a `303` wait page for browsers (`src/lib/http.ts`). Prefetch requests are excluded from abuse counters.
- `noindex` on the internal and utility pages.

### Rule 6: AI agents (development process)

- `AGENTS.md` makes **production changes require a literal passphrase**, lists the actions that are forbidden even with it (seeding prod, printing the service key, force-pushing prod, weakening RLS, deleting projects), and pins the commit identity.
- The test harness **refuses any Supabase URL outside an allowlist** (`tests/setup.ts`), so an agent running `npm test` cannot wipe production.

### Rule 7: Supply chain

- Lockfile committed, `npm ci` in CI, **`next` pinned to an exact version**, `overrides` for a patched `postcss`, an `allowScripts` allowlist for install scripts (`esbuild`, `unrs-resolver`), Supabase CLI pinned (`2.117.0`).
- The only dynamic imports use fixed specifiers (`instrumentation.ts`). Lookups use allowlists or `Object.hasOwn` (`icons/[variant]`). `JSON.parse` only runs on authenticated-encrypted data (the counter cookie) or a server-validated JWT.
- Build fails on type or lint errors. Strict TypeScript. `no-explicit-any: error`.

### Rule 8: Boundaries

- Response headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, a restrictive `Permissions-Policy`, and **HSTS (1 year, includeSubDomains) in production**.
- A CSP is written (`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`), but it is report-only (see V07).
- **Server Actions get Next.js's built-in `Origin`/`Host` check** (CSRF). The route handlers are `GET` and change no state, except `/auth/confirm`.
- **Photo upload:** type checked from **magic bytes** (`sniffImageType`), 5 MB limit in the app and in the bucket, MIME allowlist at the bucket, files stored under the owner's `member_id` folder and enforced by storage RLS (`photo_object_member`). Client-side canvas re-encoding strips EXIF and GPS (`photo-upload.tsx:31`).
- The service worker never caches authenticated pages (`public/sw.js`).

### Rule 9: Errors and logging

- **`security_events`:** structured records (kind, severity, status, fingerprint, actor, tenant, IP, user agent, path, digest, metadata), deduplicated per fingerprint per hour, size-checked, readable by super admin only, purged after 90 days by `pg_cron`.
- **Digest correlation:** `instrumentation.ts#onRequestError` records the same `digest` the user sees on the error screen, and ignores Next control-flow exceptions.
- **Masked identifiers** in auth events (`maskIdentifier`, `accountKey`), plus a rule never to log the resolved email.
- **Business audit trail:** `audit_logs` with actor, role, tenant, before/after, justification. It covers invites, access links, photo and dependent decisions, partner status, school config, imports, retention, password changes, courtesy uses and counter sign-in failures.
- Fail-secure where it matters: `canAccess` fails closed, `getProfile` throws on DB error, a missing Vault pepper raises instead of hashing without a secret, and the retention cron returns `404` unless explicitly enabled.
- The logger never throws (availability), and an outage of the security store does not take down login. This is a documented trade-off.

---

## 3. Vulnerability & Gap Matrix

Paths are relative to the repo root. Migration files are abbreviated as `mig/<file>`.

| ID | Sev | Rule | File:Line | Attack scenario | Remediation |
| --- | --- | --- | --- | --- | --- |
| **V01** | **CRITICAL** [STATIC] | 1 | `mig/20260910120600_rls_policies.sql:253` (`members_school_write`, FOR ALL, every column) · `mig/20260913120900_member_photos.sql:124` (the guard skips school staff) · `src/app/(app)/escola/alunos/actions.ts:288,321` (`studentAccessLink`) · `mig/…120600:666` (`audit_logs_read`) + `src/app/(app)/admin/escolas/actions.ts:129` | **A school admin can take over the super admin's account.** (1) Read the super admin's UUID from their own school's `audit_logs` row (`school.create`). (2) Using the browser's session, `PATCH /rest/v1/members?id=eq.<own student>` with `{profile_id: <super admin UUID>}`. RLS allows it and no trigger blocks it. (3) Call the `studentAccessLink` action for that student: it generates a magic link for the super admin's email and **returns it to the caller**. (4) Open it and set a password on `/redefinir-senha`. This works for every profile without a member row (network admins, other schools' admins, partner owners). `eraseMember` would also delete the linked Auth user. | Add a trigger so `members.profile_id` can only change through the service role. In `studentAccessLink` and `eraseMember`, require `profile.role ∈ member roles AND profile.school_id = member.school_id`. Deliver access links by email instead of returning them. Stop exposing actor UUIDs across tenants. Add a regression test. |
| **V02** | HIGH | 4 | `@supabase/ssr` defaults (`httpOnly:false`, no `Secure`, `maxAge` 400 days) are passed through unchanged at `src/lib/supabase/server.ts:32`, `src/middleware.ts:72` and `src/lib/supabase/session-cookie.ts:27` | **The access and refresh tokens can be read by JavaScript.** Any XSS (CSP is report-only, see V07), a malicious browser extension or a compromised third-party script can steal the refresh token, which gives persistent account access for up to 400 days. Without `Secure`, the cookie can travel over plain HTTP on a first visit before HSTS applies. The app **never uses the browser client**, so none of this exposure is needed. | Pass `cookieOptions: { httpOnly: true, secure: true, sameSite: 'lax' }` to both `createServerClient` calls. Shorten the persistent lifetime (for example 30 days). Delete the unused `src/lib/supabase/client.ts`. |
| **V03** | HIGH | 4 | `src/app/(auth)/convite/actions.ts:26,60` | **Setting a password without re-authenticating.** Anyone with a live session (an unlocked phone, a shared lab PC) invokes `acceptInvite` (its action ID ships with the public `/convite` page) and sets a new password. There is no current password, no link-age check, no rate limit and no sign-out of other sessions. This bypasses the protections in `changePassword`. | Allow it only when `profiles.status = 'invited'` **and** `recentLinkLogin()` is true. Then `signOut({scope:'others'})`, write an audit row, and rate limit. |
| **V04** | HIGH | 1 | `src/app/(app)/escola/parceiros/actions.ts:60,201,230` | **Cross-school partner takeover.** School B links an existing partner by email (an active partnership with no partner consent), then calls `resendPartnerInvite` and receives a magic link for the partner owner while their status is still `invited`. Opening it sets the password on the partner account created by school A. | Only the inviting school (`partnerships.invited_by`) or the super admin may resend. Send the link to the owner's inbox instead of returning it. Require partner acceptance (`pending`) for existing partners. |
| **V05** | HIGH | 4 | Missing control (no MFA/TOTP in `supabase/config.toml` or in the code) | Super admin, school admins and partner owners (roles that can generate account-access links, erase data or read all tenants) are protected by **one password**. Credential stuffing or phishing of one super admin exposes every tenant. | Require TOTP or WebAuthn MFA for privileged roles through Supabase MFA (`aal2`), checked in the middleware and in RLS (`auth.jwt()->>'aal'`). Add step-up re-authentication before issuing access links and before erasures. |
| **V06** | HIGH [CRITICAL SECURITY RISK] | 3 | `supabase/seed.sql:8,89` · `scripts/check-supabase.mjs:91` · `README.md:73` · 19 test files | The **seed creates every role, including super admin, with the public password (senha antiga removida — rotacionar)** (counter PIN `1234`). Only a policy in `AGENTS.md` stops it from running on a shared or production database. If it ever does, anyone who read the repo becomes super admin. | Add a guard at the top of `seed.sql` that aborts unless `current_setting('cluster_name')`, the host, or a custom GUC marks the database as local. Generate random seed passwords per run. |
| **V07** | MED | 8 | `next.config.ts:22,80` | **CSP is report-only** and `script-src` allows `'unsafe-inline' 'unsafe-eval'`, so any injected script runs, and `frame-ancestors`/`form-action` are not enforced. Together with V02, one XSS means account takeover. No `report-uri`/`report-to` is configured, so the reports go nowhere **[STATIC]**. | Enforce a nonce-based CSP (Next middleware nonce) without `unsafe-eval`. Add `report-to` with a collector. Keep `frame-ancestors 'none'`. |
| **V08** | MED | 4 | `src/app/(auth)/ativar/actions.ts:108,111` | **Unverified email is bound to the account** (`email_confirm: true`). A student mistypes the address, or an attacker who knows the code, CPF and birth date enters their own. Whoever controls that inbox takes the account over with "forgot password" and sees the card, photo and PII of a possibly underage member. The address is also squatted. | Create the user unconfirmed, send a verification link, and activate on confirmation. Or collect the email from the school and never from the public form. |
| **V09** | MED | 1/4 | `mig/20260910120500_functions_and_triggers.sql:88` (`auth_role()` ignores `profiles.status`) · middleware-only check at `src/middleware.ts:100` | **Suspension is enforced only by the middleware.** A suspended user still holds a valid access token (lifetime `jwt_expiry`, 3600 s locally, **[INFERRED]** in hosted) and can keep reading and writing directly through PostgREST, RPCs and Storage until it expires. RLS never checks `status`. | Make the RLS helpers return NULL or deny when `profiles.status <> 'active'`. Revoke sessions server-side on suspension (`auth.admin.signOut(user, 'global')`). Shorten the JWT lifetime for privileged roles. |
| **V10** | MED | 1 | `mig/…120600:253` (members, every column) · `:210` (`profiles_school_manage` FOR ALL) · `:789` (`notifications_mark_read`, every column) | **RLS is broader than the UI** (direct PostgREST):

- School staff can change `members.kind`, `status`, `valid_until` and `profile_id`, which breaks the subtype invariants and V01.
- A school admin can update the role of any profile in their school or **delete** it, leaving an orphaned Auth user.
- Members can rewrite the `title`, `body` and `deep_link` of their own notifications. | Column-level `GRANT UPDATE (…)`. Split policies per command. Route sensitive transitions through `SECURITY DEFINER` RPCs. Add a trigger that protects `role` and `school_id` on profiles against non-super-admins. |
| **V11** | MED | 5/4 | `mig/20260913121300_partner_staff_admin.sql:16,46` · `mig/20260917140000_counter_pin_throttle.sql:31,57` · `src/app/(app)/parceiro/equipe/staff-form.tsx:83` | **Weak counter identity:**
- PINs are not unique per partner, and `LIMIT 1` picks an arbitrary attendant, which breaks attribution and "only the author can cancel".
- `WEAK_PINS` is only a UI hint.
- A 4-digit space with 10 tries per 15 min gives an insider about 960 guesses per day.
- bcrypt uses the default cost. | Reject weak PINs and duplicate PINs (compared with `crypt` against the active hashes) inside the RPC. Consider 6 digits. Lock out per attendant as well as per partner. Raise the bcrypt cost (`gen_salt('bf', 10)`). |
| **V12** | MED | 1 | `src/app/(app)/escola/parceiros/actions.ts:60-61` · `mig/20260915130000_dependent_requests_and_prefs.sql:93` · `mig/20260920130000_retention_erasure.sql:275,285` · `mig/20260918150000_employees.sql:56` | **Oracles and missing guards:**
- `invitePartner` reveals whether an email is registered and its role family.
- `request_dependent` tells a student whether a CPF exists in their school.
- `member_erasure_lookup` is callable by **students** (`can_read_school` is true for them).
- `school_card_count(uuid)` has **no authorization**, so any user can read any school's member count. | Neutral messages. `can_manage_school` instead of `can_read_school`. Add an authorization check to `school_card_count`. |
| **V13** | MED | 9 | `src/lib/security/failure.ts:77` (`detalhe: db.details`) · `src/instrumentation.ts:46` · `audit_logs` has no purge job | **PII in logs:** Postgres error `details` include key values ("Key (email)=(ana@…) already exists", "Key (school_id, cpf)=(…)"), which are stored in `security_events.metadata` (readable by the super admin, kept 90 days). Error messages and stack traces are stored verbatim. `audit_logs.after` stores emails (`student.invite`, `school.create`, `partner.invite`) with **no retention limit**, which conflicts with LGPD minimization. | Scrub `details`, `hint` and `message` (regex for CPF, email, phone), or store the constraint name only. Add a retention window (or pseudonymization) for `audit_logs` PII fields. Document the lawful basis. |
| **V14** | MED | 9 | ~15 actions, for example `src/app/(app)/escola/moderacao/actions.ts`, `escola/solicitacoes/actions.ts`, `escola/config/actions.ts` | **The audit trail is not tamper-evident or guaranteed.** Audit rows are inserted **after** the mutation, in a separate request through the service role, and their errors are ignored. A failure or timeout leaves an unaudited change, and nothing detects the gap. | Write audit rows inside the same transaction (a trigger or the RPC). Consider an append-only table with a hash chain (`prev_hash`) for privileged actions. |
| **V15** | MED | 5 | Supabase PostgREST, RPC and Storage APIs (no app-level throttling) | **The direct API is unthrottled.** App rate limits only cover Server Actions. Any logged-in user can script `rpc/*` or table reads (catalog, histories, dashboards), `rpc/school_card_count` across UUIDs, or storage uploads, limited only by Supabase platform quotas **[INFERRED]**. | Put sensitive reads behind RPCs that call `security_rate_limit`. Enable Supabase network restrictions and rate limits. Add a gateway or WAF (Vercel Firewall) for `/rest/v1` if it is proxied. |
| **V16** | MED | 8 | Storage policy `member_photos_owner_write` (`mig/20260913120900_member_photos.sql` ~66) · `src/app/(app)/escola/config/actions.ts:115` · `src/app/(app)/parceiro/perfil/actions.ts:128` · public buckets (`mig/20260914121900_school_config_and_catalog.sql:76`) | **Upload checks are enforced only on the app path.**
- A member can upload directly through the Storage API and set `members.photo_url`, skipping magic-byte sniffing and the client-side EXIF/GPS stripping (a minor's home location could leak to partners through the signed URL).
- Logos and covers trust the client-declared MIME type and land in **public** buckets. | Re-encode images on the server (sharp) before storing (or through an Edge Function or storage hook). Deny direct `INSERT` into storage for members and upload through a signed upload URL issued by the server. Sniff bytes for every bucket. |
| **V17** | MED | 6 | `.claude/settings.local.json` (`"Bash(npm run *)"`) · `package.json:19-20` (`db:reset`, `db:push`) | **An AI agent can reach production without a prompt.** The allowlist auto-approves `npm run db:push`. If the Supabase CLI is ever linked to the production project, an agent can push migrations there without the `AGENTS.md` passphrase and without asking the human. It is not linked today (`supabase/.temp` has no project ref). | Allowlist only safe scripts (`npm run test`, `lint`, `typecheck`, `verify`). Require confirmation for `db:*`. Keep production credentials out of the dev machine's CLI link. |
| **V18** | MED [CRITICAL SECURITY RISK] | 3 | `src/lib/counter-session.ts:52` | **The counter cookie key falls back to the service-role key** (scrypt with a fixed salt). The most privileged secret is reused for a second purpose. Rotating it logs out every counter, and any weakness in the cookie scheme puts the master key at risk. | Make `COUNTER_SESSION_SECRET` mandatory (zod at boot) with no fallback, and support key rotation (a key ID in the cookie). |
| **V19** | MED [CRITICAL SECURITY RISK] | 5/8 | `src/lib/request.ts:8` | **The client IP is taken from the first `X-Forwarded-For` value.** That is correct only behind Vercel's edge. On any other host or proxy the first value is attacker-controlled, which bypasses every per-IP limit (login, reset, confirm, activation) and poisons the IP audit trail. | Read the platform's trusted header (`x-real-ip`, `x-vercel-forwarded-for`) or the right-most trusted hop, configured by an environment variable. |
| **V20** | MED | 4 | Hosted GoTrue config **[INFERRED]** vs `supabase/config.toml` (no `minimum_password_length`; `secure_password_change = true` local only) | **The Auth server does not mirror the app's password rules.** Users can call GoTrue directly (`PUT /auth/v1/user`) with their token. If the hosted project keeps the defaults (minimum 6 characters, no reauthentication required), both the 8-character rule and the current-password check can be bypassed. | Manage the Auth config as code (`config.toml` pushed to hosted, or Management API): minimum length ≥ 10, leaked-password protection, `secure_password_change`, rate limits, OTP expiry. Add a CI check that compares hosted and repo. |
| **V21** | LOW | 5 | Missing: `robots.txt`, `X-Robots-Tag`, CAPTCHA on `/login`, `/ativar`, `/esqueci-senha` and `/auth/confirm` | Credential-stuffing bots and scrapers face only per-account and per-IP limits, and those fail open when the DB is down and can be spoofed off Vercel (V19). Public auth pages can be indexed. | Cloudflare Turnstile or hCaptcha after N failures (progressive challenge). `app/robots.ts` that disallows everything except the landing page. Vercel BotID or Firewall. |
| **V22** | LOW | 9/5 | `src/lib/security/logger.ts:63-77` | **The rate limiter fails open** when Supabase is unreachable (documented decision). During a DB outage, login, reset, export and upload lose their throttles. | Keep fail-open for availability, but add an edge or in-memory fallback limiter (Upstash, Vercel KV) and alert on fail-open events. |
| **V23** | LOW | 2 | `src/app/(app)/parceiro/beneficios/actions.ts:85-86` · `src/app/(app)/escola/solicitacoes/actions.ts:45,100` · `src/app/(member)/notificacoes/actions.ts` (`markRead(id)`) | **Unvalidated inputs:**
- Offer dates go through `new Date(x).toISOString()`: an invalid value throws `RangeError` (500), and a valid one is parsed in the server's UTC, which shifts offers by 3 h.
- Rejection reasons have no length cap (large rows in the DB and in notifications).
- `markRead` does not validate the UUID. | Zod `datetime` with an explicit time zone, `max(280)` on reasons, `uuid()` on IDs. Add DB length CHECKs as a backstop. |
| **V24** | LOW | 2 | DB has no URL-scheme constraint on `partners.website`, and it is rendered at `src/app/(member)/beneficios/[id]/page.tsx:214` | A partner owner can store any URL scheme directly through PostgREST (bypassing `normalizeWebsite`). React 19 blocks `javascript:`, and browsers block top-level `data:`, so the residual risk is phishing links. | `CHECK (website ~ '^https://')`. Add `rel="noopener noreferrer"` on external links (verify). |
| **V25** | LOW [CRITICAL SECURITY RISK] | 3 | `src/lib/env.ts:21` | `NEXT_PUBLIC_SITE_URL` defaults to `http://localhost:3000`. If it is missing in production, invite, access and reset links point to localhost over HTTP. The link breaks, and token hashes could leak to whatever listens on the user's localhost. | Require it in production (fail at boot when `NODE_ENV=production`) and require `https:`. |
| **V26** | LOW [CRITICAL SECURITY RISK] | 3 | `tests/setup.ts:42,45` · `tests/env-guard.test.ts:17-18` | **The production and test Supabase project refs are committed.** They are not secrets, but they publicly name the production API target and tie the test safety guard to hardcoded values. | Move them to CI variables. Keep the allowlist logic but read it from the environment. |
| **V27** | LOW | 3 | `src/app/api/retencao/route.ts:49` | The cron bearer token is compared with `!==` (not constant-time). The timing oracle is only theoretical over the network, but it is inconsistent with the maintenance-token handling. | `crypto.timingSafeEqual` over equal-length buffers. |
| **V28** | LOW | 9/1 | `src/middleware.ts:56,100` | **Middleware edge cases:** (a) with the Supabase env vars missing it lets every request through ("fail open"). (b) It ignores the `profiles` query error, so a DB hiccup sends a logged-in user to `/convite/pendente`. Pages still enforce `requireProfile`, so no data leaks. | Fail closed in production when the env is missing. Return a `503` on a profile query error. |
| **V29** | LOW | 4 | `src/lib/account.ts` (`resolveAccountEmail` returns early for an unknown CPF before calling Supabase) | **Timing oracle:** a login with a CPF that has no account answers faster than one with a real account, which reveals whether a CPF has an account (rate limited to 8 per account and 120 per IP per 15 min). | Always run a dummy `signInWithPassword` or a constant-time delay when resolution fails. |
| **V30** | LOW | 4 | `src/app/auth/confirm/route.ts` | **Login CSRF:** an attacker sends a victim a link with the attacker's own `token_hash`, and the victim ends up logged into the attacker's account (and may upload a photo or type data into it). | Bind confirmation to a pre-set state cookie (nonce), or show an "Continue as X?" interstitial page. |
| **V31** | LOW | 3 | `members.cpf`, `profiles.cpf` (plaintext) | CPF is the national identifier and appears alongside minors' photos and birth dates. A DB dump or a leaked service key exposes every CPF in the clear. Lookups need equality. | Keep a searchable `cpf_digest` (HMAC, already available) plus the encrypted value (pgsodium / Vault TCE, or app-level AES-GCM). Show masked values in the UI. |
| **V32** | LOW | 7 | `.github/workflows/ci.yml:18,29,60` · `package.json` (caret ranges) · `src/app/globals.css` (imports `tw-animate-css` and `@heroui/styles`, which are not declared) | **Supply-chain gaps:**
- Actions are pinned by mutable tags, not SHAs.
- No Dependabot or Renovate, no `npm audit` / OSV scan, no CodeQL or Semgrep, no gitleaks.
- Phantom dependencies can change silently.
- No SBOM. | SHA-pin actions, add Dependabot, add `npm audit --audit-level=high` (or OSV-Scanner), CodeQL, gitleaks in pre-commit and CI. Declare every imported package. Generate an SBOM (CycloneDX). |
| **V33** | LOW | 8 | `next.config.ts:83` | HSTS has no `preload`. `Cross-Origin-Resource-Policy` and `Cross-Origin-Embedder-Policy` are not set. The Supabase REST API is reachable from any origin by design **[INFERRED]**, and DB network restrictions and SSL enforcement on the hosted project are not visible in the repo. | Add `preload` after verifying subdomains, `CORP: same-site`. Enable Supabase network restrictions and "enforce SSL". Document the network boundary. |
| **V34** | LOW [STATIC] | 9 | `mig/20260910120300_validations_and_audit.sql:35,69` | **Erasure for data-subject requests fails** for members with approved redemptions, because a CHECK conflicts with `ON DELETE SET NULL` (DATA-ARCHITECTURE §3.2 #1). The LGPD right to erasure cannot be honored, and the failure only shows up as `{ok:false}`. | Relax the constraint, or anonymize a stub row. Add an alert when an erasure fails. |

**Counts: 1 CRITICAL · 5 HIGH · 14 MED · 14 LOW (34 total).**

---

## 4. Step-by-Step Security Hardening Roadmap

### Phase 0: Hotfix the current production system (before any rebuild work) · 1–2 days

1. **V01:** add a migration trigger `members_profile_id_guard`: `IF new.profile_id IS DISTINCT FROM old.profile_id AND auth.role() <> 'service_role' THEN RAISE`. Validate the target's role and tenant in `studentAccessLink` and `eraseMember`. Review `audit_logs` for `student.access_link` rows whose target profile is not a member role.
2. **V03:** gate `acceptInvite` on `status = 'invited'` plus `recentLinkLogin()`, and sign out other sessions.
3. **V04:** restrict `resendPartnerInvite` to the inviting school.
4. **V02:** set `httpOnly: true, secure: true` in `cookieOptions` on both `createServerClient` calls, and delete the unused browser client.
5. **V06:** add a local-only guard to `seed.sql`.
6. **V17:** narrow the agent allowlist to `npm run test|lint|typecheck|verify`.
7. **Verify** each fix with a regression test in `tests/` (one test per V-ID) and run it in CI against the ephemeral Supabase.

### Phase 1: Identity and session foundation (rebuild, week 1)

1. The browser never holds Supabase tokens. All data access goes through server code, with `HttpOnly; Secure; SameSite=Lax` cookies, a 30-day maximum persistent session and a 1 h access token.
2. **MFA required** (TOTP or WebAuthn, `aal2`) for `super_admin`, `network_admin`, `school_admin` and `partner_owner`. Step-up re-authentication for access-link generation, erasure and role changes.
3. **Auth config as code:** minimum password length ≥ 10, leaked-password protection, `secure_password_change`, OTP expiry, per-endpoint rate limits. Hosted settings are checked in CI (V20).
4. **Verified email** before an account is bound (V08). Access links go to the user's inbox and are never shown to an operator.
5. Suspension and offboarding revoke all sessions server-side, and RLS helpers deny non-active profiles (V09).

### Phase 2: Authorization model (week 1–2)

1. **Default-deny PostgREST:**
   - Revoke table `INSERT/UPDATE/DELETE` from `authenticated`.
   - Expose writes only through `SECURITY DEFINER` RPCs that check role, tenant and the allowed fields.
   - Keep `SELECT` through narrow RLS (fixes V01, V10, V14).
2. A **privileged-operations module** (`src/server/privileged/*`) is the only code that may use the service role, with lint rules forbidding it anywhere else.
3. **Tenant-check helpers** used by every link-generating and erasing function (target role in the member set, tenant equality).
4. **Authorization test matrix:** for each role × table × column × verb, assert allow or deny, generated from a policy spec and run in CI.
5. Remove the existence oracles (V12) and add guards to every granted RPC (lint: every `grant execute … to authenticated` needs an internal check).

### Phase 3: Secrets, crypto and configuration (week 2)

1. A zod boot schema with **all** secrets required in production: `COUNTER_SESSION_SECRET` (no fallback), `NEXT_PUBLIC_SITE_URL` (https), `RETENTION_CRON_SECRET`, `TRUSTED_IP_HEADER` (V18, V19, V25).
2. Key rotation: a key ID in the encrypted cookies, and a Vault pepper rotation runbook (dual-read during rotation).
3. Field encryption for CPF plus a searchable HMAC (V31). Raise the bcrypt cost for PINs, and enforce unique and non-weak PINs (V11).
4. Move project refs and environment allowlists to CI variables (V26). Constant-time comparison for every shared secret (V27).

### Phase 4: Boundary and input hardening (week 2–3)

1. **Enforced nonce-based CSP**, no `unsafe-eval`, with `report-to` wired to `security_events` (V07). HSTS `preload`, `CORP: same-site` (V33).
2. **Server-side image pipeline:** issue signed upload URLs, re-encode with sharp (stripping EXIF), sniff magic bytes, and deny direct client inserts into storage (V16).
3. One `validation/` package: zod schemas shared by actions and RPC wrappers, with dates carrying an explicit IANA time zone, `max()` on every string and `uuid()` on every ID (V23). DB CHECKs as a backstop (URL scheme, lengths) (V24).
4. Supabase network restrictions, enforced SSL, and the DB kept off the public internet where the plan allows it (V33).

### Phase 5: Abuse and bot defense (week 3)

1. An **edge rate limiter** (Upstash or Vercel KV) in front of every public route and Server Action, with the DB limiter kept as a second layer. The edge limiter fails closed for authentication endpoints when both stores are down (V22).
2. **Progressive CAPTCHA** (Turnstile) after N failures on login, activation, reset and confirm. Vercel Firewall or BotID rules (V21).
3. Throttled RPC wrappers for list and dashboard reads, plus per-user quotas on the direct Supabase APIs (V15).
4. `app/robots.ts` plus `X-Robots-Tag: noindex` on every authenticated or auth route (V21). Constant-time login resolution (V29). A state nonce on `/auth/confirm` (V30).

### Phase 6: Logging, audit and resilience (week 3–4)

1. **Audit inside the transaction** (triggers or RPC), optionally hash-chained for privileged actions (V14).
2. **A PII scrubber** in `reportFailure` and `onRequestError` (CPF, email and phone regexes; store constraint names instead of `details`) (V13).
3. **A retention policy for `audit_logs`** (for example 5 years for financial and consent events, 1 year for operational ones, pseudonymized after that), documented in the LGPD record of processing.
4. Alerts for security events (critical severity, `security.flood`, failed erasures, limiter fail-open) sent to email or Slack. Middleware fails closed on a config error (V28).
5. Fix the erasure constraint (V34), and add an end-to-end erasure test covering every PII location (DB, Storage, Auth).

### Phase 7: Supply chain and AI governance (continuous)

1. SHA-pinned actions, Dependabot, an OSV or `npm audit` gate, CodeQL or Semgrep, gitleaks, a CycloneDX SBOM, and every imported package declared (V32).
2. Keep the `AGENTS.md` production passphrase rule. **Least-privilege agent allowlists**, and separate CLI credentials for production that never live on dev machines (V17).
3. **If LLM features are added later** (for example assistants for schools or partners), apply these guardrails from day one:
   - treat all tenant data and user text as untrusted (indirect prompt injection);
   - never place CPF, photos or other tenants' data in the context;
   - tool calls go through the same RPC authorization layer, scoped to the caller's JWT;
   - validate model output with schemas before acting, and escape it before rendering;
   - log prompts and completions with PII scrubbing;
   - rate limit and cap cost per tenant.

### Phase 8: Verification (before go-live of the rebuild)

1. An external pentest focused on the PostgREST, Storage and GoTrue surfaces and on cross-tenant BOLA, with every V-ID in this document as a regression case.
2. A threat model (STRIDE) for the counter flow, onboarding links and retention.
3. A security checklist in the PR template: new table means RLS plus a column grant review; a new RPC means an internal guard plus a grant review; a new upload means a server pipeline; a new secret means the boot schema.

###########################
Written for: the rebuild team, as a companion to the three earlier SPECKS files.

I saved the audit to SPECKS/SECURITY-AUDIT.md. It's a code review only: nothing was run against a database or the hosted Supabase/Vercel projects, so the findings are unconfirmed until tested.

Scorecard: the overall score is 3.0 / 5. Input validation is the only area fully implemented. AI/LLM rules don't apply to the product (there's no LLM in it), and only partly apply to the AI coding agents. Every other area is partial. Most serious gaps are things the app blocks in its own code but Supabase still allows through direct API calls.
Controls already in place: the doc lists them per rule with file references, so the rebuild can keep them.
Gap matrix: 34 findings (1 critical, 5 high, 14 medium, 14 low), each with a file:line, how it would be attacked, and the fix.
Findings new since the last report:
High: Supabase's login cookies are set without HttpOnly or Secure and last 400 days, so any script injected into the page can steal the tokens. The content security policy only reports and doesn't block, which makes that easier. The app never uses the browser Supabase client, so this can be switched off.
High: there's no MFA for super admin, school admins or partner owners.
Medium: suspended users can keep using the database API directly until their token expires, because the database access checks ignore status.
Medium: personal data (emails, CPFs) can end up in the logs through database error details, and audit_logs is never cleaned up.
Medium: the checks on member photos (real image type, removing location data) only run in the app. A member can upload directly to storage and skip them.
Medium: the AI agent permission Bash(npm run *) also covers npm run db:push. If the Supabase CLI were ever linked to production, an agent could push migrations there without the passphrase. It isn't linked today.
Medium: password rules may not be set on the hosted login server, so users could get around the app's 8-character rule and current-password check. I couldn't see the hosted settings from the repo.
Low: there's no robots.txt and no CAPTCHA on login, activation or password reset.
Low: CI has no dependency scanning, code scanning or secret scanning, and its GitHub Actions aren't pinned to fixed versions.
Tagged [CRITICAL SECURITY RISK]:
The seed password is public in the repo, and nothing stops seed.sql from running on production.
The counter-cookie key falls back to the service-role key.
The client IP is read from a header that is only trustworthy on Vercel.
The site URL defaults to localhost if unset.
The production Supabase project ID is committed in the tests.
Roadmap: eight phases. Phase 0 is a 1–2 day hotfix list for the live system, starting with the school-admin → super-admin takeover from the previous report and the cookie flags. Phases 1–8 cover the rebuild, from login and session design through to an external pentest before go-live.
⚠️ The most urgent item is unchanged: the school-admin → super-admin takeover still applies to today's pilot. I can prepare the Phase 0 fixes with regression tests on the test environment if you want; nothing would touch production.
