# Marketing landing page, public legal routes, and copy/asset alignment specification

> Status: Accepted specification (Wayfinder ticket #61; companions `ADR-0008`, `ADR-0010`, `ADR-0011`, `ADR-0014` / `#66`, `docs/specs/i18n-and-localization.md`, `docs/specs/design-system-contract.md`, `docs/specs/onboarding-and-ai-seeding.md`, `docs/specs/storefront-engine-and-editor.md`, `docs/specs/billing-and-tier-architecture.md`, `docs/specs/catalog-and-products.md`, and `docs/specs/dashboard-and-analytics.md`)

This specification defines the nine-section `Marketing` landing page at `/` and `/en`, static bilingual public legal routes `/terms` and `/privacy` (`/en/terms`, `/en/privacy`), the `src/features/marketing/` slice, bilingual `id` and `en` `Platform UI` i18n catalogs using `next-intl` v4, the `public/images/marketing/` asset pipeline, and FigCraft alignment across `MeracikWeb - Marketing Page` (`17643`) and `Theme Switcher Dialog` (`3457`).

## Overview and scope

Version 1 replaces the placeholder `src/app/(marketing)/page.tsx` shell with a statically prerenderable bilingual `Platform UI` landing experience aligned with MeracikWeb design tokens (`ADR-0010`), `Subscription Tier` pricing (`ADR-0011`), behavioral analytics (`ADR-0004`), and `next-intl` v4 localization (`ADR-0014`, `#66`).

1. **Thin route entries under `src/app/(marketing)/[locale]/`**: Hosts `/` (`page.tsx`), standalone `/help` (`help/page.tsx` per `docs/specs/dashboard-and-analytics.md`), `/terms` (`terms/page.tsx`), and `/privacy` (`privacy/page.tsx`) in Indonesian default (`id`, unprefixed) and English (`en`, prefixed `/en/*`), backed by components in `src/features/marketing/`.
2. **Static prerendering compatibility (`cacheComponents: true`)**: `(marketing)/[locale]/layout.tsx`, `/`, `/en`, `/terms`, `/en/terms`, `/privacy`, and `/en/privacy` never call `cookies()`, `headers()`, or `getSession()`. They export `generateStaticParams()` returning `[{ locale: 'id' }, { locale: 'en' }]`, read `locale` via `next/root-params`, and use `localePrefix: 'as-needed'` with `localeDetection: false` so landing traffic serves directly from cache without dynamic request blocking.
3. **Truthful version 1 copy and mockups**: Removes free-forever plan claims, retired `Basic` and `Professional` tier names, customer Midtrans payment claims, order-management CRM promises, third-party merchant trademarks, and hardcoded `"8 themes"` claims, while preserving `05 · Storefront Themes` copy and its eight unbadged marquee cards as designed in FigCraft.
4. **Cross-cutting proxy rebuild split**: Fixing routing defects surfaced during `#61` specification work, including unauthenticated `307` redirects on `/api/midtrans/notification` and `/api/analytics/track`, subdomain `/api/*` rewrites, missing `public/` asset exclusions in `config.matcher`, and retiring the custom `auth.middleware()` shim, moves to [Clean-slate src/proxy.ts architecture, host routing, and auth boundary specification](https://github.com/mridwanir/growfin-digital/issues/63).

---

## Nine-section landing page specification (`src/app/(marketing)/[locale]/page.tsx`)

`src/app/(marketing)/[locale]/page.tsx` delegates rendering to `<MarketingLandingPage />` (`src/features/marketing/components/landing-page.tsx`), reading localized strings via `next-intl` (`getTranslations`) from `src/lib/i18n/messages/{id,en}/marketing.json` (`ADR-0014`) and tier metadata from `PLAN_DEFINITIONS` (`src/features/billing/plans.ts`). `(marketing)/[locale]/layout.tsx` wraps `<NextIntlClientProvider messages={null}>` and passes only required message slices or translated label props to client islands (`Navbar`, `ThemesMarquee`, `FaqAccordion`). Approved English strings documented below serve as the `en` catalog baseline alongside Indonesian `id` catalog parity.

### Layout rhythm and responsive breakpoints

All sections share the design-system breakpoints and container widths from `docs/specs/design-system-contract.md`:

- Content shell width: `mx-auto w-full max-w-content px-4 md:px-8 desktop:px-24` (`1248px` inner grid at `1440px` desktop with `96px` outer gutters).
- Section anchor IDs: `#features` on `04 · Bento Features`, `#themes` on `05 · Storefront Themes`, `#pricing` on `06 · Pricing`, and `#faq` on `07 · FAQ`, paired with `scroll-mt-24` so sticky navigation clears section headings.

### Section 01: `Navbar` (`17644`)

- **Container**: Sticky floating wrapper `sticky top-4 z-40 px-4 md:px-8 desktop:px-24 pt-5 pb-4` hosting a `Navbar Shell` bar (`mx-auto flex h-[62px] max-w-content items-center justify-between rounded-lg border border-subtle bg-card px-5 pr-2 shadow-raised`).
- **Left brand lockup**: Locale-aware `Link` (`src/i18n/navigation.ts`) to `/` rendering `Brand/Mark-Colored` (`public/images/marketing/brand/mark-colored-trimmed.png`, `42x28` display well) and `<MeracikWordmark size="lg" />` (`Meracik` in `text-primary`, `Web` in `text-accent-text`, upright `Bricolage Grotesque` SemiBold per `docs/specs/design-system-contract.md`).
- **Center desktop links (`hidden md:flex items-center gap-8 text-ui font-medium text-primary`)**: Four links `Features` (`#features`), `Themes` (`#themes`), `Pricing` (`#pricing`), and `FAQ` (`#faq`).
- **Right desktop actions (`hidden md:flex items-center gap-2`)**:
  - `ID | EN` switcher (`LocaleSwitcher`): Compact toggle switching between Indonesian unprefixed routes (`/`, `/help`, `/terms`, `/privacy`) and English `/en` routes (`/en`, `/en/help`, `/en/terms`, `/en/privacy`) via `src/i18n/navigation.ts`, while writing the `NEXT_LOCALE` cookie (`path=/; max-age=31536000; SameSite=Lax`) so `/login`, `/register`, `/onboarding`, and `/dashboard` inherit the selected `Platform UI` locale.
  - `Log in`: `Button` variant `ghost`, size `lg`, linking to `/login`.
  - `Get started`: `Button` variant `primary`, size `lg`, linking to `/register`.
- **Mobile navigation (`< md`)**: Compact `Get started` link beside a `44px` by `44px` `IconButton` (`variant="outline"`, `size="lg"`, `aria-label` from `marketing.json`) opening a right-side `Sheet` drawer (`src/components/ui/sheet.tsx`) containing the four section anchors, `Help & Docs` (`/help` or `/en/help`), the `ID | EN` switcher, `Log in` (`/login`), and `Get started` (`/register`).

### Section 02: `Hero` (`17645`)

- **Container**: `bg-page` section with `pt-16 pb-7`, centering a `max-w-[860px]` copy stack (`flex flex-col items-center gap-5 text-center`) above a `max-w-[1320px]` product visual.
- **Copy (`Platform UI`)**:
  - **Headline (`<h1>`)**: `"Launch your online storefront in minutes."` styled with `font-heading text-4xl font-bold text-primary text-balance sm:text-5xl lg:text-display`.
  - **Subhead**: `"Import your business details from Google Maps, pick a theme, and take WhatsApp orders with zero commission."` styled with `max-w-[760px] text-base text-secondary text-pretty sm:text-lead`.
  - **CTAs (`flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto`)**:
    - Primary: `"Build and preview free"` (`Button` variant `primary`, size `xl`, trailing `ArrowRight` icon, linking to `/register`, `w-full sm:w-auto`).
    - Secondary: `"Browse themes"` (`Button` variant `outline`, size `xl`, linking to `#themes`, `w-full sm:w-auto`).
  - **Trust line**: `"Build and preview free with up to 7 products. Publish from Rp 299.000."` styled with `text-caption text-secondary tabular-nums`.
- **Visual**: `next/image` rendering `/images/marketing/mockups/hero-dashboard-preview.png` (`1920x1080`, `priority`, `sizes="(min-width: 1280px) 1320px, 100vw"`, `rounded-lg border border-subtle shadow-floating`).

### Section 03: `Merchant Strip` (`17646`)

- **Container**: `bg-card border-y border-separator py-9`.
- **Copy and layout**: Removes third-party trademark logos and the `"1,200+ Indonesian businesses"` count claim. Renders centered caption `"Built for local businesses across Indonesia"` (`text-ui font-medium text-secondary text-center`) above a responsive wrap row (`flex flex-wrap items-center justify-center gap-3 md:gap-4`) displaying the five canonical `Business Type` groups from `GLOSSARY.md` (`Food & Beverage`, `Beauty & Wellness`, `Services`, `Hospitality`, `Retail`) as clean `rounded-full border border-subtle bg-page px-4 py-2 text-ui font-medium text-primary` badges with matching Lucide icons (`Utensils`, `Sparkles`, `Wrench`, `Building2`, `ShoppingBag`).

### Section 04: `Bento Features` (`17647`)

- **Container**: `bg-page pt-24 pb-20`.
- **Header (`max-w-[720px] flex flex-col gap-3`)**:
  - **Headline (`<h2>`)**: `"Run your storefront and catalog in one place."` (`font-heading text-h2 lg:text-h1 font-bold text-primary text-balance`).
  - **Subhead**: `"Manage your products, storefront design, and WhatsApp checkouts without plugins or spreadsheets."` (`max-w-[620px] text-body-l text-secondary text-pretty`).
- **Grid (`mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12`)**: Alternates asymmetric spans on `lg+` (`7` + `5` in Row 1, `5` + `7` in Row 2, matching FigCraft `720px` and `504px` card widths). Every card uses `rounded-lg border border-subtle bg-card shadow-raised overflow-hidden flex flex-col pt-7 px-7 lg:h-[460px]`, with card heading (`font-heading text-h3 font-semibold text-primary`), body description (`text-body text-secondary`), and a clipped bottom preview stage with a bottom white fade overlay (`pointer-events-none bg-gradient-to-b from-transparent via-card/85 to-card`).

| Card | Desktop grid span | Title                              | Description copy                                                                                                         | Image asset (`public/images/marketing/mockups/`)                                |
| :--- | :---------------- | :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| 1    | `lg:col-span-7`   | `Live storefront editor`           | `Edit sections, colors, and product order with an instant preview before you publish.`                                   | `bento-storefront-editor.png`                                                   |
| 2    | `lg:col-span-5`   | `Google Maps import`               | `Paste a Google Maps link during onboarding to fill in your store name, address, and opening hours.`                     | `bento-google-maps-import.png`                                                  |
| 3    | `lg:col-span-5`   | `Pricing, variants, and inventory` | `Set prices, compare-at discounts, variant modifiers, and stock alerts for every product.`                               | `bento-product-pricing-inventory.png` (recapture required)                      |
| 4    | `lg:col-span-7`   | `WhatsApp checkouts and analytics` | `Send structured WhatsApp order summaries for orders, bookings, inquiries, and reservations with live funnel analytics.` | `bento-whatsapp-analytics.png` (new capture replacing `bento-order-detail.png`) |

### Section 05: `Storefront Themes` (`17648`)

- **Container**: `bg-page border-y border-separator pt-20 pb-24 overflow-hidden`.
- **Header (`max-w-[840px] flex flex-col gap-2`)**: Preserves FigCraft `05 · Storefront Themes` copy exactly:
  - **Headline (`<h2>`)**: `"A storefront theme for every kind of catalog."` (`font-heading text-h2 lg:text-h1 font-bold text-primary text-balance`).
  - **Subhead**: `"Pick a ready-made layout for your brand and switch anytime without losing your catalog, prices, or domain."` (`text-body-l text-secondary text-pretty`).
- **Marquee showcase and cards**: Preserves the eight unbadged theme cards (`360px` card width on desktop, `w-[300px] sm:w-[360px]`, `rounded-lg border border-subtle bg-card p-3 pb-3.5`, `rounded-md` preview frame with `outline-1 outline-image-outline -outline-offset-1`, zero `Live` or `Soon` badges on marketing marquee cards):
  1. `Roast Craft` (`Dark editorial coffee & roastery`, `themes/theme-roast-craft.png`)
  2. `Botanical Brew` (`Fresh botanical & artisan catalog`, `themes/theme-botanical.png`)
  3. `Warm Editorial` (`Lookbook & studio storytelling`, `themes/theme-editorial.png`)
  4. `Bright Retail` (`High-contrast treats & drinks`, `themes/theme-bright.png`)
  5. `Gallery Grid` (`Image-first print & craft grid`, `themes/theme-gallery.png`)
  6. `Dark Kinetic` (`Bold dark catalog & gear`, `themes/theme-kinetic.png`)
  7. `Pantry List` (`Compact list for daily menus`, `themes/theme-pantry.png`)
  8. `Mono Minimal` (`Clean monochrome wholesale`, `themes/theme-minimal.png`)
- **Accessibility and motion (`ThemesMarquee` client component)**:
  - Runs a smooth horizontal CSS animation (`animate-marquee`) bounded by left and right `#F7F8FB` (`from-page to-transparent`) edge fades.
  - Duplicates the eight-card track strictly for visual looping with `aria-hidden="true"` and `inert` on the cloned track so assistive technology reads each theme once.
  - Pauses animation on `:hover`, `:focus-within`, and when toggled by a visible `Button` (`variant="outline"`, `size="sm"`, positioned right-aligned in the section header row with `aria-pressed={paused}` and dynamic label `"Pause themes marquee"` or `"Play themes marquee"`).
  - Under `prefers-reduced-motion: reduce` (`motion-reduce:animate-none`), hides the duplicated track and switches the viewport to `overflow-x-auto snap-x snap-mandatory` horizontal scroll so users with reduced-motion preferences browse all eight cards freely.

### Section 06: `Pricing` (`17649`)

- **Container**: `bg-page py-24`.
- **Header (`mx-auto max-w-[680px] text-center flex flex-col items-center gap-4`)**:
  - **Headline (`<h2>`)**: `"Simple pricing for every stage."` (`font-heading text-h2 lg:text-h1 font-bold text-primary text-balance`).
  - **Subhead**: `"Build and preview your draft catalog free, then choose a lifetime plan to publish."` (`max-w-[600px] text-body-l text-secondary text-pretty`).
- **Four-column grid (`mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4`)**: Driven directly by `PLAN_DEFINITIONS` (`src/features/billing/plans.ts`, `#58`) so displayed IDR amounts and catalog caps never drift from checkout math:

| Plan         | Card styling                                                                                                                            | Price display           | Description copy                                                                         | Included bullets                                                                                                                                                                              | Primary CTA and target                                                                                   |
| :----------- | :-------------------------------------------------------------------------------------------------------------------------------------- | :---------------------- | :--------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `Starter`    | `bg-card border border-subtle rounded-lg shadow-raised`                                                                                 | `Rp 299.000/lifetime`   | `Launch a live catalog and take WhatsApp orders on a .meracikweb.id link.`               | `1 storefront on .meracikweb.id`; `Up to 20 products and 5 categories`; `Live storefront editor and curated themes`; `WhatsApp order summary checkout`; `Zero transaction commission`         | `Choose Starter` (`Button` `outline` `lg`) -> `/register?plan=starter`                                   |
| `Growth`     | `bg-card border border-subtle rounded-lg shadow-raised`                                                                                 | `Rp 999.000/lifetime`   | `Stand out with your own .com domain, larger catalog, and custom branding.`              | `Free .com domain for 1 year`; `Up to 100 products and 20 categories`; `Custom CTA button labels`; `No MeracikWeb watermark`; `All Starter features included`                                 | `Choose Growth` (`Button` `outline` `lg`) -> `/register?plan=growth`                                     |
| `Scale`      | `bg-accent-solid text-on-accent border border-azure-500 rounded-lg shadow-floating` + `Most Popular` badge (`bg-card text-accent-text`) | `Rp 2.460.000/lifetime` | `Scale high-volume catalogs with a .com or .id domain and priority setup.`               | `Free .com or .id domain for 1 year`; `Up to 300 products and 50 categories`; `Custom CTA button labels`; `No MeracikWeb watermark`; `Priority onboarding and setup`                          | `Choose Scale` (`bg-card text-accent-text hover:bg-card-hover`, `Button` `lg`) -> `/register?plan=scale` |
| `Enterprise` | `bg-card border border-subtle rounded-lg shadow-raised`                                                                                 | `Let's Talk`            | `Tailored architecture and integrations for multi-branch stores with complex workflows.` | `Up to 1,000 products and 100 categories`; `Multi-branch onboarding and tailored workflows`; `Custom software and API integrations`; `Dedicated technical support`; `No MeracikWeb watermark` | `Contact sales` (`Button` `outline` `lg`) -> WhatsApp sales URL via `src/lib/config/support.ts`          |

- Note on `+Rp` modifiers: `Product Variant` `+Rp` modifiers and compare-at pricing remain available on all tiers (`variantPriceModifiers: true` in `PLAN_DEFINITIONS`) and are never listed as `Enterprise`-only perks.

### Section 07: `FAQ` (`17650`)

- **Container**: `bg-page py-24`.
- **Grid (`grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16`)**:
  - **Left column (`lg:col-span-5 lg:sticky lg:top-28 lg:self-start flex flex-col items-start gap-4`)**: Headline `"Frequently asked questions"`, subhead `"Find clear answers about setup, pricing, storefront themes, and WhatsApp orders."`, and CTA `"View pricing"` (`Button` `outline` `lg`, trailing `ArrowRight`, linking to `#pricing`).
  - **Right column (`lg:col-span-7`)**: `FaqAccordion` powered by `src/components/ui/accordion.tsx` wrapping `@base-ui/react/accordion` in single-expand mode (`multiple={false}`, `defaultValue={['faq-1']}`). Each card uses `rounded-lg border border-subtle bg-card px-6 py-5 shadow-raised`.

| Item ID | Question                                                                 | Approved version 1 answer                                                                                                                                                                                                                                                                                                                                                   |
| :------ | :----------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `faq-1` | `How fast can I launch a storefront from Google Maps?`                   | `Paste your Google Maps link during onboarding and MeracikWeb pulls your business name, address, operating hours, and suggested Business Type automatically. You can review your starter catalog in minutes and publish once you choose a plan.`                                                                                                                            |
| `faq-2` | `Do customers check out on WhatsApp or pay a commission fee?`            | `Visitors add items to their selection and send a structured Order Summary straight to your business WhatsApp number. MeracikWeb charges zero transaction commission on customer orders.`                                                                                                                                                                                   |
| `faq-3` | `What is the difference between Starter, Growth, Scale, and Enterprise?` | `You can build and preview your draft catalog free before publishing. Starter publishes on .meracikweb.id for up to 20 products, Growth adds a 1-year .com domain, custom CTA labels, watermark removal, and 100 products, Scale adds .com or .id domains and 300 products with priority onboarding, and Enterprise supports custom integrations for up to 1,000 products.` |
| `faq-4` | `Can I switch between storefront themes after publishing?`               | `Yes. Your products, prices, variant modifiers, and domain stay separate from your theme layout, so switching inside Storefront Editor keeps all catalog data intact. Version 1 launches with Roast Craft live and additional curated themes rolling out into the editor.`                                                                                                  |
| `faq-5` | `Do I own my .com or .id domain and merchant catalog data?`              | `Yes. Lifetime plans keep your .meracikweb.id storefront online with no recurring platform fee, domains included on Growth and Scale cover the first year with annual renewal options afterward, and you can export your catalog to CSV anytime.`                                                                                                                           |

### Section 08: `Final CTA` (`17651`)

- **Container**: `bg-page py-16` wrapping a rounded `bg-accent-solid rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center` banner (`1248px` max, `456px` min height on desktop).
- **Left pitch (`lg:col-span-6 p-8 sm:p-12 lg:pl-16 flex flex-col gap-7`)**:
  - **Headline (`<h2>`)**: `"Open your storefront today."` (`font-heading text-h2 lg:text-h1 font-bold text-on-accent text-balance`).
  - **Subhead**: `"Create your account first, then customize your storefront and import products from Google Maps in minutes."` (`max-w-[472px] text-lead text-accent-subtle text-pretty`).
  - **Actions (`flex flex-col sm:flex-row gap-3`)**:
    - Primary: `"Build and preview free"` (`Button` `xl`, `bg-card text-accent-text hover:bg-card-hover`, trailing `ArrowRight`, linking to `/register`).
    - Secondary: `"View pricing"` (`Button` `xl`, `bg-accent-solid-hover text-on-accent border border-azure-300 hover:bg-azure-800`, linking to `#pricing`).
- **Right visual (`lg:col-span-6 relative h-64 sm:h-80 lg:h-[456px]`)**: Renders `/images/marketing/mockups/cta-storefront-editor-3d.png` (`1920x1080`, `object-cover object-left-top`) bleeding cleanly to the right edge on desktop and stacking cleanly underneath on `< lg`.

### Section 09: `Footer` (`17652`)

- **Container**: `bg-card border-t border-separator pt-20 pb-0 overflow-hidden`.
- **Top row (`flex flex-col gap-12 lg:flex-row lg:justify-between lg:gap-16`)**:
  - **Brand column (`max-w-[320px] flex flex-col gap-4`)**: `Brand/Mark-Colored` + `<MeracikWordmark size="lg" />`, tagline `"Storefront builder, live editor, and WhatsApp checkout for Indonesian businesses."`, contact stack populated from `src/lib/config/support.ts` (`support@meracikweb.id`, `WhatsApp +62 896-3035-2370`, `© 2026 MeracikWeb`).
  - **Three navigation columns (`grid grid-cols-2 sm:grid-cols-3 gap-10 lg:gap-14 text-ui`)**:
    - `Page`: `Features` (`#features`), `Themes` (`#themes`), `Pricing` (`#pricing`), `FAQ` (`#faq`)
    - `Platform`: `Log in` (`/login`), `Create account` (`/register`), `Storefront editor` (`/help#editor` or `/en/help#editor`), `Google Maps import` (`/help#google-maps` or `/en/help#google-maps`), `Help & Docs` (`/help` or `/en/help`)
    - `Legal & Contact`: `WhatsApp support` (`https://wa.me/6289630352370`), `Email support` (`mailto:support@meracikweb.id`), `Terms of service` (`/terms` or `/en/terms`), `Privacy policy` (`/privacy` or `/en/privacy`), plus `ID | EN` locale switcher
- **Bottom decorative `Footer Brand Stage`**: Container `mt-10 h-20 sm:h-28 lg:h-[146px] overflow-hidden flex justify-center pt-4` marked `aria-hidden="true"`, rendering `Brand/Mark-Colored` alongside `MeracikWeb` wordmark scaled smoothly via `text-[clamp(3.25rem,11vw,10.125rem)] font-heading font-bold tracking-[-0.045em] leading-[1.05]` so the bottom edge peeks consistently across viewports without horizontal scrollbars.

---

## Legal routes (`/terms`, `/privacy`), `/help` integration, and proxy requirements

### Bilingual static legal pages (`src/app/(marketing)/[locale]/terms/page.tsx` and `privacy/page.tsx`)

1. **Routes and layout**: Both routes sit inside `src/app/(marketing)/[locale]/`, render in Indonesian default at `/terms` and `/privacy` and in English at `/en/terms` and `/en/privacy`, share a clean `LegalPageShell` (`src/features/marketing/components/legal-page-shell.tsx`) displaying `01 · Navbar` (with locale-aware anchor links `/#features`, `/#themes`, `/#pricing`, `/#faq` via `src/i18n/navigation.ts`) and `09 · Footer`, and wrap prose inside `max-w-prose mx-auto py-16 px-4` with `text-pretty` and accessible headings (`h1`, `h2`).
2. **Minimum required bilingual content (`id` and `en`)**:
   - `/terms` and `/en/terms` (`Terms of Service`): Covers MeracikWeb platform scope (storefront hosting and editor tools), merchant responsibility for product legality, pricing accuracy, and direct WhatsApp customer fulfillment, zero platform transaction commission, lifetime `.meracikweb.id` hosting terms vs 1-year `.com` / `.id` custom domain registration and annual renewal rules (`ADR-0011`), Midtrans non-refundable billing verification terms, suspension rules for abuse, and governing Indonesian jurisdiction.
   - `/privacy` and `/en/privacy` (`Privacy Policy`): Covers merchant account data (`email`, Google OAuth identity, `organization` profile), Google Maps URL lookup fields and ToS compliance (`#56`), uploaded catalog images stored on S3/R2 object storage, daily-rotating non-reversible `Visitor Hash` analytics with zero advertising cookies (`ADR-0004`), and merchant data export or deletion contact via `support@meracikweb.id`.
3. **Onboarding link update**: Update the consent checkbox copy in `src/features/auth/components/onboarding-wizard.tsx` (`#56`) to link localized Terms and Privacy Policy labels to `/terms` and `/privacy` (or `/en/terms` and `/en/privacy` when active `Platform UI` locale is `'en'`).
4. **Pricing intent handoff**: `src/app/(auth)/register/page.tsx` MAY accept optional `?plan=starter|growth|scale` without failing on invalid values, preserving a non-blocking hint (such as pre-highlighting the selected plan later in `/dashboard/settings?tab=billing`).

### Standalone `/help` anchors

`src/features/marketing/components/help-center.tsx` (`#60`) renders bilingual documentation at `/help` (Indonesian default) and `/en/help` (English) and MUST place deterministic `id="editor"` and `id="google-maps"` attributes on its `Storefront Editor & Roast Craft blocks` and `Google Maps import & business details` quick-start cards so Footer links scroll directly to the matching guides.

### Proxy routing requirements

Serving `/`, `/terms`, `/privacy`, `/help`, their `/en/*` equivalents, and `public/images/marketing/` depends on listing `'id'`, `'en'`, `'help'`, `'terms'`, and `'privacy'` in `RESERVED_SLUGS` inside `src/lib/config/routing.ts`, delegating root-domain marketing routes to `next-intl` `createMiddleware(routing)` (`localePrefix: 'as-needed'`, `localeDetection: false`), keeping flat platform prefixes (`/login`, `/register`, `/onboarding`, `/dashboard`, `/site`, `/preview`) in `ROOT_PLATFORM_PREFIXES`, and excluding `images/` and static file extensions in `src/proxy.ts` `config.matcher` and its internal static-file guard. The full clean-slate `src/proxy.ts` architecture and `auth.middleware()` retirement are specified in `docs/specs/proxy-and-auth-boundary.md`, `ADR-0013`, `ADR-0014`, and [Clean-slate src/proxy.ts architecture, host routing, and auth boundary specification](https://github.com/mridwanir/growfin-digital/issues/63).
---

## Asset pipeline and `i18n` catalog boundary

### Asset mapping (`docs/design/assets/` to `public/images/marketing/`)

Keep `docs/design/assets/` as the FigCraft export archive and copy only runtime assets into `public/images/marketing/` served through `next/image` with explicit `width`, `height`, and `sizes`. Per `ADR-0014`, `public/images/marketing/mockups/*` PNG assets remain in English for version 1 across both `/` and `/en`.

| Source in `docs/design/assets/`               | Runtime path in `public/images/marketing/`    | Dimensions  | Status                                                            |
| :-------------------------------------------- | :-------------------------------------------- | :---------- | :---------------------------------------------------------------- |
| `brand/mark-colored-trimmed.png`              | `brand/mark-colored-trimmed.png`              | `976x599`   | Ready                                                             |
| `mockups/hero-dashboard-preview.png`          | `mockups/hero-dashboard-preview.png`          | `1920x1080` | Recapture required (reconciled Overview dashboard)                |
| `mockups/bento-storefront-editor.png`         | `mockups/bento-storefront-editor.png`         | `3840x2032` | Ready (optional `Publish` label touch-up)                         |
| `mockups/bento-google-maps-import.png`        | `mockups/bento-google-maps-import.png`        | `960x1036`  | Ready                                                             |
| `mockups/bento-product-pricing-inventory.png` | `mockups/bento-product-pricing-inventory.png` | `1032x1508` | Recapture required (3-state `Status` selector)                    |
| _(replaces `bento-order-detail.png`)_         | `mockups/bento-whatsapp-analytics.png`        | `3200x1954` | New capture required (WhatsApp `Order Summary` + Overview funnel) |
| `mockups/cta-storefront-editor-3d.png`        | `mockups/cta-storefront-editor-3d.png`        | `1920x1080` | Ready                                                             |
| `themes/theme-*.png` (all 8 files)            | `themes/theme-*.png`                          | `684x854`   | Ready                                                             |
| `merchants/*.png` (6 files)                   | _(do not copy to `public/`)_                  | `500px`     | Retired from runtime marketing UI                                 |

### Bilingual `Platform UI` i18n catalog (`src/lib/i18n/messages/{id,en}/marketing.json`)

Store every Marketing section string, FAQ item, Pricing feature bullet template, legal document section, and Help link label inside `src/lib/i18n/messages/id/marketing.json` (Indonesian default) and `src/lib/i18n/messages/en/marketing.json` (English baseline, matching `next-intl` ICU `{param}` placeholder syntax per `ADR-0014`). Build pricing card headings, descriptions, and formatted IDR figures (`Rp 299.000` dot-separated across both locales) by combining `PLAN_DEFINITIONS` (`priceDisplay`, `capabilities.maxProducts`, `capabilities.maxCategories`) with localized `marketing.json` feature descriptors so no numbers or tier prices are duplicated in JSX. Enforce key parity between `id` and `en` message files.
---

## FigCraft and implementation scope boundaries

### FigCraft reconciliation (`docs/design/meracikweb-platform.figcraft`)

Apply these exact adjustments during the final FigCraft reconciliation pass (`docs/design/*.figcraft` canvases stay in English for version 1 per `ADR-0014`) while leaving `05 · Storefront Themes` (`17648`) unchanged:

1. **`02 · Hero` (`17645`)**: Update Primary CTA (`18157`) to `"Build and preview free"`, Trust Line (`18536`) to `"Build and preview free with up to 7 products. Publish from Rp 299.000."`, and swap `Hero Mockup` (`18537`) with the recaptured Overview dashboard screenshot.
2. **`03 · Merchant Strip` (`17646`)**: Replace `"Trusted by 1,200+ Indonesian businesses"` (`18230`) with `"Built for local businesses across Indonesia"` and replace the six third-party logos (`18538`–`18543`) with five `Business Type` pills (`Food & Beverage`, `Beauty & Wellness`, `Services`, `Hospitality`, `Retail`).
3. **`04 · Bento Features` (`17647`)**: Update Headline (`17659`) to `"Run your storefront and catalog in one place."` and Subhead (`17660`) to `"Manage your products, storefront design, and WhatsApp checkouts without plugins or spreadsheets."`. Rename Card 4 (`17752`) to `"WhatsApp checkouts and analytics"` (`17754`) with `"Send structured WhatsApp order summaries for orders, bookings, inquiries, and reservations with live funnel analytics."` (`17760`), recapture Card 3 (`bento-product-pricing-inventory.png`) showing the 3-state `Status` selector, and replace Card 4 preview (`18574`) with `bento-whatsapp-analytics.png`.
4. **`06 · Pricing` (`17649`)**: Rebuild `Pricing Grid` (`18022`) into the 4-column `Starter`, `Growth`, `Scale` (featured Electric Azure), and `Enterprise` layout per `docs/specs/billing-and-tier-architecture.md`, setting Subhead (`18009`) to `"Build and preview your draft catalog free, then choose a lifetime plan to publish."`, `Starter` theme bullet to `"Live storefront editor and curated themes"`, and `Enterprise` workflow bullet to `"Multi-branch onboarding and tailored workflows"`.
5. **`07 · FAQ` (`17650`)**: Update Question 3 (`17879`) to `"What is the difference between Starter, Growth, Scale, and Enterprise?"`, Question 4 (`17885`) to `"Can I switch between storefront themes after publishing?"`, and ensure all five approved version 1 answers are documented in component notes or expanded reference frames.
6. **`08 · Final CTA` (`17651`)**: Update Primary Button label (`18546`) from `"Create free account"` to `"Build and preview free"`.
7. **`09 · Footer` (`17652`)**: Update `Footer Tagline` (`17966`) to `"Storefront builder, live editor, and WhatsApp checkout for Indonesian businesses."` and add `Help & Docs` link to `Col · Platform` (`18631`).
8. **`Theme Switcher Dialog` (`3457` on `Storefront Editor`)**: Remove the `"Business category"` dropdown (`10103`), keep `"Search themes..."` (`3475`), and add `Soon` badges to the seven upcoming theme cards (`3490`, `3496`, `3502`, `3508`, `3514`, `3520`, `3526`).

### Implementation scope boundaries

- **New modules**:
  - `src/components/ui/accordion.tsx` (Base UI `@base-ui/react/accordion` wrapper styled with MeracikWeb tokens)
  - `src/features/marketing/index.ts`
  - `src/features/marketing/components/{landing-page.tsx,navbar.tsx,hero-section.tsx,merchant-strip.tsx,bento-features.tsx,themes-marquee.tsx,pricing-section.tsx,faq-section.tsx,final-cta.tsx,footer.tsx,legal-page-shell.tsx,terms-content.tsx,privacy-content.tsx}`
  - `src/components/ui/locale-switcher.tsx` (shared `ID | EN` switcher writing `NEXT_LOCALE` and navigating via `src/i18n/navigation.ts`)
  - `src/app/(marketing)/[locale]/layout.tsx`
  - `src/app/(marketing)/[locale]/terms/page.tsx`
  - `src/app/(marketing)/[locale]/privacy/page.tsx`
  - `src/lib/i18n/messages/id/marketing.json`
  - `src/lib/i18n/messages/en/marketing.json`
  - `public/images/marketing/{brand,mockups,themes}/*`
- **Modified modules**:
  - `src/app/(marketing)/[locale]/page.tsx` (replaces `src/app/(marketing)/page.tsx`)
  - `src/lib/fonts.ts` and `src/app/global-not-found.tsx` (replaces single `src/app/layout.tsx` per `design-system-contract.md` and `ADR-0014`)
  - `src/styles/globals.css` (add `@keyframes marquee` reduced-motion-safe animation utility alongside design-system tokens)
  - `src/features/marketing/components/help-center.tsx` (add `#editor` and `#google-maps` section IDs and bilingual `next-intl` copy)
  - `src/features/auth/components/onboarding-wizard.tsx` (link localized legal routes `/terms` and `/privacy` or `/en/...` in registration consent)
- **Tests to update or add**:
  - `src/features/marketing/components/marketing.spec.tsx` (renders all 9 sections in `'id'` and `'en'`, verifies `PLAN_DEFINITIONS` prices and caps render dynamically, verifies `@base-ui/react/accordion` single-expand keyboard interaction, verifies `ThemesMarquee` pause toggle `aria-pressed` and `aria-hidden` duplicated loop track, verifies `ID | EN` switcher behavior, verifies zero third-party merchant marks or `"8 themes"` claims, and verifies mobile drawer trigger `aria-label`)
  - `tests/integration/marketing/public-routes.spec.ts` (verifies `/`, `/help`, `/terms`, `/privacy` and `/en`, `/en/help`, `/en/terms`, `/en/privacy` render cleanly without auth session cookies and comply with static `cacheComponents` rules)
