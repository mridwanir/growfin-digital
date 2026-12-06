# MeracikWeb domain glossary

This glossary defines the ubiquitous language for MeracikWeb's multi-tenant storefront and digital commerce platform.

## Language

### Core tenancy and storefront

**Tenant**:
A merchant business entity with a dedicated slug, subscription tier, branding, and operational configuration.
_Avoid_: Store, shop, merchant account, client, organization

**Tenant Timezone**:
The canonical Indonesian IANA timezone assigned to a tenant, limited to `Asia/Jakarta` (WIB), `Asia/Makassar` (WITA), or `Asia/Jayapura` (WIT), defaulting to `Asia/Jakarta`.
_Avoid_: UTC+7, WIB offset, server timezone

**Merchant**:
An authenticated user who owns and manages a tenant through the merchant dashboard.
_Avoid_: Seller, vendor, business owner, shopkeeper

**Storefront**:
The public, visitor-facing website for a tenant at `<slug>.meracikweb.id` or on a custom mapped domain.
_Avoid_: Store, demo site, website preview, site page

**Business Type**:
A tenant classification across five groups: Food and Beverage, Beauty and Wellness, Services, Hospitality, and Retail. It provides context for AI storefront seeding and search metadata without restricting theme choice.
_Avoid_: Archetype, business category, template type, vertical

**Transaction Intent**:
The primary conversion workflow configured for a tenant: Direct order, Appointment and booking, Inquiry and custom quote, or Room or table reservations. It governs storefront checkout behavior independently of the chosen theme.
_Avoid_: Checkout type, order flow

**Theme**:
A visual styling and three-region layout configuration applied to a storefront, covering typography, card aesthetics, spacing, and palette. A theme operates independently of business type and transaction intent.
_Avoid_: Skin, template, design

**Storefront Region**:
One of three structural areas of a storefront, Header, Sections, or Footer, each holding an ordered list of storefront blocks.
_Avoid_: Zone, slot, band

**Storefront Block**:
A single configurable content or catalog unit placed inside a storefront region, such as an announcement bar, hero banner, catalog grid, or WhatsApp button.
_Avoid_: Section, widget, module, gadget

**Storefront Editor**:
The merchant interface within the dashboard for customizing a tenant's storefront blocks, theme configuration, and branding content in real time with an interactive preview.
_Avoid_: Page editor, site builder, visual composer, website designer

**Storefront Draft**:
The unpublished working configuration of a tenant's storefront blocks and theme kept separate from the live published storefront.
_Avoid_: Preview config, working copy

**Draft Preview**:
The owner-only pre-publication view of a tenant's storefront draft before a subscription tier is activated.
_Avoid_: Live preview, demo preview, unpublished preview

**Published Storefront**:
The live public storefront at `<slug>.meracikweb.id` or a custom mapped domain once a subscription payment activates a subscription tier.
_Avoid_: Live deployment, deployed site, live site

### Catalog and pricing

**Product**:
A saleable item or service offering belonging to a tenant, defined with an integer base price in Indonesian Rupiah and a lifecycle status of Active, Draft, or Archived.
_Avoid_: Menu item, article, inventory item

**Product Category**:
An ordered grouping for products within a tenant's catalog.
_Avoid_: Department, menu section, collection, category

**Product Variant**:
A customizable group of options for a product, such as Size, Ice Level, or Storage Capacity.
_Avoid_: Option group, attribute

**Variant Option**:
A single choice within a product variant that carries an integer price modifier in Indonesian Rupiah.
_Avoid_: Option value, modifier choice

**Price Modifier**:
A positive or negative integer delta in Indonesian Rupiah applied to a product's base price when a visitor selects a variant option.
_Avoid_: Surcharge, extra cost, variant price

### Cart and orders

**Cart**:
A client-side collection of line items selected by a visitor for purchase, scoped to a specific tenant.
_Avoid_: Basket, shopping bag

**Cart Line Item**:
A specific product entry in the cart with its chosen variant options, addons, quantity, custom notes, and calculated subtotal.
_Avoid_: Order item, cart entry

**Fulfillment Mode**:
The method by which a customer receives a direct order: Dine-in, Takeaway, Pickup, or Delivery.
_Avoid_: Shipping method, order type

**Order Summary**:
A structured text payload itemizing cart line items, selected options, customer details, and transaction intent instructions for WhatsApp click-to-chat dispatch.
_Avoid_: Receipt, WhatsApp message, checkout payload

**Order**:
A tracked customer purchase, booking, or inquiry recorded in a tenant's workspace, planned for version 2.
_Avoid_: Customer order, billing order

### Subscription and billing

**Subscription Tier**:
A paid or custom tenant service plan level determining storefront capabilities and catalog limits: Starter, Growth, Scale, or Enterprise.
_Avoid_: Basic, Professional, Package, package tier, free trial, instant, instant template, pro basic, pro advanced

**Subscription Payment**:
A merchant payment transaction to MeracikWeb to activate or upgrade a subscription tier, or to renew a custom domain.
_Avoid_: Billing order, plan order, payout

### Localization

**Platform UI**:
The interface text across the marketing site, onboarding flow, authentication screens, and merchant dashboard, owned and translated by MeracikWeb.
_Avoid_: App copy, admin text

**Storefront Chrome**:
The shared interface labels, navigation buttons, and checkout controls rendered on every storefront, owned by MeracikWeb and localized independently of merchant-entered catalog data.
_Avoid_: Theme text, template copy

**Merchant Content**:
The business-specific text entered by a merchant for a tenant, such as business descriptions, product names, category labels, and custom notes, displayed as authored by the tenant.
_Avoid_: User content, catalog copy

### Analytics

**Analytics Event**:
A recorded interaction on a storefront, identified by tenant, event name, and timestamp.
_Avoid_: Tracking event, signal, hit, beacon

**Visitor Hash**:
A non-reversible server-side identifier derived from IP, user agent, tenant ID, and a secret salt, rotating daily at midnight in the tenant timezone. It is not a persistent identity.
_Avoid_: Visitor ID, fingerprint, session ID

**Acquisition**:
The traffic source and campaign metadata captured from UTM parameters and the HTTP Referer header on a storefront visit.
_Avoid_: Referrer, source, attribution
