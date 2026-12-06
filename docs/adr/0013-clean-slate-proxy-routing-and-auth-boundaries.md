# 0013. Clean-slate proxy routing and auth boundaries

> Status: Accepted. The retirement of `/demo` in §5 is reversed by [ADR-0015](./0015-blueprint-lifecycle-restoration-on-v1-architecture.md) (public demo route for unclaimed tenants).

MeracikWeb replaces the combined authentication and routing proxy in `src/proxy.ts` with a pure host router, optimistic `/dashboard` edge gate, and shared routing registry in `src/lib/config/routing.ts`. It retires `auth.middleware()` and `publicRoutes` from `src/lib/auth/server.ts`, excludes `/api/*` and static assets from `config.matcher` and `proxy()`, requires `Tenant` ownership on `/preview/[tenantSlug]`, standardizes host canonicalization on `meracikweb.id`, and synchronizes `src/lib/auth/server.ts` and `src/lib/env.ts` with version 1 schemas and branding.

## Context

Inspection of `src/proxy.ts`, `src/lib/auth/server.ts`, `src/lib/env.ts`, and `src/app/(storefront)/preview/[tenantSlug]/page.tsx` surfaced seven structural defects:

1. `auth.middleware()` in `src/lib/auth/server.ts` intercepts every route outside `publicRoutes` and returns a `307` redirect to `/login` when no session cookie exists. Because `publicRoutes` lists only `/api/generate`, unauthenticated requests to `/api/midtrans/notification`, `/api/analytics/track`, `/api/checkout`, `/api/storage/*`, and `/api/onboarding/*` receive HTTP `307` redirects instead of JSON `401`, `403`, or Midtrans signature verification responses.
2. `src/proxy.ts` rewrites every non-root-domain request, including `<slug>.meracikweb.id/api/*` and `<customDomain>/api/*`, to `/site/<host>/api/*`. That rewrite breaks storefront beacons to `/api/analytics/track` and blocks API calls on tenant hosts.
3. `config.matcher` in `src/proxy.ts` excludes only `_next/static`, `_next/image`, and `favicon.ico`. Requests for `public/images/*`, `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, static file extensions, and scanner paths such as `/wp-login.php` or `/.env` pass into `proxy()` and rewrite to `/site/<path>`. Those rewrites trigger needless `Tenant` lookups.
4. `src/proxy.ts` passes `/preview/*` through `publicRoutes` without authentication, and `src/app/(storefront)/preview/[tenantSlug]/page.tsx` loads `getStorefrontDraftDataBySlug(tenantSlug)` without checking ownership. Anyone who guesses a `Tenant` slug can inspect unpublished draft `Merchant Content` and pricing.
5. `src/proxy.ts` lacks host validation, does not redirect `www.meracikweb.id`, allows multi-level `*.meracikweb.id` subdomains, lists retired `/demo` and `/checkout` routes in `RESERVED_PATHS`, omits `/help`, `/terms`, and `/privacy`, and duplicates reserved slug lists outside onboarding handlers.
6. `src/proxy.ts`, `src/features/storefront/utils/seo.ts`, `src/features/billing/invoice.ts`, `src/lib/env.ts`, `src/lib/email/resend.ts`, and `.env.example` still default to `'growfin.my.id'` and `'Growfin Digital'` instead of `'meracikweb.id'` and `'MeracikWeb'`.
7. `src/lib/auth/server.ts` declares `packageTier` with `defaultValue: 'free'` instead of nullable draft state from `ADR-0011`, omits `#56` fields on `organization.additionalFields`, emits `Domain=.localhost` in `getSessionCookieDomain()` when `NODE_ENV === 'production'` runs on loopback hosts, and falls back unconditionally to a hardcoded test `secret` outside `NODE_ENV === 'test'`.

## Decision

1. **Pure routing `src/proxy.ts` and explicit auth boundaries**.
   Retire `auth.middleware()` and `publicRoutes` from `src/lib/auth/server.ts`. Keep `src/proxy.ts` strictly responsible for host normalization, route classification, `/preview/*` security headers, and an optimistic edge cookie check using `getSessionCookie(request)` scoped to `/dashboard` and `/dashboard/*`. Missing cookies on `/dashboard` redirect to `/login`, while `DashboardGuard` calls `requireActiveTenantContext()` as the authoritative database session and `Tenant` check. Every `/api/*` handler enforces its own auth through `requireActiveTenantContext()`, `getSession()`, or Midtrans HMAC verification, and emits JSON `401` or `403`. Scope platform session cookies to `.meracikweb.id` so custom domains never receive platform auth cookies.

2. **Exclude `api` and static assets in `config.matcher` and mirror guards inside `proxy()`**.
   Use a verified Next.js 16 `config.matcher` that excludes `api`, `_next/static`, `_next/image`, `favicon.ico`, `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, `images`, and static file extensions with exact boundary groups `(?:/|$)` so storefront slugs such as `/api-kopi` and `/images-store` still match. Excluding `api` prevents Next.js from buffering 5 MB multipart uploads on `/api/storage/upload` and webhook bodies on `/api/midtrans/notification`. Mirror both the `/api` exclusion and the static-file or dotted-extension guard at the top of `proxy()` returning `NextResponse.next()`, so direct Vitest `proxy(request)` invocations match runtime behavior and scanner probes such as `/wp-login.php` or `/.env` pass through without `/site/*` rewrites.

3. **Owner-authenticated `/preview/[tenantSlug]` with framing and indexing controls**.
   Keep `/preview/*` unrewritten in `src/proxy.ts` with `Content-Security-Policy: frame-ancestors 'self'` and `X-Robots-Tag: noindex, nofollow`. Enforce authenticated `Tenant` ownership inside `src/app/(storefront)/preview/[tenantSlug]/page.tsx`: call `requireActiveTenantContext()` in `PreviewPage` and `resolveActiveTenantContext()` in `generateMetadata`, require `currentTenant.slug === tenantSlug`, and invoke `notFound()` when unauthenticated or mismatched.

4. **Canonical host normalization on `meracikweb.id`**.
   Set default `baseDomain` to `'meracikweb.id'` across `src/proxy.ts`, `src/features/storefront/utils/seo.ts`, `src/features/billing/invoice.ts`, and `.env.example`. Parse `request.headers.get('host') || request.nextUrl.host || ''` without reading unvalidated `x-forwarded-host`, handle bracketed IPv6 `[::1]:port` and `host:port` safely, lowercase the hostname, and return HTTP `400` if the hostname fails `/^[a-z0-9.-]+$/` outside IPv6 loopback `::1`. Redirect `www.${baseDomain}` to `${baseDomain}${pathname}${search}` with HTTP `308`. Strip `www.` internally when rewriting custom domains such as `www.kopisenja.com` to `/site/kopisenja.com`. Allow only single-label `*.${baseDomain}` and `*.localhost` matching `^[a-z0-9-]+$`, and return HTTP `404` for multi-level `*.${baseDomain}` subdomains including `www.<slug>.meracikweb.id`.

5. **Root-domain route classification and single-segment slug fallback**.
   Retire `/demo` and `/checkout`. Define `ROOT_PLATFORM_PREFIXES` for exact `/` plus `/help`, `/terms`, `/privacy`, `/login`, `/register`, `/onboarding`, `/dashboard`, `/site`, and `/preview`. Rewrite root-domain paths to `/site/<slug>` only when the pathname matches the single-segment slug pattern `/^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/` outside `RESERVED_SLUGS`. Multi-segment unknown paths fall through with `NextResponse.next()` to Next.js `404`.

6. **Shared routing registry in `src/lib/config/routing.ts`**.
   Centralize `RESERVED_SLUGS`, `ROOT_PLATFORM_PREFIXES`, `TENANT_SLUG_REGEX`, and `STATIC_ASSET_EXTENSION_REGEX` in `src/lib/config/routing.ts`. Share `RESERVED_SLUGS` across `src/proxy.ts`, `GET /api/onboarding/slug-availability`, and `createStoreOnboardingAction` so onboarding rejects every reserved platform segment before persistence. Consolidate `tests/integration/subdomain-routing.spec.ts` into `tests/integration/storefront/subdomain-routing.spec.ts` alongside `proxy.spec.ts` per `ADR-0008`.

7. **Clean-slate `src/lib/auth/server.ts` and `src/lib/env.ts`**.
   Remove `auth.middleware()`, `getSessionCookie`, `NextRequest`, and `NextResponse` from `src/lib/auth/server.ts`. Sync Better Auth `organization.additionalFields` with `#56` and `#58` by adding `businessType`, `googlePlaceId`, `googlePlaceTypes`, and `transactionIntent` with `defaultValue: 'direct_order'`, and making `packageTier` nullable without `defaultValue: 'free'`. Update `EMAIL_FROM` in `src/lib/env.ts` to `'MeracikWeb <noreply@meracikweb.id>'` and update auth email subjects and templates to `MeracikWeb`. Guard `getSessionCookieDomain(nodeEnv, baseDomain)` so loopback or port-suffixed local hosts never emit `Domain=.localhost` in production builds. Configure `trustedOrigins` in `betterAuth` from `BETTER_AUTH_URL` and `NEXT_PUBLIC_BASE_DOMAIN`, and restrict test fallback secrets and OAuth placeholders strictly to `NODE_ENV === 'test'`.

## Considered options

- **Keep `auth.middleware()` and expand `publicRoutes`**. Rejected because coupling Better Auth cookies to `publicRoutes` in `src/proxy.ts` still forces `307` redirects on unlisted `/api/*` handlers, buffers upload bodies when `api` stays in `config.matcher`, and splits route exemptions across two files.
- **Run full `getSession()` database checks inside `src/proxy.ts`**. Rejected because executing a PostgreSQL lookup inside `proxy()` adds latency to every storefront and marketing request and duplicates `DashboardGuard`.
- **Keep `/preview/[tenantSlug]` unauthenticated by relying on draft obscurity**. Rejected because `Tenant` slugs are public identifiers on `.meracikweb.id`. An unauthenticated preview route exposes unpublished catalogs and theme drafts to anyone who visits `/preview/<slug>`.
- **Rewrite `www.meracikweb.id` internally instead of issuing HTTP `308`**. Rejected because serving identical marketing pages on both `www.meracikweb.id` and `meracikweb.id` fragments canonical URLs, whereas HTTP `308` consolidates platform traffic onto the apex domain while preserving request method and path.

## Consequences

- API endpoints handle authentication and authorization locally and return JSON `401` or `403` without proxy interference or request-body buffering.
- Platform branding and host routing align cleanly around `meracikweb.id` and remove stale `growfin.my.id`, `/demo`, and `/checkout` references.
- Draft `Storefront` previews remain restricted to the owning `Merchant`, while live published storefronts on `<slug>.meracikweb.id`, `<customDomain>`, and `meracikweb.id/<slug>` route deterministically.
- Sharing `src/lib/config/routing.ts` guarantees that `Tenant` slug validation during onboarding matches `src/proxy.ts` classification rules.
