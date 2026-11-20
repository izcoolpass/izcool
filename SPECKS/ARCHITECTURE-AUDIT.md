# izcool pass v2 — Technical Architecture Audit

> Snapshot date: 2026-09-26 · Source: `unipass_v2` working tree (branch `main`, uncommitted changes included).
> Scope: first-party source only (`src/`, `supabase/`, `tests/`, `scripts/`, root configs). Excluded: `node_modules/`, `.next/`, lockfiles, `public/` binaries, `.git/`, `.github/` (the CI file was read only to confirm the pipeline; it is not audited).
> Purpose: reference baseline for a new project that reuses izcool pass's stack and patterns.
> Tag convention: **[UNKNOWN/INFERRED]** marks anything not confirmed directly by code or config.

---

## 0. Footprint at a glance

| Metric | Value |
| --- | --- |
| TS/TSX files in `src/` | 237 |
| Lines of TS/TSX in `src/` | ~27k (of which `src/types/database.ts` = 1,064 generated) |
| SQL migrations | 44 files · ~11.7k lines |
| DB objects (from migrations) | ~30 tables · 103 functions (all `SECURITY DEFINER`) · 84 RLS policies · 38 triggers · 18 enums |
| `"use client"` files | 67 |
| `"use server"` files (Server Actions) | 27 |
| Route handlers (`route.ts`) | 6 |
| Test files (Vitest) | 42 (unit + DB-integration + component) |
| UI primitives (`src/components/ui`) | 30 |

---

## 1. Tech Stack Overview

### Runtime

- **Node.js ≥ 20.9** (`engines`); CI and dev run **Node 24 / npm 11**.
- ESM project (`"type": "module"`).
- Two execution runtimes inside Next.js: **Edge** (middleware) and **Node** (pages, Server Actions, route handlers, `instrumentation.ts`).

### Primary frameworks

| Layer | Technology | Notes |
| --- | --- | --- |
| Full-stack framework | **Next.js 15.5 (App Router)** | Pinned exact version. RSC + Server Actions as the main backend surface. |
| UI runtime | **React 19.1** | `useActionState` for form flows. |
| Language | **TypeScript 5.7, strict++** | `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals/Parameters`, `verbatimModuleSyntax`, `allowJs: false`. |
| Styling | **Tailwind CSS v4** (`@tailwindcss/postcss`) | Tokens in `src/app/globals.css` (599 lines); dark mode via `prefers-color-scheme` only. |
| Component kit | **HeroUI v3** (`@heroui/react`, CSS-only theming, no provider) | Wrapped by own primitives in `src/components/ui`. |
| Accessibility primitives | **react-aria / react-aria-components**, **@radix-ui/react-slot + react-label** | Mixed kits (see §4). |

### Backend / data

| Concern | Technology |
| --- | --- |
| Database | **Supabase Postgres 17** (`supabase/config.toml`) |
| Auth | **Supabase Auth** (email/password, invite-only — `enable_signup = false`; OTP confirm route; refresh-token rotation) |
| Storage | **Supabase Storage** (member photos, 5 MiB limit) |
| Data access | **`@supabase/supabase-js` 2.x + `@supabase/ssr` 0.7** — no ORM. Typed via generated `Database` type (`npm run db:types`). |
| Business logic in DB | **PL/pgSQL RPCs** (`SECURITY DEFINER`) for validation engine, counter/PIN, activation, retention, dashboards, security log. |
| Authorization | **Postgres RLS** is the primary security boundary (documented as decision D32). |
| Scheduled jobs | **pg_cron** (log purge, attempt retention); optional Vercel Cron hitting `/api/retencao` (disabled by default, no `vercel.json`). |

### Critical dependencies / utilities

- **zod 3** — env validation (`src/lib/env.ts`) and form/input schemas (`src/lib/validation.ts`).
- **class-variance-authority + clsx + tailwind-merge** — variant styling (`cn()` in `src/lib/utils.ts`).
- **lucide-react** — icons. **sonner** — toasts. **@internationalized/date** — date inputs.
- **server-only** — compile-time guard for secret-bearing modules.
- **node:crypto** — AES-256-GCM encrypted HttpOnly cookie for counter (POS) sessions.

### Tooling & quality gates

- **ESLint 9** flat config (`next/core-web-vitals`, `next/typescript`, `no-explicit-any: error`, restricted import of the admin client inside `src/components/**`).
- **Vitest 4** + Testing Library + jsdom (component tests opt-in via docblock); integration tests hit a real Supabase (local/CI ephemeral), with an **allow-list guard** in `tests/setup.ts` that refuses any non-local/non-test project.
- **Supabase CLI 2.117.0** (pinned) for migrations, local stack, and type generation.
- `npm run verify` = typecheck → lint → tests (serial). Build fails on type or lint errors (`ignoreBuildErrors: false`).

### Infrastructure / deployment

- **Vercel** (Hobby plan) — two fully separate projects: *testes* and *produção* (separate GitHub repo, Vercel project and Supabase project; see `docs/PILOTO.md`).
- **GitHub Actions CI**: spins up an ephemeral Supabase in Docker (`supabase start` → migrations + seed), then typecheck/lint/test/build.
- **Security headers** in `next.config.ts`: HSTS (prod), X-Frame-Options DENY, COOP, Permissions-Policy, **CSP in Report-Only**.
- **PWA**: `src/app/manifest.ts`, dynamic icons route, minimal `public/sw.js` (offline fallback page only; never caches authenticated pages).
- **Maintenance mode** via env vars (503 + `Retry-After`, bypass token → cookie), enforced in middleware.
- Planned but **not implemented** (env placeholders only): **Resend** (transactional email), **Asaas** (payments/webhook). **[UNKNOWN/INFERRED]** — no code references exist yet; tables `plans`/`subscriptions`/`push_subscriptions` exist in the schema without app-side consumers found.

---

## 2. Architecture Paradigm

**Classification: Serverless full-stack modular monolith, "thin app / thick database" (BFF over Postgres).**

```
Browser (RSC payload + 67 client islands)
   │
   ▼
Edge middleware ── maintenance gate → session refresh → route/role guard → 403/404 security logging
   │
   ▼
Next.js App Router (Node, Vercel functions)
   ├─ Server Components (pages)   → read via Supabase client under user's RLS
   ├─ Server Actions (27 files)   → zod-validate → write via RLS client or RPC
   ├─ Route handlers (6)          → CSV template/export, auth OTP confirm, cron, icons
   └─ instrumentation.ts          → server error capture → security_events (digest correlation)
   │
   ▼
Supabase
   ├─ Postgres: RLS policies (tenant isolation) + SECURITY DEFINER RPCs (domain rules)
   ├─ Auth (invite-only), Storage (photos), pg_cron (purges)
```

Key characteristics:

- **Monolith organized by feature-per-route**: each route folder co-locates `page.tsx`, `actions.ts`, and its client components (e.g. `src/app/(app)/escola/alunos/{page,actions,novo/student-form}.tsx`).
- **Persona-driven route groups** = bounded contexts in practice: `(app)` back-office (super admin, network, school, partner owner), `(member)` mobile card holder, `(counter)` partner POS, `(auth)` / `(login)` unauthenticated flows.
- **Security model is database-centric**: middleware and `requireProfile()` are explicitly documented as UX convenience; RLS + RPC guards are the real access control. A service-role "admin client" is used only in server code for cross-tenant or session-less operations.
- **Domain logic split between two places**: pure TS helpers in `src/lib/*` (CPF, CSV parsing, dates, validation schemas, role map) and authoritative rules in PL/pgSQL (validation engine, counter PIN throttling, retention/erasure, dashboards).
- **Multi-tenant**: tenant keys `network_id → school_id`, plus `partner_id`; 9 roles (`user_role` enum).
- **No separate API tier**: no REST/GraphQL API for clients; Server Actions are the RPC surface. `/api` exists only for a machine cron endpoint.

---

## 3. Entry Points & Routing Mechanism

### Server entry points

| Entry | File | Role |
| --- | --- | --- |
| Middleware (Edge) | `src/middleware.ts` | Runs on every non-static request (matcher excludes `_next`, icons, sw, images). |
| Instrumentation | `src/instrumentation.ts` | `onRequestError` → logs unhandled server errors to `security_events` with the same `digest` shown to users. |
| Root layout | `src/app/layout.tsx` | HTML shell, fonts, SW registration, consent banner **[INFERRED from components present]**. |
| Route handlers | `src/app/auth/confirm/route.ts`, `src/app/api/retencao/route.ts`, `src/app/icons/[variant]/route.tsx`, `.../importar/modelo/route.ts` ×2, `src/app/(app)/parceiro/historico/exportar/route.ts` | OTP exchange, cron purge (Bearer secret, 404 when disabled), PWA icons, CSV templates, CSV export (rate-limited). |
| Server Actions | 27 `actions.ts` files co-located with routes | All mutations. |

### Client entry points

- No SPA entry; hydration islands via `"use client"` components (forms, wizards, counter flow, menus).
- `src/components/pwa/register-sw.tsx` registers `public/sw.js`.
- Browser Supabase client `src/lib/supabase/client.ts` exists but is **not imported anywhere** — all data access is server-side.

### Routing strategy

- **File-system App Router with route groups**, one layout per *usage context* (not per role):
  - `(app)` — sidebar shell: `/admin/*`, `/rede`, `/escola/*`, `/parceiro/*`
  - `(member)` — mobile shell with bottom nav: `/carteirinha`, `/beneficios`, `/beneficios/[id]`, `/historico`, `/dependentes`, `/perfil`, `/notificacoes`
  - `(counter)` — full-screen POS: `/validar`, `/validar/registros`
  - `(auth)` — `/ativar`, `/convite`, `/esqueci-senha`, `/redefinir-senha`, `/termos`
  - `(login)` — `/login` (split out from `(auth)` in the current uncommitted change set)
  - Root: `/`, `/acesso-negado`, `/manutencao`, `/muitas-tentativas`, `/design-system`, `not-found`, `error`, `global-error`
- **Role → route map is centralized** in `src/lib/roles.ts` (`ROUTE_ACCESS`, `HOME_BY_ROLE`, `PUBLIC_PREFIXES`, `KNOWN_ROOT_SEGMENTS`), fail-closed for unknown protected routes; a test (`tests/security.test.ts`) diffs `KNOWN_ROOT_SEGMENTS` against the filesystem.
- Almost all authenticated routes use `export const dynamic = "force-dynamic"`.

### Middleware / request pipeline (ordered)

1. Overwrite internal path header (anti-spoofing).
2. **Maintenance gate** (env-only, no DB) → 503 rewrite or bypass cookie.
3. **Supabase session refresh** via `@supabase/ssr` cookie adapter (+ "remember me" session-only cookie handling).
4. `auth.getUser()` (server-validated token).
5. Unknown route → log `http.404` (skip prefetch) → pass through to Next 404.
6. No user → public route passes; protected route → redirect `/login?next=…`.
7. Load `profiles.role, status` → suspended ⇒ sign out + 403 rewrite; no role ⇒ `/convite/pendente`.
8. Logged-in on `/` or `/login` → redirect to role home.
9. `canAccess(path, role)` false → log `http.403` + 403 rewrite to `/acesso-negado`.
10. Security events are written **after** response via `event.waitUntil`.

Second-layer guards inside the app: `requireProfile(allowedRoles)` in every layout/page/action (`src/lib/auth.ts`, React `cache()`-deduplicated), rate limiting via DB-backed buckets (`src/lib/security/rate-limit.ts`, fail-open), and RLS/RPC checks in Postgres.

---

## 4. Structural Anti-Patterns & Organization Flaws

Ordered roughly by impact on a new project that copies this structure.

### 4.1 No data-access / repository layer (leaky persistence)

- Supabase queries (`.from()` / `.rpc()`) are written inline in **31 `page.tsx` files** and most `actions.ts` files; only 7 `src/lib` modules touch the DB.
- Table/column names, select shapes, and error handling are duplicated across pages. Changing a column means grepping UI files. Hand-casting RPC results (e.g. `overview as { schools?: Usage[] }` in `admin/escolas/page.tsx`) bypasses the generated types.
- **Recommendation:** introduce `src/server/<domain>/queries.ts` + `mutations.ts` (server-only) that return typed DTOs; pages and actions call those.

### 4.2 Domain logic split between PL/pgSQL and TypeScript without a clear contract

- 103 `SECURITY DEFINER` functions carry core rules (validation engine, PIN throttle, retention, dashboards); TS carries parallel rules (zod schemas, CPF, role mapping, CSV rules). Some rules must be kept in sync by hand (e.g. role-by-member-kind lives in TS and is written by two actions; limits and enums exist in both).
- Every `SECURITY DEFINER` function is a privilege-escalation surface that depends on each function re-checking the caller correctly — hard to review at scale.
- **Recommendation:** document an explicit "DB owns X / app owns Y" contract; generate shared constants/enums from the DB type; prefer `SECURITY INVOKER` + RLS where possible.

### 4.3 Service-role (RLS-bypassing) client used from page/action layer

- `createAdminClient()` is imported by 14 app files, including a **Server Component page** (`src/app/(app)/escola/parceiros/page.tsx`), not only by actions/jobs as its own doc comment prescribes.
- Guard rails exist (`server-only`, ESLint rule limited to `src/components/**`, `tests/client-boundary.test.ts`), but nothing restricts *which server files* may bypass RLS.
- A second, independent service-role client is built in `src/lib/security/logger.ts` (to be Edge-safe), so there are two construction paths for the most sensitive credential.
- **Recommendation:** funnel all privileged operations through a small `src/server/privileged/*` module with named functions; lint-ban the admin client everywhere else.

### 4.4 Inverted dependencies: shared components import from route folders

- `src/components/school/member-list.tsx` imports `AccessLinkButton` and `InviteButton` from `src/app/(app)/escola/alunos/…`.
- `src/components/layout/user-menu.tsx`, `src/app/(member)/perfil/page.tsx`, `src/app/acesso-negado/page.tsx` import `logout` from `src/app/(login)/login/actions` — the uncommitted `(auth)`→`(login)` rename shows how route moves ripple into shared code.
- Sibling features reach into each other: `escola/funcionarios/importar` imports the wizard and types from `escola/alunos/importar`.
- **Recommendation:** shared UI in `components/`, shared actions/types in `src/server/` or `src/features/<domain>/`; route folders only compose.

### 4.5 God modules and oversized files

- `src/lib/validation.ts` (441 lines) holds every zod schema for every domain (school, student, employee, invite, photo review, staff, benefit, dependents, profile, change requests, password) plus slug/prefix helpers.
- Large mixed-concern UI files: `(counter)/validar/result-screen.tsx` (794), `design-system/showcase.tsx` (752), several 300+ line pages that fetch, filter, compute stats, and render (e.g. `admin/escolas/page.tsx` does in-memory filtering/accent-folding of all schools after fetching the full table).
- **Recommendation:** per-domain schema files; extract view-model computation from pages; paginate/filter in SQL rather than in RSC memory.

### 4.6 Mixed UI primitive kits

- HeroUI v3 (itself on react-aria-components) + direct `react-aria` + `@radix-ui/react-slot` / `react-label` + CVA + hand-rolled primitives. `globals.css` contains workarounds for HeroUI variant bugs (`dark:` and `selected:` redefinitions).
- **Recommendation:** pick one headless layer (react-aria **or** Radix) for a new project.

### 4.7 Phantom / undeclared dependencies and dead code

- `globals.css` imports `tw-animate-css` and `@heroui/styles/*`, which are **not declared** in `package.json` (resolved transitively through `@heroui/react`). A HeroUI update can break the build silently.
- `src/lib/supabase/client.ts` (browser client) is unused.
- Env vars and schema tables for Resend, Asaas, subscriptions and push notifications exist with no application code — **[UNKNOWN/INFERRED]** whether planned or abandoned.

### 4.8 Configuration and operations drift

- Ad-hoc SQL outside the migration chain: `supabase/fix_auth_users.sql`, `supabase/verify_schema.sql` (meant to be pasted into the SQL Editor) — a path for environments to diverge from migrations.
- Environment variables use two naming schemes for the same keys (`ANON`/`PUBLISHABLE`, `SERVICE_ROLE`/`SECRET`), resolved in 3+ places (`env.ts`, `middleware.ts`, `logger.ts`) — middleware and logger bypass the zod-validated `env.ts` for Edge reasons.
- Route knowledge is duplicated: filesystem **and** `KNOWN_ROOT_SEGMENTS`/`ROUTE_ACCESS` in `roles.ts` (mitigated by a test, but still two sources of truth; comments already reference the old `(auth)` group for `/login`).
- CSP is Report-Only with `'unsafe-inline'` and `'unsafe-eval'` in `script-src` — no enforcement yet **[INFERRED: no report-uri collector configured]**.
- Middleware does a DB round-trip (`profiles`) on every protected request, then `requireProfile()` does it again per render — two profile reads per navigation.

### 4.9 Testing structure

- Unit, component, and live-DB integration tests share one flat `tests/` folder and one config; integration suites must run serially (`--no-file-parallelism`) because they share a database and tear down with cascading deletes.
- **Recommendation:** split `tests/unit`, `tests/integration` (per-test schema or transaction rollback), `tests/components`, with separate Vitest projects.

### 4.10 Documentation sprawl (non-code, but structural)

- Architecture knowledge is spread across `README.md`, `AGENTS.md`, `DESIGN.md`, `HTTP_STATUS_CODES_STRATEGY.md`, and 10 files in `docs/`, plus extensive decision rationale in code comments (Portuguese). Valuable, but there is no single architecture overview or module map — this file is the first.

---

## 5. What is worth carrying into a new project

Patterns that proved sound and should be reused as-is:

1. **RLS as the primary authorization boundary**, with middleware/`requireProfile` framed as UX only.
2. **Centralized role → route map, fail-closed**, verified by a filesystem-diff test.
3. **zod-validated env access** with `server-only` + `window` guards for secrets.
4. **Security event pipeline**: middleware 403/404 + `onRequestError` with digest correlation, written post-response (`waitUntil` / `after`).
5. **DB-backed rate limiting** (per-account + per-IP buckets, fail-open) and a 429/303 helper for route handlers.
6. **Encrypted HttpOnly cookie** for short-lived operator sessions (AES-256-GCM, idle + absolute expiry).
7. **Idempotent migrations** + ephemeral Supabase in CI + **test allow-list guard** preventing tests against production.
8. **Strict TS + build-fails-on-lint/type** policy.
9. Two fully isolated environments (repo, Vercel, Supabase) with an explicit production-authorization rule for agents.

Patterns to change from day one: §4.1 (data layer), §4.3 (privileged module), §4.4 (dependency direction), §4.5 (per-domain schemas), §4.6 (single headless kit), §4.7 (declare every imported package).

############################################
I wrote the audit to SPECKS/ARCHITECTURE-AUDIT.md, in English so it's ready for the new project. It only reads the code; nothing in the codebase was changed or committed.

Scope: I read the configs, src/, supabase/, tests/ and scripts/, and left out node_modules, .next, lockfiles, binaries and .git. I opened the CI workflow only to confirm how the pipeline runs.
Tech stack: Next.js 15.5 with React 19 and strict TypeScript, Tailwind v4 and HeroUI v3. Data goes through Supabase (Postgres 17, Auth, Storage, pg_cron) with generated types and no ORM. Validation uses zod, tests use Vitest, and deployment is Vercel with GitHub Actions running an ephemeral Supabase.
Architecture: a serverless modular monolith where most of the logic lives in the database. RLS and 103 SECURITY DEFINER functions hold the core rules, and pages and Server Actions call them directly. Folders are organized by feature inside route groups for each type of user.
Entry points and routing: the doc covers the middleware checks in order (maintenance, session, route, role, 403/404 logging), the error hook in instrumentation.ts, 6 route handlers, 27 Server Action files, and the central role-to-route map in src/lib/roles.ts.
Main structural problems found:
There's no data-access layer: 31 pages query the database directly.
Business rules are split between SQL and TypeScript, with nothing defining which side owns what.
The client that bypasses RLS is used from 14 app files, including one page.
Shared components import code from route folders.
validation.ts holds every form schema for the whole app, and several files are 300–800 lines long.
Three different UI component libraries are mixed together.
Two packages used in the CSS (tw-animate-css, @heroui/styles) aren't listed in package.json, and the browser Supabase client is never used.
Env var names and route lists are defined in more than one place, and two SQL scripts sit outside the migrations.
Unconfirmed items: anything I couldn't confirm from the code is tagged [UNKNOWN/INFERRED], such as the unused Resend/Asaas/subscription placeholders and the CSP having no report endpoint.
For the new project: the last section lists 9 patterns worth reusing and the 6 fixes to make from day one.
