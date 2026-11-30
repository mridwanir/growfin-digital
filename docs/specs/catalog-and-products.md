# Catalog and Products specification

> Status: Accepted specification (Wayfinder ticket #59, reconciled under #66; companions `ADR-0001`, `ADR-0004`, `ADR-0005`, `ADR-0008`, `ADR-0010`, `ADR-0011`, `ADR-0012`, `ADR-0014`, `docs/specs/design-system-contract.md`, `docs/specs/onboarding-and-ai-seeding.md`, `docs/specs/storefront-engine-and-editor.md`, `docs/specs/billing-and-tier-architecture.md`, and `docs/specs/i18n-and-localization.md`; folds in `#25`)

This specification defines the rebuilt `Catalog` vertical slice under `src/features/catalog/`, the version 1 updates to `src/db/schema/catalog.ts`, the multi-route dashboard workspace (`/dashboard/products`, `/dashboard/products/new`, `/dashboard/products/[id]/edit`, and `/dashboard/products/categories`), Server Action error and UUID boundaries (`#22`), serialized DTOs (`#24`), tier quota gating (`#58`), and the FigCraft `Products` reconciliation inventory.

## Overview and scope

Version 1 replaces the monolithic `src/features/dashboard/components/products-client.tsx` component and catalog handlers inside `src/features/dashboard/` with a dedicated `src/features/catalog/` vertical slice containing separated `products/` and `categories/` internal submodules (`ADR-0008` and `ADR-0012`).

### Version 1 shipped capabilities

1. **Three-route workspace**:
   - `/dashboard/products`: catalog table with four summary KPI cards, URL-synced search/filter/sort controls, bulk actions bar, quick `Update stock` dialog, `Delete` confirmation dialog, UTF-8 CSV catalog export dialog, and 20-item pagination.
   - `/dashboard/products/new` and `/dashboard/products/[id]/edit`: two-column product editor covering basic information (`name`, optional `sku`, `category`, `description`), up to 6 photos (`imageUrl` + `imageGallery`), variants and `+Rp` price modifiers, three-state lifecycle `status` (`Active`, `Draft`, `Archived`), pricing (`basePrice`, `originalPrice` compare-at preview), product-level inventory (`Track inventory`, `stock`, `lowStockThreshold`), and optional `duration` and `specifications`.
   - `/dashboard/products/categories`: ordered category manager with drag-and-drop and accessible up/down buttons, `New category` and `Edit category` dialogs, and product-count `Delete category` confirmation dialogs.
2. **Schema extensions (`src/db/schema/catalog.ts`)**: optional nullable `sku` (case-insensitive unique per `Tenant` when non-null), three-state `status` (`'active' | 'draft' | 'archived'`) replacing `isActive`, and nullable `lowStockThreshold`.
3. **Compare-at pricing and tier quota integration**: `originalPrice > basePrice` validation with `% off` preview across all tiers (`ADR-0011`), `maxProducts` and `maxCategories` enforcement on creation, and clean `Products: X / cap` and `Categories: Y / cap` quota indicators linking to `/dashboard/settings?tab=billing`.

### Deferred to version 2 or retired

| FigCraft item or feature                                                          | Version 1 disposition     | Reason                                                                                                                                                                                                                   |
| :-------------------------------------------------------------------------------- | :------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Products - Product Detail` route (`11846`)                                       | Deferred to version 2     | Most detail cards (`Units sold`, `Gross revenue`, `Recent movements`, `Cost per unit`, `Gross margin`) require version 2 `Order` and COGS tables (`ADR-0004`). Row clicks open `/dashboard/products/[id]/edit` directly. |
| Per-`Variant Option` stock (`Work email` 40/24 artifact in `12134` & `12028`)     | Deferred to version 2     | Stock tracks at the `Product` level (`products.stock`) in version 1.                                                                                                                                                     |
| `Update Stock` `Reason` ledger dropdown (`11578`) and `Stock movements` (`12101`) | Deferred to version 2     | No stock movement audit log table exists in version 1.                                                                                                                                                                   |
| `Feature on homepage` switch (`12386`)                                            | Retired from product form | Featured categories and catalog blocks are configured in `Storefront Editor` (`#57`), not via a product boolean.                                                                                                         |
| `Show on storefront` switch (`categories.isVisible`, `12695` & `11693`)           | Retired                   | `products.status` governs product availability on `/site/[slug]`, and `Storefront Editor` selects displayed categories without a second visibility flag.                                                                 |
| Fake `/categories/<slug>` & `/products/<slug>` URL paths (`12573`, `12009`)       | Retired in UI             | Version 1 storefronts are single-page scrolling sites at `<slug>.meracikweb.id`. Display plain `slug` tokens on `Categories Management`.                                                                                 |
| `Sort: Best selling` (`5485`) and numeric sidebar badges (`5334`, `5344`)         | Replaced / omitted        | No sales volume exists in version 1 (`ADR-0004`). Replace sort with catalog-backed options and keep the `Products` sidebar item free of numeric badges.                                                                  |
| `Duplicate` product action (`11964`)                                              | Deferred to version 2     | Omitted alongside `Product Detail`.                                                                                                                                                                                      |

---

## Database schema and migration contract (`src/db/schema/catalog.ts`)

### `products` updates

Retain `categories`, `productVariants`, and `variantOptions` columns as currently defined (`categories` keeps `id`, `name`, `slug`, `sortOrder`, `organizationId` with zero new columns). Update `products`:

| Column              | Drizzle definition                                                  | Nullable | Default    | Migration and domain rules                                                                                                                                                                                                                                |
| :------------------ | :------------------------------------------------------------------ | :------- | :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`            | `text('status').$type<ProductStatus>().notNull().default('active')` | No       | `'active'` | `'active' \| 'draft' \| 'archived'`. Replaces `isActive`. Existing rows migrate via `CASE WHEN is_active THEN 'active' ELSE 'draft' END`, then drop `is_active`.                                                                                          |
| `sku`               | `text('sku')`                                                       | Yes      | `null`     | Trimmed optional stock-keeping unit (`max 64` chars; empty strings normalize to `null`). Enforced case-insensitively unique per `Tenant` via partial unique index `products_org_lower_sku_uidx` on `(organization_id, lower(sku)) WHERE sku IS NOT NULL`. |
| `lowStockThreshold` | `integer('low_stock_threshold')`                                    | Yes      | `null`     | Alert threshold when `stock !== null`. Editor pre-fills `15` when `Track inventory` turns on and clears both `stock` and `lowStockThreshold` to `null` when turned off.                                                                                   |

Additional schema cleanups in `src/db/schema/catalog.ts`:

- Export `PRODUCT_STATUSES = ['active', 'draft', 'archived'] as const` and `ProductStatus = (typeof PRODUCT_STATUSES)[number]`.
- Remove legacy `tenantId?: string` optional union overrides from exported `Category`, `NewCategory`, `Product`, and `NewProduct` types (`ADR-0008` and `#21`) so `organizationId` stays explicit in database code while serialized DTOs own presentation shapes.
- Keep `originalPrice` (`bigint` IDR), `stock` (`integer`), `duration` (`integer` minutes), `imageUrl` (`text`), `imageStorageKey` (`text`), `imageGallery` (`jsonb` `string[]`), and `specifications` (`jsonb` `SpecificationItem[]`).

### Clean cutover across callers

Replacing `products.isActive` with `products.status` executes as a clean cutover with zero compatibility shims:

1. **`src/features/generator/persistence.ts` (`#56`)**: insert `status: 'active'` on AI-seeded products and set `lowStockThreshold: prod.stock !== null && prod.stock !== undefined ? 15 : null`.
2. **`src/features/storefront/loader.ts` and `Roast Craft` (`#57`)**: public `/site/[slug]` queries filter `and(eq(products.organizationId, tenant.id), eq(products.status, 'active'))` (or filter strictly on `product.status === 'active'` inside `RoastCraftRenderer` and `CatalogGrid`). Draft preview (`/preview/[tenantSlug]`) likewise shows only `'active'` products matching the published catalog contract unless toggled in preview fixtures.
3. **`tests/integration/dashboard/dashboard-actions.spec.ts` and storefront specs**: replace `isActive` payloads and assertions with `status`.

---

## `Catalog` vertical slice architecture (`src/features/catalog/`)

### Directory and module boundaries

Isolate merchant catalog logic out of `src/features/dashboard/` into `src/features/catalog/` with separated internal `products/` and `categories/` submodules:

```text
src/features/catalog/
├── index.ts                          # Client-safe barrel (components, types, schemas, pure helpers)
├── server.ts                         # Server-only barrel (import 'server-only': queries, loaders)
├── actions.ts                        # Server Actions ('use server' + 'server-only')
├── types.ts                          # Serialized DTOs (ISO string timestamps, ProductStatus)
├── schemas.ts                        # Shared Zod validation schemas for client and server
├── kpis.ts                           # Pure catalog KPI & stock-status calculators
├── csv.ts                            # Formula-safe UTF-8 CSV catalog serializer
├── storage-cleanup.ts                # Server-only best-effort S3 key extractor and deletion
├── catalog.spec.ts                   # Unit tests for kpis, csv, schemas, and filter URL state
├── products/
│   ├── products-workspace.tsx        # Main /dashboard/products interactive container
│   ├── kpi-summary-row.tsx           # 4-card KPI strip
│   ├── toolbar-filters.tsx           # Search input, Filters popover, Sort menu, active filter chips
│   ├── bulk-actions-bar.tsx          # Multi-select bar (Set status, Update stock, Set category, Delete)
│   ├── products-table.tsx            # Data table, row click to edit, row menu, 20/page pagination
│   ├── update-stock-dialog.tsx       # Quick Update stock modal (Set exact / Add / Subtract + preview)
│   ├── delete-products-dialog.tsx    # Single & bulk Delete confirmation Dialog
│   ├── export-catalog-dialog.tsx     # Export catalog modal (scope, column groups, UTF-8 CSV download)
│   ├── product-form.tsx              # 2-column Add & Edit Product form (/new and /[id]/edit)
│   ├── media-gallery-field.tsx       # Up to 6 photos (imageUrl primary + imageGallery + Set primary)
│   ├── variants-builder.tsx          # Repeatable Product Variant & +Rp Variant Option builder
│   └── *.spec.tsx                    # Colocated Vitest component tests
└── categories/
    ├── categories-manager.tsx        # /dashboard/products/categories interactive manager
    ├── category-form-dialog.tsx      # New / Edit category Dialog (name + auto-synced editable slug)
    ├── delete-category-dialog.tsx    # Confirmation Dialog stating affected Uncategorized product count
    └── *.spec.tsx                    # Colocated Vitest component tests
```

Retire and delete `src/features/dashboard/components/products-client.tsx` along with all product/category queries, types, and Server Actions inside `src/features/dashboard/{actions,queries,types}.ts`. Update `src/features/dashboard/components/sidebar/nav-main.tsx` so the `Catalog` label reconciles to `Products` linking to `/dashboard/products` (covering `/dashboard/products/*` active states) without a numeric badge (`#60`). Keep `src/features/storefront/` owning public storefront rendering (`CatalogGrid`, `CatalogCard`).

### Serialized DTO boundary (`#24`)

Server Components (`src/app/(dashboard)/dashboard/products/**/page.tsx`) pass strictly serialized plain JSON records across the RSC boundary (`CODING_STANDARDS.md`):

```ts
export interface SerializedVariantOption {
  id: string
  label: string
  priceModifier: number
  sortOrder: number
  variantId: string
}

export interface SerializedProductVariant {
  id: string
  name: string
  productId: string
  required: boolean
  options: SerializedVariantOption[]
}

export interface SerializedProduct {
  id: string
  name: string
  sku: string | null
  description: string | null
  status: ProductStatus
  basePrice: number
  originalPrice: number | null
  stock: number | null
  lowStockThreshold: number | null
  duration: number | null
  categoryId: string | null
  categoryName: string | null
  imageUrl: string | null
  imageStorageKey: string | null
  imageGallery: string[]
  specifications: SpecificationItem[]
  sortOrder: number
  createdAt: string // ISO 8601
  updatedAt: string // ISO 8601
  variants: SerializedProductVariant[]
}

export interface SerializedCategory {
  id: string
  name: string
  slug: string
  sortOrder: number
  productCount: number
}
```

Never pass `Date` instances or `organizationId` into Client Components.

---

## Dashboard route and UI specifications

### Localization and number formatting across `Catalog`

- **`Platform UI` catalogs**: All labels, table headers, KPI titles, filter options, dialogs, and empty states across `/dashboard/products/*` resolve from `src/lib/i18n/messages/{id,en}/catalog.json` (and `common.json`) via `next-intl` (`id` default, `en` switchable via `NEXT_LOCALE` in `src/app/(dashboard)/layout.tsx`). `Merchant Content` (product names, SKUs, descriptions, category names, variant labels, specifications) renders as entered.
- **Counts, percentages, and `IDR` currency**: Prose counts and percentages (`80,6%` in `id` vs `80.6%` in `en`, `2.480 unit` in `id` vs `2,480 units` in `en`) format according to the active `Platform UI` locale (`id-ID` or `en-US`) via `next-intl` `useFormatter()` (or `createFormatter()` from `use-intl/core` in pure helpers and tests). `formatCurrency()` (`src/lib/i18n/format.ts`) preserves dot-separated `Rp 299.000` IDR formatting across both `'id'` and `'en'` locales (`ADR-0014`).

### Route 1: `/dashboard/products` (`MeracikWeb - Products Dashboard`)

- **Header**: Breadcrumb (`Home > Products`), `Products` title, subtitle `"Manage product pricing, inventory, categories, and catalog status."`, compact quota badge (`Products: X / cap`), and three header actions:
  1. `Manage categories` (`outline`, links to `/dashboard/products/categories`).
  2. `Export catalog` (`outline`, opens `ExportCatalogDialog`).
  3. `Add product` (`primary`, links to `/dashboard/products/new`; when `totalProductCount >= entitlements.capabilities.maxProducts`, render disabled trigger with an inline `"Upgrade plan"` link to `/dashboard/settings?tab=billing`).
- **KPI Summary Row (4 cards computed across the tenant's full catalog, unfiltered by search/pagination)**:
  1. `Total Products`: total count across all statuses, subtitle `"across N categories"`.
  2. `Active Products`: count with `status === 'active'`, percentage of catalog formatted via `useFormatter()` / `createFormatter()` for the active `Platform UI` locale (`id-ID` or `en-US`), and `"X drafts · Y archived"` context.
  3. `Low Stock`: count where `stock !== null && stock <= (lowStockThreshold ?? 15)`, context `"X out of stock"` (count where `stock === 0`).
  4. `Inventory Value`: retail value `sum(basePrice * stock)` across products with `stock !== null`, formatted via `formatCurrency()` with full `tabular-nums` tooltip, showing total tracked units across tracked products (or localized `"Not tracked"` when zero products track stock).
- **URL Search Parameters (`searchParams`)**:
  - `?q=`: case-insensitive search matching `products.name`, `products.sku`, or linked `categories.name`.
  - `?status=`: comma-separated subset of `active,draft,archived`.
  - `?category=`: comma-separated category UUIDs and/or `uncategorized`.
  - `?stock=`: `low` (`stock !== null && stock <= COALESCE(low_stock_threshold, 15)`), `out` (`stock === 0`), or `untracked` (`stock === null`).
  - `?sort=`: `'default'` (`sortOrder`, then `createdAt DESC`), `'newest'`, `'name_asc'`, `'price_asc'`, `'price_desc'`, `'stock_asc'`.
  - `?page=`: 1-based page index, fixed page size `20`. Changing `?q=`, `?status=`, `?category=`, `?stock=`, or `?sort=` resets `?page=1`.
- **Filters Popover & Active Summary**:
  - `Filters` button with active count badge (`Filters (N)`) opens a `Popover` containing `Status` checkboxes (`Active`, `Draft`, `Archived` with counts), `Category` checkboxes (plus `Uncategorized`), `Stock level` checkboxes (`Low stock`, `Out of stock`), `Reset`, and `Apply filters`.
  - Active filters and search queries render removable chips above the table with a `Clear all` button and a dedicated filtered empty state (`"No products match '<query>'"` + `"Clear search & filters"`), distinct from the zero-product catalog onboarding empty state (`"No products yet"` + `"Add product"`).
- **Table, Row Actions, and Bulk Actions**:
  - Columns: Checkbox (`Select all` page), `PRODUCT` (40x40 thumbnail with `outline-image-outline` + `name` + optional muted `sku` subtitle), `STATUS` (`Active`, `Draft`, `Archived` `Badge`), `INVENTORY` (`N in stock`, low-stock warning icon when `<= threshold`, `Out of stock` danger text at `0`, or `Unlimited` when `stock === null`), `CATEGORY` (`name` or `Uncategorized`), `PRICE` (`Rp ...` with `tabular-nums`, plus strikethrough `originalPrice` and `-X%` badge when `originalPrice > basePrice`), and trailing `ACTIONS` (`IconButton` menu with `aria-label="Actions for <name>"` exposing `Edit`, `Update stock`, and `Delete`).
  - Clicking anywhere on the non-interactive row body navigates to `/dashboard/products/[id]/edit`.
  - Selecting 1 or more rows reveals the `Bulk Actions Bar` (`N selected`, `Clear`, `Set status` menu, `Update stock` modal trigger, `Set category` menu including `Uncategorized`, and `Delete` opening `DeleteProductsDialog` listing affected products with warning copy `"This permanently removes N selected products and their variant options from your catalog and storefront."`).
- **Quick `Update stock` Modal (`UpdateStockDialog`)**:
  - Single-product or bulk mode (no `Applies to` variant dropdown, no `Reason` dropdown).
  - Three adjustment modes (`Set exact`, `Add stock`, `Subtract`), non-negative integer `Quantity` input, live before/after preview (`142 units -> 192 units`, clamping subtraction at `0` or showing a validation error on negative exact values), and `Save stock` submitting via `updateStockAction`.
- **Export Catalog Modal (`ExportCatalogDialog`)**:
  - Scope radio cards: `All N products`, `Low stock only (K)` (when `K > 0`), or `Current filtered results (M)`.
  - Selectable column groups (checked by default): `SKU & pricing` (`sku`, `basePrice`, `originalPrice`), `Inventory & variants` (`stock`, `lowStockThreshold`, `variantSummary`), and `Category & status` (`categoryName`, `status`, `duration`).
  - Format: `CSV (UTF-8)`.
  - Client download uses `serializeProductsToCsv()` with UTF-8 BOM (`\uFEFF`), RFC 4180 quoting, and formula-injection sanitization (any string cell beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with a single apostrophe `'`).

### Route 2: `/dashboard/products/new` and `/dashboard/products/[id]/edit` (`Add & Edit Product`)

- **Capacity gate on `/dashboard/products/new`**: if `totalProductCount >= entitlements.capabilities.maxProducts`, render a capacity limit `Card` explaining the current plan cap (`"Your <Tier> plan supports up to <cap> products."`) with links to `/dashboard/settings?tab=billing` and back to `/dashboard/products`. Do not block `/dashboard/products/[id]/edit` for grandfathered rows (`ADR-0011`).
- **Header**: Breadcrumb (`Home > Products > Add product` or `Edit product`), title, subtitle, and actions:
  - `Discard` (prompts unsaved-changes confirmation when form state is dirty, else navigates back to `/dashboard/products`).
  - When creating or editing a `Draft`: `Save draft` (`outline`, submits `status: 'draft'`) and `Publish product` (`primary`, submits `status: 'active'`).
  - When editing an `Active` or `Archived` product: `Save changes` (`primary`, submits the status chosen in `Status & visibility`).
- **Validation summary**: Top `Alert` (`role="alert"`) summarizing field errors (`"Fix N fields before saving"`) plus inline `FieldError` connected via `aria-describedby` (`better-accessibility` and `better-writing`). Submit buttons stay enabled during editing and validate on submit.
- **Two-column layout**:
  - **Left column**:
    1. `Basic information`: `Product name` (required), optional `SKU` (`max 64` chars), `Category` `Select` (`Uncategorized` + tenant categories), and `Description` `Textarea`.
    2. `Product media`: up to `6` photos (`imageUrl` primary + up to `5` entries in `imageGallery`), drop zone uploading via `/api/storage/upload` (`PNG`, `JPG`, `WebP`, max `5 MB`), `Primary` badge on index 0, `Set primary` action swapping any gallery image into `imageUrl`, and `Remove` button marking removed managed S3 keys for server-side cleanup on save (never deleting existing saved S3 objects before save succeeds).
    3. `Variants & options`: repeatable `Product Variant` groups (`name`, `Required` `Switch`, repeatable `Variant Option` rows with `label` and `Rp` integer `priceModifier` delta supporting positive, zero, or negative integers; no per-option stock input).
  - **Right column**:
    1. `Status & visibility`: explicit three-option `Status` selector (`Active` visible on storefront, `Draft` hidden work-in-progress, `Archived` hidden from storefront and default active filters). Omit `Feature on homepage`.
    2. `Pricing`: `Base price` (`Rp` prefix, integer IDR `>= 1`), optional `Compare-at price` (`Rp` prefix, integer IDR `> basePrice` when provided) with live calculated discount badge (`14% off`).
    3. `Inventory`: `Track inventory` `Switch` (toggles `stock` and `lowStockThreshold` between `null` and integers). When enabled, renders `Available stock` (`>= 0`) and `Low-stock alert threshold` (default `15`, `>= 0`).
    4. `Additional details`: renders `Service duration (minutes)` (`integer > 0` or `null`) directly expanded when `tenant.transactionIntent === 'appointment_booking'` and inside a collapsible `Additional details` section for all other intents, alongside repeatable `Specifications` key-value rows (`label`, `value`) so AI-seeded specifications remain editable.
  - **Danger zone on `/dashboard/products/[id]/edit`**: `Delete product` card opening `DeleteProductsDialog` and redirecting to `/dashboard/products` after deletion.

### Route 3: `/dashboard/products/categories` (`Categories Management`)

- **Header**: Breadcrumb (`Home > Products > Categories`), title `Categories`, subtitle `"Organize catalog groups and storefront display order."`, quota badge (`Categories: Y / cap`), and `New category` button (disabled with inline `"Upgrade plan"` link to `/dashboard/settings?tab=billing` when at `maxCategories`).
- **Table & Ordering**:
  - Search filter input (`Filter categories...`) filtering client-side across the tenant's categories (capped at `<= 100` rows per tier).
  - Columns: `ORDER` (drag grip handle plus accessible `Move <name> up` and `Move <name> down` `IconButton` controls per `WCAG 2.2 SC 2.5.7`), `CATEGORY` (`name` + plain `slug` token such as `whole-bean-coffee`), `PRODUCTS` (assigned product count), and `ACTIONS` (`Edit <name>` and `Delete <name>` `IconButton` controls). Omit `Show on storefront` switch.
  - Drag-and-drop and up/down buttons both invoke `reorderProductCategoriesAction(orderedIds)` with `useOptimistic` instant feedback.
- **Dialogs**:
  - `CategoryFormDialog`: `New category` / `Edit category` `Dialog` with `Category name` and auto-synced editable `Slug` input (`slugify()`, validated `/^[a-z0-9-]+$/`).
  - `DeleteCategoryDialog`: `Dialog` stating exact impact (`"Delete '<name>'? N products will become Uncategorized."` when `N > 0`, or `"Delete '<name>'? No products are assigned to this category."`).

---

## Server Actions, validation, and security contract (`src/features/catalog/actions.ts`)

Every mutation in `src/features/catalog/actions.ts` enforces `CODING_STANDARDS.md`, `ADR-0005`, `#22`, and `#58`:

1. **Explicit locale resolution**: Because `next/root-params` does not run in Server Actions, every `Catalog` Server Action resolves the active `Platform UI` locale (`'id' | 'en'`) from the `NEXT_LOCALE` cookie (defaulting to `'id'`) and constructs a `use-intl/core` translator (`createTranslator` with `messages/{id,en}/catalog.json` and `common.json`) plus contextual Zod error map (`src/lib/i18n/zod-error-map.ts`).
2. **Auth & tenant resolution**: call `resolveActiveTenantContext()`, returning localized `{ success: false, error }` (`Unauthorized` or `Tenant not found or forbidden`) before validation or DB access.
3. **UUID parameter & Zod input parsing**: validate every `productId`, `categoryId`, and `productIds[]` entry with `z.string().uuid()` and parse payloads with Zod schemas from `src/features/catalog/schemas.ts` using the active locale's contextual error map (`safeParse`), returning localized `{ success: false, error, fieldErrors }`.
4. **Sanitized `try/catch` error boundary (`#22`)**: wrap every DB transaction/query in `try/catch`. Log raw exceptions on the server (`console.error`), map PostgreSQL `23505` on `products_org_lower_sku_uidx` to localized `{ success: false, error, fieldErrors: { sku: [...] } }` (such as `'SKU is already used by another product'` in `en` or its `id` equivalent), and return safe localized non-technical error strings for unexpected failures.
5. **Action inventory**:
   - `createProductAction(input)` — checks `canCreateProduct(entitlements, totalCount)` (`ADR-0011`), validates optional `categoryId` ownership against `organizationId`, inserts `products`, `productVariants`, and `variantOptions` in one `db.transaction`.
   - `updateProductAction(productId, input)` — verifies ownership, validates `categoryId` ownership, updates `products` and replaces variants atomically in one `db.transaction`, and schedules best-effort `deleteFromStorage` for removed managed S3 keys after commit.
   - `deleteProductAction(productId)` — deletes tenant-scoped product inside `db.transaction` and cleans up removed managed S3 keys best-effort after commit.
   - `bulkUpdateProductsAction(input)` — validates `{ productIds, operation: { type: 'status', status } | { type: 'category', categoryId } | { type: 'stock', mode: 'set' | 'add' | 'subtract', quantity } }`, verifies all `productIds` belong to `organizationId` (and `categoryId` if non-null), and applies updates atomically inside `db.transaction`.
   - `bulkDeleteProductsAction(productIds)` — deletes all specified tenant-owned `productIds` inside one `db.transaction` and runs best-effort storage cleanup for removed photos after commit.
   - `createProductCategoryAction(input)` — checks `canCreateCategory(entitlements, totalCount)` (`ADR-0011`), creates category with normalized `slug`.
   - `updateProductCategoryAction(categoryId, input)` — updates `name`, `slug`, and/or `sortOrder` scoped by `organizationId`.
   - `reorderProductCategoriesAction(orderedIds)` — verifies `orderedIds` matches the tenant's category IDs without duplicates and updates sequential `sortOrder` inside `db.transaction`.
   - `deleteProductCategoryAction(categoryId)` — deletes category scoped by `organizationId` (`products.categoryId` cascades to `null`).
6. **Revalidation**: successful product and category mutations call `revalidatePath('/dashboard')`, `revalidatePath('/dashboard/products')`, `revalidatePath('/dashboard/products/categories')`, `revalidatePath('/dashboard/editor')`, `/site/${tenant.slug}`, and `/preview/${tenant.slug}`.

---

## FigCraft and implementation scope boundaries

### FigCraft reconciliation (`docs/design/meracikweb-platform.figcraft`)

Apply these reconciliations across `Products` frames during the final FigCraft pass (keeping FigCraft canvases in English for `#64` while runtime `Platform UI` ships bilingual `id` and `en`):

1. **Defer `MeracikWeb - Products - Product Detail` (`11846`)**: mark frame as deferred/reference-only for version 2 (`Order`, COGS margin, and stock ledger dependencies).
2. **`MeracikWeb - Products Dashboard` (`5302`) and `5. Empty State` (`12709`)**:
   - Add `Products: 36 / 100` quota badge in header; add trailing row `Actions` `IconButton` trigger (`Edit`, `Update stock`, `Delete`) on each table row.
   - Replace `Sort: Best selling` (`5485` / `12898`) with `Sort: Default order` (or `Newest`); in the English FigCraft canvas (`#64`), replace `"80,6% of catalog"` with `"80.6% of catalog"` and `"Rp 184,2 jt"` / `"2.480 units"` with consistent English formatting (`"Rp 184.2M"` or `"Rp 184,200,000"`, `"2,480 units"`), while runtime `Platform UI` formats counts and percentages per the active `id` or `en` locale and preserves dot-separated `Rp` IDR formatting via `formatCurrency()`.
   - Remove numeric `7` and `18` sidebar badges (`5334`, `5344`), applying `Soon` on `Orders`, `Customers`, `Campaigns`, and `Discounts` and zero badge on `Products`.
3. **`MeracikWeb - Products · Modal · Update Stock` (`11578`)**: remove `Applies to` variant dropdown (`14761`) and `Reason` dropdown (`11606`).
4. **`MeracikWeb - Products · Modal · Delete Product` (`11630`)**: replace `"Past order history stays intact."` (`11642`) with `"This permanently removes the selected products and their variant options from your catalog and storefront."`
5. **`MeracikWeb - Products · Popover · Filters` (`11718`)**: rename `Below 10 units` (`14692`) to `Out of stock` (`0 units`).
6. **`MeracikWeb - Products - Add & Edit Product` (`12134`) and `Validation Error State` (`12936`)**:
   - Remove `Feature on homepage` switch (`12386`) and replace `Visible on storefront` switch (`12381`) with a three-option `Status` selector (`Active`, `Draft`, `Archived`).
   - Remove the unlabelled third `"Work email"` input (`14733`, `14738`, `14743`, `14748`) from `Variants & options` option rows so rows show only `Option`, `Modifier`, and `Delete`.
   - Hide hidden `Prefix: Rp` elements on non-currency fields (`Product name`, `SKU`, `Option`, `Total stock`, `Threshold`), and add `Additional details` (`Service duration` + `Specifications`).
7. **`MeracikWeb - Products · 4. Categories Management` (`12420`) and `Modal · Create Category` (`11673`)**:
   - Remove the `Show on storefront` column/switch (`12556`, `12695`, `11693`).
   - Remove the `/categories/` path prefix from category slug previews (`12573`, `11692`), displaying plain slugs such as `whole-bean-coffee`.
   - Add `Categories: 5 / 20` quota badge in header.

### Implementation scope boundaries

- **New modules**:
  - `src/features/catalog/{index.ts,server.ts,actions.ts,queries.ts,schemas.ts,types.ts,kpis.ts,csv.ts,storage-cleanup.ts,catalog.spec.ts}`
  - `src/features/catalog/products/{products-workspace.tsx,kpi-summary-row.tsx,toolbar-filters.tsx,bulk-actions-bar.tsx,products-table.tsx,update-stock-dialog.tsx,delete-products-dialog.tsx,export-catalog-dialog.tsx,product-form.tsx,media-gallery-field.tsx,variants-builder.tsx}` plus colocated `.spec.tsx` tests
  - `src/features/catalog/categories/{categories-manager.tsx,category-form-dialog.tsx,delete-category-dialog.tsx}` plus colocated `.spec.tsx` tests
  - `src/app/(dashboard)/dashboard/products/{new/page.tsx,[id]/edit/page.tsx,categories/page.tsx}`
  - `src/lib/i18n/messages/{id,en}/catalog.json`
  - Drizzle migration SQL in `migrations/` (`status` enum/text migration from `is_active`, nullable `sku` + `products_org_lower_sku_uidx`, nullable `low_stock_threshold`)
- **Modified modules**:
  - `src/db/schema/catalog.ts`
  - `src/app/(dashboard)/dashboard/products/page.tsx`
  - `src/features/dashboard/components/sidebar/nav-main.tsx`
  - `src/features/generator/persistence.ts` (`status: 'active'`, `lowStockThreshold`)
  - `src/features/storefront/{loader.ts,catalog/root.tsx,catalog/card.tsx,catalog/types.ts}` (`status === 'active'`, `originalPrice` compare-at display with MeracikWeb tokens)
- **Deleted modules**:
  - `src/features/dashboard/components/products-client.tsx`
  - Product and category functions, schemas, and types inside `src/features/dashboard/{actions.ts,queries.ts,types.ts}`
- **Tests to update or add**:
  - `src/features/catalog/catalog.spec.ts` (unit tests for `computeCatalogKpis`, `serializeProductsToCsv` formula injection, Zod schemas including `originalPrice > basePrice` and `sku` normalization, and URL filter parsing)
  - Component tests for `ProductsWorkspace`, `ProductForm`, `UpdateStockDialog`, `DeleteProductsDialog`, `ExportCatalogDialog`, and `CategoriesManager` (confirmation flows, URL sync, quota gates, accessible icon names, keyboard reordering)
  - `tests/integration/catalog/catalog-actions.spec.ts` (migrating and expanding catalog tests from `tests/integration/dashboard/dashboard-actions.spec.ts`: auth, UUID parsing `#22`, localized Zod and sanitized constraint errors including duplicate `sku` in `'id'` and `'en'`, `status` transitions, atomic bulk updates/deletes, `reorderProductCategoriesAction`, `maxProducts` and `maxCategories` cap enforcement `#58`)
  - `tests/integration/storefront/` specs verifying Draft and Archived products do not appear on `/site/[slug]`
