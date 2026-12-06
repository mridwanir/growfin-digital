# Bilingual i18n, locale routing, and localization specification

> Status: Accepted specification (Wayfinder ticket #66; companions `ADR-0007`, `ADR-0008`, `ADR-0010`, `ADR-0011`, `ADR-0013`, `ADR-0014`, `GLOSSARY.md`, `docs/specs/proxy-and-auth-boundary.md`, `docs/specs/design-system-contract.md`, `docs/specs/marketing-and-public-pages.md`, `docs/specs/onboarding-and-ai-seeding.md`, `docs/specs/storefront-engine-and-editor.md`, `docs/specs/dashboard-and-analytics.md`, `docs/specs/catalog-and-products.md`, and `docs/specs/billing-and-tier-architecture.md`)

This specification defines bilingual Indonesian (`id`, default) and English (`en`) localization for MeracikWeb version 1 using `next-intl` (`^4.16.0`) and `use-intl/core`. It specifies `next.config.ts` and `src/app/global-not-found.tsx`, `src/i18n/` configuration, `src/lib/i18n/` catalogs and formatters, the four route-group root layouts, `src/proxy.ts` marketing routing, the `ID | EN` switcher and `NEXT_LOCALE` cookie, `organization.defaultLocale`, pure domain helpers, AI seeding and Google Places localization, transactional emails, and the test matrix.

## 1. Overview, locales, and text-ownership boundaries

Version 1 launches bilingual Indonesian and English interfaces across MeracikWeb using `next-intl` (`^4.16.0`) for Next.js `16.4.5` App Router and `use-intl/core` for non-React domain modules and Node unit tests.

### Supported locales

| Constant            | Value                   | Meaning                                                                           |
| :------------------ | :---------------------- | :-------------------------------------------------------------------------------- |
| `SUPPORTED_LOCALES` | `['id', 'en'] as const` | Bilingual locales shipped in version 1                                            |
| `DEFAULT_LOCALE`    | `'id' as const`         | Primary default locale for `Platform UI` and newly created `Tenant` storefronts   |
| `AppLocale`         | `'id' \| 'en'`          | Canonical union type exported from `src/lib/i18n/locales.ts`                      |
| `NEXT_LOCALE`       | `'id' \| 'en'`          | Cookie storing explicit `Merchant` or visitor preference for `Platform UI` routes |

### Three text-ownership boundaries (`GLOSSARY.md`)

| Boundary            | Routes, modules, and database tables                                                                                                                       | Locale authority                                                                                                                          | Version 1 delivery                                                                                                            |
| :------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| `Platform UI`       | `(marketing)/[locale]`, `(auth)`, `(dashboard)`, `Storefront Editor`, `/help`, `/terms`, `/privacy`, Better Auth emails, Midtrans `sendInvoiceEmail()`     | URL locale on `(marketing)`, `NEXT_LOCALE` cookie (`'id'` fallback) on `(auth)` and `(dashboard)`, explicit locale for emails and actions | Bilingual `id` and `en` JSON namespaces under `src/lib/i18n/messages/{id,en}/`                                                |
| `Storefront Chrome` | `(storefront)/site/[slug]`, `(storefront)/preview/[tenantSlug]`, static storefront blocks, `catalog/`, `cart/`, `whatsapp.ts`, `seo.ts`, expired/watermark | `organization.defaultLocale` (`'id' \| 'en'`)                                                                                             | Bilingual `id` and `en` in `storefront.json`; static RSC blocks translate on server; `StorefrontIntent` islands receive props |
| `Merchant Content`  | `organization`, `categories`, `products`, `product_variants`, `variant_options`, merchant-edited `storefront_configs` text                                 | Single-language as entered by `Merchant` or AI-seeded                                                                                     | Stored in PostgreSQL; zero per-product DB translation tables in version 1                                                     |

### Empty `storefront_configs` heading fallback and v1 visual exclusions

1. **No frozen default headings in `storefront_configs`**: Omit hardcoded display titles from default `storefront_configs` rows seeded during onboarding so empty heading fields fall back to `Storefront Chrome` messages at render time when `organization.defaultLocale` changes.
2. **English mockups and FigCraft canvases in version 1**: `docs/design/*.figcraft` (`#64`) and `public/images/marketing/mockups/*` remain in English for version 1.

---

## 2. `next.config.ts`, `global-not-found.tsx`, and shared font loader

Deleting the single `src/app/layout.tsx` requires configuring `next-intl`, enabling Next.js `global-not-found`, and sharing Google Font declarations across every root layout.

### `next.config.ts`

1. Wrap `nextConfig` with `createNextIntlPlugin('./src/i18n/request.ts')` imported from `'next-intl/plugin'`. The plugin configures Turbopack alias resolution automatically alongside `turbopack`, `cacheComponents: true`, `partialPrefetching: true`, and `reactCompiler: true`.
2. Add `experimental: { globalNotFound: true }` to `nextConfig` so Next.js routes unmatched paths outside all four route-group root layouts to `src/app/global-not-found.tsx`.

### Shared font loader helper and `src/app/global-not-found.tsx`

1. **Delete `src/app/layout.tsx`**: Remove the single root layout so each route group controls its own `<html lang>` and `<NextIntlClientProvider>` boundary.
2. **Shared font loader (`src/lib/fonts.ts`)**: Export `dmSans` (`DM_Sans({ axes: ['opsz'], subsets: ['latin'], variable: '--font-sans' })`), `bricolageGrotesque` (`Bricolage_Grotesque({ axes: ['opsz'], subsets: ['latin'], variable: '--font-heading' })`), and a `rootFontClassName` string (`cn('font-sans antialiased', dmSans.variable, bricolageGrotesque.variable)`) aligned with `docs/specs/design-system-contract.md`.
3. **`src/app/global-not-found.tsx`**: Render `<html className={rootFontClassName} lang={DEFAULT_LOCALE}>`, import `@/styles/globals.css`, and render a bilingual or default-locale `404` page with a link back to `/`.

---

## 3. `src/i18n/` and `src/lib/i18n/` module architecture

Separate Next.js App Router plugin integration (`src/i18n/`) from message catalogs, locale types, formatters, and Zod error maps (`src/lib/i18n/`).

### `src/i18n/` App Router modules

1. **`src/i18n/routing.ts`**:
   ```ts
   import { defineRouting } from 'next-intl/routing'

   import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@/lib/i18n/locales'

   export const routing = defineRouting({
     locales: SUPPORTED_LOCALES,
     defaultLocale: DEFAULT_LOCALE,
     localePrefix: 'as-needed',
     localeDetection: false,
   })
   ```
   - `localePrefix: 'as-needed'` serves Indonesian (`id`) without a prefix at `/`, `/help`, `/terms`, and `/privacy`, and serves English (`en`) under `/en`, `/en/help`, `/en/terms`, and `/en/privacy`.
   - `localeDetection: false` prevents `Accept-Language` header redirects on initial page visits so Indonesian stays the canonical default at `/`.
2. **`src/i18n/request.ts`**:
   - Configure `getRequestConfig(async ({ requestLocale }) => ...)`.
   - Read explicit `requestLocale` when supplied (for example via `setRequestLocale`, Server Layout overrides for `(auth)`, `(dashboard)`, and `(storefront)`, or explicit `locale` options).
   - Inside `(marketing)/[locale]`, resolve `locale` from `next/root-params` (`await rootParams.locale()`) when `requestLocale` is absent. Because `next/root-params` returns `string | undefined` in multi-root-layout apps and throws inside Server Actions or Route Handlers, wrap the `next/root-params` read safely, validate against `hasLocale(routing.locales, candidate)`, and fall back to `routing.defaultLocale` (`'id'`).
   - Return `{ locale, messages: await getMessagesForLocale(locale) }`.
3. **`src/i18n/navigation.ts`**:
   - Export `{ Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)` for `(marketing)` components only. Never use `(marketing)` `Link` or `redirect` inside `(auth)`, `(dashboard)`, or `(storefront)` routes.

### `src/lib/i18n/` shared catalog and formatting modules

1. **`src/lib/i18n/locales.ts`**:
   - Export `SUPPORTED_LOCALES = ['id', 'en'] as const`, `DEFAULT_LOCALE = 'id' as const`, `type AppLocale = (typeof SUPPORTED_LOCALES)[number]`, and `NEXT_LOCALE_COOKIE = 'NEXT_LOCALE'`.
   - Export `isSupportedLocale(value: unknown): value is AppLocale`, `resolveSupportedLocale(value: unknown): AppLocale`, `toOpenGraphLocale(locale: AppLocale): 'id_ID' | 'en_US'`, and `toIntlLocale(locale: AppLocale): 'id-ID' | 'en-US'`.
2. **`src/lib/i18n/messages/{id,en}/*.json`**:
   Split catalogs into eight per-domain namespaces per locale using ICU `{param}` placeholders:
   - `common.json`: shared buttons (`Save`, `Cancel`, `Delete`, `Back`), status labels, validation generic errors, and `ID | EN` switcher labels
   - `marketing.json`: landing page sections 01 through 09, `/help` content, `/terms`, `/privacy`, and marketing SEO metadata
   - `auth.json`: `/login`, `/register`, `/onboarding` business setup, auth, `Draft Preview`, `Choose Plan & Pay`, and `Published Storefront` steps, Google Maps import status messages, and auth email copy (`sendResetPassword`, `sendVerificationEmail`, `sendOtpEmail`, `sendMagicLinkEmail`)
   - `dashboard.json`: `DashboardShell`, `Platform/DashboardSidebar`, coming-soon workspaces, Overview KPIs and chart headers, and `Dashboard Settings` including `Storefront language`
   - `catalog.json`: `Products`, `Product Category`, `Product Variant`, `Price Modifier`, stock alerts, bulk actions, and CSV export labels
   - `editor.json`: `Storefront Editor` toolbar, region/block panels, theme switcher labels, and publish/discard prompts
   - `billing.json`: `Subscription Tier` names and descriptions, Midtrans checkout status, and `sendInvoiceEmail()` template strings
   - `storefront.json`: `Storefront Chrome` fallback section headings, operating hours weekday names and timezone label, catalog controls, cart/intent drawer, WhatsApp `Order Summary`, expired/watermark screens, and SEO fallback copy
3. **`src/lib/i18n/messages.ts`**:
   - Combine the eight namespace JSON files per locale into `{ common, marketing, auth, dashboard, catalog, editor, billing, storefront }` objects (`idMessages` and `enMessages`).
   - Export `type AppMessages = typeof idMessages` and `getMessagesForLocale(locale: AppLocale): AppMessages`.
   - Augment `next-intl` TypeScript types via `declare module 'next-intl' { interface AppConfig { Locale: AppLocale; Messages: AppMessages } }` (or `createMessagesDeclaration` matching `idMessages`) so `useTranslations`, `getTranslations`, and `createTranslator` reject unknown namespaces, keys, and placeholder names at compile time.
4. **`src/lib/i18n/format.ts`**:
   - Export `formatCurrency(amount: number): string` producing dot-separated integer `IDR` formatting (`Rp 299.000`, `-Rp 25.000`, `Rp 0` for non-finite inputs) identically across `'id'` and `'en'` locales. Re-export or wrap this helper from `src/features/storefront/utils/currency.ts` so existing `formatCurrency(25000) === 'Rp 25.000'` contracts hold everywhere.
   - Export `createLocaleFormatter(locale: AppLocale)` wrapping `createFormatter({ locale: toIntlLocale(locale), timeZone: 'Asia/Jakarta' })` from `use-intl/core` for locale-aware counts, percentages, and Jakarta (`WIB`) dates.
5. **`src/lib/i18n/zod-error-map.ts`**:
   - Export `createZodErrorMap(t)` returning a Zod v4 contextual `z.ZodErrorMap` (passed via `schema.safeParse(input, { error: createZodErrorMap(t) })`).
   - Keep module-level Zod schemas locale-agnostic by tagging custom rules with stable error codes or translation keys, so both Server Actions and client forms render localized field errors through `ActionResult<T>` without embedding prose in schema definitions.

---

## 4. Multiple root layouts and RSC boundary contract

Split the root `<html>` shell across the four route groups from `ADR-0008` so each application area obeys its caching, routing, and `<html lang>` contract.

| Route group layout                                     | Covered URLs                                                     | `<html lang>` source                                      | `cacheComponents` & `instant` behavior                                        | `<NextIntlClientProvider>` strategy                                                                        |
| :----------------------------------------------------- | :--------------------------------------------------------------- | :-------------------------------------------------------- | :---------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| `src/app/(marketing)/[locale]/layout.tsx`              | `/`, `/help`, `/terms`, `/privacy`, `/en`, `/en/*`               | `next/root-params` (`locale()`), validated to `AppLocale` | Exports `generateStaticParams` (`id`, `en`); zero `cookies()` / `headers()`   | `messages={null}`; pass selective slices or props to `Navbar`, `ThemesMarquee`, `FaqAccordion`             |
| `src/app/(auth)/layout.tsx`                            | `/login`, `/register`, `/onboarding`, `/onboarding/*`            | `NEXT_LOCALE` cookie (`'id'` fallback)                    | `export const instant = false`                                                | `locale={platformLocale}` with scoped `auth`, `billing`, and `common` messages                             |
| `src/app/(dashboard)/layout.tsx`                       | `/dashboard`, `/dashboard/*`, `/dashboard/editor`                | `NEXT_LOCALE` cookie (`'id'` fallback)                    | `export const instant = false`; retains `DashboardGuard`                      | `locale={platformLocale}` with `messages={null}`; pass scoped slices to workspaces and `Storefront Editor` |
| `src/app/(storefront)/site/[slug]/layout.tsx`          | `/site/[slug]` (rewritten subdomains, custom domains, `/<slug>`) | `organization.defaultLocale` (`'id' \| 'en'`)             | Zero `cookies()` / `headers()`; `use cache` safe                              | No full provider or `messages={null}`; pass `Storefront Chrome` slices/props to `StorefrontIntent` islands |
| `src/app/(storefront)/preview/[tenantSlug]/layout.tsx` | `/preview/[tenantSlug]`                                          | `organization.defaultLocale` (`'id' \| 'en'`)             | `export const instant = false`; zero `NEXT_LOCALE` reads; owner-authenticated | Pass `Storefront Chrome` slices/props to `StorefrontPreviewClient` and `StorefrontIntent` islands          |

### Layout implementation invariants

1. **`(marketing)/[locale]/layout.tsx`**:
   - Export `generateStaticParams()` returning `[{ locale: 'id' }, { locale: 'en' }]` (`cacheComponents: true` build requirement).
   - Call `setRequestLocale(resolvedLocale)` at the top of the layout and each marketing page so Server Components under `(marketing)/[locale]` use `getTranslations` without touching dynamic headers or cookies.
   - Keep `/help`'s optional session check (`getSession()`) inside a `<Suspense>` boundary or dedicated header slot so the `/help` shell still prerenders cleanly under `cacheComponents: true`.
2. **`(auth)/layout.tsx` and `(dashboard)/layout.tsx`**:
   - Read `(await cookies()).get(NEXT_LOCALE_COOKIE)?.value`, normalize via `resolveSupportedLocale(...)`, and call `setRequestLocale(platformLocale)` before rendering children.
   - Keep `DashboardGuard` inside `src/app/(dashboard)/layout.tsx` and keep `/dashboard/editor` outside `(dashboard)/(workspace)/layout.tsx` per `docs/specs/dashboard-and-analytics.md`.
3. **`(storefront)/site/[slug]/layout.tsx` and `(storefront)/preview/[tenantSlug]/layout.tsx`**:
   - Never read `cookies()` or `headers()` in `(storefront)` layouts or loaders so `getStorefrontDataBySlug` stays 100% compatible with `use cache` keyed by `(slugOrDomain, locale)`.
   - Static storefront Server Components (`Hero`, `FeaturedCategories`, `Story`, `Gallery`, `OperatingHours`, `Reviews`, `Footer`, `Watermark`, `ExpiredSiteScreen`) translate exclusively on the server using `getTranslations({ locale: tenantLocale, namespace: 'storefront' })` or `createTranslator` with zero client translation JS shipped.
   - Interactive `StorefrontIntent` client islands (`ProductCatalog`, `StorefrontCartDrawer`, `ProductCustomizationDialog`, `StorefrontPreviewClient`) receive only the resolved `Storefront Chrome` label props or scoped slice they render.
   - Every root layout attaches `rootFontClassName` to `<html>` and imports `@/styles/globals.css`.

---

## 5. `src/proxy.ts` and `RESERVED_SLUGS` coordination (`ADR-0013`)

`src/proxy.ts` coordinates `ADR-0013` host canonicalization and tenant rewriting with `next-intl` marketing locale routing without polluting tenant slugs, `/dashboard`, `/api`, or `(auth)`.

### `src/lib/config/routing.ts` updates

1. Add `'id'` and `'en'` to `RESERVED_SLUGS` so no `Tenant` can register `/id` or `/en` or claim `id.meracikweb.id` or `en.meracikweb.id`:
   ```ts
   export const RESERVED_SLUGS = [
     'dashboard',
     'login',
     'register',
     'onboarding',
     'help',
     'terms',
     'privacy',
     'api',
     'site',
     'preview',
     'auth',
     'admin',
     'www',
     'images',
     'static',
     'id',
     'en',
   ] as const
   ```
2. Keep `ROOT_PLATFORM_PREFIXES = ['/login', '/register', '/onboarding', '/dashboard', '/site', '/preview'] as const` for flat non-marketing platform routes.
3. Export `MARKETING_PATHS = ['/', '/help', '/terms', '/privacy'] as const` alongside an `isMarketingPathname(pathname)` helper matching:
   - Exact `'/'`, `'/help'`, `'/terms'`, `'/privacy'`
   - Exact `'/en'`, `'/en/help'`, `'/en/terms'`, `'/en/privacy'`
   - `pathname === '/id' || pathname.startsWith('/id/')`

### `src/proxy.ts` execution order on root domains

Create `const handleMarketingI18n = createMiddleware(routing)` from `'next-intl/middleware'` once at module scope. After Section 3 early exclusions (`api`, `_next`, `images`, static extensions, dotted segments) and Section 4 host parsing (`www.meracikweb.id` -> `308`, subdomains -> `/site/<slug>`, custom domains -> `/site/<domain>`), root-domain requests (`meracikweb.id`, `localhost`, `127.0.0.1`, `[::1]`) execute in this order:

1. **Optimistic `/dashboard` edge gate**: Match `/dashboard` or `/dashboard/*`. Redirect to `/login` when `getSessionCookie(request)` is absent; otherwise return `NextResponse.next()`. Never call `handleMarketingI18n`.
2. **`/preview` security headers**: Match `/preview` or `/preview/*`. Return `NextResponse.next()` with `Content-Security-Policy: frame-ancestors 'self'` and `X-Robots-Tag: noindex, nofollow`. Never call `handleMarketingI18n`.
3. **Root-domain marketing routes**: Match `isMarketingPathname(pathname)`. Return `handleMarketingI18n(request)`.
   - `/` rewrites internally to `/id` (`x-middleware-rewrite`).
   - `/help`, `/terms`, `/privacy` rewrite internally to `/id/help`, `/id/terms`, `/id/privacy`.
   - `/en`, `/en/help`, `/en/terms`, `/en/privacy` pass through to `(marketing)/[locale]/...` with `locale = 'en'`.
   - `/id` and `/id/help` redirect permanently to `/` and `/help` per `localePrefix: 'as-needed'`.
   - `Link` HTTP headers advertise bidirectional `hreflang` alternates without `Accept-Language` auto-redirects (`localeDetection: false`).
4. **Flat non-marketing platform routes**: Match `/login`, `/register`, `/onboarding`, `/site`, `/preview` via `ROOT_PLATFORM_PREFIXES`. Return `NextResponse.next()` without `handleMarketingI18n`.
5. **Single-segment `Tenant` slug fallback**: Match `/^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/` outside `RESERVED_SLUGS` (which now rejects `'id'` and `'en'`). Rewrite internally to `/site/${slug}${search}` without `handleMarketingI18n`.
6. **Remaining unknown paths**: Return `NextResponse.next()`, letting `src/app/global-not-found.tsx` or route-group `not-found.tsx` handle `404`.

### Strict isolation guarantee

Never invoke `handleMarketingI18n` on:

- Tenant subdomains (`kopisenja.meracikweb.id`, `kopisenja.localhost`)
- Custom domains (`kopisenja.com`, `www.kopisenja.com`)
- `/site/*`, `/preview/*`, `/api/*`
- `/dashboard/*`, `/login`, `/register`, `/onboarding`
- Single-segment tenant paths such as `/kopisenja`

---

## 6. Language switcher (`ID | EN`) and `NEXT_LOCALE` cookie contract

Merchants and platform visitors switch `Platform UI` language through a shared `ID | EN` control (`LocaleSwitcher`) without altering `Storefront` visitor routing.

### Placement

1. **`Marketing` (`01 · Navbar` and `09 · Footer`)**: Compact `ID | EN` segmented control in the desktop navbar action bar, inside the mobile `Sheet` drawer, and in `09 · Footer` (`src/features/marketing/`).
2. **`(auth)` shell (`/login`, `/register`, `/onboarding`)**: Compact `ID | EN` switcher inside the left form column's top bar alongside `Back` and the step badge (and in the compact mobile header when the blue panel is hidden), plus in the `Draft Preview` / `Choose Plan & Pay` top bar.
3. **`Platform/DashboardSidebar` (`src/features/dashboard/components/sidebar/`)**: Compact `ID | EN` switcher placed in the sidebar utility footer beside `Settings` and `Help & Docs` (plus accessible from `/dashboard/editor` toolbar or settings).

### Cookie and navigation behavior

1. **Cookie format**: Write `document.cookie = 'NEXT_LOCALE=' + nextLocale + '; Path=/; Max-Age=31536000; SameSite=Lax'`. Omit `Domain` overrides so cookies stay host-safe across `localhost` and root domains.
2. **On `(marketing)` routes**: Write `NEXT_LOCALE` and navigate via `useRouter().replace(pathname, { locale: nextLocale })` from `@/i18n/navigation` so `/` switches to `/en`, `/help` switches to `/en/help`, `/terms` switches to `/en/terms`, and `/privacy` switches to `/en/privacy` (and back).
3. **On `(auth)` and `(dashboard)` routes**: Write `NEXT_LOCALE` and call `useRouter().refresh()` from `next/navigation` so Server Layouts and Server Components re-read the cookie and re-render in the selected locale while preserving the flat URL and query string.

---

## 7. Database schema, onboarding initialization, and `Dashboard Settings`

Each `Tenant` stores its own deterministic `Storefront` display locale independently of the merchant's current `NEXT_LOCALE` browser cookie.

### Drizzle and Better Auth schema

1. **`src/db/schema/auth.ts`**: Add `defaultLocale: text('default_locale').$type<'id' | 'en'>().default('id').notNull()` on `organization` and generate a Drizzle migration adding `default_locale text NOT NULL DEFAULT 'id'`.
2. **`src/lib/auth/server.ts`**: Add `defaultLocale: { type: 'string', defaultValue: 'id', required: false }` to `organization.additionalFields` inside `betterAuth(...)`.

### Onboarding initialization (`createStoreOnboardingAction`)

1. `createStoreOnboardingAction` in `src/features/auth/actions.ts` resolves the merchant's active onboarding `Platform UI` locale (`'id' | 'en'`) from an explicit `locale` field in input or `(await cookies()).get(NEXT_LOCALE_COOKIE)?.value`, validated through `resolveSupportedLocale(...)` (`'id'` fallback).
2. Persist `defaultLocale: activeLocale` when inserting the new `organization` row.
3. Omit hardcoded `Storefront Chrome` headings from initial `storefront_configs` blocks so empty headings fall back to `storefront` messages for `organization.defaultLocale`.

### `Dashboard Settings` (`?tab=general`)

1. **`src/features/dashboard/components/settings-client.tsx`**: Add a `Storefront language` (`Bahasa Etalase` / `Storefront language`) selector with options `'id'` (`Bahasa Indonesia`) and `'en'` (`English`) inside the `?tab=general` form, separate from the `Platform UI` `ID | EN` switcher in `Platform/DashboardSidebar`.
2. **`updateTenantSettingsAction` (`src/features/dashboard/actions.ts`)**: Validate `defaultLocale` against `z.enum(SUPPORTED_LOCALES)` (optional in partial updates), persist to `organization.defaultLocale`, and call `revalidatePath(`/site/${updated.slug}`)` and `revalidatePath(`/preview/${updated.slug}`)` (plus `revalidatePath(`/site/${updated.customDomain}`)` when `customDomain` is configured).

---

## 8. Pure domain modules (`use-intl/core`), AI seeding, Google Places, and localized emails

Non-React utilities, Server Actions, Route Handlers, external API clients, and transactional email senders resolve translations and formatting explicitly without calling React hooks or `next/root-params`.

### Pure domain helpers via `use-intl/core`

Create lightweight helper wrappers in `src/lib/i18n/core.ts` (or inside `src/lib/i18n/format.ts` / `messages.ts`) using `createTranslator` and `createFormatter` from `'use-intl/core'`:

1. **`src/features/storefront/utils/whatsapp.ts` (`buildOrderSummary` & `FulfillmentSchema`)**:
   - Accept optional `locale?: AppLocale` alongside `messages?: WhatsAppOrderMessages` and `formatPrice?: (amount: number) => string`. When `messages` is omitted, resolve `WhatsAppOrderMessages` from `storefront` messages for `locale ?? DEFAULT_LOCALE` via `createTranslator({ locale, messages: getMessagesForLocale(locale), namespace: 'storefront.whatsapp' })`.
   - `StorefrontCartDrawer` passes `tenant.defaultLocale` so WhatsApp `Order Summary` messages reach the merchant in the storefront's configured language (`'id'` or `'en'`) using `Rp 299.000` dot-separated formatting.
   - Replace hardcoded Indonesian messages inside `FulfillmentSchema` with locale-agnostic validation codes mapped through `createZodErrorMap(t)`.
2. **`src/features/storefront/utils/seo.ts` (`buildSiteMetadata`, `buildLocalBusinessJsonLd`, and marketing metadata)**:
   - `buildSiteMetadata(tenant, config, options?)`: Resolve `locale = resolveSupportedLocale(options?.locale ?? tenant.defaultLocale)`. Set `openGraph.locale = toOpenGraphLocale(locale)` (`'id_ID'` or `'en_US'`) and resolve fallback meta descriptions from `storefront` messages via `use-intl/core`. Keep `alternates.canonical` unprefixed (`https://${tenant.customDomain}` or `https://${baseDomain}/${tenant.slug}`) with zero `hreflang` links on single-language storefronts.
   - `buildMarketingMetadata(locale, routeSegment)`: Emit localized `<title>`, `description`, `openGraph.locale`, self-referencing `alternates.canonical` (`/` vs `/en`, `/help` vs `/en/help`), and `alternates.languages` (`id`, `en`, `x-default`).
3. **`src/features/storefront/utils/currency.ts` and `src/lib/i18n/format.ts`**:
   - Keep `formatCurrency(amount)` outputting dot-separated `Rp 299.000` across both `'id'` and `'en'`.
   - Format counts, percentages, and Jakarta (`WIB`) dates with `createFormatter({ locale: toIntlLocale(locale), timeZone: 'Asia/Jakarta' })`.
4. **Server Action Zod validation (`src/features/auth/actions.ts`, `src/features/dashboard/actions.ts`, `src/features/catalog/actions.ts`, `src/features/editor/actions.ts`)**:
   - Resolve `locale` from explicit action arguments or `(await cookies()).get(NEXT_LOCALE_COOKIE)?.value` (`'id'` fallback), build a `use-intl/core` translator for the feature namespace + `common`, and pass `{ error: createZodErrorMap(t) }` to `schema.safeParse(input, ...)` while preserving `ActionResult<T>` (`error`, `fieldErrors`, `success`).

### Google Places and OpenAI seeding (`src/features/generator/`)

1. **`places-client.ts`**: Keep `regionCode=ID` on every Google Places API (New) call and pass `languageCode` matching the merchant's active onboarding locale (`'id'` or `'en'`):
   - Place Details (New): `GET https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=${locale}&regionCode=ID`
   - Text Search (New): pass `languageCode: locale` and `regionCode: 'ID'` in the JSON request body.
2. **`generateStorefrontSeed()`**: Accept `contentLanguage: AppLocale` (`'id' | 'en'`, defaulting to the merchant's active onboarding `Platform UI` locale) and instruct the OpenAI Responses API prompt to author starter `Merchant Content` (`heroTitle`, `heroSubtitle`, category names, product names, descriptions, and variant labels) in Indonesian when `contentLanguage === 'id'` or English when `contentLanguage === 'en'`, always using integer `IDR` prices.

### Localized transactional emails (`src/lib/auth/server.ts`, `src/lib/email/resend.ts`, `src/features/billing/invoice.ts`)

1. **Better Auth emails (`sendResetPassword`, `sendVerificationEmail`, `sendOtpEmail`, `sendMagicLinkEmail`)**:
   - Render localized `'id'` or `'en'` subjects and HTML bodies via `use-intl/core` `createTranslator` using `auth` messages and `MeracikWeb` branding.
   - Accept an optional `locale?: AppLocale` parameter; when triggered from HTTP auth endpoints, resolve `NEXT_LOCALE` from request cookies or headers when available and fall back to `DEFAULT_LOCALE` (`'id'`).
2. **Midtrans invoice email (`sendInvoiceEmail()` in `src/features/billing/invoice.ts`)**:
   - Accept optional `locale?: AppLocale` on `InvoiceEmailParams`, otherwise fall back to the `Tenant`'s `organization.defaultLocale` (loaded from `public.user` and `organization` lookup per `#20`) or `DEFAULT_LOCALE` (`'id'`).
   - Render localized `'id'` or `'en'` subject, `Subscription Tier` display title, `Rp 299.000` amount via `formatCurrency()`, and `WIB` payment timestamp via `use-intl/core` `createFormatter`.

---

## 9. Legal, Help & Docs, mockups, and FigCraft scope

1. **Bilingual `/help`, `/terms`, and `/privacy`**: Move `src/app/(marketing)/{help,terms,privacy}/page.tsx` under `src/app/(marketing)/[locale]/{help,terms,privacy}/page.tsx`. Indonesian (`id`) serves at `/help`, `/terms`, `/privacy`; English (`en`) serves at `/en/help`, `/en/terms`, `/en/privacy`. All three routes read copy from `marketing.json` and support `ID | EN` switching.
2. **English `.figcraft` and mockups retained in version 1**: `docs/design/*.figcraft` (`#64`) and `public/images/marketing/mockups/*` remain in English for version 1 without localized screenshot variants.

---

## 10. Implementation module boundaries and test matrix

### Module boundaries

- **New modules**:
  - `src/i18n/routing.ts`, `src/i18n/request.ts`, `src/i18n/navigation.ts`
  - `src/lib/i18n/locales.ts`, `src/lib/i18n/messages.ts`, `src/lib/i18n/format.ts`, `src/lib/i18n/zod-error-map.ts`
  - `src/lib/i18n/messages/{id,en}/{common,marketing,auth,dashboard,catalog,editor,billing,storefront}.json`
  - `src/lib/fonts.ts`
  - `src/app/global-not-found.tsx`
  - `src/app/(marketing)/[locale]/layout.tsx` (moving `(marketing)/{page,help,terms,privacy}` under `[locale]/`)
  - `src/app/(auth)/layout.tsx`
  - `src/app/(storefront)/site/[slug]/layout.tsx` and `src/app/(storefront)/preview/[tenantSlug]/layout.tsx`
  - `src/components/ui/locale-switcher.tsx` (shared `ID | EN` switcher component)
- **Retired module**:
  - `src/app/layout.tsx` (deleted)
- **Modified modules**:
  - `package.json` (`next-intl` `^4.16.0`)
  - `next.config.ts` (`createNextIntlPlugin`, `experimental.globalNotFound: true`)
  - `src/lib/config/routing.ts` (add `'id'` and `'en'` to `RESERVED_SLUGS`, export marketing pathname helper)
  - `src/proxy.ts` (scoped `createMiddleware(routing)` on root-domain marketing paths only)
  - `src/app/(dashboard)/layout.tsx` (read `NEXT_LOCALE` cookie, `<html lang={platformLocale}>`, shared fonts, `<NextIntlClientProvider messages={null}>`)
  - `src/db/schema/auth.ts` and `src/lib/auth/server.ts` (`organization.defaultLocale` + localized Better Auth emails)
  - `src/lib/email/resend.ts` (localized `sendOtpEmail` and `sendMagicLinkEmail`)
  - `src/features/auth/`, `src/features/marketing/`, `src/features/dashboard/`, `src/features/catalog/`, `src/features/editor/`, `src/features/billing/invoice.ts`, `src/features/generator/` (`places-client.ts`, `generateStorefrontSeed()`), `src/features/storefront/` (`whatsapp.ts`, `seo.ts`, `currency.ts`, `sections/`, `catalog/`, `cart/`, `preview/`)

### Three-tier test matrix (`docs/TESTING_STANDARDS.md`)

1. **Tier 1 pure domain unit tests (`src/**/*.spec.ts`)**:
   - `src/lib/i18n/messages.spec.ts`: verify recursive key parity and identical ICU `{param}` placeholder sets between every `id/*.json` and `en/*.json` namespace file.
   - `src/lib/i18n/format.spec.ts` and `src/features/storefront/utils/currency.spec.ts`: verify `formatCurrency(299000) === 'Rp 299.000'` across both `'id'` and `'en'`, negative amounts, and locale-aware date and number formatting via `use-intl/core`.
   - `src/lib/i18n/zod-error-map.spec.ts`: verify localized Zod v4 error messages for `'id'` and `'en'` without schema duplication.
   - `src/features/storefront/utils/whatsapp.spec.ts`: verify `buildOrderSummary()` output in both `'id'` and `'en'` using `use-intl/core`, `Rp` integer formatting, and localized `FulfillmentSchema` validation messages.
   - `src/features/storefront/utils/seo.spec.ts`: verify `buildSiteMetadata` emits `openGraph.locale` `'id_ID'` or `'en_US'` from `tenant.defaultLocale` with unprefixed canonical URLs and zero `hreflang` on storefronts, and verify `buildMarketingMetadata` emits bidirectional `hreflang` alternates.
2. **Tier 2 interactive client island browser tests (`src/**/*.spec.tsx`)**:
   - `src/components/ui/locale-switcher.spec.tsx`: verify `ID | EN` toggle writes `NEXT_LOCALE` cookie (`Path=/; Max-Age=31536000; SameSite=Lax`) and triggers `(marketing)` navigation or `(auth)`/`(dashboard)` `router.refresh()`.
   - `src/features/storefront/cart/cart-islands.spec.tsx` and `src/features/storefront/catalog/catalog.spec.tsx`: verify `StorefrontIntent` client islands render localized `'id'` and `'en'` `Storefront Chrome` props.
3. **Tier 3 integration tests (`tests/integration/**/*.spec.ts`)**:
   - `tests/integration/storefront/proxy.spec.ts` and `tests/integration/storefront/subdomain-routing.spec.ts`: verify `/` rewrites to `/id`, `/help` rewrites to `/id/help`, `/en` and `/en/help` pass through, `/id` and `/id/help` redirect to `/` and `/help`, `hreflang` headers emit without `Accept-Language` redirects, `RESERVED_SLUGS` blocks `'id'` and `'en'`, and `next-intl` middleware never runs on `/dashboard/*`, `/login`, `/site/*`, subdomains, or custom domains.
   - `tests/integration/i18n/root-layouts.spec.ts`: verify `generateStaticParams` returns `[{ locale: 'id' }, { locale: 'en' }]`, `(marketing)/[locale]`, `(auth)`, `(dashboard)`, `(storefront)/site/[slug]`, and `(storefront)/preview/[tenantSlug]` render expected `<html lang>` attributes without violating `cacheComponents` rules, and `global-not-found.tsx` handles unmatched paths.
   - `tests/integration/auth/onboarding-locale.spec.ts` and `tests/integration/dashboard/settings-locale.spec.ts`: verify `createStoreOnboardingAction` persists `organization.defaultLocale` from the active onboarding locale, and `Dashboard Settings` (`?tab=general`) updates `organization.defaultLocale` and revalidates `/site/${slug}` and `/preview/${slug}`.
   - `tests/integration/generator/generate.spec.ts`: verify `places-client.ts` passes `regionCode=ID` with active `languageCode` (`'id'` or `'en'`), and `generateStorefrontSeed()` passes matching `contentLanguage`.
   - `tests/integration/billing/invoice-email.spec.ts` and `tests/integration/auth/auth-flow.spec.ts`: verify `sendInvoiceEmail()` and Better Auth emails render localized `'id'` and `'en'` templates via `use-intl/core`.
