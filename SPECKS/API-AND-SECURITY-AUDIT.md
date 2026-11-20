# izcool pass v2 — API Surface, Business Rules & Security Audit

> Snapshot date: 2026-09-26 · Companion to [ARCHITECTURE-AUDIT.md](ARCHITECTURE-AUDIT.md) and [DATA-ARCHITECTURE.md](DATA-ARCHITECTURE.md).
> **Scope:**
>
> - All 6 Route Handlers, all 27 Server Action files (51 exported actions), `src/middleware.ts`, `src/instrumentation.ts`.
> - `src/lib/**` business helpers.
> - The PL/pgSQL RPCs and RLS policies in `supabase/migrations/` that the app calls, or that any logged-in browser can call directly.
>
> **Excluded:** vendor code, `public/` assets, framework internals, dev scripts.
> **Method:** static reading only. Nothing was executed against a database. Findings marked **[STATIC]** follow directly from the code but were **not reproduced**, so confirm each one with a test before fixing.
> **Tags:**
>
> - **[CRITICAL SECURITY RISK]**: hardcoded secrets or environment assumptions (required by the brief).
> - **[INFERRED]**: not directly confirmed.

---

## 0. How the backend is exposed

izcool pass has **no REST controller layer**. The backend is reachable through four surfaces:

| # | Surface | Transport | Count | Who can call it |
| --- | --- | --- | --- | --- |
| A | **Route Handlers** (`route.ts`) | `GET` on a fixed URL | 6 | Anyone (each handler guards itself) |
| B | **Server Actions** (`"use server"`) | `POST <page URL>` with `Next-Action: <id>` and a multipart/RSC body | 51 | Anyone holding the action ID (IDs ship in the client bundle). Every action must guard itself. |
| C | **Supabase PostgREST** (tables and `rpc/*`) | `https://<project>.supabase.co/rest/v1/...` with the **public** publishable key plus the user's JWT | 30 tables, ~45 RPCs granted to `authenticated` | **Any logged-in user, from the browser console.** RLS and guard triggers are the only barrier. |
| D | **RSC page GETs** | `GET /path?query` | 47 pages | Middleware role map, then `requireProfile()` |

> **Key point for the new project:** surface **C** is the real API. Anything a Server Action restricts in TypeScript but RLS allows can be done directly through PostgREST. Several findings in §3 come from exactly that gap.

**Authorization levels used below:**

| Level | Meaning |
| --- | --- |
| `PUBLIC` | No session |
| `PUBLIC+RL` | No session, rate limited |
| `SESSION` | Any authenticated user |
| `SA` | super_admin |
| `SCH` | school_admin or school_staff |
| `SCH-ADM` | school_admin only |
| `PO` | partner_owner |
| `CTR` | partner_owner or partner_staff, plus an open **counter shift cookie** (PIN) |
| `MEM` | student, dependent or school_employee |
| `STU` | student only |
| `SVC` | service-role key (server or cron only) |

---

## 1. API Inventory

### 1.1 Route Handlers

| Endpoint & method | Auth | Request | Response & status | Core action / mutations |
| --- | --- | --- | --- | --- |
| `GET /auth/confirm` | `PUBLIC+RL`: 120 requests per IP per 10 min, counted **before** any work | Query: `token_hash` (required), `type ∈ {invite, magiclink, recovery}`, `next` (internal path, default `/convite`) | `307` to `next` on success. `307` to `/convite/pendente?erro=link_invalido\|link_expirado` on failure. `307` to `/muitas-tentativas?espera=N` when throttled. | `supabase.auth.verifyOtp()` exchanges the token for a session cookie. Writes `security_events` (`auth.link_invalid`, `rate_limit.confirm`) after the response. |
| `GET /api/retencao` | `SVC`: `Authorization: Bearer $RETENTION_CRON_SECRET` (secret must be ≥24 chars) | Header only | `404` when the secret is unset, too short or wrong (disabled by default). `503` `{ok:false, erro}` when the migration is missing. `500` `{ok:false, erro}` on a listing error. `200` `{ok:true, apagados, problemas[]}`. | Erases up to 50 members whose retention period has expired (`erase_member` RPC), then deletes their photos from storage and their Auth users. Writes `audit_logs` (`retention.purge`). **No `vercel.json` cron is configured.** |
| `GET /escola/alunos/importar/modelo` | `SCH` | none | `200` `text/csv` with a BOM (`modelo-alunos.csv`). Redirects to `/login` or `/acesso-negado` without the role. | Read-only CSV template |
| `GET /escola/funcionarios/importar/modelo` | `SCH` | none | `200` `text/csv` (`modelo-funcionarios.csv`) | Read-only CSV template |
| `GET /parceiro/historico/exportar` | `PO`, plus 10 per user per 5 min | Query: `de`, `ate` (dates; `parsePeriod` caps the period at 1 year) | `200` `text/csv` (≤5,000 rows, CPF masked). `500` text on RPC error. Throttled: `429` JSON `{error, retry_after}` with `Retry-After`, or `303` to `/muitas-tentativas` for browsers. | `partner_history` RPC (read-only) |
| `GET /icons/[variant]` | `PUBLIC` (static at build) | Path: `192`, `512`, `maskable` or `apple` | `200` PNG, or `404` | Generated PWA icon (excluded as a static asset) |

### 1.2 Middleware pipeline (applies to every non-asset request)

| Condition | Response |
| --- | --- |
| `MAINTENANCE_MODE=on` | `503` rewrite to `/manutencao` with `Retry-After`. `?manutencao=<token>` (≥24 chars, constant-time compare) sets an 8 h HttpOnly bypass cookie and a `307` to the clean URL. |
| Path outside the known route map | Passes through to Next's `404`. Logs `http.404` (prefetches excluded). |
| Protected path, no session | `307` to `/login?next=<path>` |
| `profiles.status = suspended` | Signs the user out, then a `403` rewrite to `/acesso-negado?motivo=suspensa` |
| Session with no profile row | `307` to `/convite/pendente` |
| Logged in, visiting `/` or `/login` | `307` to the role's home page |
| Role not allowed for the path prefix | `403` rewrite to `/acesso-negado` and logs `http.403` |

### 1.3 Server Actions

Response convention: every action returns a **state object** in an HTTP `200` RSC response (`{error?, fields?, ok?, …}`). `redirect()` becomes a client navigation (`303` for no-JS form posts). An uncaught throw becomes a `500` with a `digest`, which `instrumentation.ts` logs.

#### Authentication and onboarding (public entry points)

| Action (file) | Auth | Payload | Response | Mutations / side effects |
| --- | --- | --- | --- | --- |
| `login` (`(login)/login/actions.ts`) | `PUBLIC+RL`: 8 per account and 120 per IP per 15 min | Form: `identifier` (email **or** CPF), `password`, `next?`, `remember?` | Redirect to `next` (validated by `safeReturnPath`) or the role's home. `{error}` is **the same message** for an unknown user and a wrong password. `{error, retryAfter}` when throttled. | CPF is resolved to an email with the service role. `signInWithPassword`. Sets `unipass-sessao-temporaria` when "remember" is unchecked. Writes `security_events` (`auth.login_failed`, `rate_limit.login`). |
| `logout` | `SESSION` (none enforced) | none | Redirect to `/login` | `auth.signOut()`, deletes the counter cookie and the session-only cookie |
| `requestPasswordReset` (`esqueci-senha`) | `PUBLIC+RL`: 3 per account and 20 per IP per hour | Form: `identifier` | Always `{sent:true}` (no enumeration). `{error, retryAfter}` when throttled. | `auth.resetPasswordForEmail(email, redirectTo=/redefinir-senha)` through Supabase SMTP |
| `resetPassword` (`redefinir-senha`) | `SESSION` **and** a link login (`amr` = otp, recovery or magiclink) less than 30 min old | Form: `password` (≥8), `passwordConfirm` | Redirect to the role's home, or `{error}` | `auth.updateUser({password})`, `signOut({scope:'others'})`. Writes `audit_logs` (`account.password_reset`) with the service role. |
| `acceptInvite` (`convite`) | `SESSION` (**no** link-age check; see S2) | Form: `password` (≥8), `passwordConfirm`, `acceptedTerms=on` | Redirect to the role's home, or `{error, fields}` | `auth.updateUser({password})`. Upserts `consents` (terms and privacy, versioned hash) with the service role. `profiles.status` goes `invited → active`. |
| `activateWithCode` (`ativar`) | `PUBLIC`. The throttle lives in the RPC: 10 failures per IP per 15 min and 5 failures per CPF per hour. | Form: `code` (8 chars from `[2-9A-HJ-NP-Z]`), `cpf`, `birthDate`, `email`, `password` ×2, `acceptedTerms` | Redirect to `/carteirinha` (or to `/login?aviso=ative-e-entre` if the auto sign-in fails), or `{error, fields, values}` | `activation_verify` (SVC) → `auth.admin.createUser(email_confirm:true)` → insert `profiles` → insert `consents` → `activation_consume` (SVC: marks the code used and links `members.profile_id`) → `audit_logs` → sign in. A failure after user creation runs a manual rollback. |

#### Member area (`MEM` unless stated otherwise)

| Action | Auth | Payload | Response | Mutations |
| --- | --- | --- | --- | --- |
| `uploadPhoto` (`carteirinha`) | `MEM`, 10 per hour | Form: `photo` (File ≤5 MB; type checked from magic bytes: jpeg, png or webp) | `{ok}` or `{error}` | Storage upload to `member-photos/<member_id>/…` → `members.photo_url` (a trigger sets `photo_status` back to `pending`) → deletes the previous file. Compensates (deletes the new file) if the link update fails. |
| `addDependent` (`dependentes`) | `STU` | Form: `fullName`, `cpf`, `birthDate`, `relationship` (26-value enum), `relationshipNote` (required for `outro`) | `{ok}` or `{error}` (RPC message shown verbatim) | `request_dependent` RPC: creates a `members` row with `kind=dependent` plus a `dependents` row with `approval_status=pending` in the first free slot |
| `updateContact` (`perfil`) | `MEM` | Form: `phone`, checkboxes `promotions`, `school_notices`, `photo_moderation` | `{ok}` or `{error}` | Updates `profiles.phone` and `notification_prefs`. **[STATIC] Likely always rejected when a preference changes** (see R4). |
| `requestChange` (`perfil`) | `MEM` | Form: `field ∈ {full_name, cpf}`, `requestedValue` (≤120) | `{ok}` or `{error}` (trigger message when over the cap) | Inserts `change_requests` (target = the caller's own member row). DB cap: 5 pending per requester. |
| `changePassword` (`perfil`) | `MEM`, 5 per 15 min | Form: `currentPassword`, `password` (≥8), `passwordConfirm` | `{ok}` or `{error, fields}` | Re-authenticates with the current password → `updateUser` → `signOut(others)` → `audit_logs`. Failures are logged (`auth.password_change_failed`). |
| `markRead(id)` (`notificacoes`) | `MEM` | Argument: `id: string` (not validated as a UUID) | `{ok:boolean}` | `notifications.read_at = now()` for the caller's own notification |

#### Counter / POS (`CTR`)

| Action | Auth | Payload | Response | Mutations |
| --- | --- | --- | --- | --- |
| `openShift` | `PO` or `partner_staff` | Form: `pin` (4 digits), `staffId?` | `{}` or `{error}` | `counter_sign_in` RPC (throttle: 10 failed PINs per partner per 15 min). Seals an AES-256-GCM HttpOnly cookie `{staffId, staffName, pin}` (30 min idle, 12 h absolute, `SameSite=Strict`). |
| `closeShift` | none enforced | none | void | Deletes the counter cookie |
| `lookupMember` | `CTR` | Form: `identifier` (CPF or member code, ≥5 chars), `benefitId?` | `{identifier, verdict}` or `{error}`. The verdict holds a projection of name, code, birth date, kind, school, expiry and a **signed photo URL (10 min)**. | `validate_member` RPC re-checks the PIN, logs to `validation_attempts` (HMAC input), and inserts a **denied** `validations` row when denied. Anti-scan: 120 lookups per hour or 5 misses per 15 min, then `rate_limit`. |
| `confirmUse` | `CTR` | Form: `identifier`, `benefitId`, `purchaseAmount?` ("R$ 1.234,56" accepted), `photoConfirmed=on?`, `courtesy=1?` | `{done:{savedAmount, valueMode, courtesy}}`, or `{verdict}` (flips to denied after a re-check), or `{error}` | `confirm_validation` or `confirm_courtesy` RPC. Locks the benefit row `FOR UPDATE`, inserts an approved `validations` row, `redemptions_count + 1`. Courtesy also writes `audit_logs` and notifies each school admin. |
| `cancelUse` | `CTR` | Form: `validationId`, `reason` (sliced to 280 chars) | `{ok}` or `{error}` | `cancel_validation` RPC: same staff, within 24 h. Sets `result = cancelled` and `redemptions_count − 1`. |

#### School back-office

| Action | Auth | Payload | Response | Mutations |
| --- | --- | --- | --- | --- |
| `createStudent` | `SCH` | Form: `fullName`, `cpf`, `birthDate`, `email?`, `enrollmentCode?`, `course?`, `classGroup?`, `validUntil?` | `{created:{memberId, memberCode, fullName, returning?}}` or `{error, fields}` (`23505` → "CPF already exists") | Inserts `members` then `students` under RLS. Deletes the member if the second insert fails. `member_erasure_lookup` tells the school whether this person was previously erased. |
| `inviteStudent` | `SCH` | Form: `memberId`, `email?` (overrides the stored email) | `{link, memberName, whatsapp}` or `{error}` | `auth.admin.generateLink(invite)` → insert `profiles` (role from `kind`, status `invited`) → `members.profile_id` set `WHERE profile_id IS NULL` (race-safe) → `audit_logs`. The link is **returned to the UI**, and no email is sent. |
| `studentAccessLink` | `SCH-ADM` | Form: `memberId` | `{link, whatsapp}` or `{error}` | `generateLink(magiclink)` for the email of the **profile linked to that member**, landing on `/redefinir-senha` (or `/convite`). Notifies the linked profile and writes `audit_logs`. **See S1.** |
| `createEmployee` | `SCH` | Form: `fullName`, `cpf`, `birthDate`, `email?`, `jobTitle?`, `department?` | `{created}` or `{error}` | Inserts `members` (`kind=employee`) then `school_employees`, with manual compensation |
| `generateActivationCodes` | `SCH` | Form: `memberId[]` (UUIDs, deduplicated, ≤500) | `{codes:[{memberId, fullName, code, expiresAt}]}` (plaintext **once**) or `{error}` | `school_generate_activation_codes` RPC (stores sha256/HMAC, 30-day expiry, skips members who already have access) → `audit_logs` |
| `previewImport` / `applyImport` | `SCH` | JSON: `{rows: ImportRow[] (≤5,000, fields ≤200 chars), mode: upsert\|full_sync, filename}` | `{summary: {created, updated, reactivated, unchanged, closed, suspended, failed, member_limit, active_after, blocked, errors[]}}` or `{error}` | `school_import_members` RPC (dry run or apply). Upserts `members` and `students`. `full_sync` **suspends active students missing from the file**. Enforces the member cap. Writes `import_jobs` and `audit_logs`. |
| `previewEmployeeImport` / `applyEmployeeImport` | `SCH` | JSON as above, ≤1,000 rows, no `full_sync` | Same summary | `school_import_employees` RPC |
| `reviewPhoto` | `SCH` | Form: `memberId`, `decision ∈ {approve, reject}`, `reason` (enum), `note` (≤280) | `{done}` or `{error, fields}` | `members.photo_status` (a trigger stamps the reviewer and requires a reason on reject) → notification → `audit_logs` |
| `reviewDependent(memberId, decision, reason?)` | `SCH` | Plain arguments (not FormData). `reason` is required on reject and **has no length cap**. | `{}` or `{error}` | `dependents.approval_status` (`WHERE pending`, race-safe). Triggers lock the slot for 6 months on approve and cancel the member on reject. Writes `audit_logs`. |
| `reviewChangeRequest(id, decision, reason?)` | `SCH` | Plain arguments. `reason` has no length cap. | `{}` or `{error}` | `review_change_request` RPC (SECURITY INVOKER, row `FOR UPDATE`, applies the change to `members`) → `audit_logs` |
| `updateSchoolConfig` | `SCH-ADM` | Form: `brandColor` (hex), `valueCaptureMode`, `whatsappNumber` | `{ok}` or `{error, fields, values}` | `schools` update (a guard trigger limits the columns) → `audit_logs` with a before/after diff |
| `uploadSchoolLogo` | `SCH-ADM` | Form: `image` (≤2 MB; MIME taken from the **client-declared** type) | `{ok}` or `{error}` | Storage `school-media` (**public** bucket) → `schools.logo_url` → deletes the old file |
| `invitePartner` | `SCH-ADM` | Form: `tradeName`, `email`, `categoryId` | `{created:{tradeName, email, link\|null}}` or `{error}` | **Existing** partner-owner email: creates an **active** partnership at once, with no acceptance from the partner. **New** email: insert `partners` → `generateLink(invite)` → `profiles` → `partners.owner_profile_id` → `partnerships`, with manual rollback. Writes `audit_logs`. |
| `setPartnershipStatus` | `SCH-ADM` | Form: `partnershipId`, `next ∈ {active, paused, ended}` | `{}` or `{error}` | `partnerships.status` (the guard trigger enforces allowed transitions) → `audit_logs` |
| `resendPartnerInvite` | `SCH-ADM` | Form: `partnershipId` | `{link}` or `{error}` | `generateLink(magiclink)` for the partner owner's email while their status is still `invited`. **See S3.** |

#### Partner back-office (`PO`)

| Action | Payload | Response | Mutations |
| --- | --- | --- | --- |
| `createBenefit` | Form with about 19 fields (`partnershipId` UUID, `title` ≤80, `offerType`, `discountType`, `discountValue`, `audience`, `limitRule`, `limitQty` 1–999, `limitScope`, `cooldownHours`, `maxRedemptions`, `weekdays[]`, `validFromTime`, `validToTime`, `startsAt`, `endsAt`, `status`) | `{created: title}` or `{error}` (trigger message when over the cap) | Insert `benefits`. The trigger sets `approval_status` from the school's mode and enforces the monthly promo cap. **Dates are not validated** (see R6). |
| `setBenefitStatus` | Form: `benefitId`, `next ∈ {active, paused, pending}` | `{ok}` or `{error}` | `benefits.status` for the partner's own partnerships only |
| `createStaff` | Form: `displayName` (2–60), `pin` (4 digits) ×2 | `{created}` or `{error}` | `partner_add_staff` RPC (bcrypt) → `audit_logs` |
| `toggleStaff` / `resetPin` | Form: `staffId`, `next ∈ {active, suspended}` / `pin` | `{ok}` or `{error}` | `partner_update_staff` RPC |
| `updateProfile` | Form: `tradeName`, `legalName`, `cnpj`, `categoryId`, `description`, `phone`, `whatsapp`, `instagram`, `website`, `avgTicket` | `{ok}` or `{error, fields, values}` | `partners` update (a guard trigger limits the columns; `cnpj` can only be set once) |
| `uploadMedia` | Form: `kind ∈ {logo, cover}`, `image` (≤2 MB, client MIME) | `{ok}` or `{error}` | Storage `partner-media` (**public**) → `partners.logo_url` or `cover_url` |
| `saveLocation` / `setPrimaryLocation` / `deleteLocation` | Form: `locationId?`, `label`, `address`, `city`, `state`, `postalCode`, `isPrimary`, opening hours | `{ok}` / `{}` / `{error}` | Upsert or delete `partner_locations`. A trigger keeps exactly one primary location. |

#### Super admin (`SA`)

| Action | Payload | Response | Mutations |
| --- | --- | --- | --- |
| `createSchool` | Form: `name`, `slug`, `memberCodePrefix`, `city`, `state`, `networkId?`, `planId`, `whatsappNumber`, `adminName`, `adminEmail` | `{created:{schoolName, adminEmail, inviteLink}}` or `{error, fields}` | Service role: insert `schools` (status trial, `member_limit` copied from the plan) → invite link → `profiles` (school_admin) → `audit_logs`. Manual rollback on failure. |
| `setPartnerStatus` | Form: `partnerId`, `status ∈ {active, paused, blocked}`, `reason` (≤280, required by the RPC for pause or block) | `{ok}` or `{error}` | `admin_set_partner_status` RPC → a trigger writes `audit_logs` |
| `eraseOne` | Form: `memberCode`, `forgetCompletely=on?` | `{report}` or `{error}` | `erase_member` (reason `pedido_titular`) → deletes the storage photo and the Auth user |
| `erasePastDue` | none | `{report[]}` or `{error}` | Up to 50 erasures (12-month rule) → `audit_logs` |
| `setEventResolved(id, resolved)` | UUID-validated argument | `{ok}` or `{ok:false, error}` | `admin_resolve_security_event` RPC |

#### Telemetry (public)

| Action | Auth | Payload | Response | Mutations |
| --- | --- | --- | --- | --- |
| `reportClientError({digest?, message?, path?})` | `PUBLIC+RL`: 20 per IP per 10 min | message ≤300, path validated | Short incident code, or `null` | `security_events` (`app.error.client`) |
| `reportNotFound(pathname)` | `PUBLIC+RL`: 30 per IP per 10 min | Internal known path | void | `security_events` (`http.404`) |

### 1.4 PostgREST RPCs directly callable by `authenticated` (surface C)

| RPC | Internal guard | Purpose |
| --- | --- | --- |
| `validate_member`, `confirm_validation`, `confirm_courtesy`, `cancel_validation`, `counter_sign_in`, `partner_recent_validations` | `auth_partner_id()` + PIN (`counter_authenticate`) + partner status gate | Counter engine |
| `partner_add_staff`, `partner_update_staff`, `partner_history`, `partner_dashboard_stats` | `auth_role() = partner_owner` (the dashboard also accepts super admin) | Partner admin |
| `school_import_members`, `school_import_employees`, `school_generate_activation_codes` | `auth_role() ∈ {school_admin, school_staff}` + `auth_school_id()` | School operations |
| `school_dashboard_stats`, `school_partner_usage` | `can_manage_school(p_school_id)` | Dashboards |
| `review_change_request` | SECURITY INVOKER, so the caller's RLS applies | Change-request review |
| `request_dependent` | `auth_role() = student` | Dependent request |
| `member_history` | Caller's own member rows **[INFERRED]** | Member history |
| `admin_overview`, `admin_security_summary`, `admin_resolve_security_event`, `admin_set_partner_status`, `member_erasure_candidates`, `erase_member` | `is_super_admin()` (erasure also accepts `service_role`) | Admin |
| `member_erasure_lookup(school, cpf)` | `can_read_school`, which is **true for students too** | Tombstone lookup (see S6) |
| `school_card_count(school)` | **None** | Card count for any school (see S6) |
| Helpers: `auth_role`, `auth_school_id`, `auth_partner_id`, `auth_network_id`, `is_super_admin`, `can_read_school`, `can_manage_school`, `is_own_member`, `partner_serves_school`, `partner_is_active`, `member_audience`, `is_valid_cpf`, `only_digits`, `photo_object_member` | n/a | Read-only helpers |

The following are **service role only**: `activation_verify`, `activation_consume`, `security_log_event`, `security_rate_limit`, `security_purge`, `purge_operational_logs`. `identifier_pepper()` and `identifier_digest()` are revoked from every app role. Nothing is granted to `anon`.

### 1.5 Direct table writes allowed by RLS (surface C)

| Table | Who can write through PostgREST | Guard triggers |
| --- | --- | --- |
| `members` | `SCH` (**all columns**, rows of their own school) · `MEM` (only `photo_url` on their own row) | `members_guard_owner_update` (members only; school staff bypass it) · `members_guard_photo_review` |
| `students`, `school_employees`, `dependent_slots` | `SCH` (own school) | Kind guards |
| `dependents` | `STU` insert (own) · `SCH` update | Slot lock on approve, cancel on reject |
| `profiles` | Self (phone, avatar, `last_seen_at`, `invited → active`) · `SCH-ADM` **ALL** on profiles of their school · `SA` | `profiles_guard_owner_update` (self only) · role/tenant CHECK |
| `schools` | `SCH-ADM` (branding and operations columns) · `SA` | `schools_guard_self_update` |
| `partners`, `partner_locations`, `partner_staff` (through RPC) | `PO` (own) · `SA` | `partners_guard_owner_update`, single-primary |
| `partnerships` | `SCH-ADM` insert/update · `PO` update | `partnerships_guard` (transitions) |
| `benefits` | `PO` (own partnerships) · `SCH` moderation · `SA` | `benefits_enforce_school_rules` |
| `change_requests` | `MEM` insert (self as target) · `SCH` update | Pending cap, value-shape CHECK |
| `notifications` | Owner update (**all columns** of their own rows) | none |
| `validations`, `consents`, `audit_logs`, `security_events`, `activation_*`, `rate_limit_hits`, `member_erasures` | **No write policy**: RPC or service role only | — |

### 1.6 Page routes (RSC GET)

| Path | Roles | Query params |
| --- | --- | --- |
| `/admin`, `/admin/escolas`, `/admin/escolas/nova`, `/admin/parceiros`, `/admin/financeiro`, `/admin/seguranca`, `/admin/retencao` | `SA` | `escolas`: `busca`, `status` · `parceiros`: `busca`, `situacao` · `seguranca`: filters and page **[INFERRED]** |
| `/rede` | `SA`, network_admin (placeholder page with no data) | — |
| `/escola`, `/escola/alunos(/novo\|/codigos\|/importar)`, `/escola/funcionarios(/novo\|/importar)`, `/escola/moderacao`, `/escola/solicitacoes` | `SCH` | `alunos`, `funcionarios`: `q`, `pagina` |
| `/escola/config`, `/escola/parceiros` | `SCH-ADM` | — |
| `/parceiro`, `/parceiro/perfil`, `/parceiro/beneficios(/novo)`, `/parceiro/equipe`, `/parceiro/historico` | `PO` | `historico`: `de`, `ate`, `pagina` |
| `/validar`, `/validar/registros` | `PO`, partner_staff, `SA` | — |
| `/carteirinha`, `/beneficios`, `/beneficios/[id]`, `/historico`, `/perfil`, `/notificacoes` | `MEM` | — |
| `/dependentes` | `STU` | — |
| `/login`, `/ativar`, `/convite`, `/convite/pendente`, `/esqueci-senha`, `/redefinir-senha`, `/termos`, `/acesso-negado`, `/muitas-tentativas`, `/manutencao`, `/design-system`, `/` | `PUBLIC` | `login`: `next`, `aviso` · `muitas-tentativas`: `espera`, `voltar` · `acesso-negado`: `motivo`, `de` · `convite/pendente`: `erro` |

---

## 2. Business Rules & Domain Logic

### 2.1 Identity and authentication

- **Single login:** the user types an email or a CPF. A CPF is resolved to `profiles.email` with the service role. Every failure returns the same message: "E-mail, CPF ou senha incorretos."
- **No self sign-up** (`enable_signup=false`). Accounts come from four sources:
  1. an invite link (school admin, student or employee, partner owner);
  2. an activation code (the student or employee creates the account);
  3. `createSchool` (super admin);
  4. `invitePartner` (school admin).
- **Invite links** are generated with `generateLink` and **returned to the operator**, who shares them by WhatsApp (`wa.me`) or copy-paste. No email is sent. The link goes to `/auth/confirm?token_hash=…`, which exchanges the token on the server.
- **Password:** at least 8 characters, with no complexity rule. The self-service change requires the current password (5 tries per 15 min) and then signs out other sessions. A recovery link is valid for 30 min (`amr` timestamp).
- **"Remember me"** unchecked turns the Supabase cookies into session cookies. This is re-applied on every token refresh in the middleware.
- **Activation code:**
  - 8 characters from a 31-character alphabet (no 0, O, 1, I or L).
  - Only a hash is stored. Valid for 30 days. Regenerating replaces the code.
  - It requires the code, CPF and birth date to match an **active** member with no account yet.
- **Roles and routes:** the prefix map in `src/lib/roles.ts` fails closed. A new folder with no mapping is denied.

### 2.2 Membership rules

- **CPF:** 11 digits with a valid check digit, repeated sequences rejected. Normalized (mask stripped) by a DB trigger. Validated in both TS and SQL (`is_valid_cpf`).
- **Member code:** `PREFIX-XXXXX`. The prefix has 2–6 characters `[A-Z0-9]` and the suffix 5 characters from the same 31-character alphabet. Globally unique, generated with up to 20 random retries.
- **Plan cap:** `school_card_count` counts active students and employees (dependents are excluded) against `schools.member_limit`. The cap is enforced in the import RPC. Single inserts are **not** capped **[INFERRED]**.
- **Dependents:**
  - Up to 4 slots per student (`free_dependents` + `paid_slots` ≤ 4). Only students can hold dependents.
  - Approving a dependent locks the slot's CPF for 6 months.
  - A rejection requires a reason and cancels the dependent's member row.
  - `relationship = outro` requires a note.
- **Photo:**
  - Upload is limited to jpeg, png or webp by magic bytes, at most 5 MB, 10 per hour.
  - A new upload sends the photo back to moderation. Only the school moderates, and a rejection needs a reason.
  - The photo is served only through signed URLs (10 min). It is the only authentication factor at the counter.
- **Change requests:** only `full_name` and `cpf`, value length 1–120, a CPF value must be valid, at most 5 pending per requester. An approval applies the change to `members` atomically.
- **Import:**
  - CSV up to 2 MB and 5,000 rows (1,000 for employees). Cells are truncated to 200 characters.
  - A dry run comes before apply.
  - `upsert` never deletes. `full_sync` **suspends** active students absent from the file, which cascades to their dependents.
  - Cancelled and graduated members are "closed" and never reactivated.
  - Any row with an error blocks a `full_sync`.
- **Status cascade:** when a student becomes suspended, cancelled or graduated, their active dependents take the same status. Reactivation is not cascaded.

### 2.3 Counter validation engine (the core algorithm)

**Checks, in order** (the first failure wins):

1. **Member lookup:** by CPF or code, **only within schools that have a partnership with this partner** (any status). Anything else returns "not found", to avoid leaking existence.
2. `foto_pendente`: the photo is not approved.
3. `dependente_nao_aprovado`
4. Status and expiry:
   - `aluno_suspenso` (suspended)
   - `vinculo_encerrado` (employee dismissed)
   - `matricula_cancelada` (cancelled or graduated)
   - `carteirinha_vencida` (`valid_until` in the past)
5. `escola_inativa`, then `parceria_encerrada`
6. Benefit checks:
   - `promocao_encerrada`: status, approval, date window or audience.
   - `fora_do_horario`: weekday or time window.
7. Stock and usage limit:
   - `esgotado` (`total_pool`: `redemptions_count ≥ max_redemptions`)
   - `limite_atingido`: approved uses inside the window reach `limit_qty`.
     - `per_day`, `per_week`, `per_month` and `per_year` are calendar windows in `America/Sao_Paulo`.
     - `per_semester` runs Jan–Jun or Jul–Dec.
     - `cooldown` is a rolling window of N hours.
     - `once_ever` covers all time.
     - `limit_scope = family` pools the holder and all their dependents.
     - The response includes `next_available_at`.

**Other rules:**

- **Audience:** `alunos` covers students and their dependents (a dependent inherits the holder's audience). `funcionarios` covers employees. `todos` covers everyone.
- **Courtesy:**
  - Can override only `aluno_suspenso` and `carteirinha_vencida`.
  - Once per member, forever (partial unique index). Cancelling the use gives the courtesy back.
  - Requires `photo_confirmed`. All other rules still apply.
  - Writes an audit row and notifies every school admin.
- **Savings calculation** (`confirm_validation`):
  - `base = purchase_amount ?? partner.avg_ticket ?? 0`
  - `discount = percent → round(base × value / 100, 2)`; `fixed → min(value, base)`; `gift`, `combo → 0`
  - `saved_amount = discount`
  - `value_mode`: `estimated` if the school mode is `estimated` or no amount was typed, otherwise `real`. A school in `real` mode **requires** the amount.
  - Plausibility cap: `purchase_amount ≤ max(avg_ticket × 10, R$ 5,000)`, otherwise `valor_implausivel`.
- **Concurrency:** `SELECT … FOR UPDATE` on the benefit row serializes confirmations, so two concurrent clicks cannot both use a per-day quota. The courtesy is protected by a unique index.
- **Cancellation:** within 24 h, only by the same attendant (identified by PIN). Restores the quota and the courtesy.
- **Anti-enumeration:**
  - Every lookup is logged with an HMAC of the input.
  - More than 120 lookups per hour, or 5 misses in 15 min, per attendant **[INFERRED scope]** returns `rate_limit` and writes an audit row (`counter.scan_blocked`).
- **Attendant identity:**
  - A 4-digit PIN (bcrypt), re-verified on **every** RPC call.
  - 10 wrong PINs per partner per 15 min locks the counter.
  - `photo_confirmed` is **recorded but not required** for a normal use.
- **Partner gate:** a partner with status `paused` or `blocked` cannot open the counter and is hidden from the catalog.

### 2.4 Partners and offers

- **Offer approval:** follows the school's `promo_approval_mode` (auto or manual). In manual mode, editing the content of an approved offer sends it back to `pending`.
- **Monthly promotion cap:** at most `monthly_promo_cap` non-permanent offers per partnership per calendar month, counted under a row lock.
- **Partnership transitions:** the partner may only accept (`pending → active`) or pause (`active → paused`). Resuming and ending belong to the school. `started_at` and `ended_at` are set by the DB.
- **Partner profile:** the CNPJ has 14 digits and can only be set once. `avg_ticket` must be > 0. Images must sit in the partner's own storage folder.
- **Partner status:** only the super admin changes it, and a reason is required to pause or block. Every change is audited.

### 2.5 Retention and privacy

- A member becomes eligible after 12 months of inactivity, measured from `coalesce(valid_until, updated_at)`. Erasures run in batches of 50.
- Erasure hard-deletes the PII rows, then the storage photo, then the Auth user (only if the person has no other card).
- The tombstone keeps `HMAC(cpf)` so a returning student can be recognized. An optional `forget_completely` flag skips the tombstone.
- CPF, activation codes and rate-limit keys are all hashed with **HMAC-SHA256 plus a Vault pepper**. The counter and the CSV export show a masked CPF.
- Logs are purged daily by pg_cron: security events after 90 days, attempts after 90 days, rate-limit counters after 1 day.

### 2.6 Rate-limit engine

- `security_rate_limit` uses a **sliding-window estimate**: `estimate = previous_window × (1 − elapsed) + current_window`.
- Counters live in `rate_limit_hits`, keyed by `HMAC(bucket:key)`. It returns `{allowed, remaining, retry_after}`.
- It **fails open** when the DB is unreachable (2.5 s timeout).

| Policy | Limit | Window |
| --- | --- | --- |
| login per account / per IP | 8 / 120 | 15 min |
| password reset per account / per IP | 3 / 20 | 60 min |
| `/auth/confirm` per IP | 120 | 10 min |
| partner CSV export per user | 10 | 5 min |
| photo upload per account | 10 | 60 min |
| password change per account | 5 | 15 min |
| client error report / 404 report per IP | 20 / 30 | 10 min |
| activation (in the RPC) | 10 failures per IP · 5 failures per CPF | 15 min · 60 min |
| counter PIN (in the RPC) | 10 failures per partner | 15 min |
| counter lookups (in the RPC) | 120 per hour · 5 misses | 60 min · 15 min |

### 2.7 Third-party integrations and failure handling

| Integration | Used for | How failure is handled |
| --- | --- | --- |
| **Supabase Auth (GoTrue)** | Password sign-in, `verifyOtp`, `generateLink` (invite and magic link), `admin.createUser`, `admin.deleteUser`, `updateUser`, `resetPasswordForEmail` | `429` becomes a "wait" message. "already registered" becomes a friendly message. Other errors are logged (`app.error.data`) and a generic message is returned. **There is no transaction across Auth and Postgres**, so each flow compensates by hand (`rollbackAuthUser` is best effort and logs its own failure). |
| **Supabase Storage** | Member photos (private, signed URLs of 10 min), school and partner media (public) | Upload, then link the row, then delete the old file. If the link fails, the new file is removed. If deleting the old file fails, it is **silently left behind**. `findOrphanPhotos` exists to clean up. |
| **Supabase Vault** | Pepper for the identifier HMACs | Falls back to the `app.identifier_pepper` GUC. If both are missing, the RPC **raises**, so the counter, activation and rate limiting stop working (the limiter fails open). |
| **pg_cron** | Daily purges | Scheduled only if the extension exists. Otherwise a notice is logged and nothing runs. |
| **Vercel Cron** (optional) | `/api/retencao` | Disabled: no `vercel.json`, and the route returns `404` without the secret |
| **WhatsApp** | `wa.me` deep links built on the server | Navigation only. No API or webhook. |
| **Supabase SMTP** | Password-reset email | Its errors are ignored on purpose, to prevent account enumeration |
| **Resend** | Transactional email | **Not implemented**: env placeholder only |
| **Asaas** (payments) | Subscriptions and webhooks | **Not implemented.** No webhook endpoint exists, even though `supabase/admin.ts` names it as a future user of the admin client. |

---

## 3. Security & Resilience Audit

### 3.1 Vulnerability findings (ranked)

| ID | Severity | Finding | Where | Impact | Fix for the new project |
| --- | --- | --- | --- | --- | --- |
| **S1** | **CRITICAL [STATIC]** | **A school admin can take over any account that has no member card, including the super admin.** RLS `members_school_write` lets school staff update **every column** of their school's members, including `profile_id`, and no trigger protects it (`members_guard_owner_update` returns early for school staff). `studentAccessLink` then generates a magic link for **whichever profile `members.profile_id` points to**, sends it to `/redefinir-senha`, and hands the link to the operator. The super admin's UUID is readable by every school admin in `audit_logs` (`school.create` is written with `school_id` and `actor_id`). Chain: set `members.profile_id = <victim profile>` through PostgREST, call `studentAccessLink`, open the link, set a new password. This works on any profile with no member row: super admin, network admins, partner owners, other schools' admins. `eraseMember` would also delete that linked Auth user. | RLS `members_school_write`; `escola/alunos/actions.ts#studentAccessLink`; `audit_logs_read` | Full platform takeover | (1) Add a trigger that forbids changing `members.profile_id` except through the service role. (2) In `studentAccessLink` and `eraseMember`, check that the target profile's role is a member role and that `profile.school_id = member.school_id`. (3) Column-level `UPDATE` grants on `members`. (4) Stop exposing actor UUIDs across tenants. |
| **S2** | HIGH | **`acceptInvite` changes the password with no re-authentication.** Any logged-in session with a profile can call it (the action ID ships with the public `/convite` page). It needs no current password, has no link-age check (unlike `resetPassword`), no rate limit, and does not sign out other sessions. This bypasses the "unlocked phone" protection that `changePassword` was built for. | `(auth)/convite/actions.ts` | Account lock-out or takeover from a borrowed session | Require `profiles.status = invited` **and** `recentLinkLogin()`, then call `signOut({scope:'others'})` |
| **S3** | HIGH | **`resendPartnerInvite` lets any school with a partnership take over a partner owner who has not yet logged in.** A partner can be linked to school B by email (S6), and school B's admin can then generate a magic link to `/convite` for the partner owner invited by school A. Opening it sets the password. | `escola/parceiros/actions.ts` | Partner account takeover: staff, offers, redemption history | Only the inviting school (`partnerships.invited_by`) or the super admin may resend. Send the link by email instead of returning it to the UI. |
| **S4** | MEDIUM | **Activation binds an unverified email** (`createUser(email_confirm:true)`). A typo, or someone else's address, gives that inbox's owner control through "forgot password" (a minor's card, photo and data). It also squats the address, which blocks a later invite. | `(auth)/ativar/actions.ts` | PII exposure and account hijack | Send a verification link before activating, or keep the email unconfirmed until it is proven |
| **S5** | MEDIUM | **Counter PIN weaknesses.** The PIN is not unique per partner, so two attendants with the same PIN are ambiguous (`LIMIT 1`) and staff attribution breaks. `WEAK_PINS` only drives a UI hint and is not enforced on the server. The 4-digit space with 10 tries per 15 min gives an insider about 960 guesses per day. | `partner_add_staff` / `partner_update_staff`; `counter_authenticate` | Mis-attributed validations; cancellations by the wrong person | Enforce a unique PIN per partner (compare against the active hashes), reject weak PINs on the server, consider 6 digits |
| **S6** | MEDIUM | **Existence oracles and missing guards:** (a) `invitePartner` reveals whether an email is registered, and under which role family. (b) `request_dependent`'s unique-violation message tells a student whether a CPF exists in their school. (c) `member_erasure_lookup` is callable by **students** (`can_read_school` is true for them) and reveals whether a CPF was erased. (d) `school_card_count(uuid)` has **no authorization** and returns the card count for any school. | Various RPCs and actions | PII enumeration, business intelligence leak | Return neutral messages, restrict to `can_manage_school`, add guards |
| **S7** | MEDIUM | **Over-broad RLS write policies** (the PostgREST surface bypasses the TS validation): school staff can change `members.kind`, `valid_until` and `status` freely. A school admin can `UPDATE` or `DELETE` any profile in their school (role changes within the tenant, orphaned Auth users). Members can rewrite `title` and `body` of their own notifications. | RLS migrations `…120600`, `…3130` | Integrity loss, privilege changes inside a tenant | Column-level grants plus narrow policies. Route sensitive writes through RPCs. |
| **S8** | LOW–MED | **Unvalidated inputs:** `startsAt` and `endsAt` go straight into `new Date(...).toISOString()` (an invalid value throws `RangeError`, which becomes a 500; a valid value is parsed in the **server's time zone, UTC**, so offers shift by 3 h). `reviewDependent` and `reviewChangeRequest` take reasons with no length cap. `markRead(id)` does not check for a UUID. School and partner media trust the client-declared MIME type and land in **public** buckets. | Several actions | 500 errors, wrong offer windows, oversized rows, arbitrary bytes in a public bucket | Validate dates with zod and a time zone, cap text length, sniff magic bytes like `uploadPhoto` does |
| **S9** | LOW | CSP is **Report-Only** with `'unsafe-inline' 'unsafe-eval'`. The retention cron compares the bearer token with `!==` (not constant-time). `clientIp()` trusts the **first** `X-Forwarded-For` value, which is correct on Vercel but spoofable behind a proxy that appends. | `next.config.ts`, `api/retencao`, `lib/request.ts` | Weaker XSS defence; IP rate limits can be bypassed on other hosts | Enforce CSP with nonces, use `timingSafeEqual`, take the IP from a trusted platform header |

**Controls already in place (keep them):**

- PostgREST filter-injection escaping (`containsValue`).
- `safeReturnPath` against open redirects.
- Generic authentication errors.
- The counter PIN is kept in an AES-GCM HttpOnly `SameSite=Strict` cookie.
- The photo MIME type is sniffed from bytes, and photo URLs are signed with a short life.
- Race-safe `UPDATE … WHERE profile_id IS NULL` / `WHERE pending`.
- The admin client is `server-only` and lint-restricted.
- Every RPC is `SECURITY DEFINER` with `search_path` pinned and `EXECUTE` revoked by default.
- No raw SQL from the app. Dynamic SQL only in the migrations' `format('%s', regprocedure)`.
- No `dangerouslySetInnerHTML`.
- A test guard prevents running the suite against production.

### 3.2 Hardcoded secrets and environment assumptions

No real API key, service-role key, JWT or gateway token is committed (`.env*` is ignored, and only `.env.example` is tracked). The following items still meet the brief's flagging rule:

| Item | Location | Why it matters |
| --- | --- | --- |
| **[CRITICAL SECURITY RISK]** Known seed password (senha antiga removida — rotacionar) and counter PIN `1234`, for every seeded user including the super admin | `supabase/seed.sql`, `README.md`, `docs/PILOTO.md`, `scripts/check-supabase.mjs`, 19 test files | Running `seed.sql` on any shared or production database creates admin accounts with a public password. `AGENTS.md` forbids it, but nothing technical blocks it. **Add a guard in `seed.sql`** that aborts unless the database is local. |
| **[CRITICAL SECURITY RISK]** The **production and test Supabase project refs** are committed (`<ref-de-producao>`, `<ref-de-testes>`) | `tests/setup.ts`, `tests/env-guard.test.ts` | Not secrets (the URL is public), but they name the production target publicly and tie the test safety guard to hardcoded values. Move them to CI variables. |
| **[CRITICAL SECURITY RISK]** `COUNTER_SESSION_SECRET` **falls back to the Supabase service-role key** (scrypt with a fixed salt) | `src/lib/counter-session.ts` | The most sensitive key is reused as a cookie encryption key. Rotating it logs out every counter, and a leak of one exposes the other. Make the dedicated secret mandatory. |
| **[CRITICAL SECURITY RISK]** `NEXT_PUBLIC_SITE_URL` defaults to `http://localhost:3000` | `src/lib/env.ts` | If it is unset in production, every invite, access and reset link points to localhost over HTTP |
| **[CRITICAL SECURITY RISK]** `X-Forwarded-For` first value trusted as the client IP | `src/lib/request.ts` | Assumes Vercel's edge. On another host, every IP-based limit and the IP audit trail can be forged. |
| Hardcoded time zone `America/Sao_Paulo` | Limit windows and promotion cap in the RPCs | A multi-country product would break the quota windows |
| Local `supabase/config.toml` auth rate limits set to 1000 | `supabase/config.toml` | Dev only. The hosted project's limits are configured in its dashboard **[INFERRED]**. |
| CI build uses `placeholder-anon-key-para-build` | `.github/workflows/ci.yml` | Harmless placeholder, noted for completeness |

### 3.3 Error handling and resilience

| ID | Issue | Where | Effect | Recommendation |
| --- | --- | --- | --- | --- |
| **R1** | **No distributed transactions.** Multi-step flows across Auth, Postgres and Storage (`createSchool`, `invitePartner`, `inviteStudent`, `activateWithCode`, `createStudent`, `createEmployee`, uploads) use hand-written compensation, and the **results of the compensation calls are ignored** (`members.delete`, `undoPartner`, `consents.delete`). | Server Actions | Orphaned rows, partners or Auth users after partial failures | Move each multi-table write into one RPC (a single Postgres transaction), keep only the Auth step outside it, and add an idempotency key or outbox for the Auth side |
| **R2** | **Audit writes are separate, non-transactional and unchecked.** `audit_logs` inserts run after the mutation through the service role, and their errors are ignored. | ~15 actions | Mutations can succeed with no audit trail | Write the audit row inside the same RPC or trigger |
| **R3** | **The middleware ignores the `profiles` query error.** A transient DB failure makes `role` undefined and sends a logged-in user to `/convite/pendente`. The same bug was fixed in `getProfile()` but not here. | `src/middleware.ts` | A misleading screen during DB hiccups | Treat the error as a 503, or let the request through to the page's error boundary |
| **R4** | **[STATIC] Saving notification preferences is likely always rejected.** `profiles_guard_owner_update` allows only phone, avatar, `last_seen_at` and activation. `notification_prefs` was added later and never allowed, so the trigger raises `42501` whenever a checkbox changes. No test covers it. | `perfil/actions.ts#updateContact` + trigger | The feature is broken for members | Add `notification_prefs` to the guard's allowed columns, and add a test |
| **R5** | **[STATIC] Erasure fails for members with approved redemptions.** A CHECK conflicts with `ON DELETE SET NULL`; see DATA-ARCHITECTURE §3.2 #1. | `erase_member` | The retention and data-subject flows fail with a DB error, reported as `{ok:false}` | Fix the constraint |
| **R6** | **An uncaught `RangeError` on an invalid offer date** returns a 500 to the partner | `createBenefit` | A broken form instead of a validation message | zod `datetime` + time zone |
| **R7** | **The rate limiter and the logger fail open** (by design): when the DB is down, login, reset, export and upload lose their throttles. Only Supabase Auth's own limits remain. | `lib/security/logger.ts` | Brute-force window during an outage | Keep fail-open, but add an in-memory or edge fallback limiter (for example Upstash or Vercel KV) |
| **R8** | **Server Actions always return HTTP 200**, with errors in the body. HTTP status codes only exist on Route Handlers, the middleware and thrown errors. | All actions | Monitoring by status code misses business failures (they are only visible in `security_events`) | Keep logging `app.error.data`, and add metrics per action |
| **R9** | **A missing Vault pepper is a hard failure.** `identifier_digest()` raises, which stops the counter, activation and the rate limiter (the limiter fails open). | Migration 3130 | The whole counter goes down if the secret is lost | Add a startup health check, and include the Vault secret in the backup and restore runbook |
| **R10** | **Unhandled server errors** are captured by `instrumentation.ts#onRequestError` (with the digest shown to the user), and `requireProfile` deliberately throws on DB errors so the error boundary shows. | — | ✅ Good: keep this pattern | — |
| **R11** | **Retention runs one erasure after another**, up to 50 per request, each one doing an RPC, a storage call and an Auth call | `/api/retencao`, `erasePastDue` | Close to serverless timeout limits | Move it to a queue or background job |

### 3.4 Priorities for the new project

1. **Treat PostgREST as the public API.** Default-deny column grants, narrow RLS, and RPCs for every multi-column or multi-table business write (this fixes S1, S7, R1 and R2 together).
2. **Handle account-linking and link generation as privileged operations:** service role only, the target's role and tenant verified, and delivery by email, not returned to the operator (S1, S3).
3. **Every password-setting path** must require a recent link login or the current password, and must sign out other sessions (S2).
4. **Verify emails** before binding them to accounts (S4).
5. **Make the dedicated secrets mandatory** (counter cookie, cron, site URL), validated by zod at boot, and **block `seed.sql` outside local databases** (§3.2).
6. **Validate dates and time zones** in one place, cap every free-text field, and sniff every uploaded file (S8, R6).
7. **Keep what works:** DB-side counter engine with row locks, HMAC-peppered identifiers, generic auth errors, signed short-lived media, fail-closed route map, `onRequestError` digest correlation.

#################################################
Written for: whoever builds the new project (developers or AI agents), in English like the other two files.

I saved the audit to SPECKS/API-AND-SECURITY-AUDIT.md. I only read the code: nothing was run against a database and no code was changed, so each finding below still needs a test to confirm it.

⚠️ The most serious finding affects today's izcool pass, not just the new project. A school admin can probably take over any account that isn't a student or employee, including the super admin. Three things combine:

The database lets school staff change any column of their own members, including profile_id.
studentAccessLink then creates a login link for whatever account that member points to, and shows the link to the school admin.
The super admin's user ID is readable by every school admin in audit_logs.
This is live in the pilot, so it's worth fixing before new features. I can write the fix and its tests if you want.

What I inventoried:
The 6 route handlers and all 51 Server Actions, with who can call them, input, response and what each changes.
The middleware rules and the 47 page routes.
The ~45 database functions and table permissions any logged-in browser can call directly with the public key. That direct access is the real API, and several findings come from things the app blocks but the database allows.
Business rules: login and account creation, member rules, CSV import, counter validation checks in order, usage limits, savings calculation, courtesy, offers and partnerships, retention, and all rate limits with their numbers.
Integrations: Supabase Auth, Storage and Vault, the scheduled cleanup jobs, the optional Vercel cron, WhatsApp links and Supabase's password-reset email. Resend and the Asaas payment gateway are not implemented, and no payment webhook endpoint exists.
Other security findings:
High: acceptInvite sets a new password without the current password or a recent login link.
High: any school linked to a partner can generate a login link for a partner owner who hasn't logged in yet.
Medium: activation accepts an email nobody verified, and the owner of that inbox could take the account over via "forgot password".
Medium: staff PINs don't have to be unique or strong.
Medium: a few ways to check whether an email or CPF exists, and database write permissions that are broader than the app's own checks.
Flagged as [CRITICAL SECURITY RISK]: no real keys are committed. What I flagged:
The seed password (senha antiga removida — rotacionar) and PIN 1234, with nothing stopping seed.sql from running on production.
The production and test Supabase project IDs committed in the tests.
The counter cookie key falling back to the service-role key.
The site URL defaulting to localhost.
Trusting the X-Forwarded-For header for the client IP.
Likely bugs and reliability gaps:
Members probably can't save notification preferences: a database trigger rejects that column.
An invalid or time-zone-less offer date crashes the form or shifts the offer by 3 hours.
A brief database error in the middleware sends logged-in users to the "pending invite" page.
Multi-step flows have no real transaction, and failures in their manual undo steps and audit writes are ignored.
For the new project: the doc ends with a short priority list and the controls worth keeping.
