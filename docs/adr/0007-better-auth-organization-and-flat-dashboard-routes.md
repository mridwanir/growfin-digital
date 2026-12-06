# Self-managed Better Auth organization Tenant modeling and flat dashboard routing

> Status: Accepted. §4 (single-`Tenant` scope) and §6 (register-first onboarding as the only path) are partially superseded by [ADR-0022](./0022-blueprint-lifecycle-restoration-on-v1-architecture.md).

MeracikWeb runs self-managed Better Auth inside the Next.js App Router route handler with the Drizzle PostgreSQL adapter. The Better Auth `organization` table replaces the standalone `tenants` table as the single source of truth for merchant `Tenant` configuration. Merchant dashboard navigation migrates from path-scoped `Tenant` slugs to flat routes driven by the active organization session cookie.

## Context

The previous authentication setup relied on Neon Auth managed proxy infrastructure. Indonesian merchants faced delivery failures with magic links and OTP emails routed through external proxy endpoints. Neon Auth also isolated user records in a private database schema, preventing relational queries across commerce tables and blocking custom Better Auth plugins.

ADR 0006 established path-scoped dashboard routes under `/dashboard/[tenantSlug]/...`. Merchants had to synchronize `Tenant` slugs across route segments, which added URL parsing overhead to Server Actions and complicated navigation. The system also maintained an artificial distinction between users, tenants, and organizations across three disjoint database tables.

## Decision

1. **Self-managed Better Auth engine**.
   We replace Neon Auth with self-managed Better Auth mounted at `src/app/api/auth/[...all]/route.ts`. The engine connects directly to PostgreSQL in the `public` schema using the Drizzle adapter. All auth tables reside in the `public` schema: `user`, `session`, `account`, `verification`, `organization`, `member`, and `invitation`. Leftover `neon_auth` schema tables in `src/db/schema/auth.ts` are scheduled for removal in issue `#20`.

2. **Primary and secondary authentication methods**.
   Merchants authenticate with email and password as the primary method, and Google OAuth as the secondary method. We dispatch transactional emails for password resets and email verification directly through Resend without external webhook hops.

3. **`Tenant` modeling via the Organization plugin**.
   The Better Auth `organization` table replaces the standalone `tenants` table behind the `Tenant` boundary in `src/features/auth/server.ts`. We extend the `organization` schema with custom `Tenant` fields: `businessType` (nullable for ungrouped `Other`), `category`, `googlePlaceId`, `googlePlaceTypes`, `transactionIntent`, `packageTier`, `customDomain`, `domainActiveUntil`, `siteActiveUntil`, `operatingHours`, `phone`, `city`, `address`, `googleMapsUrl`, and `status`. The `packageTier` column aligns to canonical `Subscription Tier` keys: `starter`, `growth`, `scale`, and `enterprise` (nullable `null` until paid activation per `ADR-0011`). Billing transactions live in `subscription_payments`, migrated from the legacy `orders` table in issue `#58`. All catalog, `Storefront`, and `Subscription Payment` records link directly to the `organization` table through the `organizationId` foreign key.

4. **Multi-`Tenant` schema posture and single-`Tenant` version 1 scope**.
   The Better Auth `organization` and `member` tables stay multi-`Tenant` ready behind the `src/features/auth/server.ts` `Tenant` boundary so merchants can belong to multiple `Tenant` organizations without schema rewrites. In version 1, dashboard operations stay single-`Tenant`. Each merchant account owns and manages one `Tenant` organization and sees a static `Tenant` switcher in the sidebar per issue `#60`. Multi-`Tenant` management and live switching within the dashboard are deferred.

5. **Flat dashboard routing and standalone help**.
   Dashboard navigation removes path-scoped `Tenant` slug parameters (`docs/specs/dashboard-and-analytics.md`). Active workspace routes inside `DashboardShell` are `/dashboard` (`Tenant` overview and behavioral analytics), `/dashboard/products` (catalog and category management), and `/dashboard/settings` (business profile, operating hours, `Subscription Tier` billing, and custom domain), alongside four `Soon`-badged coming-soon routes (`/dashboard/orders`, `/dashboard/customers`, `/dashboard/campaigns`, and `/dashboard/discounts`). `/dashboard/editor` shares the auth guard while rendering full viewport outside `DashboardShell`, and `Help & Docs` renders as a standalone public route at `/help` outside `DashboardShell`.
   The active `Tenant` context resolves from the session record and the `better-auth.active_organization_id` cookie. Server Actions and Server Components read the active `Tenant` context from `requireActiveTenantContext` in `src/features/auth/server.ts`.

6. **Two-step registration wizard and onboarding guard**.
   New merchant onboarding uses a two-step wizard:

- Account registration collects `Email address`, `Password`, and `Terms` and `Privacy Policy` consent, or Google OAuth (omitting `Full name` on email registration and deriving the initial `user.name` from the email local-part).
- Post-auth onboarding runs in two steps (`Step 1 of 2` and `Step 2 of 2`): Step 1 imports verified business details from a Google Maps link via Google Places API (New) Enterprise or enters manual setup; Step 2 collects and confirms `Business name`, `slug`, `businessType` (or ungrouped `Other`), `category`, `googlePlaceTypes`, `transactionIntent`, `Phone number` (static `+62` mobile input), and optional `address`, `city`, and `operatingHours`.

  Submitting Step 2 provisions the `Tenant` organization (`packageTier: null`, `siteActiveUntil: null`, `status: 'draft'` per `ADR-0011`), inserts owner membership, runs OpenAI starter seeding (with non-blocking fallback to an empty catalog on LLM failure), seeds matching `draft` and `published` `storefront_configs`, sets the active organization session cookie, and redirects to `/dashboard` to preview and activate a `Subscription Tier`.

  The `DashboardGuard` component guards all dashboard routes. When an authenticated session has zero `Tenant` organizations, the guard redirects the merchant to `/onboarding`. First-time Google OAuth merchants land on `/dashboard`, get redirected to `/onboarding`, and immediately see post-auth Step 1 (`Import Business` via Google Maps or manual setup).

## Considered options

- **Retaining Neon Auth managed proxy**. Rejected because Neon Auth limits custom plugin schema extensions, isolates user tables from `public` schema relations, and adds latency to authentication emails.
- **Path-scoped routing with URL `Tenant` slugs**. Rejected because single-`Tenant` merchants do not need slug prefixes in dashboard URLs. URL slugs introduce synchronization bugs between the active session and route params.
- **Maintaining separate `tenants` and `organization` tables**. Rejected because duplicate entity models create redundant synchronization logic without business benefit.

## Consequences

- All auth tables live in the PostgreSQL `public` schema. Standard Drizzle relational queries and forward migrations operate directly across commerce and auth tables.
- Verification and password reset emails dispatch directly through Resend without webhook latency.
- Merchant dashboard URLs remain clean and stable across page reloads.
- Dashboard Server Actions verify authorization against the active organization session cookie without inspecting path parameters.
- First-time merchants complete account registration and `Tenant` creation in a single guided two-step flow.
