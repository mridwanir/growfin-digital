# Dashboard shell, Overview analytics, coming-soon workspaces, and Help & Docs specification

> Status: Accepted specification (Wayfinder ticket #60; companions `ADR-0004`, `ADR-0007`, `ADR-0008`, `ADR-0010`, `ADR-0011`, `ADR-0012`, `ADR-0014` / `#66`, `docs/specs/i18n-and-localization.md`, `docs/specs/design-system-contract.md`, `docs/specs/onboarding-and-ai-seeding.md`, `docs/specs/storefront-engine-and-editor.md`, `docs/specs/billing-and-tier-architecture.md`, and `docs/specs/catalog-and-products.md`; folds in `#21`, `#23`, `#24`, and `#26`)

This specification defines the `Dashboard` sidebar shell, the full-viewport separation of `/dashboard/editor`, the four informative Version 2 coming-soon workspaces, the standalone public `/help` documentation route, the expanded five-event behavioral `Analytics Event` pipeline, the reconciled `Overview Dashboard` interface, and the FigCraft reconciliation inventory.

## Overview and scope

Version 1 aligns `docs/design/meracikweb-platform.figcraft` (`MeracikWeb - Overview Dashboard` and `Platform/DashboardSidebar`) with MeracikWeb's behavioral analytics model (`ADR-0004`), single-`Tenant` workspace scope (`ADR-0007`), and `Catalog` and `Billing` boundaries (`#58` and `#59`).

1. **Sidebar-first workspace shell**: Removes the persistent `h-16` desktop top bar so desktop screens open directly with breadcrumbs and workspace headers alongside a `240px` `bg-sidebar` sidebar, keeping a compact trigger bar on mobile (`md:hidden`) and moving `/dashboard/editor` out of the sidebar shell so `Storefront Editor` renders full viewport.
2. **Coming-soon routes with `Soon` badges**: Retains `Orders`, `Customers`, `Campaigns`, and `Discounts` in `Platform/DashboardSidebar` with `Soon` badges linking to a shared informative `ComingSoonWorkspace` layout that explains the active Version 1 workflow and points back to live tools.
3. **Standalone public `Help & Docs` (`/help` and `/en/help`)**: Places `Help & Docs` outside `DashboardShell` at `src/app/(marketing)/[locale]/help/page.tsx` with auth-aware navigation, bilingual `id` (default) and `en` copy, five quick-start action cards, a troubleshooting FAQ accordion, and WhatsApp and email support links.
4. **Five-event behavioral analytics and `Overview Dashboard`**: Expands `AnalyticsEvent` (`page_view`, `product_click`, `cart_add`, `checkout_start`, `checkout_complete`), drops unverified monetary `total` payloads, adds explicit `tenantSlug` tracking across subdomains and custom domains, buckets metrics in `Asia/Jakarta` (`UTC+7`), defaults Overview to `?range=30d`, and reconciles all FigCraft Overview cards (`Storefront Views`, `Unique Daily Visits`, `WhatsApp Dispatches`, `Conversion Rate`, `Storefront Activity`, `Category Interest`, `Traffic Sources`, `Checkout Funnel`, `Storefront Profile & Readiness`, and `Most Popular Products`) with zero monetary order revenue.

---

## Dashboard shell and `Platform/DashboardSidebar`

### Route group framing (`src/app/(dashboard)/`)

Separate authenticated workspace layout concerns cleanly without changing any URL path:

- **`src/app/(dashboard)/layout.tsx`**: Sets `export const instant = false`, reads the `NEXT_LOCALE` cookie with `'id'` fallback, renders `<html lang={platformLocale}>` with shared font variables (`design-system-contract.md`), wraps `<NextIntlClientProvider messages={null}>` (passing only scoped message slices to client workspaces and `Storefront Editor`), and hosts `DashboardGuard` calling `requireActiveTenantContext()` so every `/dashboard` route requires an authenticated merchant with an active `Tenant` (redirecting to `/login` or `/onboarding` otherwise).
- **`src/app/(dashboard)/(workspace)/layout.tsx`**: Renders `DashboardShell` around `/dashboard`, `/dashboard/products`, `/dashboard/products/new`, `/dashboard/products/[id]/edit`, `/dashboard/products/categories`, `/dashboard/settings`, `/dashboard/orders`, `/dashboard/customers`, `/dashboard/campaigns`, and `/dashboard/discounts`.
- **`src/app/(dashboard)/dashboard/editor/page.tsx`**: Sits outside `(workspace)/` directly under `(dashboard)/` so `/dashboard/editor` receives the auth guard, `<html lang={platformLocale}>`, and `<NextIntlClientProvider>` without `DashboardShell` or the sidebar, letting `StorefrontEditor.Toolbar`'s `Exit` button navigate cleanly back to `/dashboard` (`#57`).

### `DashboardShell` layout (`src/features/dashboard/components/dashboard-shell.tsx`)

- **Skip link**: Keep the accessible `<a href="#main-content">Skip to main content</a>` control using `bg-accent-solid text-on-accent focus-visible:outline-focus`.
- **Desktop (`>= md`)**: Omit the persistent `h-16` sticky top header bar. `SidebarInset` uses `bg-page text-body` and renders `<main id="main-content" className="flex-1 p-6 lg:p-8">` so each workspace page opens directly with its FigCraft breadcrumb (`Home > ...`) and page header (`H2` title, subtitle, and primary actions).
- **Mobile (`< md`)**: Render a compact `md:hidden` sticky top bar (`h-14 border-b border-separator bg-card px-4 flex items-center gap-3`) containing `SidebarTrigger` (`aria-label="Open navigation menu"`) and `currentTenant.name`.

### `Platform/DashboardSidebar` contract (`src/features/dashboard/components/sidebar/`)

Build the `240px` `bg-sidebar` (`#EFF2F6`) sidebar using MeracikWeb tokens (`border-separator`, `text-primary`, `text-secondary`, `bg-card`, `border-subtle`, `bg-accent-solid`) with zero `dark:` modifiers:

1. **Sidebar brand (`dashboard-sidebar.tsx`)**: Renders `Brand/Mark-Colored` + `MeracikWordmark` linking to `/dashboard`.
2. **Static `Active Store Switcher` (`tenant-switcher.tsx`)**:
   - Displays a `Store` icon avatar, `currentTenant.name`, domain line (`currentTenant.customDomain` when active, else `${currentTenant.slug}.${baseDomain}`), and a muted `Draft` or `Live` indicator.
   - Because Version 1 is single-`Tenant` (`ADR-0007`), clicking opens a compact read-only `Popover` showing `Active Business`, `Subscription Tier` badge, `Storefront` URL, and quick links (`Business Settings` -> `/dashboard/settings?tab=general` and `Preview Draft` -> `/preview/${slug}` or `Open Storefront` -> `https://${host}`). No fake multi-tenant switcher list or switching mutation exists in Version 1.
3. **Navigation groups (`nav-main.tsx`)**:
   - **`WORKSPACE` group**:
     - `Overview` (`LayoutGrid` icon -> `/dashboard`, active when `pathname === '/dashboard'`)
     - `Orders` (`ShoppingBag` icon -> `/dashboard/orders`, neutral `Soon` `Badge`)
     - `Products` (`Package` icon -> `/dashboard/products`, active on `/dashboard/products` and `/dashboard/products/*`, zero numeric badge per `#59`)
     - `Customers` (`Users` icon -> `/dashboard/customers`, neutral `Soon` `Badge`)
   - **`STOREFRONT` group**:
     - `Storefront Editor` (`Palette` icon -> `/dashboard/editor`)
     - `Campaigns` (`Zap` icon -> `/dashboard/campaigns`, neutral `Soon` `Badge`)
     - `Discounts` (`Tag` icon -> `/dashboard/discounts`, neutral `Soon` `Badge`)
   - **Bottom utility group**:
     - `Settings` (`SlidersHorizontal` icon -> `/dashboard/settings`, active on `/dashboard/settings`)
   - `Help & Docs` (`BookOpen` icon -> `/help` or `/en/help` matching active `Platform UI` locale, `target="_blank"`, `rel="noopener noreferrer"` with localized `"opens in a new tab"` accessible context)

- Active items use a `bg-card border border-accent-border text-primary font-semibold shadow-raised` pill with a `3px` left `#0D65E9` (`bg-accent-solid`) bar and `#0D65E9` icon tint matching `Platform/DashboardSidebar`.

4. **Language switcher and account card (`nav-user.tsx`)**:
   - Include an `ID | EN` `Platform UI` language switcher (`src/components/ui/locale-switcher.tsx`) in `Platform/DashboardSidebar` (bottom utility area or `nav-user.tsx`). Selecting `'id'` or `'en'` writes the `NEXT_LOCALE` cookie (`path=/; max-age=31536000; SameSite=Lax`) and calls `router.refresh()` so dashboard server and client components re-render in the chosen locale on flat `/dashboard/*` routes.
   - Displays merchant initials avatar, `user.name` (derived from email local-part per `#56` until changed), and `user.email` in bilingual `Platform UI` (`'id'` default, switchable to `'en'`).
   - Clicking `Log out` (`IconButton` or menu item with localized `aria-label`) calls `authClient.signOut()` and redirects to `/login`.

---

## Informative coming-soon workspaces

Routes `/dashboard/orders`, `/dashboard/customers`, `/dashboard/campaigns`, and `/dashboard/discounts` render a shared server component `ComingSoonWorkspace` (`src/features/dashboard/components/coming-soon-workspace.tsx`) inside `DashboardShell`. These routes execute zero version 2 database queries and render zero fake sample rows or disabled interactive forms. All `ComingSoonWorkspace` headings, `Coming in Version 2` badges, workflow explanations, and `Planned in Version 2` bullets resolve via `next-intl` (`getTranslations`) from `src/lib/i18n/messages/{id,en}/dashboard.json` (defaulting to `'id'`; English copy below serves as the `en` catalog baseline).

Each page displays:

1. Breadcrumb (`Home > <Title>`), page `<h1>`, and a `Coming in Version 2` `Badge` (`info` tone).
2. A `Card` summarizing how Version 1 handles the workflow today and a primary action link to the active Version 1 surface, plus a secondary link back to `/dashboard`.
3. A 3-item `Planned in Version 2` preview list describing upcoming capabilities.

| Route                  | Sidebar label | Version 1 explanation and active workflow CTA                                                                                                                                                                                                                         | Planned Version 2 preview bullets                                                                                                                      |
| :--------------------- | :------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard/orders`    | `Orders`      | Version 1 dispatches every visitor selection straight to your WhatsApp as a structured `Order Summary`. Configure your WhatsApp number and `Transaction Intent` in Business Settings -> `/dashboard/settings?tab=general` (secondary: `View Funnel` -> `/dashboard`). | Persistent order queue (`Pending`, `Processing`, `Shipped`, `Completed`), customer and line-item detail pages, CSV export and courier tracking updates |
| `/dashboard/customers` | `Customers`   | Version 1 connects visitors directly to your business over WhatsApp without storing personal customer profiles. Monitor daily visit volume and checkout starts in Overview -> `/dashboard`.                                                                           | Customer directory with repeat visit and spend history, merchant tags (`VIP`, `Repeat`), lifetime metrics and CSV export                               |
| `/dashboard/campaigns` | `Campaigns`   | Share storefront URLs tagged with UTM parameters (`?utm_source=...&utm_medium=...&utm_campaign=...`) and measure campaign clicks inside Overview `Traffic Sources` -> `/dashboard` (primary: `Edit Storefront Announcement` -> `/dashboard/editor`).                  | Seasonal campaign pages and announcement scheduling, UTM campaign attribution reports, repeat-buyer broadcast triggers                                 |
| `/dashboard/discounts` | `Discounts`   | Highlight promotional prices today using `Compare-at price` on individual products to display crossed-out original prices and percentage-off badges -> `/dashboard/products`.                                                                                         | Promo codes and percentage or fixed cart vouchers, category-wide flash sale schedules, minimum spend and usage limits                                  |

---

## Standalone `Help & Docs` (`/help` and `/en/help`)

`Help & Docs` lives outside `DashboardShell` as a public standalone documentation route at `/help` (Indonesian default) and `/en/help` (English) via `src/app/(marketing)/[locale]/help/page.tsx` backed by `src/features/marketing/components/help-center.tsx`.

### Routing and `src/proxy.ts` requirement

Because `src/proxy.ts` treats unknown single-segment root-domain paths outside `RESERVED_SLUGS` in `src/lib/config/routing.ts` as tenant slugs, `'help'`, `'id'`, and `'en'` MUST appear in `RESERVED_SLUGS` per `docs/specs/proxy-and-auth-boundary.md`, ticket `#63`, `ADR-0013`, and `ADR-0014`, while `src/proxy.ts` delegates `/help`, `/en/help`, and `/id/help` on root domains to `next-intl` `createMiddleware(routing)` (`localePrefix: 'as-needed'`, `localeDetection: false`) rather than resolving `'help'` as a tenant slug.

### Layout, auth-aware header, and content

- **Header**: Renders the public `MeracikWeb` top bar (`MeracikWordmark` linking to `/`). On the server, `page.tsx` checks `getSession()` without redirecting:
  - When signed in: shows a `Back to Dashboard` primary link (`/dashboard`).
  - When signed out: shows `Log in` (`/login`) and `Get started` (`/onboarding`).
- **Quick-start guide grid (5 cards)**:
  1. `Google Maps import & business details`: Importing hours, address, and `Business Type`, plus choosing `Transaction Intent` (links to `/onboarding` or `/dashboard/settings?tab=general`).
  2. `Products, categories & +Rp variants`: Adding products, SKU, stock alerts, compare-at pricing, and `+Rp` variant modifiers (links to `/dashboard/products`).
  3. `Storefront Editor & Roast Craft blocks`: Customizing `Header`, `Sections`, and `Footer` blocks, previewing `Draft`, and publishing live (links to `/dashboard/editor`).
  4. `WhatsApp Order Summary checkout`: How `Direct order`, `Appointment & booking`, `Inquiry & custom quote`, and `Reservation` route to WhatsApp `+62` (links to `/dashboard/settings?tab=general`).
  5. `Plans, Midtrans billing & custom domains`: Understanding `Draft Preview`, `Starter`, `Growth`, `Scale`, `Enterprise`, difference-based upgrades, and `.com` / `.id` claims (links to `/dashboard/settings?tab=billing`).
- **Troubleshooting FAQ accordion**:
  - `Why is my storefront still in Draft instead of live at .meracikweb.id?`
  - `Why is the WhatsApp button hidden or disabled on my storefront?`
  - `How do custom .com and .id domains activate and renew?`
  - `How does MeracikWeb measure visits and popular products without cookie banners?`
- **Direct support card**: Uses `src/lib/config/support.ts` (`#58`) to render `Chat on WhatsApp` (`https://wa.me/6289630352370`) and `Email support` (`mailto:support@meracikweb.id`).

---

## Behavioral `Analytics Event` model and pipeline

### Schema cleanup and typed JSONB (`src/db/schema/analytics.ts`, `#21`)

1. Remove `Object.defineProperty(analyticsEvents, 'tenantId', ...)` from `src/db/schema/analytics.ts` (`#21`, `ADR-0008`).
2. Add explicit Drizzle JSONB type annotations:
   - `acquisition: jsonb('acquisition').$type<Acquisition | null>()`
   - `eventData: jsonb('event_data').$type<AnalyticsEventData | null>()`
3. Keep `organizationId` foreign key and indexes `(organizationId, createdAt)` and `(organizationId, event, createdAt)`.

### Five-event taxonomy and Zod validation (`#23`)

Expand `ANALYTICS_EVENTS` in `src/features/analytics/types.ts` and validate `POST /api/analytics/track` (`src/features/analytics/track.ts`) using a strict Zod discriminated union rather than manual `typeof` checks:

```ts
export const ANALYTICS_EVENTS = [
  'page_view',
  'product_click',
  'cart_add',
  'checkout_start',
  'checkout_complete',
] as const

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number]
```

| Event name          | Fire trigger on `/site/[slug]`                                                                                     | `eventData` Zod contract                                                                                                                                                                                                                                              | `acquisition` stored |
| :------------------ | :----------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------- |
| `page_view`         | `PageViewTracker` mount on public storefront layout                                                                | `null`                                                                                                                                                                                                                                                                | Yes (UTM / Referer)  |
| `product_click`     | `StorefrontIntent.ActionTrigger` click (both opening `CustomizationModal` and direct-adding zero-variant products) | `{ productId: z.string().uuid(), categoryId: z.string().uuid().nullable() }`                                                                                                                                                                                          | `null`               |
| `cart_add`          | Adding an item to the selection tray (`ActionTrigger` direct-add or `CustomizationModal` submit)                   | `{ productId: z.string().uuid(), categoryId: z.string().uuid().nullable(), quantity: z.number().int().min(1).max(999) }`                                                                                                                                              | `null`               |
| `checkout_start`    | Opening `StorefrontIntent.Sheet` with at least one item in the tray                                                | `null`                                                                                                                                                                                                                                                                | `null`               |
| `checkout_complete` | Validated WhatsApp `Order Summary` dispatch                                                                        | `{ transactionIntent: z.enum([...]), fulfillmentMode: z.enum(['DINE_IN', 'TAKEAWAY', 'PICKUP', 'DELIVERY']).optional(), itemCount: z.number().int().min(1), items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1) })).max(100) }` | `null`               |

**Monetary exclusion invariant**: `checkout_complete` MUST NOT store or transmit `total`, line prices, or customer PII (`customerName`, address, table number) in `eventData` (`ADR-0004`). Keep the stored database event key `'checkout_complete'` for backward compatibility while labeling it `WhatsApp Dispatches` in UI copy.

### Subdomain and custom-domain slug propagation fix (`src/features/analytics/client.ts`)

Currently `client.ts` parses `window.location.pathname.match(/^\/site\/([^/?#]+)/)`, which drops events on `<slug>.meracikweb.id` and custom domains because `src/proxy.ts` rewrites `/` internally to `/site/[slug]` without changing the browser pathname.

- Update `trackEvent(event, metadata, tenantSlug?)` to accept an explicit `tenantSlug` passed from `SiteLayout` (`PageViewTracker`) and `StorefrontIntent.Root` (`tenant.slug`).
- Skip firing inside `/preview/` routes (`window.location.pathname.startsWith('/preview/')`) so editor previews never pollute merchant analytics.
- Fall back to `getSlugFromPathname(window.location.pathname)` only when `tenantSlug` is omitted.
- When `StorefrontIntent.ActionTrigger` adds a zero-variant `Product` directly without opening `CustomizationModal`, fire both `product_click` and `cart_add` so `Product Clicks >= Tray Additions` holds in the funnel.

### `Asia/Jakarta` (`UTC+7`) windowing and SQL queries (`src/features/analytics/queries.ts`)

`getTenantAnalyticsMetrics(tenantId, userId, range = '30d')` accepts `range: 'today' | '7d' | '30d'` (`DEFAULT = '30d'`):

1. **Timezone boundaries**: Compute `todayStart` and rolling `7d` / `30d` boundaries in `Asia/Jakarta` (`UTC+7`, e.g. `date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'`) and compute the immediately preceding equal-length comparison window (`yesterday`, `prior 7 days`, `prior 30 days`) for period-over-period `%` deltas.
2. **KPIs**:
   - `storefrontViews`: count of `page_view`
   - `uniqueDailyVisits`: `COUNT(DISTINCT visitor_hash)` (on `Today`, same-day unique visitors; on `7d`/`30d`, daily-unique visit sessions because `visitorHash` rotates daily per `ADR-0004`)
   - `whatsappDispatches`: count of `checkout_complete` (plus `checkoutStarts`: count of `checkout_start`)
   - `conversionRate`: `uniqueDailyVisits > 0 ? Number(((whatsappDispatches / uniqueDailyVisits) * 100).toFixed(2)) : 0` (visit-to-WhatsApp rate)
3. **Time series (`Storefront Activity`)**:
   - `today`: 24 hourly buckets (`00:00` to `23:00 WIB`)
   - `7d` / `30d`: 7 or 30 daily buckets in `Asia/Jakarta`
   - Zero-filled series returning `{ bucketLabel, views, dispatches }` for every bucket in the active window.
4. **Category donut (`Category Interest`)**:
   - Counts `product_click` events grouped by `products.categoryId` (falling back to `eventData->>'categoryId'`, joined to `categories.name`, with `null` grouped as `Uncategorized`). Returns top 5 categories plus aggregated `Other` if more than 5 exist, each with `{ categoryId, name, clicks, sharePercent }`.
5. **Channel attribution (`Traffic Sources`)**:
   - Aggregates `page_view` rows over the active window. Rows with `acquisition IS NULL` map to `Direct & Bookmarks` rather than being dropped.
   - Normalize `acquisition.source` and `acquisition.campaign` into clean display groups (`Organic Search` for Google/Bing/DuckDuckGo/Yahoo, `Social Media` for Instagram/TikTok/Facebook/Threads/X/YouTube, `WhatsApp & Referral` for `wa.me`/`whatsapp`, `UTM Campaigns` when `acquisition.campaign` is set, `Direct & Bookmarks` when null, else hostname), returning total visits, segmented shares, and top driver with prior-period delta.
6. **Funnel (`Checkout Funnel`)**:
   - 5 monotonic behavioral counts (`Storefront Views` -> `Product Clicks` -> `Tray Additions` -> `Checkout Starts` -> `WhatsApp Dispatches`) with step-over-step drop percentages (`-X.X% drop`).
7. **Product ranking (`Most Popular Products`)**:
   - Aggregates `product_click` counts per `productId` and `checkout_complete` item dispatches (expanding `event_data->'items'` via `jsonb_array_elements`) over the active window, joined to `products` and `categories` (`status = 'active'` or existing product record), ordered by `clicks DESC, dispatches DESC`, limit `5`.

---

## `Overview Dashboard` UI specification (`/dashboard`)

Implemented in `src/app/(dashboard)/(workspace)/dashboard/page.tsx` and `src/features/dashboard/components/dashboard-overview.tsx` (with modular chart/card subcomponents under `src/features/dashboard/components/overview/`). Pass strictly serialized plain JSON DTOs across the RSC boundary (`#24`), replace `space-y-*` with `flex flex-col gap-*` / `grid gap-*` (`#26`), and use MeracikWeb tokens (`bg-card`, `border-subtle`, `tabular-nums`, `--color-chart-*`). Resolve all `Overview Dashboard` labels, KPI card titles, chart series labels, `Storefront Profile & Readiness` labels, `Most Popular Products` column headers, empty states, and `serializeOverviewReportToCsv()` CSV headers and summary rows from `src/lib/i18n/messages/{id,en}/dashboard.json` via `next-intl` and `use-intl/core` (`createTranslator` / `createFormatter`), defaulting to `'id'`. Display `Merchant Content` such as `currentTenant.name`, product titles, and category names verbatim as authored.

### Header and unpaid `draft` checklist

- **Breadcrumb**: `Home > Overview`
- **Title and badges**: `Hello, <user.name>!` (falling back to `"Welcome back!"` when `user.name` is empty) with `TenantStatusBadge` (`Draft`, `Live`, `Expired`, `Locked`) and `TenantTierBadge` (`Draft`, `Starter`, `Growth`, `Scale`, `Enterprise`), plus subtitle `"Monitor storefront visits, funnel activity, and WhatsApp dispatch performance."`
- **Controls**:
  - URL-synced `?range=today|7d|30d` `Select` (`Today`, `Last 7 days`, `Last 30 days`, default `30d`).
  - `Export CSV` button triggering client download of `serializeOverviewReportToCsv()` (UTF-8 BOM `\uFEFF`, RFC 4180 quoting, formula-injection prefixing matching `#59`, exporting summary KPIs, daily/hourly activity rows, traffic sources, and top products for the active range).
  - `Storefront Editor` (`outline` link to `/dashboard/editor`).
  - `Preview Draft` (`/preview/${tenant.slug}` when `status === 'draft'`) or `Open Storefront` (`https://${host}`, `primary` button when `status === 'published'`).
- **Draft launch banner (`tenant.status === 'draft'` / `packageTier === null`)**:
  - Info callout above the KPI row: `"Your storefront is in Draft Preview and not yet visible to visitors. Review your design and catalog, then choose a plan to publish <slug>.meracikweb.id live."`
  - Three quick-step links: `Customize in Storefront Editor` (`/dashboard/editor`), `Review Products` (`/dashboard/products`), `Choose Plan & Publish` (`/dashboard/settings?tab=billing`).

### Widget grid (4 rows)

| Row   | Slot  | Card title                       | Data & visualization                                                                                                                                                                                                                                       |
| :---- | :---- | :------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Row 1 | 1–4   | 4 KPI cards                      | `Storefront Views`, `Unique Daily Visits` (tooltip/note on daily rotating `Visitor Hash`), `WhatsApp Dispatches` (`N checkout starts` subtext), `Conversion Rate` (`whatsappDispatches / uniqueDailyVisits`, `tabular-nums`, `%` delta vs prior period)    |
| Row 2 | Left  | `Storefront Activity`            | Dual-series SVG/chart plotting `Storefront Views` (`--color-chart-1` solid + `--color-chart-area-top`/`bottom`) and `WhatsApp Dispatches` (`--color-chart-3` dashed) across the active `?range=` buckets                                                   |
| Row 2 | Right | `Category Interest`              | Donut chart using `--color-chart-1..6` showing share of `product_click` events per `Product Category` (total clicks in center, zero Rp amounts, empty state when `0` clicks)                                                                               |
| Row 3 | Left  | `Traffic Sources`                | Total visits, proportional stacked horizontal bar (`--color-chart-1..5`), grouped `Acquisition` rows (`Direct & Bookmarks`, `Organic Search`, `Social Media`, `UTM Campaigns`, `WhatsApp & Referral`), top driver delta                                    |
| Row 3 | Right | `Checkout Funnel`                | 5 stepped vertical/proportional funnel bars (`Storefront Views` -> `Product Clicks` -> `Tray Additions` -> `Checkout Starts` -> `WhatsApp Dispatches`) using `--color-chart-funnel-1..5` with step drop `%`                                                |
| Row 4 | Left  | `Storefront Profile & Readiness` | `Business Type` and category, `Storefront URL` (`https://<slug>.meracikweb.id` or `Custom Domain`), `Transaction Intent`, `WhatsApp` `+62` mobile status (warning link if unset/invalid), `City`, and `Edit in Settings` link                              |
| Row 4 | Right | `Most Popular Products`          | Header link `All products` -> `/dashboard/products`; columns `PRODUCT` (thumbnail, name, category), `PRICE` (`basePrice` IDR), `CLICKS` (`product_click`), `WHATSAPP` (`checkout_complete` item count); empty state encouraging sharing the storefront URL |

---

## FigCraft and implementation scope boundaries

### FigCraft reconciliation (`docs/design/meracikweb-platform.figcraft`)

Keep `.figcraft` reconciliation items (`#64`) in English for version 1 per `ADR-0014`.

1. **`Platform/DashboardSidebar` (`2041`) and dashboard instances (`4119`, `5303`, etc.)**:
   - Update `Active Store Switcher` domain copy to `<slug>.meracikweb.id` or `kopinusantara.id` and add single-`Business` status indicator.
   - Add `Soon` neutral badges to `Orders`, `Customers`, `Campaigns`, and `Discounts`; remove numeric `18` and `7` badges from `Orders` and `Products`.
   - Keep `Settings` and `Help & Docs` at bottom (`Help & Docs` referencing standalone `/help` outside the shell).
   - Ensure `Logged In Merchant Card` uses real email subtitle alongside `Log out` control.
2. **`MeracikWeb - Overview Dashboard` (`4118`)**:
   - Replace `Total Revenue`, `Average Order Value`, `Conversion Rate`, `Items Sold` with `Storefront Views`, `Unique Daily Visits`, `WhatsApp Dispatches`, `Conversion Rate` (visit-to-WhatsApp).
   - Move date range control to one page-level `Last 30 days` header control alongside `Export CSV`, `Storefront Editor`, and `Open Storefront`.
   - Replace `Revenue Analytics` with `Storefront Activity` (`Storefront Views` and `WhatsApp Dispatches`), and replace `Top Categories` Rp donut with `Category Interest` (`clicks` by category, zero Rp).
   - Update `Checkout Funnel` step titles (`Storefront Views`, `Product Clicks`, `Tray Additions`, `Checkout Starts`, `WhatsApp Dispatches`).
   - Replace `Recent Orders` with `Storefront Profile & Readiness`.
   - Keep title `Most Popular Products` and replace `SOLD | REVENUE` columns with `CLICKS | WHATSAPP`.
3. **Coming-soon frames and deferred v2 frames**:
   - Mark detailed `Orders` and `Customers` tables, profiles, filters, and modals (`4913`, `5696`, `10109`–`11577`, `13244`–`14767`) as `Deferred to Version 2` reference frames and add clean `Coming Soon` frame variants for `Orders`, `Customers`, `Campaigns`, and `Discounts`.
4. **Standalone `Help & Docs` frame**:
   - Place `MeracikWeb - Help & Docs` (`/help`, using public top navigation outside `DashboardShell`) on the `Marketing` (or public pages) canvas rather than inside the `Dashboard` sidebar shell, superseding `#58`'s sidebar-wrapped `Help & Docs` placement note.

### Implementation scope boundaries

- **New modules**:
  - `src/app/(dashboard)/(workspace)/layout.tsx`
  - `src/app/(dashboard)/(workspace)/dashboard/{orders,customers,campaigns,discounts}/page.tsx`
  - `src/app/(marketing)/[locale]/help/page.tsx`
  - `src/features/marketing/components/help-center.tsx` (and `src/features/marketing/index.ts`)
  - `src/features/dashboard/components/coming-soon-workspace.tsx`
  - `src/features/dashboard/components/overview/{kpi-cards.tsx,activity-chart.tsx,category-interest-card.tsx,traffic-sources-card.tsx,checkout-funnel-card.tsx,storefront-profile-card.tsx,popular-products-card.tsx,overview-csv.ts}`
  - `src/lib/i18n/messages/id/dashboard.json`
  - `src/lib/i18n/messages/en/dashboard.json`
  - `src/components/ui/locale-switcher.tsx` (shared with `Marketing` and `(auth)`)
- **Modified modules**:
  - `src/app/(dashboard)/layout.tsx` (`export const instant = false`, `NEXT_LOCALE` cookie read, `<html lang={platformLocale}>`, `<NextIntlClientProvider messages={null}>`, `DashboardGuard`)
  - `src/lib/config/routing.ts` and `src/proxy.ts`, including `'help'`, `'id'`, and `'en'` in `RESERVED_SLUGS` and routing `/help` and `/en/help` via `next-intl` middleware per `docs/specs/proxy-and-auth-boundary.md`, `ADR-0013`, and `ADR-0014`
  - `src/db/schema/analytics.ts` (remove `tenantId` monkey patch `#21`, add typed `acquisition` and `eventData` JSONB)
  - `src/features/analytics/{types.ts,client.ts,page-view-tracker.tsx,track.ts,acquisition.ts,queries.ts}` (5 events, Zod validation `#23`, `tenantSlug` propagation, `Asia/Jakarta` bucketing, `Direct & Bookmarks`, category & product queries)
  - `src/features/storefront/intent/{root.tsx,action-trigger.tsx,customization-modal.tsx,sheet.tsx}` (wire `product_click`, `cart_add`, `checkout_start`, `checkout_complete` with `tenant.slug` and zero monetary `total`)
  - `src/app/(storefront)/site/[slug]/layout.tsx` (pass `slug` prop to `PageViewTracker`)
  - `src/app/(dashboard)/dashboard/page.tsx` (read `?range=` search param, pass serialized overview DTOs `#24`)
  - `src/app/(dashboard)/dashboard/editor/page.tsx` (remove `-m-4 h-[calc(100vh-4rem)]` wrapper since it renders outside `DashboardShell`)
  - `src/features/dashboard/queries.ts` (update `getDashboardOverviewData(range)` for profile + analytics DTOs)
  - `src/features/dashboard/components/{dashboard-shell.tsx,dashboard-overview.tsx,sidebar/dashboard-sidebar.tsx,sidebar/nav-main.tsx,sidebar/tenant-switcher.tsx,sidebar/nav-user.tsx}`
- **Tests to update or add**:
  - `src/features/analytics/analytics.spec.ts` (explicit `tenantSlug` subdomain/custom-domain tracking, `/preview/` suppression, direct-add `product_click` + `cart_add`, formula-safe `overview-csv.ts`)
  - `src/features/analytics/server.spec.ts` and `tests/integration/analytics/` (Zod discriminated union validation `#23`, `Asia/Jakarta` date bucketing, `Direct & Bookmarks` grouping, `Category Interest` and `Most Popular Products` item expansion)
  - `src/features/dashboard/components/sidebar/nav-main.spec.tsx` (`Soon` badges, zero numeric badges, `/help` new-tab link, static switcher popover)
  - `src/features/dashboard/components/dashboard-overview.spec.tsx` (draft launch banner, behavioral KPIs, zero currency/revenue display)
  - `tests/integration/dashboard/` (coming-soon routes, `/dashboard/editor` auth without sidebar chrome, `ID | EN` `NEXT_LOCALE` switcher refresh, `/help` and `/en/help` routes bypass `src/proxy.ts` tenant rewrite)
