# Proxy routing, host canonicalization, and auth boundary specification

> Status: Accepted specification (Wayfinder ticket #63, updated by `ADR-0021`; companions ADR-0007, ADR-0008, ADR-0011, ADR-0013, ADR-0014 / #66, ADR-0021, docs/specs/i18n-and-localization.md, docs/specs/onboarding-and-ai-seeding.md, docs/specs/storefront-engine-and-editor.md, docs/specs/billing-and-tier-architecture.md, docs/specs/dashboard-and-analytics.md, and docs/specs/marketing-and-public-pages.md)

This specification defines the clean-slate `src/proxy.ts` request router, the shared routing registry at `src/lib/config/routing.ts`, Next.js 16 `config.matcher` exclusions, host canonicalization on `meracikweb.id`, owner authentication on `/preview/[tenantSlug]`, and cleanup of `src/lib/auth/server.ts` and `src/lib/env.ts`.

## 1. Overview and retired artifacts

Version 1 separates edge request routing in `src/proxy.ts` from Better Auth server configuration in `src/lib/auth/server.ts`. Every module outside `src/proxy.ts` enforces its own authoritative database session, `Tenant` ownership, or webhook signature verification.

| Retired artifact                                          | Location                                                                                                                                                                         | Replacement                                                                                                    |
| :-------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| `auth.middleware()` and `publicRoutes`                    | `src/lib/auth/server.ts`, `src/proxy.ts`                                                                                                                                         | Optimistic `getSessionCookie(request)` check on `/dashboard` in `src/proxy.ts`; handler-level auth on `/api/*` |
| `getSessionCookie`, `NextRequest`, `NextResponse` imports | `src/lib/auth/server.ts`                                                                                                                                                         | Move `getSessionCookie` import directly into `src/proxy.ts`                                                    |
| Inline `RESERVED_PATHS` array                             | `src/proxy.ts`                                                                                                                                                                   | Shared constants in `src/lib/config/routing.ts`                                                                |
| `/demo` and `/checkout` route exemptions                  | `src/proxy.ts`, `src/features/dashboard/components/dashboard-overview.tsx`                                                                                                       | `/preview/[tenantSlug]` for drafts; `/dashboard/settings?tab=billing` for `Subscription Tier` checkout         |
| `'growfin.my.id'` and `'Growfin Digital'` defaults        | `src/proxy.ts`, `src/lib/env.ts`, `src/lib/auth/server.ts`, `src/lib/email/resend.ts`, `src/features/storefront/utils/seo.ts`, `src/features/billing/invoice.ts`, `.env.example` | `'meracikweb.id'` and `'MeracikWeb'`                                                                           |
| `tests/integration/subdomain-routing.spec.ts`             | `tests/integration/`                                                                                                                                                             | Consolidated into `tests/integration/storefront/subdomain-routing.spec.ts` per `ADR-0008`                      |

---

## 2. Shared routing registry (`src/lib/config/routing.ts`)

Create a pure, runtime-neutral module at `src/lib/config/routing.ts` with zero `server-only` or database imports so edge routing, Route Handlers, Server Actions, and unit tests share one canonical source of truth.

### Exported constants and regexes

| Symbol                         | Value or pattern                                                                                                                                                          | Purpose                                                                                              |
| :----------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------- |
| `RESERVED_SLUGS`               | `['id', 'en', 'dashboard', 'login', 'register', 'onboarding', 'help', 'terms', 'privacy', 'api', 'site', 'preview', 'auth', 'admin', 'www', 'images', 'static'] as const` | Slugs blocked from `Tenant` registration and excluded from root-domain `/site/<slug>` rewrites       |
| `ROOT_PLATFORM_PREFIXES`       | `['/login', '/register', '/onboarding', '/dashboard', '/site', '/preview'] as const`                                                                                      | Flat root-domain platform prefixes bypassing both `next-intl` middleware and `/site/<slug>` rewrites |
| `MARKETING_PATHS`              | `['/', '/help', '/terms', '/privacy'] as const`                                                                                                                           | Unprefixed default-locale marketing paths paired with `/en*` and `/id*` for `next-intl` middleware   |
| `TENANT_SLUG_REGEX`            | `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`                                                                                                                                            | Valid single-label subdomain and single-segment `Tenant` slug format                                 |
| `STATIC_ASSET_EXTENSION_REGEX` | `/\.(?:svg\|png\|jpg\|jpeg\|gif\|webp\|avif\|ico\|woff\|woff2\|ttf\|css\|js\|map\|txt\|xml\|webmanifest)$/i`                                                              | Static asset extension matcher mirrored between `config.matcher` and `proxy()`                       |

### Shared consumer contract

1. **`src/proxy.ts`**: Imports `RESERVED_SLUGS`, `ROOT_PLATFORM_PREFIXES`, `TENANT_SLUG_REGEX`, and `STATIC_ASSET_EXTENSION_REGEX` to classify root-domain paths, validate subdomain labels, and mirror static exclusions inside `proxy()`.
2. **`GET /api/onboarding/slug-availability`**: Validates the queried `slug` against `TENANT_SLUG_REGEX` and `RESERVED_SLUGS` before querying `organization.slug` and returns `{ available: false }` for any reserved or invalid slug (IP-rate-limited for pre-auth `Business Setup` per `ADR-0021`).
3. **`createStoreOnboardingAction` in `src/features/auth/actions.ts`**: Rejects any normalized `slug` present in `RESERVED_SLUGS` with a field error before querying or inserting into `organization`. This blocks direct Server Action calls from claiming platform routes.

---

## 3. `config.matcher` and early request exclusions

### Verified Next.js 16 `config.matcher`

Configure `src/proxy.ts` with the exact Next.js 16 `matcher` pattern below:

```ts
export const config = {
  matcher: [
    '/((?!api(?:/|$)|_next/static(?:/|$)|_next/image(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|manifest\\.webmanifest$|images(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|css|js|map|txt|xml|webmanifest)$).*)',
  ],
}
```

### Design invariants for exclusions

1. **Boundary-safe prefix exclusions**: Every directory exclusion uses `(?:/|$)` rather than bare prefix matching. Paths such as `/api-kopi` or `/images-store` continue matching `proxy()` as `Tenant` slugs, while `/api`, `/api/*`, `/images`, `/images/*`, `/_next/static/*`, and `/_next/image/*` are excluded.
2. **No proxy body buffering on `/api/*`**: Excluding `api(?:/|$)` in `config.matcher` ensures Next.js does not buffer 5 MB multipart uploads on `/api/storage/upload` or raw webhook payloads on `/api/midtrans/notification`.
3. **Mirrored in-function guards inside `proxy()`**: Direct unit and integration calls `proxy(request)` bypass Next.js `config.matcher`. Place early pass-through checks at the top of `proxy()` returning `NextResponse.next()` for:
   - `pathname === '/api' || pathname.startsWith('/api/')` so API calls on root domains, `<slug>.meracikweb.id`, and custom domains pass directly to their Route Handlers without `/site/...` rewrites.
   - `pathname === '/_next' || pathname.startsWith('/_next/')`, `pathname === '/images' || pathname.startsWith('/images/')`, exact `/favicon.ico`, `/robots.txt`, `/sitemap.xml`, and `/manifest.webmanifest`.
   - `STATIC_ASSET_EXTENSION_REGEX.test(pathname)` and dotted path segments such as `/wp-login.php` or `/.env`, where any segment starts with `.` or the final segment contains a dot, so scanner probes pass through to Next.js `404` without querying `Tenant` records.
4. **Handler-level `/api/*` authorization**: Authenticated API routes enforce authorization through `requireActiveTenantContext()`, `getSession()`, or Midtrans SHA-512 signature verification and return JSON `401` or `403`, while pre-auth `Business Setup` lookup endpoints (`POST /api/onboarding/resolve-maps-link` and `GET /api/onboarding/slug-availability`) enforce Upstash IP rate limits (`ADR-0021`).

---

## 4. Host resolution and canonicalization rules

### Host parsing and validation

1. Resolve `baseDomain` from `env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id'`.
2. Read `rawHost = request.headers.get('host') || request.nextUrl.host || ''`. Never read unvalidated `x-forwarded-host`. Ignoring that header prevents host spoofing across tenants.
3. Strip ports without corrupting IPv6 literals:
   - If `rawHost` begins with `[`, extract the bracketed host before `]` and verify optional `:port` digits after `]`.
   - Otherwise strip `:port` when present after the hostname.
4. Trim whitespace, lowercase the extracted hostname, and strip a single trailing DNS dot only if present before domain matching.
5. Reject empty hosts or malformed hostnames that fail `/^[a-z0-9.-]+$/`, contain consecutive dots `..`, or start or end with `.` or `-`, unless the parsed host equals IPv6 loopback `::1`. Return HTTP `400` on invalid hosts.

### Host classification matrix

| Host example                                         | Category                                       | Behavior                                                        | Target URL or status                                           |
| :--------------------------------------------------- | :--------------------------------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------- |
| `meracikweb.id`                                      | Apex `baseDomain`                              | Root-domain classification                                      | Platform route or `/site/<slug>`                               |
| `www.meracikweb.id`                                  | `www.` on `baseDomain`                         | Permanent redirect to apex preserving `pathname` and `search`   | HTTP `308` to `${protocol}//${baseDomain}${pathname}${search}` |
| `localhost`, `127.0.0.1`, `[::1]`                    | Local loopback                                 | Root-domain classification                                      | Platform route or `/site/<slug>`                               |
| `kopisenja.localhost`                                | Single-label `.localhost`                      | Tenant subdomain rewrite preserving `pathname` and `search`     | Rewrite to `/site/kopisenja${rewritePath}${search}`            |
| `kopisenja.meracikweb.id`                            | Single-label `*.${baseDomain}`                 | Tenant subdomain rewrite when label matches `TENANT_SLUG_REGEX` | Rewrite to `/site/kopisenja${rewritePath}${search}`            |
| `www.kopisenja.meracikweb.id` or `a.b.meracikweb.id` | Multi-level `*.${baseDomain}` or `*.localhost` | Rejected multi-level subdomain                                  | HTTP `404`                                                     |
| `kopisenja.com`                                      | Custom apex domain                             | Custom domain rewrite preserving `pathname` and `search`        | Rewrite to `/site/kopisenja.com${rewritePath}${search}`        |
| `www.kopisenja.com`                                  | `www.` custom domain                           | Strip `www.` internally with no redirect                        | Rewrite to `/site/kopisenja.com${rewritePath}${search}`        |
| `bad host` or `foo@bar`                              | Malformed host                                 | Reject before routing                                           | HTTP `400`                                                     |

Notes on redirect protocol and `rewritePath`:

- When issuing the `308` redirect from `www.${baseDomain}`, preserve `request.nextUrl.protocol` in local or test requests for `http:` or `https:`, or use `https:` when `NODE_ENV === 'production'`.
- Define `rewritePath` as `pathname === '/' ? '' : pathname` so `kopisenja.meracikweb.id/` rewrites to `/site/kopisenja` and `kopisenja.meracikweb.id/products` rewrites to `/site/kopisenja/products` while keeping `url.search` intact.
- Return `404` if a single-label subdomain under `baseDomain` or `localhost` fails `TENANT_SLUG_REGEX` or belongs to `RESERVED_SLUGS` when reserved subdomains such as `admin.meracikweb.id` are requested, while note that `www.${baseDomain}` already triggers the `308` redirect before subdomain checks.
- Tenant subdomains (`kopisenja.meracikweb.id/en`) and custom domains (`kopisenja.com/en`) rewrite directly to `/site/<slug>/en` and never invoke `next-intl` middleware.

---

## 5. Root-domain route classification and optimistic `/dashboard` edge check

Once `proxy()` confirms the request targets a root domain (`meracikweb.id`, `localhost`, `127.0.0.1`, or `[::1]`) and clears Section 3 early exclusions, classify paths in this exact order:

1. **Optimistic `/dashboard` edge gate**: Match `pathname === '/dashboard' || pathname.startsWith('/dashboard/')`. Call `getSessionCookie(request)` from `better-auth/cookies`. When no cookie is present, redirect to `/login` via `NextResponse.redirect(new URL('/login', request.url))`. When a cookie is present, return `NextResponse.next()` and rely on `DashboardGuard` calling `requireActiveTenantContext()` for database session validation and `Tenant` lookup. Never invoke `next-intl` middleware.
2. **`/preview` and `/preview/*` headers**: Match `pathname === '/preview' || pathname.startsWith('/preview/')`. Return `NextResponse.next()` with `Content-Security-Policy: frame-ancestors 'self'` and `X-Robots-Tag: noindex, nofollow`. Never rewrite `/preview/*` to `/site/*` and never invoke `next-intl` middleware.
3. **Flat platform routes**: Match any remaining prefix in `ROOT_PLATFORM_PREFIXES` (`/login`, `/register`, `/onboarding`, `/site`) where `pathname === prefix` or `pathname.startsWith(prefix + '/')`. Return `NextResponse.next()`, bypassing `next-intl` middleware completely.
4. **Bilingual marketing routes via `next-intl` middleware**: Match `/`, `/help`, `/terms`, `/privacy`, `/en`, `/en/help`, `/en/terms`, `/en/privacy`, `/id`, or `/id/*` (`pathname === '/id' || pathname.startsWith('/id/')`). Delegate to `createMiddleware(routing)` from `src/i18n/routing.ts` configured with `locales: ['id', 'en']`, `defaultLocale: 'id'`, `localePrefix: 'as-needed'`, and `localeDetection: false`. It rewrites `/`, `/help`, `/terms`, and `/privacy` internally to `/id`, `/id/help`, `/id/terms`, and `/id/privacy`, passes `/en*` through to `(marketing)/[locale]`, redirects explicit `/id*` paths to unprefixed equivalents, and emits `hreflang` `Link` headers without reading `Accept-Language` or `NEXT_LOCALE`.
5. **Single-segment `Tenant` slug fallback**: Match `pathname` against `/^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/`. If the captured slug is not in `RESERVED_SLUGS` (which blocks `'id'` and `'en'`), rewrite internally to `/site/${slug}${search}` and bypass `next-intl` middleware.
6. **Multi-segment and invalid root path pass-through**: Any remaining path such as `/unknown/nested` or `/UpperCase` returns `NextResponse.next()` so Next.js renders its `404` response via `src/app/global-not-found.tsx`.

### Root-domain route map

| Path pattern                                          | App Router owner                                                    | `proxy()` outcome                                                                             | Auth enforcement                                           |
| :---------------------------------------------------- | :------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| `/`, `/help`, `/terms`, `/privacy`                    | `(marketing)/[locale]/{page,help/page,terms/page,privacy/page}.tsx` | `next-intl` middleware rewrite to `/id/...` with `hreflang` headers                           | Public static routes; `/help` checks optional session      |
| `/en`, `/en/help`, `/en/terms`, `/en/privacy`         | `(marketing)/[locale]/{page,help/page,terms/page,privacy/page}.tsx` | `next-intl` middleware pass-through with `hreflang` headers                                   | Public static routes; `/en/help` checks optional session   |
| `/id`, `/id/*`                                        | `(marketing)/[locale]/...`                                          | `next-intl` middleware redirect to unprefixed `/` or `/*` per `localePrefix: 'as-needed'`     | Public redirect                                            |
| `/login`, `/register`, `/onboarding`, `/onboarding/*` | `(auth)/{login,register,onboarding}/page.tsx`                       | `NextResponse.next()`, bypasses `next-intl`                                                   | Page-level session and `Tenant` checks                     |
| `/dashboard`, `/dashboard/*`                          | `(dashboard)/(workspace)/*`, `(dashboard)/dashboard/editor`         | Redirect to `/login` if cookie missing; else `NextResponse.next()`, bypasses `next-intl`      | `DashboardGuard` calls `requireActiveTenantContext()`      |
| `/preview/[tenantSlug]`                               | `(storefront)/preview/[tenantSlug]/page.tsx`                        | `NextResponse.next()` with CSP `frame-ancestors 'self'` and `X-Robots-Tag: noindex, nofollow` | Page calls `requireActiveTenantContext()` and matches slug |
| `/site/[slug]`, `/site/*`                             | `(storefront)/site/[slug]/page.tsx`                                 | `NextResponse.next()`, bypasses `next-intl`                                                   | Public published `Storefront` loader                       |
| `/api/*`                                              | `src/app/api/*`                                                     | Excluded by `config.matcher` and `proxy()` pass-through                                       | Handler-level session, `Tenant`, or Midtrans HMAC          |
| `/<single-slug>` outside `RESERVED_SLUGS`             | `(storefront)/site/[slug]/page.tsx`                                 | Rewrite to `/site/<single-slug>${search}`, bypasses `next-intl`                               | Public published `Storefront` loader                       |
| `/<multi>/<segment>` or retired `/demo`, `/checkout`  | Next.js `404` via `global-not-found.tsx`                            | `NextResponse.next()`                                                                         | Next.js returns `404`                                      |

---

## 6. Owner-authenticated `/preview/[tenantSlug]` contract

`src/app/(storefront)/preview/[tenantSlug]/page.tsx` restricts draft `Storefront` previews strictly to the owning authenticated `Merchant`:

1. **`PreviewPage({ params })`**:
   - Calls `const { currentTenant } = await requireActiveTenantContext()`, which redirects unauthenticated users to `/login` and users without a `Tenant` to `/onboarding`.
   - Verifies `currentTenant.slug === tenantSlug`. When slugs differ, calls `notFound()`.
   - Calls `await getStorefrontDraftDataBySlug(tenantSlug)` and invokes `notFound()` if no data returns.
   - Renders `<StorefrontPreviewClient ... />` with serialized `categories`, `config`, `products`, and `tenant` props (embedded both inside `Storefront Editor` and inside the post-auth `Draft Preview` launch step per `ADR-0021`).
2. **`generateMetadata({ params })`**:
   - Calls `const context = await resolveActiveTenantContext()` without redirecting inside metadata generation.
   - If `context.status !== 'authenticated'` or `context.currentTenant.slug !== tenantSlug`, returns `{ title: 'Storefront Not Found', robots: { follow: false, index: false } }` so unauthenticated callers or other merchants never learn whether a draft slug exists.
   - When ownership matches, loads `getStorefrontDraftDataBySlug(tenantSlug)` and returns ``{ title: `Preview: ${data.tenant.name}`, robots: { follow: false, index: false } }``.
3. **Header enforcement**: `src/proxy.ts` adds `Content-Security-Policy: frame-ancestors 'self'` and `X-Robots-Tag: noindex, nofollow` on `/preview/*` so `Storefront Editor` at `/dashboard/editor` embeds `/preview/[tenantSlug]` in a same-origin iframe while external framing and search indexing stay blocked.

---

## 7. Clean-slate `src/lib/auth/server.ts` and `src/lib/env.ts` contract

### `src/lib/auth/server.ts`

1. **Remove middleware shim**: Delete `auth.middleware()`, `middleware` from `BetterAuthServer`, and imports of `getSessionCookie`, `NextRequest`, and `NextResponse`. Keep `getSession` and `requireAuth` cached via React `cache()`.
2. **Sync `organization.additionalFields` with `#56`, `#58`, and `#66`**:
   - Keep `address`, `category`, `city`, `customDomain`, `domainActiveUntil`, `googleMapsUrl`, `operatingHours`, `phone`, `siteActiveUntil`, and `status` with `defaultValue: 'draft'`.
   - Add `businessType: { type: 'string', required: false }`.
   - Add `googlePlaceId: { type: 'string', required: false }`.
   - Add `googlePlaceTypes: { type: 'json', required: false }`.
   - Add `transactionIntent: { type: 'string', defaultValue: 'direct_order', required: false }`.
   - Add `defaultLocale: { type: 'string', defaultValue: 'id', required: false }` per `ADR-0014` (`#66`).
   - Update `packageTier: { type: 'string', required: false }` with no `defaultValue: 'free'` per `ADR-0011`.
3. **Loopback guard in `getSessionCookieDomain(nodeEnv, baseDomain)`**:
   - In `development`, return `'localhost'`.
   - In `production`, read `domain = baseDomain ?? env.NEXT_PUBLIC_BASE_DOMAIN`, normalize lowercase and strip any port, check whether the host is `localhost`, ends with `.localhost`, equals `127.0.0.1`, or equals `[::1]` or `::1`, and return `undefined` for loopback hosts so local production builds do not emit `Domain=.localhost`. Otherwise return ``domain.startsWith('.') ? domain : `.${domain}` ``.
   - In `test` or when `domain` is empty, return `undefined`.
   - Scoping production session cookies to `.meracikweb.id` isolates Better Auth cookies from custom domains such as `kopisenja.com`. That scope prevents cross-domain session leakage.
4. **Configured `trustedOrigins`**: Configure `trustedOrigins` in `betterAuth` from `env.BETTER_AUTH_URL` and `env.NEXT_PUBLIC_BASE_DOMAIN`, covering `https://${baseDomain}` and `https://www.${baseDomain}` plus `http://localhost:3000` outside production when `BETTER_AUTH_URL` is local.
5. **Test-only fallback secrets and OAuth placeholders**: Gate `secret` and Google OAuth fallback strings in `src/lib/auth/server.ts` strictly to `process.env.NODE_ENV === 'test'`. Outside `test`, read `env.BETTER_AUTH_SECRET`, `env.GOOGLE_CLIENT_ID`, and `env.GOOGLE_CLIENT_SECRET` directly without hardcoded fallback credentials.
6. **Localized MeracikWeb email branding**:
   - Render `sendResetPassword`, `sendVerificationEmail`, `sendOtpEmail`, and `sendMagicLinkEmail` in `src/lib/auth/server.ts` and `src/lib/email/resend.ts` through `use-intl/core` (`createTranslator`) with `'id' | 'en'` MeracikWeb templates, defaulting to `'id'`.
   - Use Indonesian default subjects (`'Reset kata sandi Anda - MeracikWeb'` and `'Verifikasi alamat email Anda - MeracikWeb'`) when locale is `'id'`, and English subjects (`'Reset your password - MeracikWeb'` and `'Verify your email address - MeracikWeb'`) when locale is `'en'`.
   - Default `appName = 'MeracikWeb'` in `sendOtpEmail` and `sendMagicLinkEmail`.

### `src/lib/env.ts` and companion defaults

1. Update `EMAIL_FROM` default in `src/lib/env.ts` to `'MeracikWeb <noreply@meracikweb.id>'`.
2. Remove `.default('test_better_auth_secret_at_least_32_characters_long')` from `BETTER_AUTH_SECRET` in `src/lib/env.ts` so non-test environments require an explicit secret at least 32 characters long while `skipValidation` still covers `NODE_ENV === 'test'`, `lint`, and `knip`.
3. Replace `'growfin.my.id'` fallback strings with `'meracikweb.id'` in `src/proxy.ts`, `src/features/storefront/utils/seo.ts`, `src/features/billing/invoice.ts` alongside `env.EMAIL_FROM`, and `.env.example` with `NEXT_PUBLIC_BASE_DOMAIN=meracikweb.id`.

---

## 8. Implementation and test migration scope boundaries

### Module boundaries

- **New modules**:
  - `src/lib/config/routing.ts`, exporting `RESERVED_SLUGS`, `ROOT_PLATFORM_PREFIXES`, `MARKETING_PATHS`, `TENANT_SLUG_REGEX`, and `STATIC_ASSET_EXTENSION_REGEX`
  - `src/i18n/routing.ts`, exporting `next-intl` `routing` (`defineRouting`) for root-domain marketing routes
  - `src/proxy.ts`
  - `src/lib/auth/server.ts`
  - `src/lib/env.ts`
  - `src/lib/email/resend.ts`
  - `src/app/(storefront)/preview/[tenantSlug]/page.tsx`
  - `src/app/api/onboarding/slug-availability/route.ts`, consuming `RESERVED_SLUGS` and `TENANT_SLUG_REGEX`
  - `src/features/auth/actions.ts`, enforcing `RESERVED_SLUGS` inside `createStoreOnboardingAction`
  - `src/features/dashboard/components/dashboard-overview.tsx`, replacing the `/demo/${tenant.slug}` fallback with `/preview/${tenant.slug}`
  - `src/features/storefront/utils/seo.ts`, defaulting to `meracikweb.id`
  - `src/features/billing/invoice.ts`, defaulting to `meracikweb.id` and `env.EMAIL_FROM`
  - `.env.example`, setting `NEXT_PUBLIC_BASE_DOMAIN=meracikweb.id`

### Test migration scope

1. **Move and rewrite `tests/integration/subdomain-routing.spec.ts` to `tests/integration/storefront/subdomain-routing.spec.ts`**:
   - Verify `meracikweb.id` default `baseDomain`, `www.meracikweb.id` HTTP `308` redirect preserving path and query string, single-label `<slug>.meracikweb.id` and `<slug>.localhost` rewrites, subdomain `<slug>.meracikweb.id/en` and custom-domain `<customDomain>/en` tenant rewrite isolation without `next-intl` interception, HTTP `404` on multi-level `www.<slug>.meracikweb.id` and `a.b.meracikweb.id`, `<customDomain>` and `www.<customDomain>` internal `www.` strip, HTTP `400` on malformed `host` headers, IPv6 `[::1]:3000` root-domain handling, single-segment root slug rewrites, multi-segment root path `NextResponse.next()` pass-through, and ignoring spoofed `x-forwarded-host` headers.
2. **Update `tests/integration/storefront/proxy.spec.ts`**:
   - Remove retired `/demo`, `/checkout`, and `auth.middleware` expectations.
   - Verify `/dashboard` and `/dashboard/products` redirect to `/login` when no Better Auth session cookie is present, pass through when a cookie exists, and bypass `next-intl`.
   - Verify `/api/*` passes through untouched on root domains, `<slug>.meracikweb.id`, and `<customDomain>`.
   - Verify `/`, `/help`, `/terms`, and `/privacy` rewrite via `next-intl` middleware to `/id`, `/id/help`, `/id/terms`, and `/id/privacy` with `localeDetection: false`, `/en`, `/en/help`, `/en/terms`, and `/en/privacy` pass through cleanly, and `/id` and `/id/help` redirect to `/` and `/help`.
   - Verify `'id'` and `'en'` in `RESERVED_SLUGS` are rejected by slug availability and onboarding validation and never rewrite to `/site/id` or `/site/en`.
   - Verify `/login`, `/register`, `/onboarding`, `/site/*`, and single-segment tenant slugs bypass `next-intl` middleware completely.
   - Verify `/preview/<slug>` sets `Content-Security-Policy: frame-ancestors 'self'` and `X-Robots-Tag: noindex, nofollow` and bypasses `next-intl`.
   - Verify scanner paths `/wp-login.php` and `/.env` pass through without `/site/*` rewrites.
   - Verify `config.matcher` regex directly: confirm `/api/*`, `/_next/static/*`, `/_next/image/*`, `/images/*`, `/favicon.ico`, `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, and `.png`/`.svg`/`.woff2` URLs are excluded while `/api-kopi` and `/images-store` still match.
3. **Update `tests/integration/storefront/storefront-preview-route.spec.ts`**:
   - Verify `/preview/<slug>` proxy headers `Content-Security-Policy` and `X-Robots-Tag`.
   - Mock `requireActiveTenantContext` and `resolveActiveTenantContext` to verify matching owner renders `StorefrontPreviewClient` and generates `Preview: <name>` metadata, while unauthenticated callers trigger `requireActiveTenantContext()` redirect to `/login`, authenticated users owning a different `Tenant` trigger `notFound()` in `PreviewPage`, and both return non-leaky `Storefront Not Found` metadata in `generateMetadata`.
4. **Update `tests/integration/auth/cookie-domain.spec.ts`**:
   - Verify `getSessionCookieDomain('production', 'meracikweb.id')` returns `'.meracikweb.id'`.
   - Verify `getSessionCookieDomain('production', 'localhost')`, `'localhost:3000'`, `'127.0.0.1'`, and `'[::1]'` return `undefined`.
   - Verify `getSessionCookieDomain('development', 'meracikweb.id')` returns `'localhost'`.
   - Verify `getSessionCookieDomain('test', 'meracikweb.id')` returns `undefined`.
