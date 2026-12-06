# 0012. Dedicated Catalog feature slice and three-state Product lifecycle

> Status: Accepted. Permanent product and category deletion is superseded by archive-only removal in [ADR-0022](./0022-blueprint-lifecycle-restoration-on-v1-architecture.md).

MeracikWeb extracts merchant catalog management out of `src/features/dashboard/` into a dedicated vertical slice at `src/features/catalog/` containing internal `products/` and `categories/` submodules, replaces `products.isActive` with a three-state `status` (`'active' | 'draft' | 'archived'`), adds optional per-tenant unique `sku` and `lowStockThreshold` columns, and omits category visibility flags and the standalone `Product Detail` view from version 1.

## Context

The initial `products-client.tsx` implementation concentrated category CRUD, product CRUD, search filtering, media upload, and variant editing into a 1,170-line client component inside `src/features/dashboard/`, mixed alongside shell layout, overview metrics, and tenant settings. Meanwhile, FigCraft `Products` frames introduced `SKU`, `Draft`/`Archived` lifecycle states, bulk actions, CSV export, `Update Stock`, `Show on storefront` category toggles, `Product Detail` revenue and stock-ledger cards, and per-option stock counts.

Splitting `products` and `categories` into separate top-level `src/features/*` slices was evaluated and rejected because both entities share foreign keys (`products.categoryId`), joint catalog queries and KPIs, category deletion reassignment counts, and cross-route cache revalidation. Grouping them behind one `src/features/catalog/` slice with separate internal `products/` and `categories/` submodules avoids cross-slice import leakage under `ADR-0008` while keeping `src/features/dashboard/` focused on shell, overview, settings, and help.

## Considered options

- **Split `src/features/products/` and `src/features/categories/` at the top level**. Rejected because `products` and `categories` share foreign keys, KPI queries, bulk reassignment, and deletion counts; separating them at the top level forces either cross-feature imports or duplicated queries.
- **Keep `isActive: boolean` alongside `status`**. Rejected because dual visibility columns drift out of sync across storefront queries, AI seeding, and dashboard bulk status actions. A clean cutover migrates `is_active` directly to `'active' | 'draft'`.
- **Add `categories.isVisible` and `Product Detail` in version 1**. Rejected because `products.status` already controls whether products appear on `/site/[slug]`, `Storefront Editor` (`#57`) already configures displayed categories, and `Product Detail` depends primarily on version 2 `Order` and COGS records (`ADR-0004`).

## Consequences

- `src/features/catalog/` owns all merchant catalog Server Actions, queries, schemas, KPIs, CSV serialization, and multi-route UI (`/dashboard/products`, `/dashboard/products/new`, `/dashboard/products/[id]/edit`, `/dashboard/products/categories`), replacing `products-client.tsx`.
- Storefront loaders (`src/features/storefront/loader.ts`) and AI onboarding seeding (`src/features/generator/persistence.ts`) update cleanly to read and write `products.status = 'active'` rather than `isActive`.
- Per-variant-option stock tracking, stock movement audit ledgers, cost/margin analytics, and `Product Detail` remain cleanly deferred until version 2 introduces persistent `Order` and ledger tables.
