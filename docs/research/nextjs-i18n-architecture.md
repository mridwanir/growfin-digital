# Next.js 16 App Router i18n architecture research report

> Note: Version 1 implementation requirements changed in Wayfinder ticket #66 (`ADR-0014` and `docs/specs/i18n-and-localization.md`).
> Version 1 ships bilingual Indonesian (`id`, default) and English (`en`) UI immediately with `next-intl` v4.

## Executive summary

MeracikWeb runs on Next.js `16.4.5` with `cacheComponents: true` and `partialPrefetching: true` enabled (`next.config.ts:14-15`), a multi-tenant rewrite proxy (`src/proxy.ts:34-81`), and a React Server Component (RSC) islands storefront (`docs/adr/0001-rsc-islands-and-scope-consolidation.md:12`). Today the codebase mixes hardcoded Indonesian and English copy across routes, validation schemas, currency formatting, and SEO metadata while hardcoding `<html lang="id">` at the root layout (`src/app/layout.tsx:27`).

To establish an English baseline in version 1 without creating migration friction or breaking Partial Prerendering (PPR), the architecture separates strings and routing by responsibility:

1. **Three message boundaries**: Separate **Platform UI** (marketing, auth, dashboard, editor, billing emails) from **Storefront Chrome** (static storefront section labels, catalog controls, cart drawer, WhatsApp order summary) and **Merchant Content** (database rows in `organization`, `storefront_configs`, `categories`, `products`).
2. **Tenant-driven storefront locale, not browser-driven rewrites**: Keep `/site/[slug]` URLs unprefixed and independent of `Accept-Language` or locale cookies in `src/proxy.ts`. Storefront rendering resolves locale deterministically from tenant configuration, preserving `use cache` compatibility, single canonical URLs, and crawler consistency.
3. **Multiple root layouts when multi-language arrives**: Keep a single root layout (`lang="en"`) in v1. When a second locale is added, split `<html>` across route-group root layouts so `(marketing)/[locale]` can use Next.js `16.3+` `next/root-params` and `generateStaticParams`, while `(dashboard)` and `(auth)` stay on flat bookmarkable URLs and `(storefront)` renders `<html lang={tenantLocale}>`.
4. **Locale-clean actions and pure WhatsApp formatting**: Pass Zod v4 contextual error maps (`zod@^4.6.7`) or stable error keys at validation boundaries, and inject localized label dictionaries plus a currency formatter into `buildOrderSummary` (`src/features/storefront/utils/whatsapp.ts:112-158`) so pure domain logic stays testable outside React.
5. **Lightweight typed catalog boundary in v1**: Store all English copy in typed JSON or TypeScript namespaces under `src/lib/i18n/messages/en/` using ICU-compatible `{param}` placeholders, backed by a tiny server and shared translator helper plus parameterized `Intl` formatters. Defer installing `next-intl` until a second locale ships, when existing catalogs plug directly into `next-intl` without renaming keys.

---

## Current codebase findings and source evidence

### 1. Mixed hardcoded Indonesian and English copy across layers

- **Root HTML and metadata**: `src/app/layout.tsx:16-28` hardcodes `<html lang="id">` and Indonesian `metadata` (`Digitalisasi UMKM Indonesia secara instan dalam satu klik.`).
- **Marketing and auth UI**: `src/app/(marketing)/page.tsx:12-18` uses Indonesian (`Mulai Sekarang`, `Pelajari Fitur`). `src/app/(auth)/login/page.tsx:5-8` uses Indonesian metadata, while `src/features/auth/components/login-form.tsx:39-106` mixes English (`Please enter a valid email address.`) and Indonesian (`Gagal masuk dengan Google.`).
- **Dashboard and actions**: `src/features/dashboard/components/dashboard-shell.tsx:25` uses English (`Skip to main content`), and `src/features/dashboard/actions.ts:48-52, 91, 369-424` returns English auth and Zod errors (`Category name is required`, `Product name is required`). Conversely, `src/features/auth/actions.ts:42-98` returns Indonesian onboarding Zod errors (`Nama toko wajib diisi`, `Slug toko sudah digunakan. Silakan pilih slug lain.`), and `src/features/billing/invoice.ts:15-40` formats Indonesian tier names and `WIB` dates with `toLocaleDateString('id-ID', ...)`.
- **Storefront Chrome and default DB seeds**:
  - `src/features/storefront/constants.ts:9-63` defines `DEFAULT_STOREFRONT_SECTIONS` with Indonesian headings (`Toko Online`, `Katalog Produk`, `Ulasan Pelanggan`, `Galeri Foto`, `Jam Operasional`), and `src/features/auth/actions.ts:123-136` inserts them into `storefront_configs` during onboarding.
  - Pure RSC storefront sections hardcode Indonesian labels and fallback items: `src/features/storefront/sections/hero.tsx:44-95` (`Lihat Produk & Menu`, `Buka Sekarang`, `Sedang Tutup`), `operating-hours.tsx:15-21, 64-188` (`Senin` through `Minggu`, `Jadwal Mingguan`, `Waktu Indonesia Barat (WIB)`), `footer.tsx:164-248` (`Navigasi Halaman`, `Beranda`, mixed with English `All rights reserved.`), `reviews.tsx:25-95`, `gallery.tsx:73-132`, `expired-screen.tsx:11-71`, and `watermark.tsx:17-41`.
  - Client islands hardcode Indonesian UI defaults: `src/features/storefront/catalog/root.tsx:25` (`allCategoryLabel = 'Semua'`), `search-input.tsx:13, 60` (`Cari produk...`, `Hapus pencarian`), `empty.tsx:21-23` (`Produk Tidak Ditemukan`, `Reset Filter`), `card.tsx:59-60` (`Tambah`, `Pilih Opsi`), and `src/features/storefront/cart/cart-drawer.tsx:168-201` (`Keranjang Belanja`, `Mulai Belanja`).
- **Pure domain, currency, and SEO modules**:
  - `src/features/storefront/utils/whatsapp.ts:57-78` hardcodes Indonesian Zod messages inside module-level `FulfillmentSchema`, and `buildOrderSummary` (`whatsapp.ts:118-213`) hardcodes Indonesian labels (`Halo ${tenant.name}, saya ingin memesan:`, `Variasi:`, `Tambahan:`, `Catatan:`, `Metode: Dine In (Makan di Tempat)`).
  - `src/features/storefront/utils/currency.ts:5-13` hardcodes `amount.toLocaleString('id-ID')` and the `'Rp '` prefix. Existing unit tests in `src/features/storefront/utils/currency.spec.ts:8-21` and `src/features/storefront/cart/domain.spec.ts:127-136` assert `formatCurrency(25000) === 'Rp 25.000'`.
  - `src/features/storefront/utils/seo.ts:78-89, 131-147` hardcodes `openGraph.locale: 'id_ID'`, `addressCountry: 'ID'`, and Indonesian fallback meta descriptions.

### 2. Multi-tenant proxy, flat dashboard, and `cacheComponents` constraints

- `src/proxy.ts:34-81` handles three distinct routing modes:
  1. Subdomains (`kopisenja.growfin.my.id`) and custom domains (`kopisenja.com`) rewrite internally to `/site/${currentHost}${rewritePath}` (`src/proxy.ts:55-63`).
  2. Non-reserved root-domain paths (`growfin.my.id/kopisenja`) rewrite internally to `/site${pathname}` (`src/proxy.ts:66-73`).
  3. Reserved platform paths (`RESERVED_PATHS` in `src/proxy.ts:22-32`: `/dashboard`, `/login`, `/register`, `/onboarding`, `/demo`, `/checkout`, `/api`, `/site`, `/preview`) fall through to Better Auth `authMiddleware` (`src/proxy.ts:76-80`).
- Flat dashboard routing (`docs/adr/0007-better-auth-organization-and-flat-dashboard-routes.md:27-35`) assumes fixed paths (`/dashboard`, `/dashboard/editor`, `/dashboard/products`, `/dashboard/settings`), and `LoginForm` redirects to `callbackURL: '/dashboard'` (`src/features/auth/components/login-form.tsx:58, 80`).
- `next.config.ts:14-15` enables `cacheComponents: true` and `partialPrefetching: true`. Under Next.js 16 Cache Components (`node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md:158-246`, `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache.md:79-108, 241`):
  - Reading `cookies()` or `headers()` outside `<Suspense>` fails static prerendering with `blocking-prerender-dynamic`.
  - Calling `cookies()` or `headers()` inside a `use cache` function throws `next-request-in-use-cache`. Runtime values must be extracted outside cached scopes and passed as serializable arguments so they become part of the cache key.

---

## Primary framework and spec constraints (Next.js 16, `next-intl`, Google Search)

### Next.js 16 App Router i18n and `next/root-params`

- Bundled Next.js 16 guides (`node_modules/next/dist/docs/01-app/02-guides/internationalization.md:102-287`) recommend typed server-only dictionaries so translation payloads never enter client bundles when rendered from Server Components.
- `next/root-params` (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/next-root-params.md:14-54, 198-288`) lets any Server Component or server utility read dynamic segments placed above a root layout without prop drilling, and integrates directly with `use cache` by adding only accessed root params to the cache key.
- Three constraints govern `next/root-params`:
  1. When `cacheComponents: true` is active, any root parameter segment requires `generateStaticParams` returning at least one value, or the build fails (`next-root-params.md:54`).
  2. Applications can define **multiple root layouts** via route groups (for example `app/(marketing)/[locale]/layout.tsx` alongside `app/(dashboard)/layout.tsx`), where shared helpers handle `string | undefined` (`next-root-params.md:286-302`, `https://next-intl.dev/blog/nextjs-root-params#multiple-root-layouts`).
  3. `next/root-params` does not work inside **Server Actions** or **Route Handlers** yet (`next-root-params.md:49`). Server Actions must accept an explicit `locale` parameter or read user/session/cookie locale explicitly (`https://next-intl.dev/blog/nextjs-root-params#leveraging-nextroot-params-in-next-intl`).

### `next-intl` v4 with RSC islands and Proxy

- `next-intl` supports both locale-prefixed routing (`createMiddleware` in `src/proxy.ts` with `localePrefix: 'always' | 'as-needed' | 'never'` and `domains`) and routing-free resolution via `i18n/request.ts` (`https://next-intl.dev/docs/getting-started/app-router`, `https://next-intl.dev/docs/routing/middleware`, `https://next-intl.dev/docs/routing/configuration`).
- For Client Components, `next-intl` explicitly recommends passing translated labels as props from Server Components or setting `messages={null}` on the global provider and scoping client messages only to interactive islands (`https://next-intl.dev/docs/environments/server-client-components`).
- For Zod validation in Server Actions, `next-intl` recommends contextual error maps passed into `safeParse` so schemas remain locale-agnostic (`https://next-intl.dev/docs/environments/actions-metadata-route-handlers#server-actions-zod`).

### Google Search localized versions specification

- Per Google Search Central (`https://developers.google.com/search/docs/specialty/international/localized-versions`):
  - Pages that translate only template chrome while leaving main content untranslated are still treated as duplicate content unless explicitly differentiated or fully localized.
  - `hreflang` annotations (HTML `<link rel="alternate">`, HTTP `Link` header, or XML sitemap) require distinct, fully qualified, crawlable URLs where every variant links bidirectionally to all other variants and to itself.
  - `x-default` is intended for language-selector or auto-redirecting landing pages when no language matches.

---

## Architectural design and recommendations

### 1. Three-way message catalog boundary

Separate text across three distinct ownership and runtime boundaries:

| Boundary                             | Routes and modules covered                                                                                                                                                             | Locale authority                                                        | Storage and delivery                                                                                                                                                                                                                                                                                                                                                                       |
| :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Platform UI (`platform`)**         | `(marketing)`, `(auth)`, `(dashboard)`, `editor`, `billing` emails                                                                                                                     | Platform visitor or merchant preference (`'en'` in v1)                  | Versioned app dictionary (`src/lib/i18n/messages/en/platform.ts` or `.json`), rendered on server for RSCs and passed selectively to client forms/editor.                                                                                                                                                                                                                                   |
| **Storefront Chrome (`storefront`)** | `(storefront)/site/[slug]`, `preview/[tenantSlug]`, `sections/`, `catalog/`, `cart/`, `whatsapp.ts`, `seo.ts`                                                                          | Storefront tenant configuration (`tenant.locale`, `'en'` default in v1) | Versioned app dictionary (`storefront.ts` or `.json`). Static sections (`Hero`, `OperatingHours`, `Gallery`, `Reviews`, `Footer`, `ExpiredSiteScreen`, `MeracikWatermark`) translate 100% on the server with zero client JS cost. Client islands (`ProductCatalog`, `StorefrontCartDrawer`, `ProductCustomizationDialog`) receive resolved label props or a small scoped dictionary slice. |
| **Merchant Content (DB)**            | `organization` (`name`, `address`, `city`), `categories` (`name`), `products` (`name`, `description`), `product_variants` / `variant_options`, `storefront_configs.sections[].content` | Merchant-authored free text                                             | PostgreSQL via Drizzle (`src/db/schema/`). Never placed in code translation catalogs.                                                                                                                                                                                                                                                                                                      |

#### Critical DB seeding rule (`DEFAULT_STOREFRONT_SECTIONS`)

Currently, `src/features/auth/actions.ts:123-136` seeds `DEFAULT_STOREFRONT_SECTIONS` (`src/features/storefront/constants.ts:9-63`) directly into `storefront_configs.sections` with Indonesian strings (`Toko Online`, `Katalog Produk`). If a default heading is stored in the DB at signup, switching Storefront Chrome language later leaves stale text in JSONB.

**Recommendation**: When creating `storefront_configs` during onboarding, omit default display titles (`title: undefined`, `subtitle: undefined`) unless edited by the merchant or generated by AI, or generate them in the merchant's selected language. Storefront RSC sections (`Hero`, `Catalog`, `Reviews`, `Gallery`, `OperatingHours`) should treat empty `content?.title` as a fallback to the `storefront` i18n dictionary.

#### Schema readiness on `organization` (`Tenant`)

`organization` (`src/db/schema/auth.ts:68-89`) has no locale or currency columns today. Add zero unused translation join tables in v1. When multi-language or multi-currency storefronts are prioritized, add two nullable-with-default columns to `organization`:

- `defaultLocale`: `varchar('default_locale', { length: 16 }).default('en').notNull()` (BCP 47 tag, e.g., `'en'`, `'id'`).
- `currency`: `varchar('currency', { length: 3 }).default('USD').notNull()` or `'IDR'` per market rollout (ISO 4217 code).

Until merchants actively author multilingual catalogs, per-product translation tables or JSONB `translations` maps add unnecessary write complexity in `dashboard/actions.ts` and `editor/actions.ts`.

---

### 2. Routing, `src/proxy.ts`, SEO canonicals, and `cacheComponents`

#### Why a global `[locale]` prefix or `Accept-Language` rewrite fails for multi-tenant storefronts

1. **Broken canonical URLs and crawl indexing**: `buildSiteMetadata` (`src/features/storefront/utils/seo.ts:39-43, 82-84`) anchors storefront canonicals at `https://${tenant.customDomain}` or `https://${baseDomain}/${tenant.slug}`. Rewriting or redirecting `/` based on `Accept-Language` or a cookie serves inconsistent HTML on the same canonical URL and prevents search crawlers from indexing alternate versions.
2. **Duplicate content under partial translation**: Translating only Storefront Chrome while `products` and `categories` remain in one language violates Google's localized-version guidance if exposed as separate `hreflang` URLs (`https://developers.google.com/search/docs/specialty/international/localized-versions`).
3. **Cache fragmentation and `use cache` errors**: Reading `Accept-Language` or `cookies()` inside `SitePage` (`src/app/(storefront)/site/[slug]/page.tsx`) or `StorefrontCartProvider` would violate `use cache` rules (`next-request-in-use-cache`) or force dynamic streaming on every storefront visit under `cacheComponents: true`.
4. **Proxy rewrite coupling**: `src/proxy.ts:55-73` rewrites custom domains (`kopisenja.com/menu`) to `/site/kopisenja.com/menu` and root-domain slugs (`growfin.my.id/kopisenja`) to `/site/kopisenja`. Wrapping the entire `src/app/` tree under `[locale]` forces every subdomain rewrite, `/api/*` exclusion, `RESERVED_PATHS` check, and Better Auth `callbackURL` (`/dashboard`) to carry or strip a locale segment.

#### Recommended routing topology (v1 baseline to multi-language future)

Split routing behavior across the four Route Groups defined in `docs/adr/0008-feature-sliced-architecture-and-route-groups.md:14-18`:

1. **`(storefront)` (`/site/[slug]` and `/preview/[tenantSlug]`)**:
   - **v1**: Unprefixed URLs. `src/proxy.ts` stays unchanged for tenant rewriting. `SitePage` resolves `locale` deterministically from the tenant record (hardcoded `'en'` fallback in v1) inside `getStorefrontDataBySlug` (`src/features/storefront/loader.ts:33`). Because no `cookies()` or `headers()` are read, the storefront shell and catalog remain 100% cacheable with `use cache` keyed by `(slug, locale)`.
   - **Multi-language future (opt-in per tenant)**: If a tenant enables multiple storefront languages (with translated DB content), expose explicit sub-paths (`kopisenja.com/id` or `growfin.my.id/kopisenja/id`) rewritten by `src/proxy.ts` to `/site/[slug]/[locale]` (or an optional `[[...locale]]` / `[locale]` segment under `(storefront)`), set self-referencing `alternates.canonical` per locale URL, and emit bidirectional `alternates.languages` (`hreflang`) only for locales enabled on that tenant. Never auto-redirect crawlers via `Accept-Language` on custom domains without `x-default`.
2. **`(marketing)` (`/`, pricing, landing pages)**:
   - **v1**: Unprefixed `/` in English (`<html lang="en">`).
   - **Multi-language future**: Move marketing routes under `src/app/(marketing)/[locale]/...` using its own root layout with `next/root-params` and `generateStaticParams` (`locales: ['en', 'id']`, `localePrefix: 'as-needed'`). `src/proxy.ts` invokes `next-intl` `createMiddleware` **only** when `isRootDomain` is true and the path is a marketing route (never on tenant custom domains, subdomains, `/site`, `/api`, or `/dashboard`).
3. **`(auth)` and `(dashboard)` (`/login`, `/register`, `/onboarding`, `/dashboard/*`)**:
   - **v1 and future**: Never add `[locale]` URL prefixes. Keep flat bookmarkable paths aligned with `docs/adr/0007-better-auth-organization-and-flat-dashboard-routes.md:27-35` and `RESERVED_PATHS` (`src/proxy.ts:22-32`).
   - **Multi-language future**: Resolve platform UI locale in `DashboardLayout` (already dynamic via `requireActiveTenantContext()` at `src/app/(dashboard)/dashboard/layout.tsx:15`) from a `NEXT_LOCALE` cookie or user profile setting. `<DashboardGuard>` / `DashboardLayout` sits inside `<Suspense>` where `cacheComponents: true` expects runtime reads.

#### `<html lang>` divergence via multiple root layouts

Currently `src/app/layout.tsx:27` sets a single `<html lang="id">` for the whole app. In v1 (English baseline), changing this to `<html lang="en">` works across all route groups. When a second language launches, move `<html>` and `<body>` out of `src/app/layout.tsx` into route-group root layouts:

- `src/app/(marketing)/[locale]/layout.tsx` sets `<html lang={await locale()}>`
- `src/app/(auth)/layout.tsx` and `src/app/(dashboard)/layout.tsx` set `<html lang={platformLocale}>`
- `src/app/(storefront)/layout.tsx` (or `site/[slug]/layout.tsx`) sets `<html lang={tenantLocale}>`

This matches Next.js 16's multiple-root-layouts design (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/next-root-params.md:286-302`) and prevents a merchant's dashboard language preference from corrupting `<html lang>` on a public storefront.

---

### 3. Server Actions, Zod validation (`ActionResult`), and pure WhatsApp formatting

#### Keeping `ActionResult<T>` and Zod schemas locale-clean

`ActionResult<T>` across `src/features/dashboard/types.ts:6-8`, `src/features/auth/actions.ts:18-20`, and `src/features/editor/actions.ts:17-19` shares one shape:

```ts
export type ActionResult<T> =
  | { data: T; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }
```

All client consumers (`onboarding-wizard.tsx:230-231`, `products-client.tsx:412`, `settings-client.tsx:153-154`, `cart-drawer.tsx:125-132`) display `fieldErrors` strings directly. Two problems occur today:

- Schemas (`createStoreOnboardingSchema` in `auth/actions.ts:38-59`, `createProductSchema` in `dashboard/actions.ts:394-408`, `FulfillmentSchema` in `whatsapp.ts:57-78`) bake static strings into module-scope Zod definitions.
- `next/root-params` cannot be read inside Server Actions (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/next-root-params.md:49`).

**Recommended pattern (preserves `ActionResult<T>` contract without breaking clients)**:

1. **Make module-level Zod schemas carry error codes or omit hardcoded prose, and attach a Zod v4 contextual `error` map at `safeParse` time**:
   - In Server Actions (`validateInput` in `src/features/dashboard/actions.ts:82-97`, `src/features/editor/actions.ts:43-58`, and `src/features/auth/actions.ts:72-80`), resolve a platform translator `t` via `getPlatformTranslator()` (returns `'en'` catalog in v1; later reads user/cookie locale or explicit `locale` parameter) and pass `{ error: createZodErrorMap(t) }` to `schema.safeParse(input, ...)`.
   - Keep `ActionResult<T>` unchanged (`error: string; fieldErrors?: Record<string, string[]>`) so UI forms continue rendering server-localized errors immediately. Optionally add `errorCode?: string` later if programmatic handling is needed.
2. **Client-validated shared schemas (`FulfillmentSchema` in `src/features/storefront/utils/whatsapp.ts:57-78`)**:
   - Replace hardcoded Indonesian messages in `FulfillmentSchema` with stable message keys (for example `customerNameRequired`, `tableNumberRequired`, `addressMinLength`) or pass `{ error: createFulfillmentErrorMap(messages) }` inside `StorefrontCartDrawer` (`cart-drawer.tsx:123`). Keeping `FulfillmentSchema` prose-free allows unit tests in `whatsapp.spec.ts` to assert structural error codes/paths without coupling to copy edits.

#### Pure WhatsApp `buildOrderSummary` (`src/features/storefront/utils/whatsapp.ts`)

`buildOrderSummary` (`whatsapp.ts:103-158`) and `formatFulfillmentLines` (`whatsapp.ts:188-213`) are pure domain functions tested directly in Vitest (`whatsapp.spec.ts`). They must never import React hooks or `next-intl/server`.

**Recommended signature extension**:

- Add optional `messages?: WhatsAppOrderMessages` and `formatPrice?: (amount: number) => string` to `BuildOrderSummaryParams` (`whatsapp.ts:89-94`), defaulting to `DEFAULT_WHATSAPP_ORDER_MESSAGES` (English in v1) and `formatCurrency`.
- Parameterize every template fragment (`greeting`, `variantsLabel`, `addonsLabel`, `notesLabel`, `subtotalLabel`, `totalLabel`, `customerSectionTitle`, `customerNameLabel`, `methodLabel`, `tableNumberLabel`, `preferencesLabel`, `addressLabel`, and `fulfillmentModes` labels for `DINE_IN`, `TAKEAWAY`, `PICKUP`, `DELIVERY`).
- **Domain note on WhatsApp language**: Because the WhatsApp message is read by the **merchant** on their business phone, `StorefrontCartDrawer` should format `buildOrderSummary` using the **storefront's merchant-configured locale and currency**, even if a storefront eventually supports bilingual customer browsing.

#### Parameterizing `formatCurrency` and `seo.ts`

- **`src/features/storefront/utils/currency.ts:5-13`**: Refactor `formatCurrency(amount: number, options?: { currency?: string; locale?: string })` to format via `Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: ... })` (with a special-case or explicit `'Rp '` prefix preservation when `currency === 'IDR'` if existing `Rp 25.000` spacing without decimals is required by `currency.spec.ts:8-21` and `domain.spec.ts:127-136`). Default to the tenant's configured currency (preserving `'IDR'` / `'id-ID'` behavior until tenant currency is configurable, or switching default based on tenant config).
- **`src/features/storefront/utils/seo.ts:66-170`**: Accept `locale` (BCP 47, e.g., `'en'`, `'en-US'`, `'id-ID'`) and `countryCode` (ISO 3166-1, e.g., `'US'`, `'ID'`) options in `buildSiteMetadata` and `buildLocalBusinessJsonLd`, mapping `openGraph.locale` (`en_US` / `id_ID`), `addressCountry`, and localized fallback descriptions from the `storefront` message catalog rather than hardcoding `'id_ID'`, `'ID'`, and Indonesian text.

---

## Evaluation of v1 i18n implementation options

### Option A: Install `next-intl` immediately without routing (`locale = 'en'` static)

- **Mechanism**: Add `next-intl`, wrap `next.config.ts` with `createNextIntlPlugin()`, create `src/i18n/request.ts` returning static `'en'`, wrap root layout in `<NextIntlClientProvider>`, and call `useTranslations` / `getTranslations`.
- **Pros**: Zero migration step when a second locale is added; built-in ICU formatting and TypeScript augmentation (`AppConfig`).
- **Cons**: Adds build-plugin coupling around `next.config.ts` while `cacheComponents` and `turbopack` (`next.config.ts:14, 56-64`) are under active iteration; encourages wrapping the root layout in `<NextIntlClientProvider>` (which serializes all messages to client bundles unless `messages={null}` is disciplined across every route group); adds friction to pure non-React unit tests (`whatsapp.ts`, `seo.ts`, `actions.ts`) unless wrapped.

### Option B: Lightweight typed message catalog + ICU-ready translator seam (Recommended for v1)

- **Mechanism**: Create a zero-dependency typed i18n module in `src/lib/i18n/` containing:
  - `src/lib/i18n/locales.ts`: Supported locale constants (`DEFAULT_LOCALE = 'en' as const`, `SUPPORTED_LOCALES = ['en'] as const`), BCP 47 to OpenGraph (`en_US`) and currency mapping helpers.
  - `src/lib/i18n/messages/en/platform.ts` (or `.json`) and `src/lib/i18n/messages/en/storefront.ts` (or `.json`): Strictly separated namespaces using ICU `{variable}` interpolation syntax (compatible 1:1 with `next-intl`).
  - `src/lib/i18n/translator.ts`: Tiny `createTranslator(messages)` helper (~30 lines) supporting dot-path lookup with full TypeScript key/namespace autocomplete (`DeepKeys<Messages>`) and `{param}` interpolation, usable synchronously in RSCs, Server Actions, Client Islands, and pure Vitest unit tests.
  - `src/lib/i18n/server.ts`: `import 'server-only'` module exposing `getPlatformMessages(locale?)` and `getStorefrontMessages(tenantLocale?)` (memoized/cached per locale).
- **Pros**:
  - Zero new dependencies in `package.json` and zero `next.config.ts` plugin risk under `cacheComponents: true`.
  - Zero client serialization overhead on static storefront RSC sections (`Hero`, `Footer`, `OperatingHours`, `Gallery`, `Reviews`).
  - Works uniformly in `whatsapp.ts`, `seo.ts`, Zod `error` maps in Server Actions, and React components.
  - Mechanical upgrade path to `next-intl` v4: because message keys and `{param}` placeholders already follow `next-intl` JSON conventions, adding a second language requires only installing `next-intl`, wiring `src/i18n/request.ts` to the existing JSON/TS catalogs, and swapping `createTranslator` calls for `getTranslations` / `useTranslations`.
- **Cons**:
  - Lacks full ICU pluralization/select rules (`{count, plural, one {# item} other {# items}}`) unless either kept simple in v1 (using `Intl.PluralRules` helper for the rare pluralized strings) or upgraded to `next-intl` when translations begin.

### Option C: Full `next-intl` with `[locale]` routing upfront

- **Mechanism**: Move all routes under `app/[locale]/` and add `createMiddleware(routing)` in `src/proxy.ts` immediately for English only.
- **Rejected**: Breaks flat `/dashboard/*` URLs (`docs/adr/0007-better-auth-organization-and-flat-dashboard-routes.md:27`), interferes with `/site/[slug]` subdomain and custom-domain rewrites in `src/proxy.ts:55-73`, requires `generateStaticParams` across every dynamic root segment under `cacheComponents: true`, and exposes `/en/` redirects before any second language exists.

---

## Concrete v1 adoption plan

1. **Create `src/lib/i18n/` boundary (Option B)**:
   - Define `platform` and `storefront` English catalogs in `src/lib/i18n/messages/en/`.
   - Export typed `getPlatformTranslator` (`server-only`), `getStorefrontTranslator` (`server-only`), and pure `createTranslator` for shared/client modules.
2. **Switch root baseline to English**:
   - Update `src/app/layout.tsx:16-28` to `<html lang="en">` and English platform metadata from `platform` messages.
   - Extract hardcoded copy from `(marketing)`, `(auth)` (`login-form.tsx`, `onboarding-wizard.tsx`), `(dashboard)` (`dashboard-shell.tsx`, products, settings), `editor`, and `billing/invoice.ts` into `platform` messages.
3. **Clean up Storefront Chrome and DB seeds**:
   - Extract hardcoded labels in `sections/` (`hero.tsx`, `operating-hours.tsx`, `footer.tsx`, `reviews.tsx`, `gallery.tsx`, `expired-screen.tsx`, `watermark.tsx`), `catalog/` (`root.tsx`, `search-input.tsx`, `empty.tsx`, `card.tsx`), and `cart/` (`cart-drawer.tsx`, `customization-dialog.tsx`, `mobile-cart-bar.tsx`) into `storefront` messages.
   - Pass resolved labels from RSC layout/page (`src/app/(storefront)/site/[slug]/page.tsx`) into client islands as explicit props so static RSC sections keep zero client JS.
   - Update `DEFAULT_STOREFRONT_SECTIONS` (`src/features/storefront/constants.ts:9-63`) and `createStoreOnboardingAction` (`src/features/auth/actions.ts:123-136`) so onboarding does not hardcode Indonesian headings into `storefront_configs`.
4. **Decouple Actions, WhatsApp, Currency, and SEO**:
   - Replace hardcoded prose in `createStoreOnboardingSchema`, `createProductSchema`, `updateProductSchema`, `createCategorySchema`, and `FulfillmentSchema` with locale-agnostic validation keys or contextual Zod v4 `error` maps injected at `safeParse`.
   - Extend `buildOrderSummary` (`src/features/storefront/utils/whatsapp.ts`) with optional `messages` and `formatPrice` arguments defaulting to the English `storefront` catalog.
   - Parameterize `formatCurrency` (`src/features/storefront/utils/currency.ts`) and `buildSiteMetadata` / `buildLocalBusinessJsonLd` (`src/features/storefront/utils/seo.ts`) by locale and currency/country options.

### V2 upgrade trigger (adding a second language, e.g. `id`)

When the first non-English locale is scheduled:

1. Add `defaultLocale` (and `currency`) columns to `organization` (`src/db/schema/auth.ts`).
2. Split `src/app/layout.tsx` into route-group root layouts (`(marketing)/[locale]/layout.tsx`, `(auth)/layout.tsx`, `(dashboard)/layout.tsx`, `(storefront)/layout.tsx`).
3. Install `next-intl`, point `src/i18n/request.ts` at the existing `messages/<locale>/` catalogs (reading `next/root-params` inside `(marketing)/[locale]`, cookie/user preference inside `(dashboard)`/`(auth)`, and tenant `defaultLocale` inside `(storefront)`), and enable `createMiddleware` in `src/proxy.ts` scoped strictly to `(marketing)` root-domain routes.

## Primary sources

- Bundled Next.js 16.4.5 documentation:
  - `node_modules/next/dist/docs/01-app/02-guides/internationalization.md` (App Router i18n routing, dictionaries, `next/root-params`, `generateStaticParams`)
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` and `01-getting-started/16-proxy.md` (`proxy.ts` convention, matchers, execution order)
  - `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md`, `03-api-reference/01-directives/use-cache.md`, and `03-api-reference/01-directives/use-cache-private.md` (`cacheComponents`, `use cache` constraints with `cookies()`/`headers()`, `'use cache: private'`)
  - `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/next-root-params.md` (`next/root-params`, multiple root layouts, `generateStaticParams`, Server Actions/Route Handlers restriction)
  - `node_modules/next/dist/docs/01-app/02-guides/server-actions.md` and `03-api-reference/04-functions/generate-metadata.md`
- `next-intl` official documentation:
  - `https://next-intl.dev/blog/nextjs-root-params` (Using `next/root-params` in Next.js 16.3+, multiple root layouts, Server Actions override pattern)
  - `https://next-intl.dev/docs/getting-started/app-router`
  - `https://next-intl.dev/docs/routing/setup`, `https://next-intl.dev/docs/routing/middleware`, and `https://next-intl.dev/docs/routing/configuration`
  - `https://next-intl.dev/docs/environments/server-client-components` and `https://next-intl.dev/docs/environments/actions-metadata-route-handlers`
  - `https://next-intl.dev/docs/workflows/typescript`
- Search indexing specification:
  - Google Search Central, Localized Versions (`https://developers.google.com/search/docs/specialty/international/localized-versions`)
- Repository architecture decisions and source files:
  - `docs/adr/0001-rsc-islands-and-scope-consolidation.md`, `docs/adr/0007-better-auth-organization-and-flat-dashboard-routes.md`, `docs/adr/0008-feature-sliced-architecture-and-route-groups.md`
  - `next.config.ts`, `src/proxy.ts`, `src/app/layout.tsx`, `src/app/(storefront)/site/[slug]/page.tsx`, `src/features/dashboard/actions.ts`, `src/features/auth/actions.ts`, `src/features/storefront/utils/whatsapp.ts`, `src/features/storefront/utils/seo.ts`, `src/features/storefront/utils/currency.ts`
