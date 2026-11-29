# 0001. Storefront RSC islands architecture and scope consolidation

> Status: Accepted

## Context

MeracikWeb's storefront layer was carried over from an early prototype using a monolithic client-side tree and the `mapTenantToBusinessDemo` impedance-matching adapter. That architecture statically imported all 13 layouts, triggered full-page re-renders on cart events, parsed currency strings with regular expressions, and fragmented WhatsApp order generation across separate archetype implementations for F&B, Retail, Grooming, and Professional Services.

## Decision

1. **Adopt five Business Type groups and decouple Theme.** Retire the `Archetype` model, which restricted tenants to `fnb` or `retail`, and remove `resolveArchetype()`. Adopt five normalized Google Places `Business Type` groups: `Food & Beverage`, `Beauty & Wellness`, `Services`, `Hospitality`, and `Retail`, with `businessType: null` permitted when a merchant selects the ungrouped `Other` option (falling back to Schema.org `LocalBusiness`). Use `Business Type` strictly as context for AI storefront seeding in `src/features/generator/` and Schema.org `LocalBusiness` metadata. Keep `Theme` visual styling and layout configuration completely decoupled from both `Business Type` and `Transaction Intent`.
2. **Adopt React Server Component islands architecture.** Render the outer page shell, theme layouts, Hero, Reviews, Gallery, and Footer as zero-JS Server Components. Hydrate only the interactive `<ProductCatalog>`, `<StorefrontCartDrawer>`, and customization modals as client islands.
3. **Retire the `BusinessDemo` adapter.** Delete `BusinessDemo` and `mapper.ts`. Pass normalized Drizzle relational models for `Tenant`, `Category`, and `ProductWithVariants` directly to presentation components, keeping prices as raw integer IDR.
4. **Headless WhatsApp engine and Transaction Intent seam.** Extract WhatsApp message construction and phone normalization into the pure domain module `src/features/storefront/utils/whatsapp.ts`, relocated from `src/lib/storefront/whatsapp.ts` under ADR-0008. Validate Indonesian mobile numbers with `isIndonesianMobileNumber()` inside `resolveTenantWhatsAppNumber()` so legacy landlines do not emit broken `wa.me` links. Persist `Transaction Intent` explicitly on `organization` using four values: `direct_order`, `appointment_booking`, `inquiry_quote`, and `reservation`. Route all four intents through a single checkout handler seam using `FulfillmentSchema` and `buildOrderSummary()` to produce a WhatsApp `Order Summary` in version 1. Read `Direct order` fulfillment mode defaults from `storefront_configs` rather than an archetype. Version 2 native booking, quote, and reservation engines plug into this same checkout seam without altering `Theme` layouts or product catalogs.
5. **Compound component design.** Implement catalog and layout building blocks as compound components styled with `class-variance-authority`, and keep theme layout files as thin declarative wrappers.

## Consequences

- Cuts client JavaScript bundle size by approximately 75 percent.
- Retires `Archetype` coupling and eliminates over 50 legacy prototype files while supporting all five `Business Type` groups.
- Eliminates duplicate state and filtering logic across 13 theme layout files.
- Restricts cart and modal state updates to isolated client boundaries, which eliminates full-page re-renders.
- Unifies all four `Transaction Intent` checkout flows into a single headless WhatsApp `Order Summary` pipeline in version 1 while preserving a clean extension seam for version 2 engines.
- Decouples `Theme` selection from `Business Type` and `Transaction Intent`.
- Requires updating integration test suites that previously asserted on `renderToStaticMarkup(FnbDemoClient)`.
