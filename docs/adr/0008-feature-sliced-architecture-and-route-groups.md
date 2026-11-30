# 0008. Feature-sliced architecture, App Router route groups, and Tenant boundary

> Status: Accepted

MeracikWeb reorganizes `src/` from horizontal layer folders, `src/components/` and `src/lib/`, into vertical domain slices under `src/features/`. It pairs them with thin App Router Route Groups in `src/app/`, keeps Drizzle schemas centralized in `src/db/schema/`, and isolates Better Auth's `organization` terminology behind a canonical `Tenant` boundary. Legacy code in `frontend/` is removed from the active branch.

## Context

The previous layout scattered each feature across four to five top-level directories: `src/app/`, `src/components/`, `src/lib/`, `src/db/schema/`, and `tests/integration/`, with inconsistent colocation where some pages colocated `*-client.tsx` while others lived in `src/components/`. The `src/lib/` directory mixed domain logic, third-party adapters, and general utilities, and a roughly 400-file legacy Next.js and Supabase app in `frontend/` polluted search and PR reviews. Meanwhile, `ADR-0007` adopted Better Auth's `organization` table while `GLOSSARY.md` defines `Tenant` as the canonical domain term, creating terminology drift across the codebase.

## Decision

1. **Remove legacy `frontend/` directory**. Delete `frontend/` from the active branch and rely on git history for reference.
2. **Thin App Router Route Groups in `src/app/`**. Group pages by application area with zero domain logic inside route files:
   - `(marketing)/[locale]/` handles localized marketing routes `/`, `/help`, `/terms`, and `/privacy` (plus `/en`, `/en/help`, `/en/terms`, and `/en/privacy`) per `ADR-0014`
   - `(auth)/` handles `/login`, `/register`, and `/onboarding`
   - `(dashboard)/` hosts the `DashboardGuard` auth boundary: `(workspace)/` renders `DashboardShell` around `/dashboard`, `/dashboard/products` (with sub-routes `/new`, `/[id]/edit`, and `/categories`, sidebar label `Products`), `/dashboard/settings` housing `Subscription Tier` billing and Midtrans checkout, and coming-soon routes `/dashboard/orders`, `/dashboard/customers`, `/dashboard/campaigns`, and `/dashboard/discounts` marked with `Soon` sidebar badges and zero version 2 tables, while `/dashboard/editor` renders full viewport outside `DashboardShell`
   - `(storefront)/` handles `/site/[slug]` and `/preview/[tenantSlug]`
   - `api/` handles external endpoints, webhooks, and authenticated client lookups: `/api/auth/[...all]`, `/api/midtrans/notification`, `/api/checkout`, `/api/analytics/track`, `/api/storage/*`, `/api/onboarding/*` (`resolve-maps-link`, `slug-availability`), and authenticated active-`Tenant` `/api/generate`
   - Drop `(admin)` from the target route groups; the `/admin` stub is slated for removal in Phase 2 cleanup.
3. **Vertical feature slices in `src/features/`**. Organize application code into nine domain slices:
   - `marketing` handles the landing page, static legal pages (`/terms`, `/privacy`), and standalone `Help & Docs` (`/help`)
   - `auth` handles login, register, onboarding wizard, and session or `Tenant` guards
   - `storefront` handles public rendering, `catalog/`, `cart/`, `sections/`, preview, WhatsApp `Order Summary` checkout, plus legacy `layouts/` slated for replacement by the rebuilt three-region `Storefront` engine in issue `#57`
   - `editor` handles `Storefront` editor compound components and draft or publish actions, split from `dashboard` due to size and distinct concerns
   - `dashboard` handles the merchant shell and sidebar, overview, settings, and coming-soon workspaces
   - `catalog` handles merchant `Product` and `Product Category` management (with internal `products/` and `categories/` submodules), KPI summaries, SKU/stock controls, bulk actions, and CSV export (`ADR-0012`)
   - `billing` handles Midtrans checkout, webhook activation, and invoices
   - `analytics` handles behavioral event tracking (`page_view`, `product_click`, `cart_add`, `checkout_start`, `checkout_complete`), daily visitor hash, `Asia/Jakarta` window aggregation, and dashboard metrics
   - `generator` handles Google Maps URL resolution, Google Places API (New) mapping, and AI `Storefront` and catalog seeding via OpenAI's Responses API using `Business Type` and `Transaction Intent` context
     Each feature follows a lightweight standard shape with `components/`, `actions.ts`, `queries.ts` or `loader.ts`, `schemas.ts` or `types.ts`, domain files, and colocated `.spec.ts` and `.spec.tsx` tests. Subfolders are added only when a feature has genuine sub-domains.
4. **Shared UI and infra layers**.
   - `src/components/ui/` and `src/components/brand/` hold cross-feature UI components and brand assets. `src/hooks/` holds shared hooks.
   - `src/i18n/` holds the `next-intl` routing, request configuration, and navigation helpers per `ADR-0014`, while `src/lib/` holds only infrastructure adapters and shared utilities: `auth/`, `email/`, `storage/`, `i18n/` catalogs and formatters per `ADR-0014`, `env.ts`, and `utils.ts`.
5. **Centralized database schema in `src/db/schema/`**. Keep all Drizzle table definitions and `relations.ts` centralized under `src/db/schema/` so cross-domain foreign keys and migrations remain the single source of truth. Features own their own queries, loaders, and Server Actions. The `src/db/schema/orders.ts` file holds `Subscription Payment` records, scheduled for rename to `subscription_payments` in issue `#58`, separate from deferred version 2 `Order` records.
6. **Cross-feature and server or client boundaries**.
   - Forbid deep cross-feature imports. Features expose explicit public entry points split between client or shared exports in `index.ts` and server-only exports in `server.ts`, `actions.ts`, and `queries.ts`.
   - Use Next.js's `server-only` package in server modules such as `@/db`, `src/lib/auth/server.ts`, and feature server entry points to prevent client bundles from importing server code at build time.
7. **Contain Better Auth `organization` behind `Tenant`**. Keep Better Auth's default `organization` table and plugin API intact inside `src/db/schema/auth.ts` and `src/lib/auth/`. Expose canonical `Tenant` types and helpers, including `organization as tenants`, from `src/features/auth/server.ts` to `src/features/` and `src/app/`. Prohibit runtime `Object.defineProperty(..., 'tenantId', ...)` monkey patches on Drizzle tables per issue `#21`; schema definitions must map `organizationId` columns explicitly.
8. **Test alignment**. Colocate unit `.spec.ts` and component `.spec.tsx` tests inside `src/features/`, widening Vitest's `components` project glob to `src/**/*.spec.tsx`, and group `tests/integration/` into subfolders mirroring `src/features/`.

## Considered options

- **Multi-package pnpm monorepo**. Rejected because a single Next.js app with Route Groups and internal module boundaries avoids workspace build and deployment overhead for a small team while still separating route groups cleanly.
- **Per-feature Drizzle schema files**. Rejected because Drizzle `relations.ts` and foreign keys link nearly every commerce table to `organization`. Splitting schemas across features introduces circular imports and fragments migration review.
- **Renaming Better Auth's table via `schema.organization.modelName: 'tenant'`**. Rejected because Better Auth still hardcodes `organization` across its plugin API, including `authClient.organization.*`, `activeOrganizationId`, and cookie names. Wrapping `organization` at the auth and DB boundary avoids fighting the library and avoids unnecessary migrations.
- **Combining structural moves with behavioral cleanups in one PR**. Rejected because mixing file moves with logic edits makes diffs unreviewable. Execution is split into Phase 1 for structural moves, `frontend/` deletion, `server-only` guards, and green CI with zero behavior changes, and Phase 2 for small follow-up PRs to remove `/admin`, consolidate duplicate `preview-client.tsx` files, and delete compatibility shims.

## Consequences

- Reviewing a feature PR is localized to one `src/features/<name>/` directory, its thin `src/app/` route entry, and its `tests/integration/<name>/` folder.
- Build-time `server-only` guards catch accidental server-to-client leaks immediately instead of at runtime.
- `ADR-0003`'s `src/components/storefront/` path is superseded by `src/features/storefront/`, while its compound component and cart store architecture remains intact.
- Phase 1 touches many import paths while preserving runtime behavior. Phase 2 cleans up remaining legacy shims and the dead `/admin` route safely in isolated PRs.
