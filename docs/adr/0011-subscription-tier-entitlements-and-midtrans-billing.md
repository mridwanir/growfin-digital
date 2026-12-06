# 0011. Subscription tier entitlements, unpaid draft onboarding, and Midtrans billing integrity

> Status: Accepted. §1–§3 (tier lineup, pricing, and lifetime-only access) are partially superseded by [ADR-0015](./0015-blueprint-lifecycle-restoration-on-v1-architecture.md); the Midtrans integrity rules in §4 remain in force.

MeracikWeb retires the free tier and all legacy tier aliases (`free`, `free_trial`, `basic`, `professional`, `instant`, `instan`, `pro`, `pro-basic`, `pro-advanced`, `pro_annual`, `pro_custom`) along with `src/lib/site-config.ts` and `normalizePackageTier()`. It adopts four `Subscription Tier` plans (`Starter`, `Growth`, `Scale`, `Enterprise`), uses an unpaid `draft` workspace state (`packageTier: null`, `status: 'draft'`) immediately after onboarding, evaluates entitlements through a single pure policy module in `src/features/billing/`, and enforces server-authoritative Midtrans checkout and webhook verification over a renamed `subscription_payments` table.

## Context

Pricing logic previously fragmented across four incompatible modules: `src/db/schema/auth.ts` (`'free' | 'instant' | 'pro'`), `src/lib/site-config.ts` (`'free_trial' | 'instan' | 'pro-basic' | 'pro-advanced' | 'enterprise'`), `src/features/billing/tier.ts` (`normalizePackageTier()`), and UI components checking raw tier strings directly. Several safety gaps compounded that drift:

- `POST /api/checkout` accepted unauthenticated `slug` requests and trusted a client-supplied `amount` (`#19`).
- `activateOrderAndTenant()` never verified settled Midtrans `gross_amount` against the persisted payment record (`#19`), and `src/features/billing/midtrans-client.ts` gated endpoints on `process.env.NODE_ENV === 'production'` instead of `env.MIDTRANS_IS_PRODUCTION`.
- `activateOrderAndTenant()` set `siteActiveUntil` to one year on every paid order even when the plan promised lifetime storefront access, locking active storefronts via `ExpiredSiteScreen` without enforcing `domainActiveUntil`.
- `createProductAction` and `createProductCategoryAction` never checked `maxProducts` or `maxCategories`.
- `src/features/billing/invoice.ts` queried the obsolete `neon_auth.user` table (`#20`), and `src/db/schema/orders.ts` used the generic `orders` name with a runtime `tenantId` monkey patch (`#21`).

Product leadership also finalized the version 1 commercial lineup without a free plan: `Starter` (`Rp 299.000`, lifetime), `Growth` (`Rp 999.000`, lifetime storefront plus 1-year `.com` domain), `Scale` (`Rp 2.460.000`, featured plan, lifetime storefront plus 1-year `.com` or `.id` domain), and `Enterprise` (`Custom`).

## Decision

1. **Retire the free plan and adopt `Starter`, `Growth`, `Scale`, and `Enterprise`**.
   Define `SUBSCRIPTION_TIERS = ['starter', 'growth', 'scale', 'enterprise'] as const` (`SubscriptionTier`) as the canonical tier union across PostgreSQL, billing, dashboard, and storefront code. Delete `src/lib/site-config.ts` and `src/features/billing/tier.ts` (`normalizePackageTier()`), move support contact constants to `src/lib/config/support.ts`, and remove all legacy tier strings.

2. **Pre-payment `draft` workspace state after onboarding**.
   Because no free tier exists, post-auth onboarding (`#56`) provisions `organization` with `packageTier: null`, `siteActiveUntil: null`, and `status: 'draft'`. Merchants run Google Maps import, AI starter seeding, catalog edits (up to sandbox draft preview limits of `7` products and `5` categories), and `Storefront Editor` preview (`/preview/[tenantSlug]`) at no cost. Public `<slug>.meracikweb.id` storefronts remain unpublished (`404`) until a paid `Subscription Tier` activates (`status: 'published'`).

3. **Declarative capability matrix and single-seam policy module (`src/features/billing/plans.ts`, `src/features/billing/policy.ts`)**.
   Centralize pricing, term metadata, and capability flags in `PLAN_DEFINITIONS`, evaluated solely through `resolveTenantEntitlements(tenant, now)`:
   - **Catalog limits**: `7 / 5` (unpaid `draft` preview), `20 / 5` (`Starter`), `100 / 20` (`Growth`), `300 / 50` (`Scale`), `1000 / 100` (`Enterprise`), enforced on new creation only in `createProductAction`, `createProductCategoryAction`, and `Products` UI while keeping existing rows above a cap readable and editable.
   - **Version 1 active capabilities**: `customDomain` (`Growth`, `Scale`, `Enterprise`), `removeBranding` hiding `MeracikWatermark` (`Growth`, `Scale`, `Enterprise`), `customCtaLabels` in `Storefront Editor` (`Growth`, `Scale`, `Enterprise`), plus `variantPriceModifiers` (`+Rp` on `Product Variant`) and `compareAtPricing` (`originalPrice`) kept enabled on every tier and in `draft` preview so existing modifiers and `#56` onboarding seeds never break.
   - **Version 2 feature flags**: `promoEngine` (`Campaigns` / `Discounts` on `Growth+`), `nativeBookingEngine` (`Scale+`), and `paymentGateway` (`Scale+`) remain `false` at runtime in version 1 behind the same declarative matrix.
   - **Lifetime access and optional future expiry**: All version 1 paid plans set `siteActiveUntil: null` (lifetime `<slug>.meracikweb.id`), while `resolveTenantEntitlements()` checks `siteActiveUntil <= now` so future time-framed plans or trial promos plug into the same seam without caller changes. `domainActiveUntil` (`+1 year` on `Growth` and `Scale`) governs custom domain routing independently so expired custom domains fall back to `<slug>.meracikweb.id` without locking the merchant storefront.

4. **Server-authoritative Midtrans checkout and `subscription_payments` ledger (`#19`, `#20`, `#21`)**.
   - Require an authenticated active `Tenant` session (`requireActiveTenantContext()`) on `POST /api/checkout` and `POST /api/checkout/verify`.
   - Reject client-supplied `amount` and compute checkout totals strictly on the server via `calculateCheckoutAmount(tenant, targetTier)`: difference-based (`targetPlan.priceIdr - currentPlan.priceIdr`) when upgrading from an active lifetime tier (`Starter -> Growth` `700000`, `Growth -> Scale` `1461000`, `Starter -> Scale` `2161000`), full `targetPlan.priceIdr` when activating from unpaid `draft` or any time-limited promo/trial (`siteActiveUntil !== null`), and HTTP `400` on same-tier, downgrade, or `Enterprise` self-serve requests.
   - Verify `Math.round(Number(grossAmount)) === existingPayment.amount` inside `activateOrderAndTenant()` on both webhook notifications and `/api/checkout/verify`, read `env.MIDTRANS_IS_PRODUCTION` in `src/features/billing/midtrans-client.ts`, query `public.user` in `src/features/billing/invoice.ts` (`#20`) with English `MeracikWeb` copy, and rename `src/db/schema/orders.ts` (`orders`) to `src/db/schema/subscription-payments.ts` (`subscription_payments`) with `paymentKind` (`'tier_activation' | 'tier_upgrade' | 'domain_renewal'`) and zero `tenantId` monkey patches (`#21`).

5. **Admin-provisioned custom domains, unified `/dashboard/settings`, and standalone `/help`**.
   House `General`, `Operating Hours` (weekly `schedules[]`), `Plan & Billing` (in-dashboard Midtrans Snap checkout and `Subscription Payment` history), and `Custom Domain` (admin-provisioned `.com`/`.id` WhatsApp claim request plus read-only `customDomain` and `domainActiveUntil` status) under `/dashboard/settings` synced via `?tab=`, and expose `Help & Docs` outside `DashboardShell` as a public `/help` page (`docs/specs/dashboard-and-analytics.md`).

## Considered options

- **Retain an unlisted `Free` production tier alongside paid tiers**. Rejected because commercial pricing removes free published storefronts (`Starter` at `Rp 299.000` is the entry published plan), while keeping an unpaid `draft` state (`packageTier: null`, `status: 'draft'`) preserves frictionless onboarding and `Storefront Editor` preview before payment.
- **Paywall onboarding inside `/onboarding` before reaching `/dashboard`**. Rejected because merchants convert better after seeing their AI-seeded `Roast Craft` preview and adjusting products inside the dashboard before paying.
- **Charge full target tier price on upgrades (`Starter -> Growth` at `Rp 999.000`)**. Rejected in favor of industry-standard difference-based lifetime upgrades (`targetPlan.priceIdr - currentPlan.priceIdr`) so merchants are never charged twice for an existing lifetime tier.
- **Self-serve `organization.customDomain` edits in `Settings`**. Rejected for version 1 to prevent unverified domain squatting on the unique `customDomain` column without building automated DNS TXT verification infrastructure.

## Consequences

- `docs/specs/onboarding-and-ai-seeding.md` (`#56`) and `docs/specs/storefront-engine-and-editor.md` (`#57`) update cleanly: onboarding lands in `packageTier: null`, `status: 'draft'` until payment, and `MeracikWatermark` hides starting at `Growth` instead of `Enterprise` only.
- `docs/design/meracikweb-platform.figcraft` requires expanding `06 · Pricing` from 3 cards to a 4-column grid (`Starter`, `Growth`, `Scale` accented, `Enterprise`), updating `"Start free"` CTA copy to preview-before-publish phrasing, and adding `Settings` (`4` tabs) and `Help & Docs` frames (`#61` and final FigCraft reconciliation pass).
- Legacy `orders` table migrations, `normalizePackageTier` tests, and `site-config` imports are removed cleanly during implementation alongside `#19`, `#20`, and `#21`.
