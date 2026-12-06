# Storefront engine, Roast Craft theme, and Storefront Editor specification

> Status: Accepted specification (Wayfinder ticket #57, reconciled under #66, updated by `ADR-0021`; companions `ADR-0001`, `ADR-0002`, `ADR-0008`, `ADR-0010`, `ADR-0014`, `ADR-0021`, `docs/specs/design-system-contract.md`, `docs/specs/onboarding-and-ai-seeding.md`, and `docs/specs/i18n-and-localization.md`; supersedes the layout wrapper and six-section architecture in `ADR-0003`)

This specification defines the three-region `Storefront` block engine, the flagship `Roast Craft` (`Caramel & Espresso Origin`, Variant B) `Theme`, the headless `StorefrontIntent` checkout layer, React Server Component boundaries, and the rebuilt `Storefront Editor` connecting `docs/design/meracikweb-platform.figcraft` with `src/db/schema/storefront.ts`, `src/features/storefront/`, `src/features/editor/`, `src/app/(storefront)/`, and `src/app/(dashboard)/dashboard/editor/`.

## Overview and scope

Version 1 replaces the 13 legacy layout wrappers in `src/features/storefront/layouts/` with one unified three-region `Storefront` engine, one active flagship `Theme` named `Roast Craft`, a unified `Transaction Intent` component seam, and a three-region `Storefront Editor`.

- **Prototype reference**: The throwaway UI prototype on branch `prototype/storefront-engine` at route `/prototype/storefront-engine` demonstrates the visual cadence and editor layout for `Roast Craft` Variant B.
- **Design reference**: `Storefront` and `Storefront Editor` pages in `docs/design/meracikweb-platform.figcraft` define the storefront block layout and editor workspace, while `docs/design/meracikweb-design-system.figcraft` defines `Platform UI` and `Storefront Chrome` tokens.
- **Supersession of `ADR-0003`**: Implementing this specification replaces `src/features/storefront/layouts/`, `BaseStorefrontLayout`, and the six-section `SectionType` union recorded in `docs/adr/0003-storefront-directory-and-component-architecture.md`.

---

## Three-region block schema and Theme registry

### Uniform `StorefrontBlock` contract

Every `Storefront` renders an ordered array of `StorefrontBlock` items stored in `storefront_configs.sections` JSONB. Each block belongs to one of three `StorefrontRegion` groups (`'header'`, `'sections'`, or `'footer'`).

```ts
export type StorefrontRegion = 'header' | 'sections' | 'footer'

export type StorefrontBlockType =
  | 'announcement_bar'
  | 'header_nav'
  | 'hero'
  | 'featured_categories'
  | 'catalog_grid'
  | 'story'
  | 'gallery'
  | 'operating_hours'
  | 'reviews'
  | 'storefront_footer'
  | 'whatsapp_button'

export interface StorefrontBlock<T = Record<string, unknown>> {
  id: string
  region: StorefrontRegion
  type: StorefrontBlockType
  sortOrder: number
  isVisible: boolean
  content: T
}
```

Version 1 supports 11 block types across the three regions. The `newsletter_signup` block is deferred to version 2 and excluded from the version 1 schema and `ThemeManifest` allowlist.

| `region`   | `type`                | Human label           | Repeatable | Primary `content` fields                                                                                                                  |
| :--------- | :-------------------- | :-------------------- | :--------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| `header`   | `announcement_bar`    | `Announcement bar`    | Yes        | `text`, `linkLabel`, `linkHref`                                                                                                           |
| `header`   | `header_nav`          | `Header nav`          | Yes        | `logoUrl`, `showSearch`, `showTray`, `navigation`                                                                                         |
| `sections` | `hero`                | `Hero banner`         | Yes        | `title`, `subtitle`, `description`, `heroImageUrl`, `primaryButtonText`, `secondaryButtonText`, `catalogAnchorId`, `showOperationalBadge` |
| `sections` | `featured_categories` | `Featured categories` | Yes        | `title`, `description`, `categoryIds`, `maxItems`                                                                                         |
| `sections` | `catalog_grid`        | `Catalog grid`        | Yes        | `title`, `description`, `categoryId`, `searchPlaceholder`, `showSearch`, `showCategoryBar`, `cols`                                        |
| `sections` | `story`               | `Story`               | Yes        | `eyebrow`, `title`, `body`, `ctaLabel`, `ctaHref`                                                                                         |
| `sections` | `gallery`             | `Gallery`             | Yes        | `title`, `description`, `images` (`imageUrl`, `caption`)                                                                                  |
| `sections` | `operating_hours`     | `Operating hours`     | Yes        | `title`, `description`, `schedules`                                                                                                       |
| `sections` | `reviews`             | `Reviews`             | Yes        | `title`, `description`, `testimonials` (`authorName`, `quote`, `roleOrSource`), `googleMapsUrl`                                           |
| `footer`   | `storefront_footer`   | `Footer`              | Yes        | `tagline`, `socialLinks`, `navigation`                                                                                                    |
| `footer`   | `whatsapp_button`     | `WhatsApp button`     | Yes        | `label`, `prefillMessage`                                                                                                                 |

### Uniform region operations and `ThemeManifest`

All three regions (`Header`, `Sections`, and `Footer`) obey identical editor rules:

1. Merchants can click `+ Add` inside any region to insert a block permitted by the active `ThemeManifest.allowedBlocks[region]` allowlist.
2. Merchants can reorder blocks within their region, toggle `isVisible`, or delete any block from the region.
3. Repeatable block types, such as category-scoped `catalog_grid` blocks filtered by `content.categoryId`, support multiple independent instances with unique `id` values.

Each `Theme` registers a `ThemeManifest` declaring its metadata, region allowlist, and default `Roast Craft` seed blocks:

```ts
export interface ThemeManifest {
  id: string
  name: string
  subtitle: string
  status: 'active' | 'soon'
  allowedBlocks: Record<StorefrontRegion, StorefrontBlockType[]>
  defaultBlocks: StorefrontBlock[]
  defaultTokens: {
    accent: string
    accentHover: string
    accentSubtle: string
    accentDark: string
  }
}
```

The `Roast Craft` manifest (`id: 'roast-craft'`) allows:

- `header`: `['announcement_bar', 'header_nav']`
- `sections`: `['hero', 'featured_categories', 'catalog_grid', 'story', 'gallery', 'operating_hours', 'reviews']`
- `footer`: `['storefront_footer', 'whatsapp_button']`

Seven additional themes belong to `UPCOMING_THEMES` and render with a `Soon` badge in disabled state during version 1:

- `Botanical Brew`
- `Warm Editorial`
- `Bright Retail`
- `Gallery Grid`
- `Dark Kinetic`
- `Pantry List`
- `Mono Minimal`

### Backward-compatible migration mapper

Existing PostgreSQL rows in `storefront_configs.sections` use the legacy six-section format without `region` or with legacy type names (`catalog`, `footer`). Validate and normalize rows at read and write boundaries using `StorefrontConfigSchema` and `normalizeStorefrontBlocks()`:

| Legacy `type`     | Normalized `region` | Normalized `type`   | Notes                                                 |
| :---------------- | :------------------ | :------------------ | :---------------------------------------------------- |
| `hero`            | `sections`          | `hero`              | Preserves `content`, `id`, and `isVisible`            |
| `catalog`         | `sections`          | `catalog_grid`      | Preserves `content` and `id`                          |
| `reviews`         | `sections`          | `reviews`           | Preserves merchant-authored items and `googleMapsUrl` |
| `gallery`         | `sections`          | `gallery`           | Preserves `images` array                              |
| `operating_hours` | `sections`          | `operating_hours`   | Preserves `schedules` override if present             |
| `footer`          | `footer`            | `storefront_footer` | Preserves `tagline`, `socialLinks`, and `navigation`  |

The mapper also applies these normalization rules:

1. Synthesizes a default visible `header_nav` block in `header` when a legacy row contains no `header_nav` entry.
2. Preserves legacy rows lacking `announcement_bar`, `featured_categories`, `story`, or `whatsapp_button` without injecting unwanted blocks onto existing published storefronts, while fresh onboarding seeds include the default `Roast Craft` block set.
3. Re-indexes `sortOrder` sequentially starting at `1` within each region (`header`, `sections`, `footer`).

### Seed exclusions and root safety invariants

1. **No Google rating or review copy in `Story` or `Reviews`**. Per ticket `#56` and Google Maps Platform ToS section 3.2.3, remove `"4.9 rating across 412 Google reviews"` and all Google rating aggregates from `Story` and `Reviews`. The `reviews` block renders only merchant-authored testimonials alongside a plain outbound link to `tenant.googleMapsUrl` when present.
2. **Omitted `Storefront Chrome` default headings (`ADR-0014`)**. Seeded `storefront_configs` JSONB leaves default headings (`Catalog`, `Featured Categories`, `Gallery`, `Operating Hours`, `Reviews`) omitted or `undefined`. When a block's `content.title` is empty, the server-rendered block component resolves the localized `Storefront Chrome` heading for `tenant.defaultLocale` (`'id' | 'en'`) from `src/lib/i18n/messages/{id,en}/storefront.json` via `use-intl/core` (`createTranslator`) or `next-intl/server`.
3. **`FloatingSafetyTrigger` root invariant**. If a merchant hides or deletes `header_nav`, `StorefrontIntent.FloatingSafetyTrigger` renders on the `Storefront` root whenever `!hasVisibleHeaderNav && trayCount > 0`. Visitors always retain access to their selection drawer even without a visible header bar.
4. **`MeracikWatermark` root invariant**. The `Storefront` root shell renders `MeracikWatermark` whenever `!entitlements.capabilities.removeBranding`. `Growth`, `Scale`, and `Enterprise` disable branding (`removeBranding: true`), while unpaid `draft` preview and `Starter` render the watermark (`ADR-0011`).

---

## `Roast Craft` visual and token contract

### Variant B palette and typography

The winning version 1 `Theme` is `Roast Craft` (`Caramel & Espresso Origin`, Variant B).

| Band or region     | Background hex                              | Foreground hex        | Muted or border hex   | Applied blocks                                                           |
| :----------------- | :------------------------------------------ | :-------------------- | :-------------------- | :----------------------------------------------------------------------- |
| Espresso dark      | `#110D0A`                                   | `#FAF7F2`             | `#C9BFB3` / `#2A221C` | `announcement_bar`, `header_nav`, `story` manifesto, `storefront_footer` |
| Warm caramel       | `#C6936B` (`#D4A37D` light, `#A7744E` dark) | `#110D0A` / `#FFFFFF` | `#8F6240`             | `hero` full-bleed band, storefront accent controls                       |
| Warm ivory catalog | `#FBF8F3`                                   | `#110D0A`             | `#6E655D` / `#E8E1D7` | `featured_categories`, 3-column borderless `catalog_grid`, `gallery`     |
| Ledger ivory       | `#FFFFFF` on `#FBF8F3`                      | `#110D0A`             | `#6E655D` / `#E8E1D7` | `operating_hours`, `reviews`                                             |

Typography uses the root font variables established in `ADR-0010`:

- Headings and editorial display copy use `Bricolage Grotesque` via `var(--font-heading)`.
- Body copy, prices, and interactive controls use `DM Sans` via `var(--font-sans)`.

### Runtime custom accent scoping and `Storefront Chrome` isolation

`DynamicThemeProvider` moves out of `src/features/storefront/layouts/` into `src/features/storefront/theme/dynamic-theme-provider.tsx` and emits the four tenant-scoped CSS custom properties defined in `ADR-0010`:

- `--storefront-accent`
- `--storefront-accent-hover`
- `--storefront-accent-subtle`
- `--storefront-accent-dark`

When `config.theme.themeColor` is unset, `DynamicThemeProvider` falls back to `Roast Craft` Variant B defaults (`#C6936B`, `#D4A37D`, `#FBF8F3`, `#A7744E`). When a `Tenant` sets a custom `themeColor`, `DynamicThemeProvider` scopes the four `--storefront-accent*` variables strictly to the public `Storefront` (`/site/[slug]`) and preview (`/preview/[tenantSlug]`) root wrappers.

`Storefront Chrome` overlays and status screens remain insulated from tenant accent overrides and render exclusively with MeracikWeb tokens from `docs/specs/design-system-contract.md`:

- `StorefrontIntent.Sheet` and `StorefrontIntent.CustomizationModal` use `bg-scrim`, `bg-card`, `text-primary`, `text-body`, `border-subtle`, `border-control`, and `bg-accent-solid` (`#0D65E9`) for platform modal chrome, matching `docs/design/meracikweb-design-system.figcraft`.
- `ExpiredSiteScreen` in `src/features/storefront/sections/expired-screen.tsx` and `MeracikWatermark` in `src/features/storefront/sections/watermark.tsx` replace hardcoded copy and shadcn color names with bilingual `Storefront Chrome` messages (`src/lib/i18n/messages/{id,en}/storefront.json`) keyed by `tenant.defaultLocale` (`'id' | 'en'`, `ADR-0014`) and MeracikWeb tokens (`ADR-0010`).

---

## React Server Component boundaries and serialized DTOs

### Storefront root layouts and zero-JS i18n boundaries

Under `ADR-0014`, `Storefront` routes use dedicated route-group root layouts so `<html lang>` and `Storefront Chrome` stay deterministic per `Tenant` without reading `cookies()` or `headers()`:

1. **`src/app/(storefront)/site/[slug]/layout.tsx`**: Sets `<html lang={tenantLocale}>` deterministically from `organization.defaultLocale` (`'id' | 'en'`, defaulting to `'id'`). Never reads `cookies()` or `headers()`, keeping `use cache` (`cacheComponents: true` and `partialPrefetching: true`) and single canonical URLs intact.
2. **`src/app/(storefront)/preview/[tenantSlug]/layout.tsx`**: Sets `export const instant = false`, verifies authenticated `Tenant` owner access, and sets `<html lang={tenantLocale}>` deterministically from `organization.defaultLocale` (`'id' | 'en'`) so live draft preview matches `/site/[slug]` language behavior.
3. **Zero-JS RSC translation boundary**: Static `Roast Craft` block components translate `Storefront Chrome` fallback headings, empty states, `MeracikWatermark`, and `ExpiredSiteScreen` on the server from `src/lib/i18n/messages/{id,en}/storefront.json`. Only needed `Storefront Chrome` label slices or scoped `<NextIntlClientProvider messages={storefrontClientSlice} locale={tenantLocale}>` props pass into `StorefrontIntent` and `CatalogFilterShell` client islands, shipping zero translation client JS for static RSC blocks.
4. **SEO and currency helpers**: `src/features/storefront/utils/seo.ts` resolves fallback metadata via `use-intl/core` (`createTranslator`) in `tenant.defaultLocale` and maps `openGraph.locale` to `'id_ID'` for `'id'` and `'en_US'` for `'en'`. `formatCurrency()` in `src/lib/i18n/format.ts` preserves dot-separated `Rp 299.000` IDR formatting across both locales.

### Pure block components and serialized DTOs

Every `Roast Craft` block component in `src/features/storefront/blocks/` is authored as a pure React component without `'use client'`. Components accept serialized DTOs defined in `src/features/storefront/types.ts`:

- `SerializedTenant`: `Serializable<Tenant>` with `defaultLocale` (`'id' | 'en'`), ISO 8601 date strings, and resolved public contact metadata.
- `SerializedCategory`: `Serializable<Category>`.
- `SerializedProduct`: `Serializable<ProductWithVariants>` with `status: 'active'` filtering on `/site/[slug]` (`isActive` retired in `#59`), integer `basePrice` and `originalPrice` in Indonesian Rupiah, `duration` minutes, variants, and options.
- `SerializedTestimonial`: merchant-authored review entry (`authorName`, `quote`, `roleOrSource`).

Using pure React components without `'use client'` and without Drizzle `Date` instances or internal join IDs lets `/site/[slug]` execute block components on the server while `/preview/[tenantSlug]` imports the exact same block components inside `StorefrontPreviewClient`.

### Server-rendered `CatalogGrid` inside `<CatalogFilterShell>`

Under `next.config.ts` (`cacheComponents: true` and `partialPrefetching: true`), `/site/[slug]/page.tsx` avoids wrapping the entire product catalog tree in one monolithic client component:

```
SitePage (RSC)
  └─ StorefrontIntent.Root (Client Context)
       └─ RoastCraftRenderer (RSC)
            ├─ Header region blocks (RSC + TrayTrigger client leaf)
            ├─ Sections region blocks (RSC)
            │    └─ CatalogGridBlock (RSC)
            │         └─ <CatalogFilterShell> (Client boundary: search & category filter state)
            │              ├─ CategoryBar (Client leaf)
            │              ├─ SearchInput (Client leaf)
            │              └─ CatalogCard[] (Server-rendered HTML slots + ActionTrigger client leaf)
            └─ Footer region blocks (RSC + WhatsAppButton)
       ├─ StorefrontIntent.FloatingSafetyTrigger (Client leaf when !hasVisibleHeaderNav && trayCount > 0)
       ├─ StorefrontIntent.CustomizationModal (Client Dialog)
       ├─ StorefrontIntent.Sheet (Client Sheet)
       └─ MeracikWatermark (RSC when !tenant.removeBranding)
```

`CatalogFilterShell` filters and shows or hides pre-rendered `CatalogCard` slots by matching `data-category-id` and `data-search-text` attributes (or client state over serialized DTOs in `/preview/[tenantSlug]`), preserving zero-JS card markup on `/site/[slug]` without duplicating layout logic.

---

## Headless `Transaction Intent` component seam

### `StorefrontIntent` compound components

`StorefrontIntent` in `src/features/storefront/intent/` replaces `StorefrontClientIslands`, `StorefrontCartDrawer`, `ProductCustomizationDialog`, and `MobileCartBar` with accessible Base UI / shadcn compound components:

- **`StorefrontIntent.Root`**: Initializes the tenant-scoped Zustand store (`createCartStore(tenant.id)`), computes `whatsappValid = Boolean(resolveTenantWhatsAppNumber(tenant))`, resolves the `TransactionIntentAdapter` for `tenant.transactionIntent`, and hosts modal/sheet open state.
- **`StorefrontIntent.ActionTrigger`**: Renders the primary offering action button on `CatalogCard` (`Add` or `Select options` for `direct_order`, `Book` for `appointment_booking`, `Request quote` for `inquiry_quote`, `Reserve` for `reservation`). Opens `CustomizationModal` when a product has variants or addons, or adds directly to the selection tray otherwise.
- **`StorefrontIntent.TrayTrigger`**: Header button showing the live item count and opening `StorefrontIntent.Sheet`.
- **`StorefrontIntent.FloatingSafetyTrigger`**: Floating pill shown only when `!hasVisibleHeaderNav && trayCount > 0`, padded with `pb-[calc(1rem+env(safe-area-inset-bottom))]` for WCAG 2.4.11 sticky clearance.
- **`StorefrontIntent.CustomizationModal`**: `Dialog` (added under `docs/specs/design-system-contract.md`) for selecting `Product Variant` options, addons, quantity, and customer notes with live integer `IDR` calculation.
- **`StorefrontIntent.Sheet`**: `Sheet` (`src/components/ui/sheet.tsx`) rendering selected items, quantity adjustments, intent-specific intake form, and submit action.

### Version 1 adapter, WhatsApp safety guard, and version 2 extension seam

`TransactionIntentAdapter` maps all four `TransactionIntent` values through one shared tray and localized `buildOrderSummary()` WhatsApp pipeline in version 1 (`tenant.defaultLocale`, `'id' | 'en'`):

| `TransactionIntent`   | Tray label    | Zod intake fields in `StorefrontIntent.Sheet`                                                    | Version 1 transport                | Version 2 plug-in handler                 |
| :-------------------- | :------------ | :----------------------------------------------------------------------------------------------- | :--------------------------------- | :---------------------------------------- |
| `direct_order`        | `Order`       | `customerName`, `mode` (`DINE_IN` + `tableNumber`, `TAKEAWAY`, `PICKUP`, `DELIVERY` + `address`) | `buildOrderSummary()` `wa.me` link | Persist `Order` record + optional payment |
| `appointment_booking` | `Booking`     | `customerName`, `preferredDate`, `preferredTime`, `notes`                                        | `buildOrderSummary()` `wa.me` link | Persist appointment booking slot          |
| `inquiry_quote`       | `Inquiry`     | `customerName`, `companyOrProject`, `notes`                                                      | `buildOrderSummary()` `wa.me` link | Persist quote request thread              |
| `reservation`         | `Reservation` | `customerName`, `checkInOrDate`, `guestCount`, `notes`                                           | `buildOrderSummary()` `wa.me` link | Persist table or room reservation         |

`buildOrderSummary()`, `formatFulfillmentLines()`, and `FulfillmentSchema` in `src/features/storefront/utils/whatsapp.ts` remain pure non-React modules free of React hooks and `next-intl/server`. They accept an explicit `locale` (`'id' | 'en'` from `tenant.defaultLocale`) or resolved `use-intl/core` `createTranslator` and `createFormatter` (`src/lib/i18n/format.ts`) instances alongside the Zod v4 contextual error map (`src/lib/i18n/zod-error-map.ts`) so `Order Summary` headings, fulfillment mode labels, validation messages, and `StorefrontIntent.Sheet` intake copy localize cleanly and stay unit-testable in Vitest.

WhatsApp number validation follows these rules:

1. `whatsappValid` evaluates `Boolean(resolveTenantWhatsAppNumber(tenant))`, where `resolveTenantWhatsAppNumber()` delegates to `isIndonesianMobileNumber()` (`^628\d{7,12}$`) from `#56` so empty values and landlines return `''`.
2. **Floating WhatsApp block hiding**: When `!whatsappValid`, the `whatsapp_button` footer block returns `null` and renders nothing in the DOM, preventing dead `https://wa.me/` links.
3. **Checkout sheet disabled state**: When `!whatsappValid`, `StorefrontIntent.Sheet` remains openable so visitors can inspect selected items, disables the WhatsApp submit button, and displays an inline notice instructing visitors to contact the merchant directly or alerting the merchant to configure a mobile WhatsApp number in Dashboard `Settings`.

In version 2, `TransactionIntentAdapter.submit(payload)` swaps in native PostgreSQL mutation handlers for orders, appointments, quotes, or reservations without changing any `Theme` or block component.

---

## `Storefront Editor` (`src/features/editor/` and `/dashboard/editor`)

`Storefront Editor` (`Platform UI` toolbar, region sidebar, and inspector controls) renders inside `src/app/(dashboard)/layout.tsx` (`export const instant = false`) and reads `messages/{id,en}/editor.json` plus `common.json` via scoped `<NextIntlClientProvider>` driven by the merchant's active `NEXT_LOCALE` cookie (`'id'` default, `'en'` switchable). The embedded `/preview/[tenantSlug]` iframe inside `StorefrontEditor.Canvas` renders `Storefront Chrome` in `tenant.defaultLocale` (`'id' | 'en'`) to match the live `Storefront`.

### Top toolbar (`StorefrontEditor.Toolbar`)

Reconcile the toolbar in `src/features/editor/components/toolbar.tsx` with FigCraft `Storefront Editor`:

| Slot   | Control           | Behavior                                                                                                                                                                                                                                                                                                                                                                                |
| :----- | :---------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Left   | `Exit`            | Link back to `/dashboard`                                                                                                                                                                                                                                                                                                                                                               |
| Left   | Context label     | Displays `tenant.name` and `/` page context                                                                                                                                                                                                                                                                                                                                             |
| Left   | Status pill       | Displays `Draft` badge when uncommitted changes exist or draft mode is active                                                                                                                                                                                                                                                                                                           |
| Center | Viewport switcher | 2-option `ToggleGroup`: `Desktop` (`100%`, default) and `Mobile` (`375px`). Remove `Tablet` (`768px`)                                                                                                                                                                                                                                                                                   |
| Center | `Theme Switcher`  | Popover showing `Roast Craft` active and the 7 `UPCOMING_THEMES` badged `Soon` and disabled                                                                                                                                                                                                                                                                                             |
| Right  | `Undo` / `Redo`   | 50-step client history stack (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`, `Cmd/Ctrl+Y`) that syncs restored snapshots to the preview iframe and persists through the 800ms debounced `saveStorefrontDraftAction`                                                                                                                                                                                  |
| Right  | Autosave status   | `Saving...`, `Saved`, or `Save error` badge                                                                                                                                                                                                                                                                                                                                             |
| Right  | `Discard changes` | Secondary button calling `discardStorefrontDraftAction` to reset draft to the last published snapshot                                                                                                                                                                                                                                                                                   |
| Right  | `Publish`         | Primary button: for active paid tenants (`packageTier !== null`), calls `publishStorefrontDraftAction` (reconciling FigCraft's `Save` label to `Publish` for transactional draft-to-published semantics); for unpaid `draft` tenants (`packageTier === null` / `entitlements.isDraftPreview`), saves the `Storefront Draft` and routes the merchant to `Choose Plan & Pay` (`ADR-0021`) |

### Left region tree (`StorefrontEditor.Sidebar`)

Replace the flat 6-item list in `src/features/editor/components/sidebar.tsx` with three collapsible region groups (`Header`, `Sections`, `Footer`):

- Each region header includes a `+ Add` button opening a popover listing the `StorefrontBlockType` options allowed by `ThemeManifest.allowedBlocks[region]` (all 3 regions allow repeatable blocks).
- Each block row shows its human label, drag handle or up/down reorder buttons scoped to the block's region, visibility `Switch`, and delete button.

### Preview canvas (`StorefrontEditor.Canvas`) and selection highlight

`StorefrontEditor.Canvas` defaults `activeViewport` to `'desktop'` (`100%` width) and supports `'mobile'` (`375px` framed preview). Clicking a block in the sidebar or clicking directly inside `/preview/[tenantSlug]` selects `selectedBlockId` and synchronizes via typed `postMessage` events (`MERACIK_PREVIEW_SELECT_BLOCK` alongside `MERACIK_PREVIEW_UPDATE` in `src/features/storefront/preview/preview-protocol.ts`).

The currently selected block in the preview canvas displays both visual cues matching `Selected Block Label` in FigCraft `Storefront Editor`:

1. A `#0D65E9` (`--outline-color-focus` / `ring-focus`) 2px inset outline or ring around the block bounds.
2. A top-left `#0D65E9` (`bg-accent-solid text-on-accent`) pill badge displaying the selected block's human label (for example `Hero banner`).

### Right inspector (`StorefrontEditor.Inspector`)

`StorefrontEditor.Inspector` renders typed form fields for the selected `StorefrontBlock` (`announcement_bar`, `header_nav`, `hero`, `featured_categories`, `catalog_grid`, `story`, `gallery`, `operating_hours`, `reviews`, `storefront_footer`, `whatsapp_button`) plus a global `Theme` accent color control updating `theme.themeColor` (`--storefront-accent`) with a reset action returning to `#C6936B`. Custom CTA button label inputs (`hero.primaryButtonText`, `hero.secondaryButtonText`, `announcement_bar.linkLabel`, `whatsapp_button.label`) gate on `entitlements.capabilities.customCtaLabels` (`Growth`, `Scale`, and `Enterprise`), disabling overrides with a prompt linking to `/dashboard/settings?tab=billing` on unpaid `draft` and `Starter`.

---

## Legacy retirement and migration inventory

Implementing ticket `#57` retires and replaces the following legacy files, CSS custom properties, and hardcoded strings:

| Category                           | Legacy artifact                                                                                                                                                                                                                                                   | Disposition                                     | Replacement                                                                                                                                                 |
| :--------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F&B theme wrappers (7 files)       | `src/features/storefront/layouts/fnb/{artisan,bold,classic,elegant,modern,premium,vibrant}.tsx`                                                                                                                                                                   | Delete                                          | `Roast Craft` block engine in `src/features/storefront/engine/` and `blocks/`                                                                               |
| Retail theme wrappers (6 files)    | `src/features/storefront/layouts/retail/{artisan,dark,editorial,fresh,tech,urban}.tsx`                                                                                                                                                                            | Delete                                          | `Roast Craft` block engine in `src/features/storefront/engine/` and `blocks/`                                                                               |
| Layout base and registry (5 files) | `src/features/storefront/layouts/{base-layout.tsx,base-layout.spec.tsx,index.ts,types.ts}`, `dynamic-theme-provider.tsx`                                                                                                                                          | Delete 4 files; relocate `DynamicThemeProvider` | `src/features/storefront/theme/` (`ThemeManifest`, `DynamicThemeProvider`)                                                                                  |
| Legacy CSS variables               | `--brand-primary`, `--brand-hover`, `--brand-light`, `--brand-dark`                                                                                                                                                                                               | Remove                                          | `--storefront-accent`, `--storefront-accent-hover`, `--storefront-accent-subtle`, `--storefront-accent-dark`                                                |
| Legacy section alias helper        | `src/lib/section-utils.ts`                                                                                                                                                                                                                                        | Delete after migration                          | `normalizeStorefrontBlocks()` in `src/features/storefront/`                                                                                                 |
| Legacy cart islands                | `src/features/storefront/cart/{client-islands.tsx,cart-drawer.tsx,customization-dialog.tsx,mobile-cart-bar.tsx}`                                                                                                                                                  | Replace                                         | `StorefrontIntent` compound components in `src/features/storefront/intent/`                                                                                 |
| Hardcoded `Storefront Chrome` copy | `src/features/storefront/sections/expired-screen.tsx`, `watermark.tsx`, `catalog/card.tsx` (`Tambah`, `Pilih Opsi`), `catalog/root.tsx` (`Semua`), `utils/whatsapp.ts` (`FulfillmentSchema`, `buildOrderSummary`), `constants.ts` (`DEFAULT_STOREFRONT_SECTIONS`) | Rewrite                                         | Bilingual `Storefront Chrome` messages via `src/lib/i18n/messages/{id,en}/storefront.json` and `use-intl/core` keyed by `tenant.defaultLocale` (`ADR-0014`) |
| Editor `tablet` viewport           | `tablet` option in `src/features/editor/components/{context.tsx,toolbar.tsx,canvas.tsx}`                                                                                                                                                                          | Remove                                          | 2-option `Desktop` and `Mobile` viewport toggle (`Desktop` default)                                                                                         |

---

## FigCraft reconciliation and implementation scope boundaries

### FigCraft reconciliation (`docs/design/meracikweb-platform.figcraft`)

Reconciled `Storefront` (page id `6`: Desktop frame `19196`, Mobile frame `19367`) and `Storefront Editor` (page id `5`, frame `2643`) in `docs/design/meracikweb-platform.figcraft`. FigCraft frames remain in English for version 1 (`#64`), while runtime `Storefront Chrome` and `Storefront Editor` `Platform UI` support both `id` and `en`:

1. Created the `Storefront` page (`Roast Craft — Desktop (1440)` `19196` and `Roast Craft — Mobile (390)` `19367`) bound to the `Storefront / Roast Craft` token collection and MeracikWeb typography/spacing tokens.
2. Renamed the primary top-right `Storefront Editor` CTA label (`2691`) from `Save` to `Publish` to match `publishStorefrontDraftAction`.
3. Preserved `Selected Block Label` (`#0D65E9` 2px stroke and top-left `#0D65E9` block-name pill) across the editor specification and prototype.
4. Replaced `"4.9 rating across 412 Google reviews"` (`2931`) in `Storefront Editor` `Story` and excluded all scraped Google rating aggregates on `Storefront`, leaving merchant-authored testimonials and the `View on Google Maps` link.
5. Documented the hidden `whatsapp_button` FAB rule when a tenant lacks a valid mobile WhatsApp number, keeping the inline notice inside `StorefrontIntent.Sheet`.
6. Reconcile `Theme Switcher Dialog` (`3457` on `Storefront Editor`) during the final FigCraft pass by removing the `"Business category"` dropdown (`10103`), keeping `"Search themes..."` (`3475`), and adding `Soon` badges to the seven `UPCOMING_THEMES` cards (`#61`).

### Implementation scope boundaries

- **New modules**: `src/app/(storefront)/site/[slug]/layout.tsx`, `src/app/(storefront)/preview/[tenantSlug]/layout.tsx`, `src/features/storefront/types.ts`, `src/features/storefront/theme/` (`manifest.ts`, `roast-craft.ts`, `upcoming.ts`, `dynamic-theme-provider.tsx`), `src/features/storefront/blocks/` (11 pure block components), `src/features/storefront/engine/` (`renderer.tsx`, `normalize.ts`, `schema.ts`), `src/features/storefront/intent/` (`root.tsx`, `action-trigger.tsx`, `tray-trigger.tsx`, `floating-safety-trigger.tsx`, `customization-modal.tsx`, `sheet.tsx`, `adapter.ts`), `src/lib/i18n/messages/{id,en}/storefront.json`, `src/lib/i18n/messages/{id,en}/editor.json`.
- **Modified modules**: `src/db/schema/storefront.ts`, `src/features/storefront/constants.ts`, `src/features/storefront/index.ts`, `src/features/storefront/loader.ts`, `src/features/storefront/catalog/{root.tsx,grid.tsx,card.tsx,category-bar.tsx,search-input.tsx}`, `src/features/storefront/sections/{expired-screen.tsx,watermark.tsx}`, `src/features/storefront/preview/{preview-client.tsx,preview-protocol.ts}`, `src/features/storefront/utils/{whatsapp.ts,seo.ts}`, `src/features/editor/{actions.ts,components/root.tsx,components/context.tsx,components/toolbar.tsx,components/sidebar.tsx,components/canvas.tsx,components/inspector.tsx}`, `src/app/(dashboard)/dashboard/editor/page.tsx`, `src/app/(storefront)/site/[slug]/page.tsx`, `src/app/(storefront)/preview/[tenantSlug]/page.tsx`.
- **Deleted modules**: `src/features/storefront/layouts/**/*`, `src/lib/section-utils.ts`, and superseded cart island wrappers replaced by `src/features/storefront/intent/`.
- **Tests to update**: `src/features/storefront/preview/preview-client.spec.tsx`, `src/features/storefront/utils/whatsapp.spec.ts`, `src/features/storefront/sections/watermark.spec.tsx`, `src/features/storefront/catalog/catalog.spec.tsx`, `src/features/storefront/cart/cart-islands.spec.tsx`, `src/features/storefront/cart/client-islands.spec.tsx`, `src/features/editor/components/editor.spec.tsx`, `src/features/editor/components/canvas-toolbar.spec.tsx`, `src/features/editor/components/editor-e2e.spec.tsx`, `tests/integration/storefront/storefront-themes.spec.ts`, `tests/integration/storefront/storefront-rsc.spec.ts`, `tests/integration/storefront/storefront-preview-route.spec.ts`, `tests/integration/storefront/storefront-draft-lifecycle.spec.ts`, and `tests/integration/editor/editor-draft-publish.spec.ts`.
