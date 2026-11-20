# izcool pass — Rebuild-from-Scratch Blueprint

> Snapshot date: 2026-09-26 · Synthesizes [ARCHITECTURE-AUDIT.md](ARCHITECTURE-AUDIT.md), [DATA-ARCHITECTURE.md](DATA-ARCHITECTURE.md), [API-AND-SECURITY-AUDIT.md](API-AND-SECURITY-AUDIT.md) and [SECURITY-AUDIT.md](SECURITY-AUDIT.md), cross-checked against the product intent in `docs/PRD.md` and `docs/DECISIONS.md` (D01–D60).
> **References:** `V01…V34` are security findings in SECURITY-AUDIT.md. `S1…S9` and `R1…R11` are in API-AND-SECURITY-AUDIT.md. `D##` are product decisions.
> **Scope:** business domain, workflows and capabilities only. Library quirks and UI assets are out of scope.

---

# PART 1 — Reverse-Engineered PRD

## 1. Executive Summary

**izcool pass is a verified benefits network sold as a multi-tenant SaaS to schools.** Each school gets a white-label digital student card (and a staff card). Local businesses ("partners") give members discounts, and every redemption is recorded as structured data.

| Stakeholder | Problem today | What izcool pass delivers |
| --- | --- | --- |
| **Student / family** | Paper student cards are easy to fake and unused, and discounts are informal and invisible | A card on the phone (installable PWA), a catalog of real discounts, up to 4 family members covered, and a running **"you have saved R$ X"** counter |
| **School** | Needs enrollment and retention arguments at no operational cost | "Our students saved R$ 38,400 this year": a marketing number, plus control over who holds a valid card |
| **Partner (store)** | Discount programs without verification or data | A **verified customer base** plus visit data (unique customers, recurrence, peak hours). The partner never pays (D22). |
| **Platform** | — | SaaS fee per school (R$ 50/month up to 200 cards, D21) plus **a paid dependents pack, the real business model** (D23–D26) |

**Product-defining decision (D01): no QR code.** The counter validates by **CPF or member code**, and the attendant confirms the **photo** by eye. The member needs no phone, battery or internet. That makes the photo the **only authentication factor** (D08), so photo moderation and anti-enumeration controls are core product features, not add-ons.

**The core asset is the validation log**, not the card. Every dashboard, the savings counter and the partner's value all come from it.

---

## 2. User Personas & Roles

### 2.1 Tenancy model

```
Platform (super_admin)
 └── Network / franchise (optional — hidden when absent, D02)
      └── School  ← TENANT
           ├── Card holders: students · employees (D48) · dependents (max 4 per student: 2 free + a paid pack of 2)
           └── Partnerships (N:M) ──── Partner (outside the tenant) ── locations · staff (PIN)
```

### 2.2 Role and permission matrix

Legend: ✅ full · 👁 read-only · 🔒 own records only · ❌ none

| Capability | Guest | super_admin | network_admin | school_admin | school_staff | student | dependent (≥18) | school_employee | partner_owner | partner_staff (PIN) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Login, activation, invite acceptance, recovery | ✅ | — | — | — | — | — | — | — | — | — |
| Create schools, networks, plans; set partner status | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Security console, retention and erasure, global finance | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Network consolidated view | ❌ | ✅ | 👁 (own network) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Manage members (create, import, edit, suspend) | ❌ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Send invites and activation codes | ❌ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Generate an **account-access link** for a member | ❌ | ✅ | ❌ | ✅ (step-up + audit) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Moderate photos; approve dependents and change requests | ❌ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| School configuration (branding, value mode, caps) | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Invite partners, manage partnerships | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | 🔒 accept / pause | ❌ |
| School dashboard and audit trail | ❌ | ✅ | 👁 | ✅ | 👁 (dashboard) | ❌ | ❌ | ❌ | ❌ | ❌ |
| Own card, catalog, history, notifications | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Profile: contact, preferences, password, change requests | ❌ | 🔒 | 🔒 | 🔒 | 🔒 | 🔒 | 🔒 | 🔒 | 🔒 | ❌ |
| Request dependents | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ (D48) | ❌ | ❌ |
| Partner profile, locations, offers, staff, history, export | ❌ | 👁 | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Counter: open shift, look up, confirm, courtesy | ❌ | 👁 (support) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Cancel a redemption (≤24 h) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | 🔒 own PIN | 🔒 own PIN |

**Hard boundaries (invariants):**

- A partner **never** sees a member's full CPF, email or phone. It sees photo, name, school, status, code, birth date and visit history **at that partner only** (D39, D40).
- Minors under 18 who are dependents have **no login** and appear on the holder's card (D03).
- A person may hold cards in several schools, but only **one card per school** (D49). An employee cannot hold dependents (D48).
- `partner_staff` has **no individual login**. The shift runs on the partner's authenticated device, and the PIN identifies the attendant (D14).

---

## 3. Functional Modules & Epics

Every acceptance criterion (AC) below comes from validations, constraints or edge cases **already implemented** in code or SQL, unless it is marked **[NEW]** (a rebuild requirement from the audits) or **[PLANNED]** (in the PRD but not built).

### E1 — Platform & Tenant Onboarding

- **US1.1:** As a super admin, I want to create a school together with its first coordinator, so that a new customer is live in one step.
  - AC:
    - Required fields: name (≥3 characters), unique `slug`, `member_code_prefix` (`^[A-Z0-9]{2,6}$`), plan, coordinator name and email. City, state, network and WhatsApp are optional.
    - The school starts in `trial`. `member_limit` is copied from `plan.max_members`, with a default of 200.
    - If creating the invite or the coordinator fails, the school is rolled back. A duplicate slug is reported as a field error.
    - Writes an audit row `school.create`.
    - **[NEW]** The invite is sent by email, and the whole flow runs in one transaction apart from the Auth call (idempotent).
- **US1.2:** As a super admin, I want to pause or block a partner with a reason, so that misconduct stops at every counter at once.
  - AC: the targets are active, paused and blocked. A reason is required to pause or block. Paused and blocked partners cannot open the counter and disappear from catalogs. Every change is audited with before and after.
- **US1.3 [PLANNED]:** As a super admin, I want to impersonate a user for support, with a written reason, a permanent banner, a 30-minute expiry and a full audit trail.
- **US1.4 [PLANNED]:** As a super admin, I want to enable or disable modules per school (feature flags), enforced on the server (open decision, see §3.5).

### E2 — Identity & Access

- **US2.1:** As any user, I want to sign in with my email **or** CPF and a password, so that I don't need to remember which one I registered with.
  - AC:
    - The CPF is resolved to the account email on the server.
    - Unknown account and wrong password return the **same** message.
    - Lockout after 8 attempts per account or 120 per IP in 15 min, with a wait time shown.
    - `next` is followed only if it is an internal path.
    - "Remember me" off makes it a browser-session cookie.
    - A session without a profile goes to "pending invite". The user lands on their role's home page.
- **US2.2:** As an invited user, I want to open my invite link, set a password and accept the terms, so that my account becomes active.
  - AC:
    - The link is exchanged on the server (`token_hash`, allowlisted OTP types). An expired link shows a "request a new one" page.
    - Password ≥8 characters, confirmation must match, terms checkbox required.
    - Consents are stored versioned (document version and hash, IP, user agent). The profile goes from `invited` to `active`.
    - **[NEW]** Only allowed while the status is `invited` **and** the link login is less than 30 min old (V03).
- **US2.3:** As a student without an email on file, I want to activate my card with the printed code plus my CPF and birth date.
  - AC:
    - The code is 8 characters from a 31-character alphabet with no ambiguous characters, valid for 30 days, one live code per member.
    - All three factors must match an **active** member without an account. 5 failures per CPF per hour and 10 per IP per 15 min lock the flow.
    - A generic error does not reveal which factor failed.
    - The code is consumed in the same transaction that links the account.
    - **[NEW]** The email must be verified before the account is bound (V08).
- **US2.4:** As a user who forgot my password, I want a reset link.
  - AC: the response is identical whether or not the account exists. 3 requests per account and 20 per IP per hour. The link login is valid for 30 min. On success all other sessions are signed out and the change is audited.
- **US2.5:** As a member, I want to change my password inside my profile.
  - AC: the current password is required. 5 attempts per 15 min. Failures are logged as security events. Other sessions are revoked.
- **US2.6:** As a school admin, I want to generate an access link for a student who lost access to their email.
  - AC: school_admin only. It lands on reset (or on invite if still pending). The student is notified and the action is audited. **[NEW]** The target must be a member-role profile of the **same school**, the admin must pass step-up MFA, and the link goes to the member's channel instead of being shown to the operator (V01).
- **US2.7:** As the platform, I want suspended accounts blocked everywhere at once. AC: the session is revoked and every request returns `403`. **[NEW]** RLS also denies non-active profiles (V09).
- **US2.8 [NEW]:** As a privileged user (any admin or partner owner), I must use MFA (V05).

### E3 — Member Registry

- **US3.1:** As school staff, I want to register a student individually.
  - AC:
    - Name ≥3 characters. Valid CPF (check digits, no repeated sequences). Birth date between 1900 and today. Optional email, which must be unique within the school.
    - Optional enrollment code, course, class and `valid_until`.
    - The CPF must be unique within the school. `member_code` is generated automatically.
    - If the CPF belongs to someone previously erased from this school, a "returning member" notice shows the erasure date.
- **US3.2:** As school staff, I want to register employees as card holders (D48).
  - AC: same fields as a student plus job title and department. There is no `valid_until` (the employment link ends with `dismissed`). An employee counts against the plan cap and cannot hold dependents.
- **US3.3:** As school staff, I want to import students from a CSV with a preview.
  - AC:
    - At most 2 MB and 5,000 rows (1,000 for employees). Cells truncated to 200 characters. The delimiter and header mapping are auto-detected.
    - A dry run is required before apply.
    - `upsert` updates or creates but never deletes. `full_sync` **suspends active students missing from the file** (and their dependents), and **any row error blocks a full_sync**.
    - Cancelled and graduated members are "closed" and never reactivated.
    - The plan cap is enforced, and the summary shows counts of created, updated, reactivated, unchanged, closed, suspended and failed rows, plus errors per line.
    - A role conflict (the same CPF as an employee and as a student in the same school) is rejected, never converted (D49).
    - The job is recorded and audited.
- **US3.4:** As a member, I want to request a correction of my name or CPF.
  - AC: only `full_name` and `cpf`. Value 1–120 characters. A CPF value must be valid. At most 5 pending requests per member. The target is always the requester's own card. Approval applies the change atomically, and a rejection needs a reason.
- **US3.5:** As school staff, I want to generate printable activation codes in bulk.
  - AC: up to 500 per batch, skipping members who already have access. The plaintext is shown once. Audited.
- **US3.6:** As the platform, when a student is suspended, cancelled or graduated, their active dependents must follow automatically (D18).

### E4 — Digital Card & Photo Identity

- **US4.1:** As a member, I want my white-label card showing my photo, name, school branding, member code, masked CPF, validity and status.
- **US4.2:** As a member, I want to upload my own photo.
  - AC:
    - JPEG, PNG or WebP detected from **magic bytes**, at most 5 MB, 10 uploads per hour.
    - The image is re-encoded to strip EXIF/GPS (**[NEW]** on the server, V16).
    - A new upload sends the photo back to moderation, and the previous file is deleted only after the new one is linked.
    - The photo is stored privately and served only through signed URLs (10 min).
- **US4.3:** As school staff, I want a moderation queue.
  - AC: approve, or reject with a reason from a list plus a note (≤280 characters). The member is notified and the decision is audited. **No approved photo means no discount** (D08).

### E5 — Dependents

- **US5.1:** As a student, I want to add a family member.
  - AC:
    - Student role only, with an active card.
    - Requires name, CPF, birth date and a relationship (26 kinds; `outro` requires a note).
    - The first free and unlocked slot is taken under a lock. The request starts `pending`.
    - Dependents 18 or older may get their own login (D03).
- **US5.2:** As school staff, I want to approve or reject dependent requests.
  - AC: race-safe (only pending requests change). Approval **locks the slot's CPF for 6 months** (the lock stays with the slot, not the person, D10). A rejection needs a reason and cancels the dependent's card. **[NEW]** A rejected person can be requested again (the data audit found this currently fails).
- **US5.3 [PLANNED]:** As a student, I want to buy a pack of 2 paid slots (monthly R$ 9.90 / semester R$ 49.90 / yearly R$ 89.90, cycle chosen by the school, 30-day trial) through Asaas.
  - AC: payment is confirmed by webhook before the slots open. After 2 reminders for non-payment, **only the paid dependents** are suspended, never the holder.

### E6 — Partner Network

- **US6.1:** As a school admin, I want to invite a store with only three fields (name, email, category), so that the store completes its own profile.
  - AC: a new email creates the partner, the invite and an active partnership. An email that already belongs to a partner owner links that partner. An email already used by another role is rejected. **[NEW]** An existing partner must **accept** the partnership (`pending`), and the response must not reveal what the email is registered as (V04, V12).
- **US6.2:** As a school admin, I want to pause, resume or end a partnership.
  - AC: the partner may only accept (`pending → active`) or pause. Resuming and ending belong to the school. The start and end timestamps are set by the DB. The school and partner of a partnership never change. Audited.
- **US6.3:** As a partner owner, I want to manage my profile.
  - AC:
    - The CNPJ has 14 digits and can only be set once.
    - `avg_ticket` must be between 0 and 100,000.
    - Website normalized to https. Instagram handle `^[A-Za-z0-9._]{1,30}$`.
    - Logo and cover ≤2 MB (JPEG, PNG or WebP) stored in the partner's own folder.
- **US6.4:** As a partner owner, I want to manage locations with opening hours. AC: the first location becomes primary, and there is exactly one primary at any time.
- **US6.5:** As a partner owner, I want to register attendants with a 4-digit PIN.
  - AC: unique name per store (2–60 characters). The PIN is stored hashed. An attendant is suspended, never deleted (history is kept). **[NEW]** The PIN must be unique within the store, and weak PINs are rejected on the server (V11).

### E7 — Offers & Catalog

- **US7.1:** As a partner owner, I want to create an offer for one of my school partnerships.
  - AC:
    - Title 3–80 characters.
    - Offer type from 9 values (flash sale requires start and end). Discount type percent (1–100), fixed (>0), gift or combo.
    - Audience: everyone, students (including their dependents) or employees.
    - Usage limit: unlimited, per day, per week, per month, per semester, per year, once ever, cooldown (hours required) or total pool (stock required). Quantity 1–999. Scope: member or whole family.
    - Valid weekdays (at least one), time window (start < end), date window (start < end).
    - **Approval follows the school's mode** (auto or manual). In manual mode, editing an approved offer sends it back to review.
    - **Monthly cap** on non-permanent offers per partnership (calendar month, America/Sao_Paulo), enforced under a lock.
- **US7.2:** As a member, I want to browse the catalog with search, category filters and detail pages (discount, rules, schedule, address, phone, Instagram, website).
- **US7.3 [PLANNED]:** Promotions with push notifications, capped at 2 per week per student across all partners (D17).

### E8 — Counter Validation (the core)

- **US8.1:** As an attendant, I want to open my shift with my PIN, so that every action is attributed to me.
  - AC: 4 digits. 10 failures per store per 15 min lock the counter. If the store has a staff list, the PIN must belong to the chosen person. The shift expires after 30 min idle or 12 h in total. The PIN never reaches the browser.
- **US8.2:** As an attendant, I want to type a CPF or member code and see an instant verdict with a large photo.
  - AC:
    - The search covers **only schools partnered with this store**. Anything else is "not found".
    - Checks in order: not found, photo pending, dependent not approved, suspended, employment ended, enrollment cancelled, card expired, school inactive, partnership ended, promotion ended, outside hours, sold out, limit reached (with the next available time).
    - Each lookup is logged with an HMAC of the input. More than 120 lookups per hour or 5 misses per 15 min triggers a block and a critical alert.
    - The response shows only name, code, birth date, kind, school, validity, visit number and a 10-minute signed photo URL.
- **US8.3:** As an attendant, I want to confirm the use and record the value.
  - AC:
    - The benefit row is locked and the verdict re-checked. Two concurrent confirmations cannot both consume a quota.
    - In `real` mode the purchase amount is required. The amount must be ≤ max(avg_ticket × 10, R$ 5,000).
    - Savings: percent → round(base × pct, 2); fixed → min(value, base); gift and combo → 0. The base is the typed amount, otherwise `avg_ticket`.
    - If the verdict flips to denied during confirmation, the screen turns red.
- **US8.4:** As an attendant, I want to grant a **one-time courtesy** when the only problem is administrative (suspended student or expired card).
  - AC: once per member forever (released again if that use is cancelled). "Photo checked" is required. All other rules still apply. School admins are notified and the action is audited.
- **US8.5:** As an attendant, I want to cancel a registration I made in the last 24 h, with a reason (≤280 characters). AC: same attendant only. The quota and the courtesy are restored.
- **US8.6 [PLANNED]:** Offline mode: validate against a local cache, sync later, and notify both parties when an offline validation is later invalidated (D19).

### E9 — History, Insights & Reporting

- **US9.1:** As a member, I want my history with the total saved at the top.
- **US9.2:** As a partner owner, I want the store history filtered by period (≤1 year) with CSV export.
  - AC: CPF masked. At most 5,000 rows. Values that start with a formula character are neutralized. 10 exports per 5 min.
- **US9.3:** As a school, I want a dashboard (activation, active cards, savings, usage per partner over the last 30 days, queues) computed by one aggregate query.
- **US9.4:** As a partner, I want a dashboard (validations, unique customers, recurrence).
- **US9.5:** As a super admin, I want a platform overview (schools, cards, validations, usage per school).
- **US9.6 [PLANNED]:** Monthly PDF reports, heatmaps, NPS after a validation, health score per school, anonymous benchmark for partners.

### E10 — Notifications

- **US10.1:** As a member, I want an in-app inbox (photo decisions, access-link alerts, courtesy notices) with read/unread state.
- **US10.2:** As a member, I want to choose which categories I receive (promotions, school notices, photo moderation). **[NEW]** This must actually save (the API audit found it is currently rejected by a DB trigger).
- **US10.3 [PLANNED]:** Web push within the weekly cap, and bulk messaging from the school.

### E11 — Privacy & Compliance (LGPD)

- **US11.1:** As the platform, I want versioned consent records (document type, version, hash, IP, user agent). Accepting the same version again is a no-op. Only the server writes consents.
- **US11.2:** As a super admin, I want to erase members 12 months after their enrollment ends (D56), and to process data-subject requests.
  - AC:
    - A preview is required. Batches of 50.
    - The erasure deletes the member row (and its cascades), the photo, and the Auth account if the person has no other card.
    - The redemption history remains without an owner (D58).
    - A tombstone keeps only the HMAC of the CPF (D59), with an optional "forget completely".
    - Manual in the pilot; the cron is disabled by default (D60).
- **US11.3 [NEW]:** Retention windows for audit and security logs, and PII scrubbing in every log.

### E12 — Security Operations

- **US12.1:** As a super admin, I want a security console of grouped events (403, 404, 429, auth failures, server and client errors, scan alerts, floods) with a resolve/unresolve action, a 24 h summary, and a support code (`digest`) that links an error screen to its server log.
- **US12.2:** As an operator, I want maintenance mode (503 with `Retry-After`) plus a team bypass token.

### E13 — Billing [PLANNED]

- School plan subscriptions, the dependent pack (US5.3), dunning, and a finance dashboard (MRR, ARPU, delinquency).

### 3.5 Open product decisions (to settle before the rebuild)

1. **One person with several roles** (for example a student at school A and an employee at school B, D49): the current model has one role per login. **Recommendation: role assignments** (see Part 2 §3.3-B).
2. **Per-school modules** (feature flags): the granularity and whether they are commercial or operational are undecided.
3. **Retention:** D41 (5 years, anonymized) was replaced by D56–D60 (12 months, delete plus tombstone). Confirm D56 as the rule and document how backups are handled.
4. **Network admin scope:** read-only consolidated view (current placeholder), or more.
5. Whether **school_staff** may generate access links (currently no).

---

## 4. Non-Functional Inferences

| Area | Inferred requirement | Evidence |
| --- | --- | --- |
| **Scale (per tenant)** | 200–1,000+ cards per school (plan tiers). Import 5,000 rows in one request. Export 5,000 rows. Erasure batches of 50. | Plans, `MAX_IMPORT_ROWS`, the export limit, `BATCH_LIMIT` |
| **Scale (platform)** | Target around 200 schools for R$ 10k MRR (D21 note), so **~50k–200k members and millions of validations per year** | DECISIONS "revisit" note |
| **Counter latency** | Lookup and confirm are the critical path, and the attendant waits with a customer in front of them. **Target p95 < 400 ms** server time. Needs a `members(cpf_digest)` index (missing today). | PRD §5, DATA §3.1 #1 |
| **Availability** | The counter "cannot go down". Degraded modes: an offline page (PWA), the rate limiter and logger fail open, and offline validation is planned. **Target 99.9%** during store hours. | `sw.js`, logger fail-open, D19 |
| **Concurrency** | Quota enforcement is serialized per benefit (`FOR UPDATE`), and the courtesy is guarded by a unique index | `confirm_validation` |
| **Time** | All business windows use **America/Sao_Paulo**. **[NEW]** Make the time zone configurable per school. | RPCs |
| **Security thresholds** | Login 8 per account and 120 per IP per 15 min · reset 3 and 20 per hour · activation 5 per CPF per hour and 10 per IP per 15 min · counter PIN 10 per store per 15 min · scan 120 per hour or 5 misses per 15 min · photo 10 per hour · export 10 per 5 min · password change 5 per 15 min | `rate-limit.ts`, RPCs |
| **Session** | Counter shift 30 min idle and 12 h total. Recovery window 30 min. Signed photo URL 10 min. **[NEW]** Auth cookies `HttpOnly`/`Secure`, 30-day maximum, 1 h access token. | `counter-session.ts`, `recovery.ts`, V02 |
| **Privacy** | Member retention 12 months. Security events and attempts 90 days. Rate-limit counters 1 day. **[NEW]** A retention window for audit logs. | D56, pg_cron |
| **Files** | Photos ≤5 MB, media ≤2 MB, JPEG/PNG/WebP only | Buckets and actions |
| **Maintainability** | Files of ~300 lines at most (D36). CI blocks merges on typecheck, lint, tests and build. Idempotent migrations. RLS isolation tests on day 1 (D32). | CI, DECISIONS |
| **Accessibility / UX** | Mobile-first PWA for members. WCAG AA contrast (documented deviations in `docs/UI.md`). White-label per school. | DESIGN.md, UI.md |
| **Brand** | Brand is provisional: all brand identity in one config (D34) | `config/brand.ts` |

---

# PART 2 — Architectural Gap Analysis & Strategy

## 1. System Inventory Matrix

Status legend: ✅ built · 🟡 partial · 🔴 broken or vulnerable · ⚪ not built.

| Feature / module | Current status | Technical debt / vulnerabilities | Target rebuild strategy |
| --- | --- | --- | --- |
| Role and route guard (middleware + `roles.ts`) | ✅ | DB query on every request; ignores query errors (R3); fails open when env is missing (V28) | **Keep logic.** Move the role into JWT custom claims and fail closed. |
| Session / auth cookies | 🔴 | Not `HttpOnly`/`Secure`, 400 days (V02) | **Redesign:** server-only tokens, strict cookie flags |
| Login (email or CPF) | ✅ | CPF timing oracle (V29); no CAPTCHA or MFA (V05, V21) | **Keep logic.** Add MFA, progressive CAPTCHA and constant-time resolution. |
| Invite and first access | 🔴 | `acceptInvite` sets a password without re-auth (V03); links shown to operators | **Redesign:** status + link-age gate; links delivered by email |
| Activation code | 🟡 | Unverified email bound to the account (V08); strong throttling | **Keep logic.** Add email verification. |
| Password recovery and change | ✅ | GoTrue policy not managed as code (V20) | **Keep logic.** Manage the Auth config as code. |
| Access link (school admin) | 🔴 | **CRITICAL takeover chain (V01)** | **Redesign:** a privileged use case with tenant and role checks, step-up, no link shown |
| School onboarding (super admin) | ✅ | Manual compensation, audit row outside the transaction (R1, R2) | **Keep logic.** Transactional use case plus an Auth outbox. |
| Networks | ⚪ | Placeholder page only | **Keep** the schema, build the read-only view |
| Member registry (students, employees) | ✅ | RLS lets staff edit any column (V10); two-step insert without a transaction | **Keep logic.** Write through RPCs with column grants. |
| CSV import | ✅ | Solid RPC (dry run, full_sync, cap). Two import paths duplicate code. | **Keep logic.** Unify into one import engine with a strategy per kind. |
| Change requests | ✅ | Text-typed `entity`/`field`; constraint `NOT VALID` | **Keep logic.** Enum for the field, validated constraint. |
| Activation code batches | ✅ | — | **Keep** |
| Photo upload and moderation | 🟡 | Server sniffing ✅, EXIF stripped on the client only, direct storage bypass (V16) | **Redesign pipeline:** signed upload URL + server re-encode. Keep the moderation logic. |
| White-label card | ✅ | — | **Keep** (UI) |
| Dependents (request, slots, approval) | 🟡 | A rejected person cannot be re-requested (DATA §3.2 #3); the slot snapshot does not follow policy changes | **Keep logic, fix the model:** reuse or soft-close the member row, reconcile slots |
| Dependent paid pack (Asaas) | ⚪ | Schema only (`subscriptions`) | **Build new:** billing module with a webhook and idempotency |
| Partner invite and partnerships | 🔴 | Existing partner linked without consent; cross-school resend takeover (V04); email oracle (V12) | **Redesign:** partnership acceptance flow; only the inviter may resend |
| Partner profile and locations | 🟡 | Location delete blocked by a composite FK (DATA §3.2 #2); client-declared MIME in a public bucket | **Keep logic.** Fix the FK and use the media pipeline. |
| Partner staff and PIN | 🔴 | Duplicate and weak PINs, `LIMIT 1` ambiguity (V11) | **Redesign:** `pin_digest` unique per partner, weak list on the server |
| Offers (benefits) | ✅ | Unvalidated dates and a UTC shift (V23); the enum is reused for status | **Keep logic** (rules and triggers). Own status enum, time-zone-aware dates. |
| Member catalog | ✅ | — | **Keep** |
| Counter engine (verdict, confirm, courtesy, cancel) | ✅ | **Strong design.** Missing CPF index; audit table used as a throttle store; `photo_confirmed` not required | **Keep logic (port as is)**, with the index, a dedicated throttle store, and a decision on the photo requirement |
| Counter shift session | ✅ | Key falls back to the service key (V18) | **Keep.** Mandatory dedicated secret with key rotation. |
| Redemption log (`validations`) | 🟡 | CASCADE from tenants; approved-needs-member check blocks erasure (V34); two cancel states | **Redesign constraints:** RESTRICT, a single status column, partition by month |
| Histories and CSV export | ✅ | — | **Keep** |
| Dashboards (school, partner, admin) | ✅ | Aggregation RPCs ✅ | **Keep logic.** Add materialized views when the scale requires it. |
| Notifications inbox and preferences | 🔴 | Preferences rejected by the guard trigger (R4); members can edit any column (V10) | **Keep the inbox, fix the preferences.** Read-only rows plus a mark-read RPC. |
| Push and promotions with cap | ⚪ | Schema only | **Build new** (after billing) |
| Consents | ✅ | Deleted along with the account on erasure | **Keep.** Add a `legal_documents` table and a consent tombstone. |
| Retention and erasure | 🔴 | Fails for members with approved uses (V34); can delete a wrong Auth user via V01 | **Keep the design (D56–D60), fix the constraints**, and add an end-to-end erasure test |
| Security events console | ✅ | PII through error `details` (V13) | **Keep.** Add PII scrubbing. |
| Audit log | 🟡 | Written outside the transaction, errors ignored, no retention (V14, V13) | **Redesign:** in-transaction audit, hash chain, retention |
| Rate limiting | 🟡 | DB-only, fails open, spoofable IP off Vercel (V19, V22) | **Keep the algorithm.** Add an edge limiter and a trusted IP header. |
| Maintenance mode | ✅ | — | **Keep** |
| CSP and headers | 🟡 | CSP report-only with `unsafe-inline`/`unsafe-eval` (V07) | **Redesign:** nonce-based, enforced |
| PWA (manifest, service worker) | ✅ | — | **Keep** |
| Design system and UI kit | 🟡 | Three headless kits mixed; `globals.css` workarounds | **Keep the tokens (DESIGN.md).** One headless kit. |
| Offline counter mode | ⚪ | Columns reserved | **Defer.** Design with a cache of HMAC digests. |
| Impersonation, `/admin/usuarios`, `/admin/config`, school reports, public showcase | ⚪ | — | **Build new** as scheduled in the roadmap |
| Seed and dev tooling | 🔴 | Public password, no local-only guard (V06); agent allowlist includes `db:push` (V17) | **Redesign:** local-only seed guard, random passwords, least-privilege agents |

## 2. The "Refactor vs. Rewrite" Matrix

### 2.1 Keep / refactor (stable, low-coupling logic: port with tests)

| Component (current location) | Why it is worth keeping | Refactor needed |
| --- | --- | --- |
| **Counter verdict algorithm** (`validation_verdict`, `confirm_validation`, `confirm_courtesy`, `cancel_validation`) | Correct check order, calendar windows, family scope, row locks, courtesy invariant. Battle-tested in integration tests. | Add the `cpf_digest` lookup, move throttles to `rate_limit_hits`, make the time zone a parameter, return typed errors |
| **CPF domain + `is_valid_cpf` + `cpf.ts`** | Pure logic, validated in TS and SQL | Becomes the `Cpf` value object |
| **Member code generator** (ambiguity-free alphabet) | Operationally proven (read aloud at the counter) | None |
| **Activation code design** (hash only, 30 days, 3 factors, throttle) | Sound | Add email verification |
| **CSV engine** (`csv.ts`, `csv-import.ts` parsing, delimiter detection, formula neutralization, BOM) | Pure and well tested | Merge the student and employee paths |
| **Import RPC semantics** (dry run, upsert or full_sync, closed status, cap, role conflict) | Encodes real school workflows (D11, D49) | Split into smaller functions; keep a job-errors table |
| **Offer rules** (CHECK constraints, `benefits_enforce_school_rules`, audience) | Encodes D16 and the caps precisely | Own status enum, time-zone-aware timestamps |
| **Partnership transition guard** | Correct ownership of transitions | Add the `pending` acceptance path for existing partners |
| **Rate-limit engine** (`security_rate_limit` sliding window, policy catalog) | Mathematically sound, HMAC keys | Add an edge limiter in front; keep this as the DB layer |
| **Security events model** (catalog, fingerprint deduplication, digest correlation, `onRequestError`) | Excellent operability | Add PII scrubbing |
| **Counter shift cookie** (AES-GCM, idle and absolute expiry) | Correct crypto design | Mandatory secret, key ID for rotation |
| **Guard-trigger pattern** (column allowlists on self-service updates) | Defense in depth | Replace most of them with column grants plus RPCs; keep them for invariants |
| **Composite tenant FKs `(id, school_id)`** | Makes cross-tenant rows impossible | None, and use them on more tables |
| **HMAC + Vault pepper** (`identifier_digest`) | Strong privacy primitive | Rotation runbook |
| **Retention design** (D56–D60, tombstone) | Legally reasoned | Fix the constraints |
| **Helpers:** `safeReturnPath`, `containsValue` (PostgREST escaping), `recentLinkLogin`, `tooManyRequests`, maintenance gate, session-only cookie logic | Small, correct, tested | None |
| **Brand and legal config** (`brand.ts`, `legal.ts` versioning) | D34 and D42 | Move legal texts to a `legal_documents` table and keep the hash |
| **Design tokens** (DESIGN.md, UI.md AA decisions) | Product-approved visual system | Rebuild the components on one headless kit |
| **Test assets** (RLS isolation, security, the production-guard in `tests/setup.ts`) | Encode past incidents | Port as a regression suite; move project refs to CI variables |

### 2.2 Rewrite from the ground up (structural flaws)

| Component | Structural flaw | Rewrite direction |
| --- | --- | --- |
| **Authorization surface (RLS policies + grants)** | `FOR ALL` policies with no column scoping; PostgREST allows what the UI forbids (V01, V10); suspended users still pass (V09) | Default deny: `SELECT` through narrow RLS, **all writes through RPCs / use cases**, column grants, status-aware helpers |
| **Identity model (`profiles` with one role)** | One role per login cannot represent D49; tenant columns on `profiles`; two-way link between partner and owner | `accounts` + `role_assignments(account_id, role, scope)` + `members.account_id` |
| **Data access in pages and actions** | Inline queries in 31 pages; no repository layer; hand-cast RPC results | Clean architecture: application use cases → ports → Supabase adapters. Pages only render DTOs. |
| **Multi-step Server Actions with manual compensation** | No transaction; rollback errors ignored; audit written outside (R1, R2) | One use case = one DB transaction (RPC). Auth side effects through an **outbox** with retries. |
| **Account-link generation (invite, access, resend)** | Links returned to operators; target not validated (V01, V04) | `privileged/links` use case: target role and tenant checks, MFA step-up, email delivery, audit in the transaction |
| **Session handling** | Tokens readable by JavaScript (V02) | Server-only session with `HttpOnly`/`Secure`/`Lax`; the role claim in the JWT via an Auth hook |
| **Redemption table constraints** | CASCADE deletes history; check blocks erasure; two cancel states (V34) | `RESTRICT` on tenants, a `status` enum, a `member_id` that can become null, snapshot columns, monthly partitioning |
| **Staff PIN identity** | Not unique, weak PINs allowed (V11) | `pin_digest` = HMAC(partner_id‖pin), unique per partner among active staff, weak list, attendant lockout |
| **Upload pipeline** | Checks on the app path only; public buckets trust the client MIME (V16) | Signed upload URL → server re-encode (sharp) → sniff → move to the final path; no direct client writes |
| **Audit logging** | Best effort, mutable in principle, no retention (V13, V14) | Written in the transaction, hash-chained, partitioned, with a retention policy |
| **CSP / headers** | Report-only (V07) | Nonce-based enforced CSP with `report-to` |
| **Seed and dev tooling** | Public super-admin password (V06); broad agent permissions (V17) | Local-only seed guard, random passwords, least-privilege agent allowlists |

## 3. Green-Field Technical Specifications

### 3.1 Target stack and architecture principles

**Stack:** Next.js (App Router) + TypeScript strict · Supabase (Postgres 17, Auth with MFA and a custom-claims hook, Storage, Vault, pg_cron) · Vercel (hosting, cron, firewall) · Upstash Redis (edge rate limiting) · Resend (email) · Asaas (billing) · Cloudflare Turnstile (bot challenge) · sharp (image re-encoding) · zod · Vitest + Playwright · **one** headless UI kit (react-aria through HeroUI, keeping the DESIGN.md tokens). This keeps D27, D28 and D29.

**Principles:**

1. **The browser never talks to Supabase.** All data goes through server code (RSC, actions, route handlers). Grants and RLS still assume a hostile user, because a user can always copy their own cookie.
2. **Writes are use cases.** Each one validates with zod → authorizes → runs one DB transaction (RPC) → writes audit and outbox rows in that same transaction.
3. **The database enforces invariants** (tenant composite FKs, CHECKs, status transitions). The app enforces UX.
4. **Every privileged operation lives in one module**, is reviewed as security-critical, and requires MFA step-up.
5. **Fail closed** on authorization and configuration. Fail open only for availability controls, with alerts.
6. **Files of ~300 lines at most** (D36), one bounded context per module, no cross-module imports of infrastructure.

### 3.2 Clean Architecture directory layout

```
unipass/
├─ src/
│  ├─ app/                                  # INTERFACE layer: routing + thin adapters only
│  │  ├─ (public)/                          # /, /termos, /e/[slug] (planned)
│  │  ├─ (auth)/                            # /login, /ativar, /convite, /esqueci-senha, /redefinir-senha
│  │  ├─ (member)/                          # /carteirinha, /beneficios, /historico, /dependentes, /perfil, /notificacoes
│  │  ├─ (counter)/                         # /validar, /validar/registros
│  │  ├─ (backoffice)/
│  │  │  ├─ admin/  escola/  parceiro/  rede/
│  │  ├─ api/
│  │  │  ├─ webhooks/asaas/route.ts         # signature/token + idempotency
│  │  │  └─ cron/[job]/route.ts             # retention, reconciliation, outbox (CRON_SECRET)
│  │  ├─ auth/confirm/route.ts              # OTP exchange with a state nonce
│  │  └─ _actions/                          # server-action entry points → call application use cases
│  ├─ modules/                              # BOUNDED CONTEXTS
│  │  ├─ identity/                          # accounts, role assignments, MFA, links, sessions
│  │  ├─ tenancy/                           # plans, networks, schools, school settings, modules/flags
│  │  ├─ membership/                        # members, students, employees, import, change requests, activation
│  │  ├─ card/                              # photo pipeline, moderation, card rendering data
│  │  ├─ dependents/                        # slots, requests, approvals
│  │  ├─ partners/                          # partners, locations, staff/PIN, partnerships
│  │  ├─ offers/                            # benefits, rules, catalog queries
│  │  ├─ redemption/                        # counter shift, verdict, confirm, courtesy, cancel
│  │  ├─ insights/                          # histories, dashboards, exports
│  │  ├─ notifications/                     # inbox, preferences, push (planned), outbox dispatch
│  │  ├─ privacy/                           # consents, legal docs, retention/erasure, tombstones
│  │  ├─ billing/                           # subscriptions, dependent packs, Asaas adapter
│  │  └─ security/                          # security events, audit, rate limiting, maintenance
│  │     └─ <each module>/
│  │        ├─ domain/                      # entities, value objects, policies (pure TS, no I/O)
│  │        ├─ application/                 # use cases (commands/queries), DTO schemas (zod), ports
│  │        ├─ infrastructure/              # Supabase RPC/query adapters, mappers, external clients
│  │        ├─ ui/                          # module-specific components (client/server)
│  │        └─ index.ts                     # PUBLIC API of the module (only import path allowed)
│  ├─ shared/
│  │  ├─ kernel/                            # Result/Either, AppError taxonomy, Clock, TimeZone, ids
│  │  ├─ domain/                            # Cpf, MemberCode, Money, Email, Phone, DateWindow, WeekdaySet
│  │  ├─ infrastructure/
│  │  │  ├─ supabase/ (server-user.ts, privileged.ts [server-only, lint-fenced])
│  │  │  ├─ env/ (boot schema, zod), crypto/ (aes-gcm, hmac), ip/ (trusted header)
│  │  │  ├─ ratelimit/ (edge + db), logger/ (PII scrubber), outbox/
│  │  ├─ ui/                                # design system primitives (one headless kit) + tokens
│  │  └─ config/                            # brand.ts (D34)
│  └─ middleware.ts                         # maintenance → session refresh → claim-based route guard
├─ supabase/
│  ├─ migrations/                           # idempotent, one concern each, no DROP of live data
│  ├─ sql/                                  # function sources per module (rendered into migrations)
│  ├─ policies/                             # RLS + grants spec (single source → generated tests)
│  └─ seed/local.sql                        # aborts unless the database is local; random passwords
├─ tests/
│  ├─ unit/ (domain + application)   ├─ integration/ (RPC + RLS per module)
│  ├─ authz-matrix/ (role × table × column × verb, generated)
│  ├─ security/ (one regression per V-ID)   └─ e2e/ (Playwright: onboarding, counter, erasure)
└─ .github/workflows/ (SHA-pinned; typecheck, lint, test, build, osv-scan, codeql, gitleaks)
```

**Dependency rules (enforced with lint and `dependency-cruiser`):**

- `app → modules/*/index.ts → application → domain`
- `infrastructure` implements `application` ports
- `domain` imports nothing outside `shared/kernel` and `shared/domain`
- The privileged Supabase client may only be imported by modules' `infrastructure/privileged*.ts`

### 3.3 Normalized database schema specification

Conventions:

- Every table has a UUID PK (except lookup tables), `created_at`, and `updated_at` maintained by a trigger.
- **The tenant key is carried on every child row**, with a composite FK to its parent.
- Every lifecycle has **its own enum**.
- `ON DELETE RESTRICT` by default. `CASCADE` only for pure child detail. `SET NULL` only where history must outlive the parent **and** no CHECK requires the column.
- Every FK and every hot filter column is indexed.

#### A. Tenancy

| Table | Key columns & constraints |
| --- | --- |
| `plans` | `id text PK`, `name`, `max_members int CHECK >0`, `monthly_price numeric(10,2) CHECK ≥0`, `features jsonb CHECK object`, `is_public`, `sort_order` |
| `networks` | `id`, `name`, `slug UK`, `status network_status(active, suspended, cancelled)` |
| `schools` | `id`, `network_id FK RESTRICT NULL`, `plan_id FK`, `name`, `slug UK`, `cnpj CHECK 14 digits UK NULL`, `city`, `state CHECK ^[A-Z]{2}$`, `member_code_prefix UK CHECK`, `member_limit CHECK >0`, `time_zone text DEFAULT 'America/Sao_Paulo'`, `status school_status(trial, active, suspended, cancelled)` |
| `school_settings` (1:1) | `school_id PK/FK CASCADE`, `logo_path`, `brand_color CHECK hex`, `free_dependents 0–4`, `paid_slots 0–4`, `CHECK sum ≤4`, `dependent_billing_cycle`, `value_capture_mode`, `promo_approval_mode`, `monthly_promo_cap ≥0`, `weekly_push_cap ≥0`, `whatsapp_number CHECK E.164` |
| `school_modules` (optional, decision §3.5-2) | `(school_id, module_key) PK`, `enabled`, `enabled_by`, `enabled_at` |

#### B. Identity

| Table | Key columns & constraints |
| --- | --- |
| `accounts` | `id PK = auth.users.id` (CASCADE), `full_name`, `email citext UK`, `email_verified_at`, `phone CHECK E.164`, `avatar_path`, `status account_status(invited, active, suspended)`, `notification_prefs jsonb CHECK schema`, `mfa_required bool` |
| `role_assignments` | `id`, `account_id FK CASCADE`, `role app_role`, `network_id`, `school_id`, `partner_id` (exactly one scope per role, **CHECK fail-closed**), `status`, `UK (account_id, role, scope)` · the JWT claim is built from active assignments through an Auth hook |
| `legal_documents` | `(doc_type, version) PK`, `body_hash`, `published_at`, `requires_reacceptance bool` |
| `consents` | `id`, `account_id FK RESTRICT` (anonymized on erasure, not deleted), `school_id NULL`, `(doc_type, version) FK legal_documents`, `accepted_at`, `ip inet`, `user_agent`, `UK (account_id, doc_type, version)` |
| `auth_link_requests` (outbox) | `id`, `kind(invite, access, recovery, verify)`, `target_account_id`, `requested_by`, `delivered_at`, `status` · links are never returned to the UI |

#### C. Membership

| Table | Key columns & constraints |
| --- | --- |
| `members` (supertype) | `id`, `school_id FK RESTRICT`, `kind member_kind(student, employee, dependent)`, `member_code UK CHECK format`, `account_id FK accounts NULL UK`, `full_name`, `cpf_digest text` (HMAC), `cpf_ciphertext bytea`, `birth_date CHECK range`, `email citext`, `phone`, `status member_status(active, suspended, cancelled, graduated, dismissed)`, `valid_until`, `activated_at`, `closed_at` (end of enrollment; drives retention), `UK (school_id, cpf_digest)`, `UK (id, school_id)`, `UK (school_id, email) WHERE email NOT NULL` · **index `(cpf_digest)`** for the counter |
| `member_photos` | `id`, `member_id + school_id composite FK CASCADE`, `storage_path`, `status photo_status`, `rejection_reason CHECK required if rejected`, `reviewed_by`, `reviewed_at`, `is_current bool` + partial `UK (member_id) WHERE is_current` (keeps the moderation history) |
| `student_details` | `member_id PK` + composite FK, `enrollment_code`, `course`, `class_group`, `source record_source`, `external_id`, `UK (school_id, external_id)` |
| `employee_details` | `member_id PK` + composite FK, `job_title`, `department`, `source`, `external_id`, UK as above |
| `activation_codes` | `id`, `member_id FK CASCADE UK`, `code_digest UK`, `created_by`, `expires_at`, `used_at` |
| `change_requests` | `id`, `school_id`, `member_id` (composite FK), `requester_account_id`, `field change_field(full_name, cpf)`, `requested_value CHECK`, `status review_status`, `reviewed_by`, `reviewed_at`, `reason` · index `(requester_account_id) WHERE pending` |
| `import_jobs` + `import_job_errors` | job: `school_id`, `kind(student, employee)`, `mode`, counters, `status`, `created_by` · errors: `job_id FK CASCADE`, `line`, `field`, `message` (no raw PII) |
| `member_erasures` | `id`, `school_id`, `cpf_digest`, `member_code`, `kind`, `reason erasure_reason`, `erased_by`, `erased_at`, `UK (school_id, cpf_digest)` |

#### D. Dependents

| Table | Key columns & constraints |
| --- | --- |
| `dependent_slots` | `id`, `holder_member_id + school_id composite FK`, `slot_index 1..4`, `slot_type(free, paid)`, `cpf_locked_until`, `subscription_id FK NULL`, `UK (holder_member_id, slot_index)` · trigger: the holder's kind must be student · a job **reconciles slots** when school settings change |
| `dependent_links` | `member_id PK` (the dependent's card) + composite FK, `slot_id FK RESTRICT`, `holder_member_id` composite FK, `relationship`, `relationship_note CHECK`, `status dependent_status(pending, approved, rejected, removed)`, `decided_by`, `decided_at`, `rejection_reason CHECK`, partial `UK (slot_id) WHERE status IN (pending, approved)` · **re-requesting a rejected person reuses their member row** |

#### E. Partners & offers

| Table | Key columns & constraints |
| --- | --- |
| `partner_categories` | `id text PK`, `name`, `icon`, `sort_order` |
| `partners` | `id`, `legal_name`, `trade_name`, `cnpj CHECK UK NULL`, `category_id FK`, `description`, `logo_path`, `cover_path`, `phone`, `whatsapp`, `instagram CHECK`, `website CHECK ^https://`, `avg_ticket CHECK (0, 100000)`, `status partner_status(pending, active, paused, blocked)` · ownership comes **only** from `role_assignments` (no back-pointer) |
| `partner_locations` | `id`, `partner_id FK CASCADE`, `UK (id, partner_id)`, address fields, `lat`, `lng`, `opening_hours jsonb CHECK schema`, `is_primary` + partial UK |
| `partner_staff` | `id`, `partner_id FK RESTRICT`, `location_id NULL`, `display_name`, `pin_digest` (HMAC(pepper, partner_id‖pin)), `status staff_status(active, suspended)`, `failed_attempts`, `locked_until`, `UK (partner_id, display_name)`, **partial `UK (partner_id, pin_digest) WHERE status = active`** |
| `partnerships` | `id`, `school_id FK RESTRICT`, `partner_id FK RESTRICT`, `status partnership_status(pending, active, paused, ended)`, `invited_by`, `accepted_by`, `started_at`, `ended_at`, `UK (school_id, partner_id)`, **`UK (id, school_id, partner_id)`** (composite target) |
| `benefits` | `id`, `partnership_id` + `(partnership_id, school_id, partner_id)` composite FK, `title`, `description`, `terms`, `offer_type`, `discount_type`, `discount_value`, `audience`, `limit_rule`, `limit_qty`, `limit_scope`, `cooldown_hours`, `valid_weekdays smallint[]`, `valid_from_time`, `valid_to_time`, `starts_at`, `ends_at`, `max_redemptions`, `redemptions_count CHECK ≤ max`, `approval_status review_status`, `status benefit_status(draft, active, paused, archived)`, all current CHECKs · a nightly job reconciles `redemptions_count` |

#### F. Redemption (core facts)

| Table | Key columns & constraints |
| --- | --- |
| `redemptions` (rename of `validations`; **partitioned by month on `created_at`**) | `id`, `school_id FK RESTRICT`, `partner_id FK RESTRICT`, `location_id` + composite `(location_id, partner_id)`, `benefit_id` + composite `(benefit_id, school_id, partner_id)` → **guarantees consistency across tenants**, `member_id FK SET NULL` (**no CHECK that requires it**), snapshot columns `member_kind`, `member_code`, `staff_id FK RESTRICT`, `method`, `status redemption_status(approved, denied, cancelled, offline_invalidated)`, `deny_reason`, `CHECK status = denied ⇔ deny_reason NOT NULL`, amounts ≥0, `value_mode`, `photo_confirmed`, `courtesy` + `courtesy_reason`, `cancelled_by`, `cancelled_at`, `cancel_reason`, **`CHECK (status = cancelled) = (cancelled_at IS NOT NULL)`**, offline columns (reserved) · indexes: `(member_id, benefit_id, created_at) WHERE approved`, `(school_id, created_at)`, `(partner_id, created_at)`, `(staff_id, created_at)`, full `(member_id)`, partial courtesy `UK (member_id) WHERE courtesy AND status = approved` |
| `redemption_attempts` | `id`, `staff_id`, `partner_id`, `input_digest`, `method`, `found`, `ip`, `created_at` · purged after 90 days |

#### G. Notifications, billing, security

| Table | Key columns & constraints |
| --- | --- |
| `notifications` | `id`, `account_id`, `school_id NULL`, `kind notification_kind`, `title`, `body`, `deep_link CHECK internal path`, `is_push`, `sent_at`, `read_at` · members update only through a `mark_read` RPC |
| `push_subscriptions` | as today (build only with the push feature) |
| `outbox` | `id`, `topic`, `payload jsonb`, `status`, `attempts`, `next_attempt_at` · emails, Auth side effects, notifications |
| `subscriptions` | `id`, `kind(school_plan, dependent_pack)`, `school_id`, `holder_member_id`, `payer_account_id`, `gateway`, `gateway_customer_id`, `gateway_subscription_id UK`, `amount`, `cycle`, `status`, `trial_ends_at`, `current_period_end`, `cancelled_at` + shape CHECKs |
| `payments` | `id`, `subscription_id FK`, `gateway_payment_id UK`, `amount`, `status`, `due_date`, `paid_at` |
| `webhook_events` | `id`, `provider`, `event_id UK` (idempotency), `payload_digest`, `received_at`, `processed_at`, `status` |
| `audit_logs` (**partitioned by month**) | `id`, `actor_account_id`, `actor_role`, `school_id`, `partner_id`, `action audit_action` (enum or lookup), `entity`, `entity_id`, `before`, `after` (PII-scrubbed), `justification`, `ip`, `prev_hash`, `row_hash` · written only inside use-case transactions · retention per action class |
| `security_events` | as today, plus a scrubbed `metadata` · index `(actor_id)` |
| `rate_limit_hits` | as today (DB layer behind the edge limiter) |

**Required indexes beyond PKs and UKs:** every FK column. `members(cpf_digest)`. `members(school_id, kind, full_name)`. `redemptions` as listed above. `audit_logs(partner_id, action, created_at)`. `change_requests(member_id)`. `dependent_links(slot_id)` (full). `notifications(account_id, created_at)`.

### 3.4 Environment variables

| Variable | Scope | Required | Purpose / rule |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | yes | Publishable key (server use only in practice) |
| `SUPABASE_SECRET_KEY` | server | yes | Service role. Imported only by `shared/infrastructure/supabase/privileged.ts`. |
| `NEXT_PUBLIC_SITE_URL` | public | **yes in prod** (https) | Canonical origin for links (no localhost default in prod, V25) |
| `APP_ENV` | server | yes | `local`, `test` or `production`. Drives fail-closed checks and seed guards. |
| `COUNTER_SESSION_KEYS` | server | yes | JSON map `{kid: base64(32B)}` + `COUNTER_SESSION_ACTIVE_KID`. **No fallback** (V18). |
| `CRON_SECRET` | server | yes (if crons are on) | Bearer secret for `/api/cron/*`, compared in constant time |
| `TRUSTED_IP_HEADER` | server | yes | For example `x-vercel-forwarded-for` (V19) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | server | yes | Edge rate limiter |
| `TURNSTILE_SITE_KEY` (public), `TURNSTILE_SECRET_KEY` | mixed | yes | Progressive bot challenge |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | server | yes | Transactional email (invites, links, verification, notices) |
| `ASAAS_API_KEY`, `ASAAS_ENV` (`sandbox`/`production`), `ASAAS_WEBHOOK_TOKEN` | server | when billing ships | Billing + webhook authentication |
| `MAINTENANCE_MODE`, `MAINTENANCE_RETRY_AFTER`, `MAINTENANCE_BYPASS_TOKEN` (≥24 chars) | server | no | Maintenance gate |
| `CSP_REPORT_URI` | server | no | CSP `report-to` endpoint |
| `SENTRY_DSN` or `OTEL_EXPORTER_OTLP_ENDPOINT` | server | recommended | Error and trace export (PII-scrubbed) |
| `DEFAULT_TIME_ZONE` | server | no (default `America/Sao_Paulo`) | Fallback when a school has no time zone set |
| `SUPABASE_DB_URL`, `ALLOWED_TEST_PROJECT_REFS` | CI and tests only | tests | Integration tests plus the production guard (no hardcoded refs, V26) |

**Not environment variables:** the identifier pepper (**Supabase Vault**), the Auth settings (managed as code with `config.toml` and the Management API), and brand values (`shared/config/brand.ts`).

### 3.5 Third-party API boundaries

| Provider | Boundary (adapter location) | Direction | Contract & failure policy |
| --- | --- | --- | --- |
| **Supabase Auth** | `identity/infrastructure/auth-*.ts` | outbound | Sign in, MFA (TOTP/WebAuthn), `generateLink` through the **outbox** only, `admin.createUser` (unconfirmed until email verification), `signOut(global)` on suspension. A custom access-token hook injects role assignments. Failures return typed errors, and the outbox retries with backoff. |
| **Supabase Postgres (PostgREST/RPC)** | `*/infrastructure/*.repo.ts` | outbound (server only) | Reads through RLS with the user's JWT. **Writes through RPCs only.** Privileged RPCs run with the service role from the privileged module. |
| **Supabase Storage** | `card/infrastructure/media.ts` | outbound | Signed **upload** URLs to a quarantine path → server re-encode (sharp) → final private path. Signed **read** URLs, 10 min. No direct client writes. |
| **Supabase Vault / pg_cron** | SQL | internal | Pepper storage; purges and reconciliation jobs (with a fallback trigger through `/api/cron`) |
| **Resend** | `notifications/infrastructure/email.ts` | outbound (outbox) | Templates for invite, access link, verification, reset and notices. On 5xx: retry. On a hard bounce: mark the channel invalid and alert the school. |
| **Asaas** | `billing/infrastructure/asaas.ts` + `app/api/webhooks/asaas` | both | Customers, subscriptions, payments. Webhooks are authenticated by token, **idempotent via `webhook_events.event_id`**, and processed in a transaction. After 2 missed-payment reminders, only the paid dependents are suspended. |
| **Cloudflare Turnstile** | `security/infrastructure/turnstile.ts` | outbound | Verified on the server after N failures on login, activation, reset and confirm. If it is unavailable, fall back to stricter limits. |
| **Upstash Redis** | `shared/infrastructure/ratelimit/edge.ts` | outbound | Edge sliding window. If unavailable: authentication endpoints **fail closed** unless the DB limiter is reachable, and an alert is raised. |
| **Vercel** | platform | — | Hosting, cron (`/api/cron/*` with `CRON_SECRET`), Firewall / BotID, trusted IP header |
| **WhatsApp** | `notifications/domain/whatsapp.ts` | deep link only | `wa.me` links built on the server (no API). Meta Cloud API stays in the backlog. |
| **Observability** (Sentry / OTel) | `shared/infrastructure/logger` | outbound | PII scrubber (CPF, email, phone regexes) before export; the digest correlates with `security_events` |

### 3.6 Suggested delivery sequence (vertical slices, D46)

1. **Foundation:** repo, CI security gates, env boot schema, identity (accounts, role assignments, MFA, strict cookies), tenancy, authorization matrix tests.
2. **Slice 1 (pilot parity):** school onboarding → member registry and import → activation, invite and email verification → photo pipeline and moderation → partner invite, acceptance, profile and staff PIN → offers → **counter engine** → histories.
3. **Slice 2:** dependents (free), dashboards, notifications, privacy (consents, erasure with an end-to-end test), security console.
4. **Slice 3:** billing (dependent pack via Asaas), promotions and push with the weekly cap, school reports.
5. **Slice 4:** offline counter, impersonation, network dashboard, modules per school, public showcase, PDF reports.
6. **Before go-live:** external pentest with every V-ID as a regression case, a load test of the counter (p95 target), and legal review of the 6 documents (D43).

######################################
Written for: the team (or AI agents) building the new izcool pass, as the capstone of the four earlier SPECKS files.

I saved the blueprint to SPECKS/REBUILD-BLUEPRINT.md. It combines the four audits with the product intent in docs/PRD.md and the decision log (D01–D60). Where the code and those docs disagreed, I followed the code and flagged the difference. No code was changed.

PRD – summary and roles: the value for each stakeholder, the "no QR code, photo is the only proof" decision, and a permission matrix for guests plus the 9 roles, with the hard limits (e.g. partners never see full CPF, email or phone).
PRD – 13 epics:
Built: onboarding, identity, member registry and import, card and photo, dependents, partner network, offers, the counter, history and dashboards, notifications, privacy, security operations.
Planned, not built: billing.
Each epic has user stories. Acceptance criteria come from rules already in the code, and are tagged [NEW] where the audits found a fix is needed or [PLANNED] where the PRD describes something not built yet.
PRD – open decisions: 5 questions to settle before rebuilding:
letting one person hold several roles;
per-school modules;
which retention rule wins: the old 5-year rule or the newer 12-month one;
what a network admin can see;
whether school staff can generate access links.
PRD – non-functional targets: estimated scale, a counter response-time target (p95 < 400 ms), availability, all the rate limits, session times, retention windows, file limits and maintainability rules.
Inventory: about 40 features, each with its current status, the problems and vulnerability IDs attached to it, and a keep, redesign or build-new decision.
Keep vs rewrite:
Keep and port with tests: the counter validation logic, CPF and member-code rules, CSV import, offer rules, the rate-limit engine, security event logging, the counter cookie encryption and the retention design.
Rewrite: database access rules, the login/role model, the scattered database queries, multi-step actions without transactions, how access links are generated, cookie handling, the redemption table's constraints, staff PINs, file uploads, audit logging and the CSP.
Target tech spec:
Next.js + Supabase stays, with the browser never talking to Supabase directly and every write going through one database transaction.
A layered folder layout with one folder per business area.
A cleaned-up database schema with the audit fixes built in.
The full list of environment variables.
The limits and failure rules for each outside service (Supabase, Resend, Asaas, Turnstile, Upstash, Vercel, WhatsApp).
A delivery order built from end-to-end slices.
Most consequential design change: today each login has exactly one role. The blueprint replaces that with separate accounts and role assignments, so the same person can be an employee at one school and a student at another. That is open decision #1, so please confirm it before the new schema is built.
The SPECKS folder now has all five documents.
