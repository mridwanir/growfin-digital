# English-first i18n and unprefixed storefront routing

> Status: Superseded by [ADR-0014](./0014-bilingual-i18n-with-next-intl-and-tenant-locale.md)

MeracikWeb sets English as the baseline language across platform and storefront interfaces with `<html lang="en">` while keeping parameterized Indonesian Rupiah formatting through `Intl`. All text separates into three ownership boundaries: `Platform UI`, `Storefront Chrome`, and `Merchant Content`. Storefront and dashboard URLs remain unprefixed without `Accept-Language` or locale cookie rewrites, and localization runs through a lightweight typed catalog under `src/lib/i18n/messages/en/` until a second language ships.

## Context

The codebase currently mixes hardcoded Indonesian and English strings across `src/app/layout.tsx`, marketing pages, auth forms, dashboard actions, onboarding schemas, `buildOrderSummary()`, `formatCurrency()`, and `seo.ts`. Onboarding also seeds Indonesian section headings into `storefront_configs`, which freezes stale copy in database JSONB if display language changes later.

Meanwhile, `next.config.ts` enables `cacheComponents` and `partialPrefetching`, and `src/proxy.ts` rewrites custom domains and root-domain `Tenant` slugs into `/site/[slug]`. Reading `cookies()` or `headers()` during storefront rendering triggers `next-request-in-use-cache` errors, and varying HTML at the same canonical URL breaks search indexing and flat `/dashboard/*` routes from `ADR-0007`.

## Decision

1. **Baseline English UI with parameterized `IDR` formatting**. Set the root HTML language attribute to `en` and author baseline UI copy in English. Parameterize `formatCurrency()` in `src/features/storefront/utils/currency.ts` and SEO metadata helpers in `src/features/storefront/utils/seo.ts` with `Intl` and explicit locale, currency, and country arguments so `IDR` formatting works without hardcoded `id-ID` assumptions.
2. **Three text-ownership boundaries and clean onboarding seeds**. Separate copy into `Platform UI` for marketing, auth, dashboard, editor, and billing emails, `Storefront Chrome` for static sections, catalog controls, cart drawer, and WhatsApp `Order Summary` labels, and `Merchant Content` for merchant-authored rows in `organization`, `categories`, `products`, and `storefront_configs`. Omit hardcoded default section headings from `storefront_configs` during onboarding so empty headings fall back to `Storefront Chrome` messages at render time.
3. **Unprefixed routing and deterministic storefront locale**. Keep `/site/[slug]` and `/dashboard/*` unprefixed and independent of `Accept-Language` headers or locale cookies in `src/proxy.ts`. Resolve `Storefront` locale deterministically from `Tenant` configuration so `use cache` directives keep clean cache keys, public storefronts retain single SEO canonicals, and `ADR-0007` flat dashboard routes stay intact.
4. **Lightweight typed catalog boundary before `next-intl`**. Store English catalogs under `src/lib/i18n/messages/en/` using ICU-compatible `{param}` placeholders and a small typed translator helper. Pass resolved message dictionaries and `Intl` formatters explicitly into pure domain helpers such as `buildOrderSummary()` and into Zod `safeParse` contextual error maps in Server Actions and client forms. Defer installing `next-intl` and splitting `src/app/layout.tsx` into multiple route-group root layouts such as `(marketing)/[locale]` until MeracikWeb ships a second language.

## Considered options

- **Upfront `[locale]` middleware across all routes**. Wrapping every route under `[locale]` in `src/proxy.ts` breaks flat `/dashboard/*` URLs, complicates custom-domain rewrites into `/site/[slug]`, requires `generateStaticParams` for every root parameter segment under `cacheComponents`, and exposes `/en/` redirects before a second language exists.
- **Upfront `next-intl` plugin with static English config**. Installing `next-intl` and `createNextIntlPlugin()` immediately avoids a future dependency swap, but couples `next.config.ts` while `cacheComponents` and Turbopack remain active and adds provider setup overhead across pure non-React unit tests.

## Consequences

- Static `Storefront` React Server Component sections translate on the server with zero client bundle serialization overhead, and client islands receive only the label props they need.
- Pure modules such as `buildOrderSummary()`, `formatCurrency()`, and Zod schemas stay testable outside React without framework mocks.
- Upgrading to a second language requires adding `defaultLocale` and `currency` columns to `organization`, installing `next-intl`, wiring `src/i18n/request.ts` to the existing `src/lib/i18n/messages/` catalogs, and splitting route-group root layouts with `(marketing)/[locale]`.
