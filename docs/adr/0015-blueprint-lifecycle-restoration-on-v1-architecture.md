# 0015. Restore the blueprint growth lifecycle and pricing on the version 1 architecture

> Status: Accepted (2026-12-06). Partially supersedes [ADR-0007](./0007-better-auth-organization-and-flat-dashboard-routes.md) §4 and §6, [ADR-0011](./0011-subscription-tier-entitlements-and-midtrans-billing.md) §1–§3, [ADR-0012](./0012-catalog-slice-and-product-lifecycle.md) (permanent product deletion), and [ADR-0013](./0013-clean-slate-proxy-routing-and-auth-boundaries.md) §5 (retired `/demo`). Execution plan (Indonesian): roadmap [`docs/versioning.md`](../versioning.md) and the `v1.1` family blueprint [`docs/v1.1/blueprint.md`](../v1.1/blueprint.md).

MeracikWeb keeps the version 1 architecture (Drizzle PostgreSQL, Better Auth `organization` as `Tenant`, `storefront_configs` draft and published rows, the three-region `Storefront` engine, server-authoritative Midtrans billing, next-intl, and the feature-sliced layout) and re-implements on top of it the product behavior defined by the Growfin Digital Master Platform Blueprint v2.0/v2.1 and last shipped at commit `0ef9edd`. That behavior covers the anonymous generate, claim, preview window, and lock lifecycle; the blueprint pricing (including the annual Pro Advanced plan); full draft isolation including the catalog; archive-instead-of-delete; multi-business accounts; and the theme, color, and checkout richness. Code from `0ef9edd` is a behavioral reference only and is never copied or reverted wholesale.

## Context

The rewrite from Growfin Digital (`0ef9edd`, Supabase, single `business_demos` table) to MeracikWeb version 1 (ADR-0006 through ADR-0014) fixed real defects in the foundation:

- Checkout trusted a client-supplied amount, and settled Midtrans amounts were never verified.
- Lifetime plans were silently given one-year expiry.
- `/preview` drafts were readable by anyone.
- Tier strings drifted across four modules.
- There was no CI.

The same rewrite also removed growth and product behavior that the blueprint defines as core and that already worked at `0ef9edd`:

- Generating a storefront before registering (`user_id = NULL`).
- The claim flow.
- The 3-day and 7-day `fomo_expires_at` preview window, with reminder emails and the `LockedScreen`.
- The annual Pro Advanced plan at Rp 2.490.000 and Enterprise priced from Rp 15 jt.
- Draft isolation for catalog edits.
- Multi-business accounts.
- 20 layouts across 4 archetypes.
- AI-chosen `themeColor`.
- `PRE_ORDER` and `HOME_SERVICE` fulfillment.

The comparison is recorded in `docs/v1.1/blueprint.md` §2. Product leadership decided on 2026-12-06:

1. The website lifecycle (user journey) follows the blueprint.
2. Pricing follows the blueprint.
3. Developer Golden Rule #4 (draft isolation) is kept and must cover the catalog.
4. Locking behaves as the blueprint describes.
5. Catalog records are archived, not permanently deleted, for now.
6. The Python `outreach_crew` growth engine is discontinued; all work focuses on the Next.js application.
7. OpenAI replaces Gemini as the LLM provider (already implemented).
8. The product is rebranded from Growfin Digital to MeracikWeb.

## Decision

1. **Port behavior, not code.** `0ef9edd` and the blueprint define *what* the product does. The current architecture, `CODING_STANDARDS.md`, `docs/TESTING_STANDARDS.md`, and the design system contract define *how*. No Supabase client, `business_demos` table, service-role access pattern, hard-coded hex color, or hard-coded Indonesian string returns. Known defects in the legacy code are listed in `docs/v1.1/blueprint.md` §8 and must not be reintroduced.

2. **Unclaimed `Tenant` lifecycle replaces register-first onboarding as the primary acquisition path.**
   - An anonymous visitor can generate a `Storefront` from the marketing site. The result is a `Tenant` (`organization` row) with **no owner `member` row**, `status: 'draft'`, `packageTier: null`, and a 3-day **Preview Window**.
   - The visitor views and edits it at a public, non-indexed `/demo/[slug]` route, protected by Cloudflare Turnstile and rate limits at creation time.
   - **Claiming** attaches an authenticated user as owner in a single conditional `UPDATE`/`INSERT` transaction and extends the window to 7 days from claim time. The data never moves between tables (Golden Rule #1).
   - The claim right is proven by a signed claim receipt (cookie or emailed link), never by a client-supplied user id or slug alone.
   - The register-first `/onboarding` flow remains as a secondary path for visitors who sign up before generating.

3. **Lock instead of delete.** When the Preview Window ends without payment, or a time-limited plan expires (subject to the lifetime-tier fallback in open decision `KD-02`, `docs/v1.1/blueprint.md` §7.2), the `Tenant` becomes `locked`:
   - Evaluation happens on read through `resolveTenantEntitlements()`.
   - A daily cron persists the state.
   - Merchants still see the `Tenant` in the dashboard but cannot edit or publish until they pay.
   - Data is never deleted.

4. **Blueprint pricing.**
   - The third tier is an annual plan (Rp 2.490.000, `siteActiveUntil` and `domainActiveUntil` both +365 days, renewable).
   - Enterprise is displayed as "from Rp 15 jt", without self-serve checkout.
   - Tier display names and whether the canonical keys change are open decision `KD-01` (`docs/v1.1/blueprint.md` §7.2). Until it is resolved, the canonical keys `starter | growth | scale | enterprise` stay in code.

5. **Full draft isolation (Golden Rule #4).** Publishing freezes the catalog into the published `storefront_configs` row as a snapshot. Public `Storefront` pages read only published data. Dashboard catalog edits remain drafts until the merchant publishes again, or until a payment activation publishes them.

6. **Archive-only catalog removal.** Merchant-facing "Delete" actions on products and categories become "Archive" (with restore). No merchant action issues a SQL `DELETE` on `products`, `categories`, or `organization`, and storage objects referenced by any published snapshot are never removed.

7. **Multi-business accounts.** A user may own several `Tenant` organizations. The static `Tenant` switcher from ADR-0007 §4 becomes live switching through the Better Auth active organization. Claiming while already owning a `Tenant` is allowed.

8. **Theme and checkout parity.**
   - The OpenAI seed returns a semantic `themeColor`, which the `Storefront` theme layer turns into accessible palette tokens.
   - Additional themes are ported as `ThemeManifest` entries of the three-region engine, not as per-archetype layout wrappers.
   - The `Fulfillment Mode` set gains `PRE_ORDER` (pickup date and time plus greeting card text) and `HOME_SERVICE`.

## Considered options

- **Revert to `0ef9edd`.** Rejected because it reopens the billing, authorization, and preview-exposure defects fixed by ADR-0011 and ADR-0013 and discards the CI, i18n, and relational catalog work.
- **Keep register-first onboarding and add a FOMO timer after sign-up.** Rejected because the blueprint's acquisition strategy depends on a zero-friction preview before any account exists.
- **Separate `unclaimed_demos` table promoted on claim.** Rejected by Golden Rule #1 (no table hopping).
- **Lock evaluated only on read (as at `0ef9edd`) or only by cron.** Rejected. Read-time evaluation alone leaves `status` misleading for dashboards and reports, and cron alone leaves gaps of up to 24 hours. Both are used.
- **Draft catalog tables (`products_draft`).** Rejected in favor of a published snapshot, because duplicating four relational tables doubles every catalog query and migration.

## Consequences

- `GLOSSARY.md` gains `Unclaimed Tenant`, `Claim`, `Claim Receipt`, `Preview Window`, `Locked Tenant`, and `Published Catalog Snapshot`. `Subscription Tier` and `Fulfillment Mode` are updated once decisions `KD-01` and `KD-08` are resolved.
- The specs for onboarding, billing, catalog, storefront and editor, proxy and auth boundary, dashboard, and marketing must be revised as each workstream lands. `docs/v1.1/blueprint.md` §6 lists which sub-version owns which spec update.
- New infrastructure: Turnstile keys, a generation rate-limit store, a lifecycle cron (`CRON_SECRET` already exists in `src/lib/env.ts`), and transactional emails ("storefront ready", preview-window reminder, renewal reminder).
- Unclaimed `Tenant` rows accumulate because nothing is ever deleted. Storage and query costs must be monitored, and indexes added on lifecycle columns.
