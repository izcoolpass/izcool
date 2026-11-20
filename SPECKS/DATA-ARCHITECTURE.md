# izcool pass v2 — Data Architecture (Reverse-Engineered)

> Snapshot date: 2026-09-26 · Companion to [ARCHITECTURE-AUDIT.md](ARCHITECTURE-AUDIT.md).
> **Source of truth used:** the 40 SQL migrations in `supabase/migrations/` (~11.7k lines, Postgres 17 on Supabase), read in order so later `ALTER`s override the baseline. First-party TypeScript was consulted only to find relationships the app enforces in code. The generated `src/types/database.ts` and all vendor code were **excluded**.
> **Tags:**
>
> - **[APPLICATION-LEVEL RELATIONSHIP]**: the link exists only in code (TS or a PL/pgSQL RPC). No DB constraint enforces it.
> - **[INFERRED]**: not confirmed by DDL.
> - **[LIKELY BUG]**: a problem found by reading the code. It was not reproduced at runtime.

---

## 0. Model at a glance

| Aspect | Design choice |
| --- | --- |
| Engine | PostgreSQL 17 (Supabase) + Supabase Auth (`auth.users`) + Supabase Storage (3 buckets) + Supabase Vault (HMAC pepper) + `pg_cron` |
| Access | No ORM. PostgREST (`supabase-js`) under **RLS on every table**. Business rules live in `SECURITY DEFINER` PL/pgSQL RPCs. |
| Tenancy | `schools` is the tenant. `networks` is an optional parent. `partners` sit **outside** the tenant and connect through `partnerships` (N:M). |
| Identity | `auth.users` 1:1 `profiles` (role + tenant link, enforced by a CHECK per role). |
| Card holders | **Class-table inheritance:** the `members` supertype plus the `students` / `school_employees` / `dependents` subtypes, with the `kind` discriminator. |
| Core fact table | `validations` (benefit redemptions at a partner counter). Declared **append-only**: there is no UPDATE policy, and cancelling changes a status instead of deleting. |
| Keys | UUID v4 (`gen_random_uuid()`) everywhere, except for the lookup tables `plans` and `partner_categories` (text PK) and `rate_limit_hits` (composite natural PK). |
| Custom domain | `public.cpf`: 11 digits with a valid check digit, normalized by trigger. |
| PII strategy | Plaintext CPF only in `members` / `profiles`. Every log or attempt table stores an HMAC-SHA256 digest (`identifier_digest()`, pepper kept in Vault). |
| Audit columns | `created_at` everywhere. `updated_at` is maintained by the `set_updated_at()` trigger on 16 tables. `school_employees` has the column but **no trigger**, so its `updated_at` never changes. |

Entity count: **30 tables** in `public`, plus `auth.users` (external) and 3 storage buckets.

---

## 1. Entity-Relationship Breakdown

Notation: **PK** primary key · **FK → target (ON DELETE)** · **UK** unique · `CHK` check constraint.

### 1.1 Tenancy & commercial

#### `plans`: commercial tiers (lookup)

- **PK** `id text`
- Attributes: `name`, `max_members int` (renamed from `max_students`; counts students + employees), `monthly_price numeric(10,2)`, `features jsonb`, `is_public bool`, `sort_order`, timestamps.
- Relationships: 1:N → `schools`.

#### `networks`: franchise / school network (optional level)

- **PK** `id uuid` · **UK** `slug`
- Attributes: `name`, `logo_url`, `status school_status`, timestamps.
- Relationships: 1:N → `schools` (optional), 1:N → `profiles` (`network_admin`).

#### `schools`: **the tenant**

- **PK** `id uuid` · **UK** `slug`
- **FK** `network_id → networks (SET NULL)`, `plan_id → plans (NO ACTION)`
- Identity: `name`, `cnpj`, `city`, `state char(2)`.
- White-label: `logo_url` (storage path), `brand_color` (`CHK` hex).
- Member code: `member_code_prefix` (`CHK ^[A-Z0-9]{2,6}$`).
- Commercial: `member_limit int` (renamed from `student_limit`; copied from the plan at creation).
- Dependents policy: `free_dependents` 0–4, `paid_slots` 0–4, `CHK free + paid ≤ 4`, `dependent_billing_cycle`.
- Operations: `value_capture_mode`, `promo_approval_mode`, `monthly_promo_cap ≥ 0`, `weekly_push_cap ≥ 0`, `whatsapp_number`.
- `status school_status` (trial / active / suspended / cancelled), timestamps.
- Indexes: `network_id` (partial), `status`.
- Relationships: 1:N with almost every tenant table; N:M ↔ `partners` via `partnerships`.

#### `subscriptions`: billing (Asaas); **no app code uses it yet**

- **PK** `id` · **UK** `(gateway, gateway_sub_id)`
- **FK** `payer_profile_id → profiles (SET NULL)`, `school_id → schools (CASCADE)`, `holder_member_id → members (CASCADE)`
- Attributes: `kind subscription_kind` (school_plan | dependent_pack), `gateway`, `gateway_customer_id`, `amount`, `cycle`, `status subscription_status`, `trial_ends_at`, `current_period_end`, `cancelled_at`.
- `CHK` shape per kind: a `school_plan` needs `school_id` and no holder. A `dependent_pack` needs a holder and a payer.
- Relationships: 1:N → `dependent_slots.subscription_id`.

### 1.2 Identity & access

#### `auth.users`: external (Supabase Auth)

- 1:1 → `profiles` (`profiles.id` FK, **CASCADE**).

#### `profiles`: role and tenant link for each login

- **PK/FK** `id → auth.users (CASCADE)`
- **FK** `school_id → schools (CASCADE)`, `network_id → networks (CASCADE)`, `partner_id → partners (CASCADE)`
- Attributes: `role user_role` (9 values), `full_name`, `cpf cpf` (**UK** partial, global), `email citext` (**UK** partial, global), `phone`, `avatar_url`, `status profile_status` (invited / active / suspended), `last_seen_at`, `notification_prefs jsonb`, timestamps.
- `CHK profiles_tenant_matches_role`: each role requires exactly its tenant column, with `else false` (fail-closed).
  - `super_admin` has none.
  - `network_admin` has `network_id`.
  - `school_*`, `student` and `dependent` have `school_id`.
  - `partner_*` have `partner_id`.
- Indexes: `school_id`, `partner_id`, `role`.
- Relationships: 1:0..1 → `members.profile_id` (partial UK). 1:N to the actor columns of logs, consents, notifications, push subscriptions and change requests.

#### `consents`: versioned acceptance of legal documents (LGPD)

- **PK** `id` · **UK** `(profile_id, doc_type, doc_version)`
- **FK** `profile_id → profiles (CASCADE)`, `school_id → schools (SET NULL)`
- Attributes: `doc_type consent_doc` (7 docs), `doc_version`, `doc_hash`, `accepted_at`, `ip inet`, `user_agent`.
- Writes go through the service role only (the INSERT policy was dropped). **[APPLICATION-LEVEL RELATIONSHIP]** `doc_version` and `doc_hash` point to the versioned texts in `src/config/legal.ts`.

#### `notifications`: in-app inbox

- **PK** `id` · **FK** `profile_id → profiles (CASCADE)`, `school_id → schools (CASCADE)`
- Attributes: `kind text` (free text), `title`, `body`, `deep_link`, `is_push`, `read_at`, `sent_at`.
- Indexes: `(profile_id, created_at desc)`, unread partial, push-window partial.

#### `push_subscriptions`: Web Push endpoints; **unused by app code**

- **PK** `id` · **UK** `endpoint` · **FK** `profile_id → profiles (CASCADE)` · `keys jsonb`, `device`, `last_used_at`.

#### `activation_codes`: printed one-time codes for self-activation

- **PK** `id` · **UK** `member_id`, `code_hash` (sha256 of the normalized code)
- **FK** `member_id → members (CASCADE)`, `created_by → profiles (SET NULL)`
- Attributes: `expires_at` (default +30 days), `used_at`.
- 1:0..1 with `members`. Regenerating overwrites the row through an upsert.

#### `activation_attempts`: throttle log for the public `/ativar` screen (no FKs, no policies)

- **PK** `id` · `ip inet`, `cpf_hash` (HMAC), `success`, `created_at`.
- Indexes: `(ip, created_at desc)` partial, `(cpf_hash, created_at desc)`.

### 1.3 Membership (card holders)

#### `members`: **supertype** for every card holder (D30)

- **PK** `id` · **UK** `member_code` (global), `(school_id, cpf)`, `(id, school_id)` (the target for composite FKs), `profile_id` (partial), `(school_id, email)` (partial)
- **FK** `school_id → schools (CASCADE)`, `profile_id → profiles (SET NULL)`, `photo_reviewed_by → profiles (SET NULL)`
- Attributes:
  - `kind member_kind` (student | dependent | employee).
  - `member_code` (`CHK ^[A-Z0-9]{2,6}-[A-Z0-9]{5}$`; set by trigger).
  - `full_name`, `cpf cpf NOT NULL`, `birth_date` (`CHK` sane range), `email citext`, `phone`.
  - Photo: `photo_url` (storage path), `photo_status`, `photo_rejection_reason`, `photo_reviewed_at`, `photo_updated_at`.
  - `status member_status` (active | suspended | cancelled | graduated | dismissed), `valid_until date`, `activated_at`, timestamps.
- Indexes: `(school_id, status)`, `(school_id, cpf)` (duplicates the UK), photo queue partial, `(school_id, kind, full_name)`.
- Relationships:
  - 1:0..1 → `students`, `school_employees`, `dependents` (as the dependent).
  - 1:N → `dependents` and `dependent_slots` (as the holder).
  - 1:0..1 → `activation_codes`.
  - 1:N → `change_requests` (target) and `validations`.

#### `students`: subtype (kind = student)

- **PK/FK** `member_id → members (CASCADE)` + composite **FK** `(member_id, school_id) → members(id, school_id)`
- **FK** `school_id → schools (CASCADE)` · **UK** `(school_id, external_id)`
- Attributes: `enrollment_code`, `course`, `class_group`, `source record_source`, `external_id` (school ERP id).
- The `AFTER INSERT` trigger creates the holder's `dependent_slots`.

#### `school_employees`: subtype (kind = employee)

- **PK/FK** `member_id` + composite FK `(member_id, school_id)` · **UK** `(school_id, external_id)`
- Attributes: `job_title`, `department`, `source`, `external_id`.
- A trigger rejects rows whose member is not `kind = employee`.

#### `dependent_slots`: the holder's 4 fixed seats (the 6-month CPF lock lives on the slot, D10)

- **PK** `id` · **UK** `(holder_member_id, slot_index)`
- **FK** `holder_member_id → members (CASCADE)` + composite `(holder_member_id, school_id)`, `school_id → schools (CASCADE)`, `subscription_id → subscriptions (SET NULL)`
- Attributes: `slot_index 1..4`, `slot_type` (free | paid), `cpf_locked_until`.
- A trigger requires the holder to be a `student`.

#### `dependents`: subtype (kind = dependent) plus the approval workflow

- **PK/FK** `member_id` + composite `(member_id, school_id)`
- **FK** `slot_id → dependent_slots (RESTRICT)`, `holder_member_id → members (CASCADE)` + composite `(holder_member_id, school_id)`, `approved_by → profiles (SET NULL)`
- Attributes:
  - `relationship` (26-value enum). `relationship_note` is required by `CHK` when the relationship is `outro`.
  - `approval_status`, `approved_at`, `rejection_reason` (required by `CHK` when rejected), `requested_at`.
- **UK (partial)** `slot_id WHERE approval_status <> 'rejected'`: one live dependent per slot, with history kept.
- A trigger requires the holder to be a `student`.

#### `change_requests`: a student asks for a change, the school reviews it

- **PK** `id` · **FK** `school_id → schools (CASCADE)`, `requester_id → profiles (CASCADE)`, `target_member_id → members (CASCADE)`, `reviewed_by → profiles (SET NULL)`
- Attributes: `entity text`, `field text`, `current_value`, `requested_value`, `status`, `reviewed_at`, `reason`.
- `CHK (NOT VALID)`: `field ∈ {full_name, cpf}`, the value is 1–120 characters, and a CPF value must be valid.
- **[APPLICATION-LEVEL RELATIONSHIP]** `entity` + `field` name a column of `members` as text. `review_change_request()` applies it.

#### `import_jobs`: CSV import run log

- **PK** `id` · **FK** `school_id → schools (CASCADE)`, `created_by → profiles (SET NULL)`
- Attributes: `filename`, `mode` (upsert | full_sync), `status`, counters (`total`, `created`, `updated`, `suspended`, `failed`), `error_report jsonb`, `started_at`, `finished_at`.
- Written synchronously by `school_import_members` / `school_import_employees` in the same transaction. The `pending` / `processing` states are never used **[INFERRED]**.

#### `member_erasures`: retention tombstone (no PII)

- **PK** `id` · **UK** `(school_id, cpf_digest)` · **FK** `school_id → schools (CASCADE)`, `erased_by → profiles (SET NULL)`
- Attributes: `cpf_digest` (HMAC), `member_code`, `kind`, `erased_at`, `reason text` (`CHK` retencao | pedido_titular).
- **[APPLICATION-LEVEL RELATIONSHIP]** Links a future `members` row to a former one by `identifier_digest(cpf)`.

### 1.4 Partners & offers

#### `partner_categories`: lookup

- **PK** `id text` · `name`, `icon`, `sort_order`. 1:N → `partners`.

#### `partners`: stores and brands (outside the tenant)

- **PK** `id` · **FK** `category_id → partner_categories (SET NULL)`, `owner_profile_id → profiles (SET NULL)`
- Attributes:
  - `legal_name`, `trade_name`, `cnpj` (`CHK` 14 digits, **not unique**), `description`.
  - Media and contact: `logo_url`, `cover_url`, `phone`, `whatsapp`, `instagram`, `website`.
  - `avg_ticket` (`CHK > 0`), `status partner_status` (pending | active | paused | blocked).
- Indexes: `category_id`, `status`.

#### `partner_locations`: store addresses

- **PK** `id` · **UK** `(id, partner_id)`, partial UK `(partner_id) WHERE is_primary` · **FK** `partner_id → partners (CASCADE)`
- Attributes: `label`, `address`, `city`, `state`, `postal_code`, `lat`, `lng`, `opening_hours jsonb`, `is_primary`.
- A trigger keeps exactly one primary location per partner.

#### `partner_staff`: counter attendants identified by a 4-digit PIN (bcrypt)

- **PK** `id` · **UK** `(partner_id, display_name)` · **FK** `partner_id → partners (CASCADE)`, `location_id → partner_locations (SET NULL)`
- Attributes: `pin_hash`, `status profile_status`, `last_used_at`.
- Never deleted: validations reference it with `RESTRICT`, and a staff member leaves by being set to `suspended`.

#### `partnerships`: **N:M school ↔ partner**

- **PK** `id` · **UK** `(school_id, partner_id)` · **FK** `school_id → schools (CASCADE)`, `partner_id → partners (CASCADE)`, `invited_by → profiles (SET NULL)`
- Attributes: `status partnership_status` (pending | active | paused | ended), `started_at`, `ended_at` (both stamped by trigger).
- Indexes: `(school_id, status)`, `(partner_id, status)`.

#### `benefits`: offers, scoped to a partnership (so to one school)

- **PK** `id` · **FK** `partnership_id → partnerships (CASCADE)`, `created_by → profiles (SET NULL)`
- Content: `title`, `description`, `terms`.
- Offer: `offer_type` (9 values), `discount_type` (percent | fixed | gift | combo), `discount_value`, `audience` (todos | alunos | funcionarios).
- Usage limit: `limit_rule` (9 values), `limit_qty > 0`, `limit_scope` (member | family), `cooldown_hours`.
- Validity window: `valid_weekdays smallint[]`, `valid_from_time`, `valid_to_time`, `starts_at`, `ends_at`.
- Stock: `max_redemptions`, `redemptions_count` (a counter cache).
- Moderation: `approval_status`, `status partner_status`.
- 8 `CHK`s:
  - `valid_weekdays` is not empty and only holds values 0–6.
  - The time window is ordered, and the date window is ordered.
  - A `cooldown` limit needs `cooldown_hours`.
  - A `total_pool` limit needs `max_redemptions`.
  - A percent discount is between 0 and 100.
  - A discount value is required except for gift and combo.
  - A flash (`relampago`) offer needs both start and end dates.
- Indexes: `partnership_id`, active partial, flash window, `(partnership_id, audience)` partial.

### 1.5 Counter / redemption

#### `validations`: **the core fact table** (append-only)

- **PK** `id`
- **FK**
  - `school_id → schools (CASCADE)`, `partner_id → partners (CASCADE)`.
  - `partner_location_id → partner_locations (SET NULL)`, plus a composite `(partner_location_id, partner_id) → partner_locations(id, partner_id) (NO ACTION)`.
  - `benefit_id → benefits (SET NULL)`, `member_id → members (SET NULL)`.
  - `validated_by → partner_staff (RESTRICT)`, `cancelled_by → partner_staff (SET NULL)`.
- Attributes:
  - Snapshot: `member_kind`.
  - Lookup: `method` (cpf | member_code), `result` (approved | denied | cancelled | offline_invalidated), `deny_reason` (14 values).
  - Money: `purchase_amount`, `discount_amount`, `saved_amount`, `value_mode`.
  - Checks: `photo_confirmed`.
  - Offline (reserved): `offline_validated`, `sync_status`, `synced_at`.
  - Cancellation: `cancelled_at`, `cancel_reason`.
  - Courtesy: `courtesy`, `courtesy_reason`.
- `CHK`s:
  - `deny_reason` is set if and only if the result is `denied`.
  - An approved row needs `member_id` **and** `benefit_id`.
  - The cancellation fields are either all set or all empty.
  - `cancelled_at ≥ created_at`.
  - Amounts are ≥ 0.
  - Courtesy fields are consistent, and a courtesy row is always approved.
- **UK (partial)** `(member_id) WHERE courtesy AND cancelled_at IS NULL`: one courtesy per member, ever.
- Indexes: `(school_id, created_at desc)`, `(partner_id, created_at desc)`, `(member_id, benefit_id, created_at desc) WHERE approved` (the limit engine), `(validated_by, created_at desc)`, pending-sync partial.

#### `validation_attempts`: every counter lookup, including misses (anti-enumeration)

- **PK** `id` · **FK** `partner_staff_id → partner_staff (CASCADE)`, `partner_id → partners (CASCADE)`
- Attributes: `input_hash` (HMAC of the CPF or code), `method`, `found`, `ip`.
- Indexes: `(partner_staff_id, created_at desc)`, `(partner_id, created_at desc)`.

### 1.6 Observability & security

#### `audit_logs`: business audit trail (immutable by policy)

- **PK** `id` · **FK** `actor_id → profiles`, `school_id → schools`, `partner_id → partners` (all SET NULL)
- Attributes: `actor_role`, `action text`, `entity text`, `entity_id uuid`, `before jsonb`, `after jsonb`, `justification`, `ip`, `user_agent`.
- **[APPLICATION-LEVEL RELATIONSHIP]** `(entity, entity_id)` is a **polymorphic reference** to any table.
- Also used as a **throttle store**: `counter_authenticate` counts the `counter.signin.failed` rows for each partner.

#### `security_events`: HTTP 403/404/429, server errors, suspicious activity

- **PK** `id` · **FK** `actor_id`, `school_id`, `partner_id`, `resolved_by` (all SET NULL)
- Attributes:
  - Classification: `kind` (`CHK` dotted slug), `severity`, `status_code`, `fingerprint` (md5, used to group repeats).
  - Request: `ip`, `user_agent`, `method`, `path`, `message`, `digest`, `metadata jsonb`.
  - Tracking: `occurrences`, `first_seen_at`, `last_seen_at`, `resolved_at`.
  - Size `CHK`s on the text fields.
- Indexes: `last_seen_at`, `(kind, last_seen)`, `(fingerprint, last_seen)`, `(ip, first_seen)`, open partial.

#### `rate_limit_hits`: fixed-window counters (no policies, only reached through RPCs)

- **PK** `(bucket, key_hash, window_start)` · `hits`. Index `window_start`.
- **[APPLICATION-LEVEL RELATIONSHIP]** `bucket` names are defined in `src/lib/security/rate-limit.ts`, and `key_hash` is an HMAC of an email, IP or user id.

### 1.7 Storage buckets (outside `public`)

| Bucket | Visibility | Path rule | Referenced by |
| --- | --- | --- | --- |
| `member-photos` | private, 5 MB, jpeg/png/webp | `<member_id>/<file>` | `members.photo_url` |
| `school-media` | **public**, 2 MB, jpeg/png/webp | `<school_id>/<file>` | `schools.logo_url` |
| `partner-media` | **public** | `<partner_id>/<file>` | `partners.logo_url`, `partners.cover_url` |

**[APPLICATION-LEVEL RELATIONSHIP]** Each file is tied to its owner by the first path segment (`photo_object_member()`), which storage RLS and guard triggers check. There is no FK. Deleting a member does **not** delete the file: `erase_member` returns the path, and `src/lib/retention.ts` deletes it with the service role.

### 1.8 Relationship matrix

| Parent | Child | Cardinality | Via | On delete |
| --- | --- | --- | --- | --- |
| plans | schools | 1:N | `plan_id` | NO ACTION |
| networks | schools | 0..1:N | `network_id` | SET NULL |
| auth.users | profiles | 1:1 | `profiles.id` | CASCADE |
| schools / networks / partners | profiles | 0..1:N | tenant columns | CASCADE |
| profiles | members | 0..1:0..1 | `members.profile_id` (partial UK) | SET NULL |
| schools | members | 1:N | `school_id` | CASCADE |
| members | students / school_employees | 1:0..1 | PK = FK + composite `(id, school_id)` | CASCADE |
| members (dependent) | dependents | 1:0..1 | PK = FK | CASCADE |
| members (holder) | dependents | 1:N (≤4 live) | `holder_member_id` | CASCADE |
| members (holder) | dependent_slots | 1:N (≤4) | `holder_member_id` | CASCADE |
| dependent_slots | dependents | 1:N (1 live) | `slot_id` | RESTRICT |
| subscriptions | dependent_slots | 0..1:N | `subscription_id` | SET NULL |
| members | activation_codes | 1:0..1 | `member_id` UK | CASCADE |
| members | change_requests | 1:N | `target_member_id` | CASCADE |
| schools ↔ partners | partnerships | **N:M** | `(school_id, partner_id)` UK | CASCADE both |
| partnerships | benefits | 1:N | `partnership_id` | CASCADE |
| partners | partner_locations / partner_staff | 1:N | `partner_id` | CASCADE |
| partner_staff | validations | 1:N | `validated_by` | **RESTRICT** |
| members / benefits / locations | validations | 0..1:N | FKs | SET NULL (see §3.2) |
| schools / partners | validations | 1:N | FKs | CASCADE |
| profiles | consents / notifications / push_subscriptions | 1:N | `profile_id` | CASCADE |

### 1.9 Application-level relationships (no DB constraint)

1. **`validations` ↔ tenant consistency.** Nothing in the DDL requires `validations.school_id` to equal the member's school, or `(school_id, partner_id)` to match the benefit's partnership. Only the `validate_member` / `confirm_validation` RPCs guarantee it. **[APPLICATION-LEVEL RELATIONSHIP]**
2. **`partners.owner_profile_id` ↔ `profiles.partner_id`.** This is a two-way link with no consistency check. One side can point to a partner the other side does not recognize. **[APPLICATION-LEVEL RELATIONSHIP]**
3. **`profiles.school_id` ↔ `members.school_id`** for member roles is not enforced. A student profile could carry a different school than its member row. **[APPLICATION-LEVEL RELATIONSHIP]**
4. **`profiles.cpf` ↔ `members.cpf`** is synced one way by the `members_sync_profile_cpf` trigger. It is a copy, not a key.
5. **`schools.member_limit` ← `plans.max_members`** is copied at creation by the app. The cap is checked in the import RPC and the app (`school_card_count()`), with no constraint. **[APPLICATION-LEVEL RELATIONSHIP]**
6. **The number of `dependent_slots` rows ← `schools.free_dependents + paid_slots`** is a snapshot taken when the student row is inserted. Later policy changes do not resize existing slots.
7. **`benefits.redemptions_count` ← `COUNT(validations)`** is a counter cache kept by the confirm and cancel RPCs.
8. **Hash links:**
   - `validation_attempts.input_hash`, `activation_attempts.cpf_hash`, `member_erasures.cpf_digest` → `members.cpf` (through the Vault-peppered HMAC).
   - `rate_limit_hits.key_hash` → an email, IP or user id.
9. **Polymorphic references:** `audit_logs(entity, entity_id)`, `change_requests(entity, field)`, `notifications.kind` / `deep_link`, `security_events.metadata`.
10. **Storage objects** are linked to rows by path prefix (§1.7).
11. **Legal documents:** `consents.doc_version` / `doc_hash` → `src/config/legal.ts`.
12. **Counter session:** the attendant identity (`partner_staff`) lives in an AES-GCM HttpOnly cookie, and the PIN is re-verified on every RPC call.

---

## 2. Data Flow & State

### 2.1 State machines

**School (`schools.status`)**

- Flow: `trial → active → suspended → cancelled`. The DB does not restrict transitions.
- Only the super admin can change it. `tg_schools_guard_self_update` limits a school admin to branding and operations fields.
- `escola_inativa` blocks validations at the counter.

**Profile (`profiles.status`)**

- Flow: `invited → active` is the only change the user can make to their own row (`tg_profiles_guard_owner_update`). `→ suspended` is done by an admin.
- The middleware signs out suspended accounts on every request.

**Member (`members.status`)**

```
          ┌───────── full_sync import (students missing from CSV) ─────────┐
          ▼                                                                 │
[insert] active ──► suspended ──► active (full_sync "reactivate")           │
   │        │                                                               │
   │        ├──► cancelled / graduated   (terminal for import: "closed")    │
   │        └──► dismissed               (employees)                        │
   └── hard DELETE only via erase_member() → member_erasures tombstone ◄────┘
```

- On insert, triggers normalize the CPF (strip the mask) and set `member_code` (`PREFIX-XXXXX`, 31-char alphabet, retried up to 20 times).
- Cascade (`members_cascade_status`): when a **student** becomes suspended, cancelled or graduated, all of its *active* dependents take the same status. The reverse is **not** cascaded: reactivating a student leaves the dependents suspended **[INFERRED from trigger body]**.
- `activated_at` is set by code activation, invite acceptance or dependent approval.
- Counter checks run in this order (from `validation_verdict`):
  1. not found
  2. photo not approved
  3. dependent not approved
  4. status and expiry (`aluno_suspenso`, `vinculo_encerrado`, `matricula_cancelada`, `carteirinha_vencida`)
  5. school inactive
  6. partnership ended
  7. offer window
  8. time of day
  9. stock
  10. usage limit
- **Courtesy** can override exactly `aluno_suspenso` and `carteirinha_vencida`, once per member.

**Photo (`members.photo_status`)**

- Flow: `pending → approved | rejected`. A rejection requires `photo_rejection_reason` (trigger).
- Uploading a new photo (a new `photo_url`) resets the status to `pending` and clears the reviewer fields (`members_photo_resets_status`).
- Only school staff and the super admin can change `photo_status`. The member can only change their own `photo_url`.

**Dependent request**

1. `request_dependent()` (a student with an active status) locks the first free slot that is unlocked (`FOR UPDATE`).
2. It inserts a `members` row with `kind = dependent` and `status = active`, then a `dependents` row with `approval_status = pending`.
3. On **approve**, a trigger sets `approved_at`, sets `slot.cpf_locked_until = now() + 6 months`, and sets `member.activated_at`.
4. On **reject**, `rejection_reason` is required, and a trigger sets the dependent's `members.status = cancelled`.
5. The partial UK on `slot_id` frees the slot for a rejected row. An approved-then-removed dependent keeps the slot CPF-locked until `cpf_locked_until`.

**Activation code**

- The school generates it with `school_generate_activation_codes`. The plaintext is returned once and only the sha256 is stored. It expires after 30 days.
- Regenerating overwrites the code and resets `used_at`.
- `activation_verify` checks the code, CPF and birth date, and is throttled through `activation_attempts`. `activation_consume` sets `used_at`.

**Partner (`partners.status`)**

- Flow: `pending → active ⇄ paused`, and `→ blocked`. Changes go through `admin_set_partner_status`, which sets a session GUC for the reason.
- The `partners_audit_status` trigger writes to `audit_logs`.
- `paused` and `blocked` switch off the counter (`partner_counter_block`) and hide the partner from the catalog.

**Partnership (`partnerships.status`)**

- Flow: `pending → active → paused → active`, and `→ ended`.
- The partner may only do `pending→active` (accept) and `active→paused`. Resuming and ending belong to the school (`tg_partnerships_guard`).
- `school_id` and `partner_id` cannot change. The DB sets `started_at` on first activation and sets or clears `ended_at`.

**Benefit**

- `approval_status` is set by `benefits_enforce_school_rules` for partner owners:
  - `promo_approval_mode = auto` → `approved`; `manual` → `pending`.
  - In manual mode, editing the content of an approved offer sends it back to `pending`.
  - Any non-permanent offer counts against `monthly_promo_cap` per partnership per calendar month (America/Sao_Paulo), with the partnership row locked `FOR UPDATE`.
- `status` is `active ⇄ paused`, changed by the partner.
- `redemptions_count` goes up on confirm and down (`greatest(n-1, 0)`) on cancel.

**Validation (append-only)**

```
validate_member (lookup, PIN re-check, attempt logged)
      │ denied ──► INSERT validations(result=denied, deny_reason)
      ▼
confirm_validation / confirm_courtesy
      │  lock benefits row FOR UPDATE → re-run verdict → INSERT result=approved
      │  → redemptions_count+1 → (courtesy) audit_log + notification per school_admin
      ▼
cancel_validation (same staff PIN, ≤ 24h)
      └► UPDATE result=cancelled, cancelled_by/at/reason → redemptions_count−1
```

- There is no UPDATE or DELETE policy for authenticated users. The `validations_cancel` policy was dropped in migration 3200, so only the RPCs write.
- The offline columns (`offline_validated`, `sync_status`) and the `offline_invalidated` result are reserved and unused.

**Change request**

- Flow: `pending → approved | rejected` through `review_change_request()` (SECURITY INVOKER, row locked `FOR UPDATE`).
- An approval writes `members.full_name` or `members.cpf` in the same transaction.
- A trigger caps each requester at 5 pending requests.

**Import job**

- Written as the final record of a synchronous RPC (`school_import_members` / `school_import_employees`), which also inserts or updates members and subtypes and writes `audit_logs`.
- In `full_sync` mode, active students missing from the file are set to `suspended`, which also cascades to their dependents.

**Security event**

- `security_log_event` builds a fingerprint (md5).
- If an event with the same fingerprint was seen within the last hour, it increments `occurrences` and updates `last_seen_at`. Otherwise it inserts a new row.
- An admin can resolve or unresolve an event (`resolved_at`, `resolved_by`).

### 2.2 Soft delete vs hard delete

- **No `deleted_at` pattern.** Status enums act as soft delete: `members.status`, `partner_staff.status = suspended`, `partnerships.status = ended`, `benefits.status = paused`, `validations.result = cancelled`.
- **Hard deletes:**
  - `erase_member()` (retention or a data-subject request) deletes the `members` row. The cascade removes `students`, `school_employees`, `dependents`, `dependent_slots`, `change_requests` and `activation_codes`. Afterwards the app deletes the photo from storage and deletes the `auth.users` account, which cascades to `profiles`, `consents` and `notifications`.
  - Undo paths in app actions delete `schools`, `members`, `profiles` and `partners` when a multi-step create fails.
  - `deleteLocation` deletes `partner_locations`.
- **Scheduled purges (`pg_cron`):**
  - `unipass-security-purge` runs daily at 03:17 and deletes `security_events` older than 90 days and `rate_limit_hits` older than 1 day.
  - `unipass-attempts-purge` runs daily at 03:41 and deletes `validation_attempts` and `activation_attempts` older than 90 days.
- **Member retention:** a super admin approves candidates manually through `member_erasure_candidates`. They are members inactive for 12 or more months, measured from `coalesce(valid_until, updated_at)`. An optional Vercel cron route exists but is disabled.

### 2.3 Lifecycle hooks (triggers)

| Trigger | Table | Timing | Effect |
| --- | --- | --- | --- |
| `*_set_updated_at` | 16 tables (not `school_employees`) | BEFORE UPDATE | `updated_at = now()` |
| `members_normalize_cpf` / `profiles_normalize_cpf` | members, profiles | BEFORE INS/UPD cpf | strips the CPF mask |
| `members_assign_code` | members | BEFORE INSERT | generates `member_code` |
| `members_sync_profile_cpf` | members | AFTER INSERT / UPDATE OF profile_id | copies the CPF to the linked profile |
| `members_cascade_status` | members | AFTER UPDATE status | cascades the student status to dependents |
| `members_photo_resets_status` | members | BEFORE UPDATE photo_url | photo back to `pending` |
| `members_guard_owner_update` / `members_guard_photo_review` | members | BEFORE UPDATE | column-level write protection |
| `profiles_guard_owner_update` | profiles | BEFORE UPDATE | the user can edit only phone, avatar and activation |
| `schools_guard_self_update` | schools | BEFORE UPDATE | the school admin can edit only branding and operations; logo path check |
| `partners_guard_owner_update` / `partners_audit_status` | partners | BEFORE / AFTER | column protection; status audit |
| `partner_locations_single_primary` | partner_locations | BEFORE | exactly one primary location |
| `students_create_slots` | students | AFTER INSERT | creates N `dependent_slots` |
| `dependents_lock_slot_on_approval` / `dependents_cancel_member_on_reject` | dependents | BEFORE / AFTER UPDATE | slot lock; cancel on reject |
| `dependents_holder_is_student` / `dependent_slots_holder_is_student` | both | BEFORE | only students can hold dependents |
| `school_employees_kind_guard` | school_employees | BEFORE | kind must be `employee` |
| `partnerships_guard` | partnerships | BEFORE | transition rules and timestamps |
| `benefits_enforce_school_rules` | benefits | BEFORE INS/UPD | approval mode and monthly cap |
| `change_requests_cap_pending` | change_requests | BEFORE INSERT | at most 5 pending requests per requester |

---

## 3. Database Hygiene & Bottlenecks

### 3.1 Missing indexes

**Hot-path and high-impact:**

| # | Table / column(s) | Why it matters | Suggested index |
| --- | --- | --- | --- |
| 1 | `members (cpf)` | Every counter lookup by CPF runs `WHERE m.cpf = $1 AND EXISTS(partnership…)` **across schools**. The only CPF index is `(school_id, cpf)` with `school_id` first, and Postgres 17 has no skip scan, so each CPF validation is a **sequential scan of `members`**. | `CREATE INDEX ON members (cpf);` |
| 2 | `audit_logs (partner_id, action, created_at)` | `counter_authenticate` counts `counter.signin.failed` per partner over 15 minutes on **every PIN sign-in**. `audit_logs` has no `partner_id` index, and it is the fastest-growing log table. | `CREATE INDEX ON audit_logs (partner_id, action, created_at DESC);` |
| 3 | `change_requests (requester_id, status)` | The cap trigger counts pending requests per requester on every insert. There is also no index for the cascade from `profiles`. | `(requester_id) WHERE status = 'pending'` plus a plain `(requester_id)` |
| 4 | `change_requests (target_member_id)` | FK with CASCADE. Deleting or erasing a member scans the whole table. | `(target_member_id)` |
| 5 | `validations (member_id)` (full) | The only `member_id` index is partial (`WHERE result = 'approved'`). The `ON DELETE SET NULL` from `members` and the member history screen must also find denied and cancelled rows. | `(member_id, created_at DESC)` |
| 6 | `validations (benefit_id)` | FK with SET NULL. In the existing index `benefit_id` is the second column, and that index is partial. | `(benefit_id)` |
| 7 | `dependents (slot_id)` (full) | The FK uses `ON DELETE RESTRICT`, but the only `slot_id` index skips rejected rows. | `(slot_id)` |
| 8 | `validations (partner_location_id)`, `(cancelled_by)` | Unindexed FKs. Cancelling or deleting a location or staff member scans the fact table. | one index each (partial `WHERE … IS NOT NULL`) |

**Unindexed FKs on cold paths** (only needed if deletes or joins start using them):

- `profiles.network_id`
- `members.photo_reviewed_by`
- `dependents.approved_by`, `dependents.school_id` (only a partial pending index exists)
- `dependent_slots.subscription_id`
- `partners.owner_profile_id`
- `partner_staff.location_id`
- `partnerships.invited_by`
- `benefits.created_by`
- `import_jobs.created_by`
- `change_requests.reviewed_by`
- `consents.school_id`
- `notifications.school_id`
- `subscriptions.payer_profile_id`
- `activation_codes.created_by`
- `member_erasures.erased_by`
- `security_events.actor_id`, `school_id`, `partner_id`, `resolved_by`
- `audit_logs.partner_id` (covered by #2)
- `schools.plan_id`

**Redundant index:**

- `members_school_cpf_idx (school_id, cpf)` duplicates the index behind the `members_school_cpf_key` UK. Drop it.

### 3.2 Integrity gaps

**Blocking bugs**

1. **[LIKELY BUG, HIGH] Erasing a member with redemption history fails.**
   - `validations.member_id` is `ON DELETE SET NULL`, but `CHK validations_approved_needs_member` requires `member_id IS NOT NULL` whenever `result = 'approved'`.
   - The SET NULL action runs as an UPDATE that must pass the CHECK, so `DELETE FROM members` aborts for any member with an approved, non-cancelled validation.
   - That is exactly what `erase_member()` does, and its own comment assumes the history survives "without an owner." No test covers this path.
   - `benefit_id` behaves the same way: a benefit with approved uses cannot be deleted.
   - Fix: relax the check to require `member_kind` / `saved_amount` only, or keep an anonymized member stub.
2. **[LIKELY BUG, MEDIUM] Locations with history cannot be deleted.**
   - The column has two FKs: `(partner_location_id) → SET NULL` and the composite `(partner_location_id, partner_id) → NO ACTION`. The composite one blocks the delete.
   - `deleteLocation` intends a real delete. This is latent today because the app never passes `p_location_id`, so the column is always null.
3. **[LIKELY BUG, MEDIUM] A rejected dependent cannot be requested again.**
   - Rejection sets the dependent's `members.status = cancelled` but keeps the row. `UK (school_id, cpf)` still holds the CPF.
   - `request_dependent()` always inserts a new `members` row, so re-requesting the same person fails with a unique violation. The migration 3200 comment claims this case was fixed.
4. **[HIGH] Duplicate PINs are not prevented within a partner.**
   - `counter_authenticate` picks `LIMIT 1` among active staff whose bcrypt hash matches.
   - Two attendants with the same PIN become indistinguishable, which breaks the "only the author can cancel" rule (D13) and staff attribution.
   - `partner_add_staff` does not check for this. Adding a uniqueness check means comparing the new PIN against every active hash with `crypt()`.

**Integrity and lifecycle risks**

1. **The "append-only" fact table is deleted by cascades.**
   - `validations.school_id` and `validations.partner_id` are `ON DELETE CASCADE`. Deleting a school or partner (both happen in app rollback paths) silently deletes redemption history.
   - Prefer `RESTRICT` and archive through status.
2. **Tenant deletes leave orphaned logins.**
   - `profiles.school_id`, `partner_id` and `network_id` are `ON DELETE CASCADE`. Deleting a school removes `profiles` rows but not `auth.users`.
   - The orphaned accounts can still sign in with no profile, and the middleware sends them to `/convite/pendente`.
3. **`validations` has two sources of truth for cancellation.**
   - `result = 'cancelled'` and `cancelled_at IS NOT NULL` are not tied together by a CHECK.
   - The limit engine reads `result`, while the courtesy UK reads `cancelled_at`, so they can diverge if a service-role write sets only one.
4. **No DB-level cross-tenant consistency on `validations`.** See §1.9 item 1. A composite FK `(benefit_id) → benefits` plus a `partnerships(school_id, partner_id)` check through a trigger would close it.
5. **Counter cache drift.**
   - `benefits.redemptions_count` has no `CHK redemptions_count <= max_redemptions` and no reconciliation job.
   - The stock rule (`esgotado`) trusts the cache.
6. **Enum reuse across unrelated lifecycles:**
    - `networks.status` uses `school_status` (`trial` means nothing for a network).
    - `partner_staff.status` uses `profile_status` (`invited` is unused).
    - `benefits.status` uses `partner_status` (`pending` and `blocked` are ambiguous next to `approval_status`).
7. **Free text where an enum or FK fits:**
    - `notifications.kind`, `audit_logs.action` / `entity`, `change_requests.entity` / `field` are free text.
    - `member_erasures.reason` uses a CHECK instead of an enum, which is inconsistent with the rest of the schema.
8. **`NOT VALID` constraint.** `change_requests_requested_value_shape` is not validated against legacy rows, so it never becomes fully trusted until someone runs `VALIDATE CONSTRAINT`.
9. **Missing CHECKs and UKs:**
    - `schools.cnpj` has no format check and is not unique. `partners.cnpj` has a format check but is not unique, so duplicate partners are possible.
    - No `≥ 0` / `> 0` checks on `plans.monthly_price`, `plans.max_members`, `schools.member_limit` or `benefits.max_redemptions`.
    - `state char(2)` is unchecked on schools and locations. `whatsapp_number` and `phone` are unchecked.
    - `benefits.discount_value` for `fixed` has no upper bound relative to `purchase_amount`. The RPC enforces this.
10. **The member cap is not enforced by a constraint.**
    - `school_card_count() ≤ member_limit` is checked in the import RPC and the app only.
    - Two concurrent single-student inserts can exceed the cap because there is no lock or trigger.
11. **Email uniqueness scope mismatch.**
    - `profiles.email` is globally unique, while `members.email` is unique per school.
    - The same person enrolled in two schools creates an invite collision that only the app resolves.
12. **`valid_until` is nullable**, which means the card never expires. This is intentional for employees **[INFERRED]** but not enforced per kind.
13. **Hard-coded time zone.** `America/Sao_Paulo` appears inside several functions (limit windows, promo cap). It should be a school attribute or a single setting.
14. **Consent proof is lost on erasure.** Cascading from `auth.users` deletes `consents`, which is the LGPD proof of what was accepted. Consider a tombstone like `member_erasures`.
15. **The dependent slot snapshot does not follow policy changes.** Changing `free_dependents` or `paid_slots` after students exist leaves old holders with the old slot layout. No migration or job reconciles it.

### 3.3 Normalization vs denormalization trade-offs

| Pattern | Where | Verdict |
| --- | --- | --- |
| **Class-table inheritance** with discriminator `kind` | `members` + `students` / `school_employees` / `dependents` | ✅ Good. The counter queries one table (D30), and triggers guard the discriminator. For a new project, add a CHECK or trigger that forbids a `members` row with no matching subtype row. |
| **Denormalized `school_id` on subtypes** + composite FK `(id, school_id)` | students, school_employees, dependents, dependent_slots | ✅ Deliberate. RLS filters by `school_id` without joins, and the composite FK makes drift impossible. **This pattern is worth reusing.** |
| **Snapshot columns on the fact table** | `validations.school_id`, `partner_id`, `member_kind`, `saved_amount`, `value_mode` | ✅ Correct for analytics that must survive erasure. ⚠️ Not constrained (§3.2 #8), and blocked by the approved-needs-member check (§3.2 #1). |
| **Counter cache** | `benefits.redemptions_count` | ⚠️ Needed for stock under a row lock, but it needs a reconciliation job and a CHECK. |
| **Copied config** | `schools.member_limit` ← `plans.max_members` | ⚠️ Acceptable (per-school overrides), but document it as an override instead of a copy. |
| **Bidirectional pointer** | `partners.owner_profile_id` + `profiles.partner_id` | ❌ Redundant. Keep one side, or add a trigger to keep them in sync. |
| **JSONB bags** | `plans.features`, `partner_locations.opening_hours`, `profiles.notification_prefs`, `import_jobs.error_report`, `audit_logs.before` / `after`, `security_events.metadata` | ⚠️ OK for logs. `opening_hours` and `notification_prefs` have no JSON schema check (only the app validates them). Add `jsonb_typeof` or `CHECK` guards. |
| **Array column** | `benefits.valid_weekdays smallint[]` | ✅ Fine. Checked for domain and non-empty. |
| **Text PK lookups** | `plans.id`, `partner_categories.id` | ✅ Readable seeds. Keep them. |
| **Hashed identifiers instead of FKs** | attempt, rate-limit and tombstone tables | ✅ Strong privacy design (Vault pepper, HMAC). Rotating the pepper invalidates every digest, as the code documents. |
| **Log tables in OLTP** | `audit_logs` (also used as a throttle store), `security_events`, `validation_attempts` | ⚠️ They grow fast. Consider monthly partitioning by `created_at` and moving throttle counters to `rate_limit_hits`. |
| **Dead schema** | `subscriptions`, `push_subscriptions`, `notifications.is_push` / `sent_at`, offline columns on `validations`, `import_status` pending / processing | ⚠️ Speculative tables with no writer. In a new project, add them only when the feature lands. |

---

## 4. Raw Mermaid ERD

```mermaid
erDiagram
    auth_users {
        uuid id PK
    }
    plans {
        text id PK
        text name
        int max_members
        numeric monthly_price
        jsonb features
        bool is_public
    }
    networks {
        uuid id PK
        text name
        text slug UK
        school_status status
    }
    schools {
        uuid id PK
        uuid network_id FK
        text plan_id FK
        text name
        text slug UK
        text cnpj
        text member_code_prefix
        int member_limit
        int free_dependents
        int paid_slots
        value_capture_mode value_capture_mode
        promo_approval_mode promo_approval_mode
        int monthly_promo_cap
        text brand_color
        school_status status
    }
    profiles {
        uuid id PK, FK
        user_role role
        uuid school_id FK
        uuid network_id FK
        uuid partner_id FK
        text full_name
        cpf cpf UK
        citext email UK
        profile_status status
        jsonb notification_prefs
    }
    members {
        uuid id PK
        uuid school_id FK
        uuid profile_id FK "partial UK"
        member_kind kind
        text member_code UK
        text full_name
        cpf cpf "UK with school_id"
        date birth_date
        citext email
        text photo_url "storage path"
        photo_status photo_status
        uuid photo_reviewed_by FK
        member_status status
        date valid_until
        timestamptz activated_at
    }
    students {
        uuid member_id PK, FK
        uuid school_id FK
        text enrollment_code
        text course
        text class_group
        record_source source
        text external_id
    }
    school_employees {
        uuid member_id PK, FK
        uuid school_id FK
        text job_title
        text department
        record_source source
        text external_id
    }
    dependent_slots {
        uuid id PK
        uuid holder_member_id FK
        uuid school_id FK
        smallint slot_index
        slot_type slot_type
        timestamptz cpf_locked_until
        uuid subscription_id FK
    }
    dependents {
        uuid member_id PK, FK
        uuid slot_id FK
        uuid holder_member_id FK
        uuid school_id FK
        relationship relationship
        approval_status approval_status
        uuid approved_by FK
        text rejection_reason
    }
    subscriptions {
        uuid id PK
        subscription_kind kind
        uuid payer_profile_id FK
        uuid school_id FK
        uuid holder_member_id FK
        text gateway_sub_id
        numeric amount
        billing_cycle cycle
        subscription_status status
    }
    activation_codes {
        uuid id PK
        uuid member_id FK, UK
        text code_hash UK
        uuid created_by FK
        timestamptz expires_at
        timestamptz used_at
    }
    activation_attempts {
        uuid id PK
        inet ip
        text cpf_hash
        bool success
    }
    change_requests {
        uuid id PK
        uuid school_id FK
        uuid requester_id FK
        uuid target_member_id FK
        text field
        text requested_value
        change_request_status status
        uuid reviewed_by FK
    }
    import_jobs {
        uuid id PK
        uuid school_id FK
        import_mode mode
        import_status status
        int total
        int failed
        jsonb error_report
        uuid created_by FK
    }
    member_erasures {
        uuid id PK
        uuid school_id FK
        text cpf_digest "UK with school_id"
        text member_code
        member_kind kind
        text reason
        uuid erased_by FK
    }
    consents {
        uuid id PK
        uuid profile_id FK
        uuid school_id FK
        consent_doc doc_type
        text doc_version
        text doc_hash
    }
    notifications {
        uuid id PK
        uuid profile_id FK
        uuid school_id FK
        text kind
        text title
        timestamptz read_at
    }
    push_subscriptions {
        uuid id PK
        uuid profile_id FK
        text endpoint UK
        jsonb keys
    }
    partner_categories {
        text id PK
        text name
    }
    partners {
        uuid id PK
        text category_id FK
        uuid owner_profile_id FK
        text legal_name
        text trade_name
        text cnpj
        numeric avg_ticket
        partner_status status
    }
    partner_locations {
        uuid id PK
        uuid partner_id FK
        text label
        text city
        jsonb opening_hours
        bool is_primary "one per partner"
    }
    partner_staff {
        uuid id PK
        uuid partner_id FK
        uuid location_id FK
        text display_name "UK with partner_id"
        text pin_hash
        profile_status status
    }
    partnerships {
        uuid id PK
        uuid school_id FK
        uuid partner_id FK
        partnership_status status
        uuid invited_by FK
        timestamptz started_at
        timestamptz ended_at
    }
    benefits {
        uuid id PK
        uuid partnership_id FK
        text title
        offer_type offer_type
        discount_type discount_type
        numeric discount_value
        benefit_audience audience
        limit_rule limit_rule
        int limit_qty
        limit_scope limit_scope
        int max_redemptions
        int redemptions_count
        approval_status approval_status
        partner_status status
        uuid created_by FK
    }
    validations {
        uuid id PK
        uuid school_id FK
        uuid partner_id FK
        uuid partner_location_id FK
        uuid benefit_id FK
        uuid member_id FK
        member_kind member_kind
        uuid validated_by FK
        validation_method method
        validation_result result
        deny_reason deny_reason
        numeric saved_amount
        bool photo_confirmed
        bool courtesy
        uuid cancelled_by FK
        timestamptz cancelled_at
        timestamptz created_at
    }
    validation_attempts {
        uuid id PK
        uuid partner_staff_id FK
        uuid partner_id FK
        text input_hash
        validation_method method
        bool found
    }
    audit_logs {
        uuid id PK
        uuid actor_id FK
        uuid school_id FK
        uuid partner_id FK
        text action
        text entity
        uuid entity_id "polymorphic"
        jsonb before
        jsonb after
    }
    security_events {
        uuid id PK
        text kind
        security_severity severity
        text fingerprint
        uuid actor_id FK
        uuid school_id FK
        uuid partner_id FK
        int occurrences
        uuid resolved_by FK
    }
    rate_limit_hits {
        text bucket PK
        text key_hash PK
        timestamptz window_start PK
        int hits
    }

    %% Tenancy
    plans ||--o{ schools : "tier of"
    networks |o--o{ schools : "groups"
    schools ||--o{ subscriptions : "billed by"

    %% Identity
    auth_users ||--o| profiles : "has"
    schools |o--o{ profiles : "staff/members of"
    networks |o--o{ profiles : "network admins"
    partners |o--o{ profiles : "partner users"
    profiles |o--o| members : "logs in as"
    profiles ||--o{ consents : "accepts"
    schools |o--o{ consents : "context"
    profiles ||--o{ notifications : "receives"
    schools |o--o{ notifications : "sends"
    profiles ||--o{ push_subscriptions : "registers"
    profiles |o--o{ subscriptions : "pays"

    %% Membership
    schools ||--o{ members : "owns"
    members ||--o| students : "is (kind=student)"
    members ||--o| school_employees : "is (kind=employee)"
    members ||--o| dependents : "is (kind=dependent)"
    members ||--o{ dependents : "holds"
    members ||--o{ dependent_slots : "has seats"
    dependent_slots ||--o{ dependents : "occupied by (1 live)"
    subscriptions |o--o{ dependent_slots : "pays for"
    members |o--o{ subscriptions : "holder of"
    members ||--o| activation_codes : "activates with"
    members ||--o{ change_requests : "target of"
    profiles ||--o{ change_requests : "requests"
    schools ||--o{ change_requests : "reviews"
    schools ||--o{ import_jobs : "imports"
    schools ||--o{ member_erasures : "tombstones"
    schools ||--o{ students : "tenant"
    schools ||--o{ school_employees : "tenant"
    schools ||--o{ dependents : "tenant"
    schools ||--o{ dependent_slots : "tenant"

    %% Partners
    partner_categories |o--o{ partners : "classifies"
    profiles |o--o{ partners : "owns (owner_profile_id)"
    partners ||--o{ partner_locations : "operates"
    partners ||--o{ partner_staff : "employs"
    partner_locations |o--o{ partner_staff : "based at"
    schools ||--o{ partnerships : "N:M"
    partners ||--o{ partnerships : "N:M"
    partnerships ||--o{ benefits : "offers"

    %% Redemption
    schools ||--o{ validations : "tenant"
    partners ||--o{ validations : "at"
    partner_locations |o--o{ validations : "at location"
    benefits |o--o{ validations : "redeems"
    members |o--o{ validations : "by"
    partner_staff ||--o{ validations : "validated_by"
    partner_staff |o--o{ validations : "cancelled_by"
    partner_staff ||--o{ validation_attempts : "attempts"
    partners ||--o{ validation_attempts : "attempts"

    %% Observability
    profiles |o--o{ audit_logs : "actor"
    schools |o--o{ audit_logs : "scope"
    partners |o--o{ audit_logs : "scope"
    profiles |o--o{ security_events : "actor"
    schools |o--o{ security_events : "scope"
    partners |o--o{ security_events : "scope"
```

---

## 5. Enum catalog (for porting)

| Enum | Values |
| --- | --- |
| `user_role` | super_admin, network_admin, school_admin, school_staff, school_employee, student, dependent, partner_owner, partner_staff |
| `school_status` | trial, active, suspended, cancelled |
| `member_kind` | student, dependent, employee |
| `member_status` | active, suspended, cancelled, graduated, dismissed |
| `photo_status` / `approval_status` / `change_request_status` | pending, approved, rejected |
| `profile_status` | invited, active, suspended |
| `record_source` | manual, import, api |
| `slot_type` | free, paid |
| `relationship` | 26 kinship values (conjuge … outro) |
| `partner_status` | pending, active, paused, blocked |
| `partnership_status` | pending, active, paused, ended |
| `offer_type` | permanente, relampago, evento, estoque_limitado, aniversario, primeira_visita, reconquista, horario_morto, progressiva |
| `discount_type` | percent, fixed, gift, combo |
| `limit_rule` | unlimited, per_day, per_week, per_month, per_semester, per_year, once_ever, cooldown, total_pool |
| `limit_scope` | member, family |
| `benefit_audience` | todos, alunos, funcionarios |
| `validation_method` | cpf, member_code |
| `validation_result` | approved, denied, cancelled, offline_invalidated |
| `deny_reason` | nao_encontrado, foto_pendente, aluno_suspenso, matricula_cancelada, dependente_nao_aprovado, carteirinha_vencida, escola_inativa, parceria_encerrada, fora_do_horario, promocao_encerrada, limite_atingido, esgotado, rate_limit, vinculo_encerrado |
| `sync_status` | synced, pending, failed |
| `value_capture_mode` / `value_mode` | estimated, real, (partner_choice) |
| `promo_approval_mode` | auto, manual |
| `import_mode` / `import_status` | upsert, full_sync / pending, processing, completed, failed |
| `subscription_kind` / `subscription_status` / `billing_cycle` | school_plan, dependent_pack / trialing, active, past_due, canceled / monthly, semester, yearly |
| `consent_doc` | termos_uso, privacidade, termo_aluno, termo_responsavel, ciencia_dependente_pago, contrato_escola, termo_parceiro |
| `security_severity` | info, warning, critical |

---

## 6. Carry-forward checklist for the new project

1. Keep: the tenant column on every row + composite `(id, tenant_id)` FKs, class-table inheritance for card holders, the `cpf` domain, HMAC-peppered identifiers in logs, fail-closed role/tenant CHECK, guard triggers for column-level writes, idempotent migrations.
2. Fix before copying:
   - The `approved_needs_member` vs `SET NULL` conflict.
   - The duplicate-location FK.
   - Reusing the member row for a rejected dependent.
   - PIN uniqueness per partner.
   - `CASCADE` from tenants onto the fact table.
3. Add the indexes from §3.1 #1–#8 in the first migration.
4. Give each lifecycle its own enum, and turn polymorphic text columns (`kind`, `entity`, `action`) into enums or lookup tables.
5. Partition or rotate log tables from day one. Keep throttle counters in `rate_limit_hits`, not in `audit_logs`.

#################################
I wrote the data architecture to SPECKS/DATA-ARCHITECTURE.md. Nothing was run against a database and no code was changed, so the bugs below come from reading the SQL and haven't been reproduced.

Scope: I rebuilt the schema from the 40 migrations in supabase/migrations/, reading them in order so later changes win. I skipped the generated types file and only looked at the app code to find links it enforces on its own.
Entities: all 30 tables plus the Auth users and 3 storage buckets, grouped by area. Each has its keys, delete rules, columns and constraints, and there's a table of relationships (1:1, 1:N, N:M).
App-only relationships: 12 are tagged [APPLICATION-LEVEL RELATIONSHIP]. The main ones:
Redemptions (validations) aren't tied to the right school, partner and offer by the database; only the redemption functions guarantee it.
Partner owners are linked from both sides, with nothing keeping the two in sync.
Photos and logos are linked to their owner only by file path.
States: transitions are described for schools, logins, card holders, photos, dependent requests, activation codes, partners, partnerships, offers, redemptions, change requests, imports and security events. The doc also lists every trigger and the scheduled cleanups, and notes the schema uses status fields instead of soft deletes, with real deletes only for data erasure.
Missing indexes: 8 that matter, listed in priority order. The two worst:
Every counter lookup by CPF scans the whole members table, because the only CPF index starts with the school.
Every PIN sign-in counts rows in audit_logs, which has no partner index.
Likely bugs:
Erasing a member who has any approved redemption should fail. A check requires approved redemptions to keep their member, which conflicts with the delete rule that clears it. Nothing tests this.
Store locations with redemption history can't be deleted, because a second foreign key blocks it. Nothing triggers this today, since the app never saves a location on redemptions.
A rejected dependent can't be requested again, because the old record still holds the CPF.
Two attendants at the same store can have the same PIN, and sign-in then picks one of them arbitrarily.
Other risks: deleting a school or partner deletes its redemption history, and deleting a school leaves login accounts that no longer have a profile. Plus smaller gaps like school_employees.updated_at never updating because it has no trigger.
Normalization: there's a verdict table on each trade-off, including which patterns to reuse and which to fix.
Diagram and reference: a raw Mermaid ERD covering every table and relationship, which I haven't rendered. Also a full list of the enums and a checklist for the new project.
