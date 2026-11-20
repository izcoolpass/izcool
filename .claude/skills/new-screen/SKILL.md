---
name: new-screen
description: Checklist for adding a new page to izcool pass (route access map entry, navigation, loading and error boundaries, one h1, tokens only, 44 px targets, empty and error states, toasts, pending marks, browser check). Use whenever a route is added under src/app.
---

# new-screen

Layout and thin adapters live in `src/app/`; queries and logic live in `src/modules/<m>/` (import only through `modules/<m>/index.ts`; `npm run boundaries` enforces it). Copy is pt-BR ("você", no "!"). Visual source of truth: `docs/design-system/izcool-pass-design-system.html` and `DESIGN-SYSTEM-IA.md`.

1. **Route access (fail closed)**: add the prefix to `ROUTE_ACCESS` in `src/shared/config/routes.ts`. `tests/unit/shared/route-access.test.ts` diffs it against the filesystem. The page still calls `requireActor("<area>")` itself.
2. **Server Component by default**; `"use client"` only on interactive leaves. The page is a thin adapter: parse input, call the module, render.
3. **Boundaries**: add `loading.tsx` and `error.tsx` next to the page (or confirm the parent segment's apply). Show pending states with `useTransition` / `useActionState`.
4. **Structure**: one `<h1>` per route (usually via `PageHeader`), semantic HTML, keyboard support, ARIA. Components under 120 lines, files under about 300.
5. **Navigation**: add the entry to the area's nav (see the `_shell` and area layouts) with an icon.
6. **Style**: tokens only, no raw hex, no arbitrary spacing. 44 px touch targets. Statuses are always color + icon + text.
7. **States**: empty state with a next action, error state, loading state. Actions answer with a toast. A queue shows pending-work marks (D107).
8. **Actions**: return `{ success, data | error }` from `src/shared/kernel/result.ts`, zod DTO at the boundary, ownership check on every mutation (tenant scope matches the target row), rate limit on public or form endpoints. Mask CPF everywhere.
9. **Tests**: unit tests for domain logic; component test if it has branching UI.
10. **Browser check** with the `browser-check` skill at 390 and 1280 px, using the role that owns the screen; look at the screenshots. Consider `design:accessibility-review` after a redesign.
