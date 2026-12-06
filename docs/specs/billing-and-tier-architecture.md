# Subscription tier architecture, Midtrans billing, and Settings specification

> Status: Accepted specification (Wayfinder ticket #58, reconciled under #66, updated by `ADR-0021`; companions `ADR-0007`, `ADR-0008`, `ADR-0010`, `ADR-0011`, `ADR-0014`, `ADR-0021`, `docs/specs/design-system-contract.md`, `docs/specs/onboarding-and-ai-seeding.md`, `docs/specs/storefront-engine-and-editor.md`, and `docs/specs/i18n-and-localization.md`; folds in `#19` and `#20`)

This specification defines the clean-slate `Subscription Tier` entitlement engine, capability flag matrix, lifetime and optional expiry policy, `subscription_payments` Drizzle schema, server-authoritative Midtrans Snap checkout and webhook verification contract, bilingual Indonesian (`id`, default) and English (`en`) `Platform UI` invoice emails, Dashboard `Settings` (`?tab=general|hours|billing|domain`) and standalone `Help & Docs` (`/help`) interfaces, and FigCraft pricing/settings reconciliation items.

## Overview and scope

MeracikWeb replaces all legacy tier enums and `src/lib/site-config.ts` with a single deep module in `src/features/billing/` serving four commercial tiers:

- **`Starter`**: `Rp 299.000` (`299000` IDR), one-time lifetime payment for `<slug>.meracikweb.id`.
- **`Growth`**: `Rp 999.000` (`999000` IDR), one-time lifetime website payment plus 1-year free `.com` domain registration.
- **`Scale`**: `Rp 2.460.000` (`2460000` IDR, featured plan with Electric Azure accent styling), one-time lifetime website payment plus 1-year free `.com` or `.id` domain registration.
- **`Enterprise`**: Custom pricing (`Let's Talk` / WhatsApp sales consultation, admin-provisioned).

No free published plan exists. Newly onboarded `Tenant` records start in an unpaid `draft` state (`packageTier: null`, `status: 'draft'`, `siteActiveUntil: null`) with sandbox catalog preview caps (`7` products, `5` categories), entering **`Draft Preview`** and **`Choose Plan & Pay`** immediately after onboarding registration (or skipping to `/dashboard` to reach `Settings -> Plan & Billing` later) until payment activates a plan and publishes `<slug>.meracikweb.id`.

---

## Tier policy and capability matrix (`src/features/billing/`)

### Clean-slate module design

Retire and delete `src/lib/site-config.ts` and `src/features/billing/tier.ts` (`normalizePackageTier()`). Move support contact details into a small shared constant module `src/lib/config/support.ts` (`support@meracikweb.id`, `6289630352370`, `meracikweb.id`) and house all tier definitions and entitlement logic behind two files in `src/features/billing/`:

1. **`src/features/billing/plans.ts`**: Declarative plan definitions (`SUBSCRIPTION_TIERS`, `PLAN_DEFINITIONS`, `DRAFT_PREVIEW_CAPABILITIES`, and `TierCapabilities`) usable in both Server and Client modules with zero database or Node builtin imports.
2. **`src/features/billing/policy.ts`**: Pure domain evaluator exposing `resolveTenantEntitlements()`, `canCreateProduct()`, `canCreateCategory()`, `calculateCheckoutAmount()`, and `getSelectableUpgradeTiers()`.

```ts
export const SUBSCRIPTION_TIERS = ['starter', 'growth', 'scale', 'enterprise'] as const
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number]

export interface TierCapabilities {
  maxProducts: number
  maxCategories: number
  customDomain: boolean
  allowedDomainTlds: readonly string[]
  removeBranding: boolean
  variantPriceModifiers: boolean
  compareAtPricing: boolean
  customCtaLabels: boolean
  promoEngine: boolean
  nativeBookingEngine: boolean
  paymentGateway: boolean
  customIntegrations: boolean
}

export interface PlanDefinition {
  id: SubscriptionTier
  name: string
  priceIdr: number | null
  priceDisplay: string
  billingPeriodLabel: string
  durationDays: number | null
  includedDomainYears: number | null
  featured: boolean
  selfServeCheckout: boolean
  capabilities: TierCapabilities
}
```

### Capability flag matrix

| Flag or limit           | Unpaid `draft` (`packageTier: null`) | `Starter` (`starter`) | `Growth` (`growth`) | `Scale` (`scale`)    | `Enterprise` (`enterprise`)            | Version 1 runtime behavior                                                                                                                                      |
| :---------------------- | :----------------------------------- | :-------------------- | :------------------ | :------------------- | :------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `priceIdr`              | `null`                               | `299000`              | `999000`            | `2460000`            | `null` (`Custom`)                      | Server-authoritative Midtrans IDR amount (`null` for `Enterprise` consultation)                                                                                 |
| `durationDays`          | `null`                               | `null` (Lifetime)     | `null` (Lifetime)   | `null` (Lifetime)    | `null` (or contract `siteActiveUntil`) | `siteActiveUntil` stays `null` on all v1 lifetime tiers; non-null values support future trial promos or term plans                                              |
| `includedDomainYears`   | `null`                               | `null`                | `1` (`.com`)        | `1` (`.com` / `.id`) | Custom                                 | Sets `domainActiveUntil = +1 year` on initial `Growth` or `Scale` activation                                                                                    |
| `maxProducts`           | `7`                                  | `20`                  | `100`               | `300`                | `1000`                                 | Checked on creation in `createProductAction` and `Products` UI                                                                                                  |
| `maxCategories`         | `5`                                  | `5`                   | `20`                | `50`                 | `100`                                  | Checked on creation in `createProductCategoryAction` and `Products` UI                                                                                          |
| `customDomain`          | `false`                              | `false`               | `true`              | `true`               | `true`                                 | Unlocks `Custom Domain` claim flow and host routing while `domainActiveUntil` is active                                                                         |
| `allowedDomainTlds`     | `[]`                                 | `[]`                  | `['.com']`          | `['.com', '.id']`    | `['.com', '.id', 'custom']`            | Displayed in `Settings -> Custom Domain` claim card                                                                                                             |
| `removeBranding`        | `false`                              | `false`               | `true`              | `true`               | `true`                                 | Hides `MeracikWatermark` on `/site/[slug]` and `/preview/[tenantSlug]` (`#57` alignment)                                                                        |
| `variantPriceModifiers` | `true`                               | `true`                | `true`              | `true`               | `true`                                 | Keeps existing `+Rp` `Product Variant` options and `#56` seeds accessible without regression                                                                    |
| `compareAtPricing`      | `true`                               | `true`                | `true`              | `true`               | `true`                                 | Keeps `products.originalPrice` compare-at pricing functional across all tiers                                                                                   |
| `customCtaLabels`       | `false`                              | `false`               | `true`              | `true`               | `true`                                 | Gates `hero.primaryButtonText`, `hero.secondaryButtonText`, `announcement_bar.linkLabel`, and `whatsapp_button.label` overrides in `StorefrontEditor.Inspector` |
| `promoEngine`           | `false`                              | `false`               | `false` (v2 `true`) | `false` (v2 `true`)  | `false` (v2 `true`)                    | Deferred to version 2 (`Campaigns`, `Discounts`, flash sales)                                                                                                   |
| `nativeBookingEngine`   | `false`                              | `false`               | `false`             | `false` (v2 `true`)  | `false` (v2 `true`)                    | All four `Transaction Intent` types route via WhatsApp `Order Summary` in v1 (`#54`)                                                                            |
| `paymentGateway`        | `false`                              | `false`               | `false`             | `false` (v2 `true`)  | `false` (v2 `true`)                    | Customer-to-merchant Midtrans checkout deferred to version 2                                                                                                    |
| `customIntegrations`    | `false`                              | `false`               | `false`             | `false`              | `true`                                 | Dedicated engineering and custom API integrations via sales                                                                                                     |

### Pure entitlement resolver and future expiry contract (`src/features/billing/policy.ts`)

Every server and client caller evaluates tenant state through `resolveTenantEntitlements(tenant, now = new Date())` rather than reading `tenant.packageTier` or dates directly:

```ts
export interface TenantEntitlementInput {
  packageTier: SubscriptionTier | null
  status: StoreStatus
  customDomain: string | null
  siteActiveUntil: Date | string | null
  domainActiveUntil: Date | string | null
}

export interface TenantEntitlements {
  tier: SubscriptionTier | null
  plan: PlanDefinition | null
  isDraftPreview: boolean
  isPublished: boolean
  isLocked: boolean
  isPlanExpired: boolean
  hasActiveCustomDomain: boolean
  isDomainExpired: boolean
  capabilities: TierCapabilities
}
```

Resolution rules:

1. **Plan expiration (`siteActiveUntil`)**: `isPlanExpired = Boolean(tenant.siteActiveUntil && toDate(tenant.siteActiveUntil) <= now)`. For all version 1 lifetime plans (`Starter`, `Growth`, `Scale`), `siteActiveUntil` remains `null`, so `isPlanExpired` is `false`. If a future time-framed promo, free trial, or fixed-term `Enterprise` contract populates `siteActiveUntil` and it passes, `isPlanExpired` becomes `true`, public `/site/[slug]` renders `ExpiredSiteScreen` (or falls back when `isLocked`), and Dashboard `Plan & Billing` displays a renewal alert.
2. **Unpaid `draft` preview**: When `tenant.packageTier === null` (or `tenant.status === 'draft'`), `isDraftPreview` is `true`, `capabilities` resolves to `DRAFT_PREVIEW_CAPABILITIES` (`maxProducts: 7`, `maxCategories: 5`, `removeBranding: false`, `customDomain: false`, `customCtaLabels: false`, `variantPriceModifiers: true`, `compareAtPricing: true`), and public `/site/[slug]` returns `notFound()` while `/preview/[tenantSlug]` stays gated to the authenticated `Tenant` owner inside `Storefront Editor` per `docs/specs/proxy-and-auth-boundary.md` and `#63`.
3. **Custom domain validity (`domainActiveUntil`)**: `isDomainExpired = Boolean(tenant.customDomain && tenant.domainActiveUntil && toDate(tenant.domainActiveUntil) <= now)`. `hasActiveCustomDomain` is `true` only when `capabilities.customDomain && Boolean(tenant.customDomain) && !isDomainExpired && !isPlanExpired && !isLocked`. When `domainActiveUntil` expires on `Growth` or `Scale`, the merchant storefront remains live forever at `<slug>.meracikweb.id`, requests arriving on the expired custom host redirect (`307`) to `https://${tenant.slug}.${baseDomain}` (or show `ExpiredSiteScreen` if domain is detached), and `Settings -> Custom Domain` displays an expired renewal notice.

### Enforcement boundaries

1. **Catalog caps (`maxProducts`, `maxCategories`)**:
   - **Creation-only enforcement**: `createProductAction` and `createProductCategoryAction` in `src/features/catalog/actions.ts` count current rows for `organizationId` (across all `Product` statuses), resolve `canCreateProduct(entitlements, currentCount)` and `canCreateCategory(entitlements, currentCount)`, and return `{ success: false, error: '...' }` before inserting when `currentCount >= cap`.
   - **Grandfathered rows**: Existing products and categories above a cap (for instance after a future expired trial or admin tier adjustment) stay readable, editable, deletable, and visible on the storefront. Only creating additional rows is blocked until count drops below the cap or the merchant upgrades.
   - **Products UI**: `src/features/catalog/` (`#59`) renders compact quota badges (`Products: 12 / 20` and `Categories: 4 / 5`), disables create triggers with an inline upgrade link to `/dashboard/settings?tab=billing`, and gates `/dashboard/products/new` when at capacity.
2. **Custom CTA button labels (`customCtaLabels`)**:
   - In `StorefrontEditor.Inspector`, `hero.primaryButtonText`, `hero.secondaryButtonText`, `announcement_bar.linkLabel`, and `whatsapp_button.label` are disabled with an inline `"Available on Growth & above"` upgrade link on `draft` and `Starter`. `saveStorefrontDraftAction` (`src/features/editor/actions.ts`) ignores or strips unauthorized custom CTA overrides on `draft` and `Starter` so API tampering cannot bypass the flag.
3. **Watermark (`removeBranding`)**:
   - Public `/site/[slug]/page.tsx` and `/preview/[tenantSlug]` render `MeracikWatermark` whenever `!entitlements.capabilities.removeBranding` (`draft` preview and `Starter`), and omit it on `Growth`, `Scale`, and `Enterprise`.

---

## Database schema cutover (`src/db/schema/`)

### Updated `organization` columns (`src/db/schema/auth.ts`)

- Change `PackageTier` export to `SubscriptionTier` (`'starter' | 'growth' | 'scale' | 'enterprise'`, exported from `src/features/billing/plans.ts` and re-exported cleanly in `src/db/schema/auth.ts`).
- Change `packageTier` column on `organization` to nullable `text('package_tier').$type<SubscriptionTier | null>()` with `.default(null)` (removing `.notNull()` and `.default('free')`).
- Retain `customDomain` (`varchar('custom_domain', { length: 255 }).unique()`), `domainActiveUntil` (`timestamp` with timezone), `siteActiveUntil` (`timestamp` with timezone, `null` for lifetime plans), and `status` (`'draft' | 'published' | 'suspended' | 'locked'`, default `'draft'`).
- Remove leftover `neonAuth` schema and `userInNeonAuth` / `*InNeonAuth` Drizzle tables from `src/db/schema/auth.ts` (`#20`), verifying no test or migration reference depends on them before deleting.

### Renamed `subscription_payments` table (`src/db/schema/subscription-payments.ts`)

Replace `src/db/schema/orders.ts` (`orders`) with `src/db/schema/subscription-payments.ts` (`subscriptionPayments`):

| Column              | Drizzle definition                                                                             | Nullable | Notes                                                            |
| :------------------ | :--------------------------------------------------------------------------------------------- | :------- | :--------------------------------------------------------------- |
| `id`                | `uuid('id').defaultRandom().primaryKey()`                                                      | No       | Also sent as Midtrans `order_id`                                 |
| `organizationId`    | `text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' })` | No       | Indexed (`subscription_payments_organization_id_idx`)            |
| `userId`            | `text('user_id').references(() => user.id, { onDelete: 'set null' })`                          | Yes      | Indexed (`subscription_payments_user_id_idx`)                    |
| `paymentKind`       | `text('payment_kind').$type<PaymentKind>().notNull().default('tier_activation')`               | No       | `'tier_activation' \| 'tier_upgrade' \| 'domain_renewal'`        |
| `snapshotTier`      | `text('snapshot_tier').$type<SubscriptionTier>().notNull()`                                    | No       | Target `Subscription Tier` locked at checkout creation           |
| `fromTier`          | `text('from_tier').$type<SubscriptionTier \| null>()`                                          | Yes      | Previous active tier (audit trail for difference-based upgrades) |
| `amount`            | `bigint('amount', { mode: 'number' }).notNull()`                                               | No       | Integer IDR computed server-side                                 |
| `status`            | `text('status').$type<SubscriptionPaymentStatus>().notNull().default('pending')`               | No       | `'pending' \| 'paid' \| 'failed' \| 'expired'`                   |
| `paymentMethod`     | `text('payment_method')`                                                                       | Yes      | Midtrans `payment_type`                                          |
| `paymentGatewayRef` | `text('payment_gateway_ref')`                                                                  | Yes      | Midtrans `transaction_id`                                        |
| `paidAt`            | `timestamp('paid_at', { mode: 'date', withTimezone: true })`                                   | Yes      | Settlement timestamp                                             |
| `createdAt`         | `timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow()`         | No       | Row creation timestamp                                           |
| `updatedAt`         | `timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow()`         | No       | Last state update                                                |

Remove `Object.defineProperty(orders, 'tenantId', ...)` (`#21`), update `src/db/schema/relations.ts` (`organization` <-> `subscriptionPayments`, `user` <-> `subscriptionPayments`), and update `src/db/schema/index.ts` exports. Generate a Drizzle SQL migration via `drizzle-kit generate` during implementation to rename `orders` -> `subscription_payments`, add `payment_kind` / `from_tier`, migrate any legacy `package_tier` / `snapshot_tier` values (`free` -> `null` with `draft`, `instant` -> `starter`, `pro` -> `growth`, `enterprise` -> `enterprise`), and drop `neon_auth` schema references if applicable.

---

## Midtrans checkout, verification, and invoice contract (`#19` and `#20`)

### Server-side pricing and difference-based upgrade math

`calculateCheckoutAmount(tenant, targetTier)` inside `src/features/billing/policy.ts` enforces:

1. Reject `targetTier === 'enterprise'` or unknown tier strings (`400`, self-serve checkout unavailable for custom enterprise deals).
2. Read `targetPlan = PLAN_DEFINITIONS[targetTier]`.
3. Evaluate `entitlements = resolveTenantEntitlements(tenant)`:
   - If `entitlements.tier === null` or `entitlements.isPlanExpired` (activating from unpaid `draft` or an expired timed promo/trial) or `tenant.siteActiveUntil !== null` (upgrading from a non-lifetime promo/trial):
     - `paymentKind = 'tier_activation'`
     - `fromTier = tenant.packageTier`
     - `amountIdr = targetPlan.priceIdr`
   - If `entitlements.tier !== null` and `tenant.siteActiveUntil === null` (active lifetime plan):
     - Compare rank in `['starter', 'growth', 'scale', 'enterprise']`.
     - If `targetRank <= currentRank`: return error (`400`, already on this tier or downgrade unsupported).
     - `paymentKind = 'tier_upgrade'`
     - `fromTier = entitlements.tier`
     - `amountIdr = targetPlan.priceIdr - PLAN_DEFINITIONS[entitlements.tier].priceIdr`:
       - `Starter -> Growth`: `999000 - 299000 = 700000`
       - `Growth -> Scale`: `2460000 - 999000 = 1461000`
       - `Starter -> Scale`: `2460000 - 299000 = 2161000`

### Route handlers and authentication boundaries

| Endpoint                          | Auth requirement                                                        | Request validation (Zod)                                                                                                                                                                                                         | Server behavior                                                                                                                                                                                                                                                                                                                                                                                                          |
| :-------------------------------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/checkout`              | `requireActiveTenantContext()` (`401` unauthenticated, `403` no tenant) | `{ packageTier: z.enum(['starter', 'growth', 'scale']) }` (rejects or errors if client passes `amount` per `#19`, or strictly omits/rejects unexpected `amount` field via `.strict()` so tampering fails immediately with `400`) | Uses `currentTenant` from session, calls `calculateCheckoutAmount()`, inserts `subscription_payments` row (`status: 'pending'`), calls `createSnapTransaction()`, returns `{ paymentId, token, redirectUrl, amount }`.                                                                                                                                                                                                   |
| `GET /api/checkout/verify`        | `requireActiveTenantContext()` (`401`/`403`)                            | `?payment_id=<uuid>` (accept `order_id` query alias only for Midtrans redirect compatibility, validated UUID)                                                                                                                    | Queries `subscription_payments` scoped to `organizationId = currentTenant.id`, returns `{ status, paymentId, tier, paymentMethod }`.                                                                                                                                                                                                                                                                                     |
| `POST /api/checkout/verify`       | `requireActiveTenantContext()` (`401`/`403`)                            | `{ paymentId: z.string().uuid() }`                                                                                                                                                                                               | Scoped to `currentTenant.id`. Fetches authoritative Midtrans status (`fetchMidtransStatus(payment.id)`), verifies `isSettlementOrAccept()`, calls `activateSubscriptionPayment()` which enforces `gross_amount === payment.amount` (`#19`).                                                                                                                                                                              |
| `POST /api/midtrans/notification` | Midtrans SHA-512 `signature_key` (`401` on invalid signature)           | Zod schema for Midtrans notification (`order_id`, `status_code`, `gross_amount`, `signature_key`, `transaction_status`, `fraud_status`, `payment_type`, `transaction_id`)                                                        | Looks up `subscription_payments` by `order_id` (`404` if missing). Returns `200` idempotently if already `paid`. On settlement/capture-accept, calls `activateSubscriptionPayment()` verifying `Math.round(Number(gross_amount)) === payment.amount` (`#19`), returning `400` and logging an integrity alert without activating on mismatch. Updates `failed`/`expired` statuses safely without mutating `organization`. |

### Midtrans client fix (`src/features/billing/midtrans-client.ts`)

Replace `const isProd = process.env.NODE_ENV === 'production'` in both `createSnapTransaction()` and `fetchMidtransStatus()` with `const isProd = env.MIDTRANS_IS_PRODUCTION`.

### Activation transaction (`src/features/billing/activation.ts`)

Inside `activateSubscriptionPayment({ paymentId, grossAmount, paymentGatewayRef, paymentMethod })`:

1. Fetch `existingPayment` and `existingTenant` inside `db.transaction`. Return idempotently if `existingPayment.status === 'paid'`.
2. **Payment amount integrity (`#19`)**: Verify `Number.isFinite(grossAmount) && Math.round(grossAmount) === existingPayment.amount`. If mismatched, throw a typed `PaymentAmountMismatchError` so the transaction rolls back and neither `subscription_payments.status` nor `organization.packageTier` changes.
3. Compute updated `organization` fields:
   - `packageTier = existingPayment.snapshotTier`
   - `status = 'published'`
   - `siteActiveUntil`: `PLAN_DEFINITIONS[snapshotTier].durationDays === null ? null : computeExtendedDate(existingTenant.siteActiveUntil, durationDays, now)`
   - `domainActiveUntil`: If `PLAN_DEFINITIONS[snapshotTier].includedDomainYears` is set (such as `1` year on `Growth` or `Scale`) and (`existingPayment.paymentKind === 'domain_renewal'` or `existingTenant.domainActiveUntil === null` or upgrading from a tier without `customDomain`), set/extend by `+365 days`. Upgrading `Growth -> Scale` preserves an existing active `domainActiveUntil` without shortening it.
4. Revalidate `/dashboard`, `/dashboard/settings`, `/dashboard/products`, `/dashboard/editor`, and `/site/${tenant.slug}` (`revalidatePath`).
5. Dispatch invoice email asynchronously (non-fatal on email error).

### Invoice email fix (`src/features/billing/invoice.ts`, `#20`)

- Replace `userInNeonAuth` query with `db.select({ email: user.email, name: user.name }).from(user).where(eq(user.id, params.userId))` from `public.user` (`src/db/schema/auth.ts`).
- Render bilingual `'id' | 'en'` `Platform UI` invoice emails (`ADR-0014`) via `use-intl/core` (`createTranslator` and `createFormatter` with `src/lib/i18n/messages/{id,en}/billing.json`). Resolve the email locale from the `Tenant`'s `defaultLocale` (or active merchant locale, defaulting to `'id'`), keeping `MeracikWeb` branding, `env.EMAIL_FROM` (`'MeracikWeb <noreply@meracikweb.id>'` per `#63`), `${slug}.${baseDomain}` (`meracikweb.id`), `formatCurrency(amount)` preserving `Rp 299.000` dot-separated IDR formatting (`src/lib/i18n/format.ts`), locale-aware `WIB` date formatting (`id-ID` or `en-ID` in `Asia/Jakarta`), and canonical `Subscription Tier` names (`Starter`, `Growth`, `Scale`, `Enterprise`).

---

## Dashboard `Settings` and `Help & Docs` specification

### Navigation and route boundaries

FigCraft `Platform/DashboardSidebar` keeps `Settings` (`sliders-horizontal` icon -> `/dashboard/settings`) and `Help & Docs` (`book-open` icon -> `/help`, opened outside `DashboardShell` per `#60`) in the bottom sidebar group. There is no separate `Billing` sidebar link.

### `/dashboard/settings` (`src/app/(dashboard)/dashboard/settings/page.tsx` and `src/features/dashboard/components/settings-client.tsx`)

Render inside the standard `Dashboard` shell with URL-persisted tabs synced to `?tab=general|hours|billing|domain` (defaulting to `general`). All copy uses bilingual Indonesian (`id`, default) and English (`en`) `Platform UI` messages from `src/lib/i18n/messages/{id,en}/billing.json` and `common.json` via `next-intl` (driven by the `NEXT_LOCALE` cookie in `src/app/(dashboard)/layout.tsx`) and MeracikWeb design tokens (`docs/specs/design-system-contract.md`, removing dark classes and shadcn colors).

#### Tab 1: `General` (`?tab=general`)

Reconciles post-onboarding `Tenant` attributes from `#56`:

- **Business profile**: `Business name` (`organization.name`), read-only `Storefront web address` (`https://<slug>.meracikweb.id` plus draft/live status pill), `Business Type` and `Category` selector (5 groups plus ungrouped `Other` matching `#56`), `Transaction Intent` (`direct_order`, `appointment_booking`, `inquiry_quote`, `reservation`), and **`Storefront language`** (`organization.defaultLocale`: `Indonesian (id)` default or `English (en)`).
- **`Storefront language` scope**: Updating `organization.defaultLocale` controls `<html lang>`, `Storefront Chrome`, WhatsApp `Order Summary`, `seo.ts` metadata, and invoice email locale for the `Tenant`. It never translates existing `Merchant Content` (`organization`, `categories`, `products`, or `storefront_configs` text).
- **Contact and location**: `Phone number` (static `+62` mobile prefix validating Indonesian `628...` numbers for WhatsApp `Order Summary`), `Address`, and `City`.
- **Omissions**: Remove the legacy `Media Sosial & WhatsApp` card from `Settings` because `Storefront Editor` (`storefront_footer` block) owns storefront social links, preventing dual sources of truth.
- **Persistence**: Server Action `updateTenantSettingsAction` (returning `ActionResult<TenantSettings>`) validates `defaultLocale` (`'id' | 'en'`), updates `organization` fields, and revalidates `/dashboard`, `/dashboard/settings`, `/site/${slug}`, and `/preview/${slug}`.

#### Tab 2: `Operating Hours` (`?tab=hours`)

- Replace the legacy single `openTime`/`closeTime` input pair with the structured Monday through Sunday `schedules[]` editor (`open`, `close`, `closed` per day) matching `#56`'s `OperatingHours` schema, plus a global `"Temporarily closed"` override switch (`isOpen`) that displays on the storefront hero/hours block without overwriting weekly hours.

#### Tab 3: `Plan & Billing` (`?tab=billing`)

- **Unpaid `draft` banner**: When `entitlements.isDraftPreview`, displays an info/accent callout: `"Your storefront is in Draft Preview. Choose a plan to publish <slug>.meracikweb.id live."`
- **Current plan summary card**: Plan name (`Draft Preview`, `Starter`, `Growth`, `Scale`, `Enterprise`), `TenantStatusBadge` (`Draft`, `Live`, `Expired`, `Locked`), `TenantTierBadge` (localized via `messages/{id,en}/billing.json` for `Draft`, `Starter`, `Growth`, `Scale`, `Enterprise`), live catalog quota bars (`Products: X / cap`, `Categories: Y / cap`), and `siteActiveUntil` (`Lifetime` or expiration date when set).
- **Upgrade plan grid**:
  - Cards for `Starter` (`Rp 299.000`), `Growth` (`Rp 999.000`), `Scale` (`Rp 2.460.000`, featured badge), and `Enterprise` (`Custom` -> pre-filled WhatsApp sales link).
  - For active lifetime tiers (`Starter` or `Growth`), higher cards show the exact server-computed upgrade delta (`"Upgrade for Rp 700.000"`, `"Upgrade for Rp 1.461.000"` or Indonesian equivalents with dot-separated `Rp` formatting), current tier shows `"Current plan"`, and lower tiers show `"Included in your plan"`.
  - Clicking a self-serve CTA calls `POST /api/checkout`, loads Midtrans Snap (`window.snap.pay(token)` using `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` and `env.MIDTRANS_IS_PRODUCTION` Snap script URL), and polls `POST /api/checkout/verify` on `onSuccess` / `onPending` callbacks before refreshing server data (`router.refresh()`).
- **`Subscription Payment` history table**: Lists the tenant's `subscription_payments` rows (`Date`, `Plan & Type`, `Method`, `Amount` in `IDR`, `Status` badge: `Paid`, `Pending`, `Failed`, `Expired`, and gateway reference ID).

#### Tab 4: `Custom Domain` (`?tab=domain`)

- **Gate on `draft` and `Starter`**: Shows a locked state card explaining `.com` (`Growth`) or `.com`/`.id` (`Scale`) custom domain support with a primary CTA switching to `?tab=billing`.
- **Unconnected `Growth`, `Scale`, or `Enterprise`**: Displays `"Claim your 1-year free .com domain"` (or `.com / .id` on `Scale`) with a desired-domain input and `"Request domain setup via WhatsApp"` button opening a pre-filled WhatsApp message to MeracikWeb support (`+6289630352370`) containing `tenant.slug`, `tenant.id`, and requested domain. `organization.customDomain` remains admin-bound in version 1 to prevent domain squatting.
- **Connected (`tenant.customDomain` set)**: Displays the read-only connected hostname, DNS CNAME guidance (`cname.meracikweb.id`), `domainActiveUntil` renewal date, and an expired renewal WhatsApp CTA when `entitlements.isDomainExpired` is `true`.

### Standalone `/help` (`Help & Docs`)

Shared boundary with `#60` (detailed in `docs/specs/dashboard-and-analytics.md`):

- Implements `/help` outside `DashboardShell` under `src/app/(marketing)/[locale]/help/page.tsx` (`/` + `/help` for `id`, `/en/help` for `en` per `ADR-0014` and `docs/specs/marketing-and-public-pages.md`) with MeracikWeb design tokens (`bg-card`, `border-subtle`, `rounded-lg`) and public navigation (`Back to Dashboard` when authenticated).
- Renders five structured quick-start cards: `Google Maps import & business details`, `Products, categories & +Rp variants`, `Storefront Editor & Roast Craft blocks`, `WhatsApp Order Summary checkout`, and `Plans, Midtrans billing & custom domains`.
- Renders an expandable troubleshooting FAQ accordion and a direct support card with `"Chat on WhatsApp"` (`https://wa.me/6289630352370`) and `"Email support"` (`mailto:support@meracikweb.id`) matching FigCraft `09 · Footer`.

---

## FigCraft and codebase reconciliation inventory

### FigCraft updates (`docs/design/meracikweb-platform.figcraft`)

1. **`Marketing` (`06 · Pricing`, `02 · Hero`, `07 · FAQ`, see full inventory in `docs/specs/marketing-and-public-pages.md`, remaining in English in FigCraft for `#64`)**:
   - Rebuild `Pricing Grid` (`id: 18022`) from 3 cards to a 4-column `1248px` grid (`4 x 294px`, `24px` gap), routing self-serve plan CTAs to `/onboarding?plan={tier}` (`ADR-0021`):
     - `Card · Starter` (`Rp 299.000/lifetime`, `20` products, `5` categories, `.meracikweb.id` link, `Live storefront editor and curated themes`, WhatsApp `Order Summary`, zero commission, CTA `Choose Starter`).
     - `Card · Growth` (`Rp 999.000/lifetime`, free `.com` domain 1 year, `100` products, `20` categories, custom CTA button labels, no MeracikWeb watermark, CTA `Choose Growth`).
     - `Card · Scale (Featured)` (Electric Azure `#0D65E9` fill + `Most Popular` badge, `Rp 2.460.000/lifetime`, free `.com` or `.id` domain 1 year, `300` products, `50` categories, all Growth features plus priority onboarding & setup, CTA `Choose Scale`).
     - `Card · Enterprise` (`Let's Talk`, `1,000` products, `100` categories, `Multi-branch onboarding and tailored workflows`, custom software and API integrations, dedicated technical support, CTA `Contact sales`).
   - Remove free-forever claims and `+Rp` Enterprise-only bullets from `06 · Pricing`; update `"Start free"` Marketing CTA copy to `"Build and preview free"` and `"Build and preview free with up to 7 products. Publish from Rp 299.000."`.
   - Remove `"8 themes"` references in `06 · Pricing` and `07 · FAQ` (`"Live storefront editor and curated themes"` and `"Can I switch between storefront themes after publishing?"`), keeping `05 · Storefront Themes` unchanged per `#61`.
2. **Onboarding `Choose Plan & Pay` and missing `Dashboard` frames**:
   - `Auth & Onboarding`: `Draft Preview`, `Choose Plan & Pay` (shared 4-tier Midtrans Snap checkout step), and `Published Storefront` confirmation (`ADR-0021`).
   - `MeracikWeb - Settings · General` (`1920px` desktop shell, `?tab=general` active).
   - `MeracikWeb - Settings · Operating Hours` (`?tab=hours` active).
   - `MeracikWeb - Settings · Plan & Billing` (`?tab=billing` active, 4-tier upgrade cards + `Subscription Payment` history table).
   - `MeracikWeb - Settings · Custom Domain` (`?tab=domain` active, claim + connected states).
   - `MeracikWeb - Help & Docs` (standalone `/help` screen outside `DashboardShell`).

### Implementation scope boundaries

- **New modules**: `src/lib/config/support.ts`, `src/lib/i18n/messages/{id,en}/billing.json`, `src/features/billing/plans.ts`, `src/features/billing/policy.ts`, `src/features/billing/queries.ts`, `src/features/billing/actions.ts`, `src/db/schema/subscription-payments.ts`, `src/app/(marketing)/[locale]/help/page.tsx`, `src/features/dashboard/components/settings/` (tabs and billing UI), `src/features/marketing/components/help-center.tsx`.
- **Modified modules**: `src/db/schema/auth.ts`, `src/db/schema/relations.ts`, `src/db/schema/index.ts`, `src/lib/env.ts`, `src/features/billing/{activation.ts,checkout.ts,invoice.ts,midtrans-client.ts,types.ts,index.ts,server.ts}`, `src/app/api/checkout/route.ts`, `src/app/api/checkout/verify/route.ts`, `src/app/api/midtrans/notification/route.ts`, `src/features/dashboard/{actions.ts,queries.ts,types.ts}`, `src/features/dashboard/components/{settings-client.tsx,tenant-badges.tsx,dashboard-overview.tsx,sidebar/nav-main.tsx,sidebar/tenant-switcher.tsx}`, `src/features/catalog/{actions.ts,products/,categories/}`, `src/app/(dashboard)/dashboard/{layout.tsx,settings/page.tsx}`, `src/app/(storefront)/site/[slug]/page.tsx`, `src/app/(storefront)/preview/[tenantSlug]/page.tsx`, `src/features/storefront/preview/preview-client.tsx`, `src/features/editor/{actions.ts,components/inspector.tsx,components/toolbar.tsx}`, `src/app/(auth)/onboarding/page.tsx`, `src/features/auth/{actions.ts,server.ts,types.ts}`, `src/proxy.ts` per `docs/specs/proxy-and-auth-boundary.md` and `#63`.
- **Deleted modules**: `src/lib/site-config.ts`, `src/features/billing/tier.ts`, `src/db/schema/orders.ts`.
- **Tests to update or add**: `src/features/billing/billing.spec.ts` (unit tests for `PLAN_DEFINITIONS`, `resolveTenantEntitlements()`, `calculateCheckoutAmount()`, bilingual `'id' | 'en'` `sendInvoiceEmail()` output and `WIB` date formatting with `public.user` resolution per `#20`), `src/features/dashboard/components/tenant-badges.spec.tsx`, `src/features/storefront/preview/preview-client.spec.tsx`, `src/features/editor/components/{canvas-toolbar.spec.tsx,editor.spec.tsx,editor-e2e.spec.tsx}`, `src/db/schema/organization.spec.ts`, `tests/integration/billing/midtrans-pipeline.spec.ts` (auth boundaries, server pricing, mismatch rejection per `#19`, difference upgrades, lifetime vs `siteActiveUntil` expiry, `domainActiveUntil` isolation), and `tests/integration/catalog/catalog-actions.spec.ts` (cap enforcement on `createProductAction` and `createProductCategoryAction`).
