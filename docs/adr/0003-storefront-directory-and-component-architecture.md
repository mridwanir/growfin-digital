# 0003. Storefront directory layout and compound component architecture

> Status: Partially superseded by [ADR-0008](./0008-feature-sliced-architecture-and-route-groups.md)

## Context

The legacy storefront implementation stored over 100 components in `src/components/demo/`, mixing prototype screens, F&B layouts, Retail layouts, and duplicated modals. As MeracikWeb transitions to production multi-tenant storefronts at `/site/[slug]`, keeping production storefront code in a directory named `demo` creates technical debt and confusion.

## Decision

1. Establish a canonical directory with clear architectural layers, originally `src/components/storefront/` and later relocated to `src/features/storefront/` under ADR-0008.
   - `catalog/` holds compound components, including `ProductCatalog.Root`, `CategoryBar`, `Grid`, `Card`, and `SearchInput`.
   - `cart/` holds client islands, including `StorefrontCartDrawer`, `ProductCustomizationDialog`, and `MobileCartBar`.
   - `sections/` holds server-rendered presentation blocks, including `Hero`, `Gallery`, `Reviews`, and `Footer`.
   - `layouts/` holds thin declarative theme wrappers, including `ClassicLayout`, `ModernLayout`, and `UrbanLayout`.
2. Delete `src/components/demo/` completely once `/site/[slug]` and `/demo/[slug]` are cut over to `src/components/storefront/`.
3. Provide tenant-scoped Zustand cart stores via the `createCartStore(tenantId)` store factory wrapped in `<StorefrontCartProvider>`.
4. Validate all checkout fulfillment submissions against a Zod discriminated union for `DINE_IN`, `TAKEAWAY`, `PICKUP`, and `DELIVERY` before invoking the headless WhatsApp engine.

## Consequences

- Separates server-rendered presentation sections from client interactive islands.
- Eliminates the legacy prototype code and obsolete `demo` naming.
- Centralizes shared theme building blocks while allowing declarative visual customization.

## Supersession note

ADR-0008 relocated `src/components/storefront/` into the vertical domain slice `src/features/storefront/`. The compound component hierarchy, client islands, tenant-scoped Zustand cart store, and discriminated union fulfillment engine remain in effect and expose entry points through `index.ts` for client components and `server.ts` for data loaders. The `layouts/` directory, six-section `SectionType` model, and legacy cart islands are scheduled to be replaced by the unified three-region storefront engine in [the storefront engine specification](../specs/storefront-engine-and-editor.md) (`#57`).
