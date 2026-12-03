# 0016. Serverless rate limiting, Better Auth secondary storage, and Next.js caching

> Status: Accepted

MeracikWeb adopts `@upstash/ratelimit` (`2.2.4`) and `@upstash/redis` (`1.41.1`) over HTTPS REST as a single shared store for API rate limiting, ephemeral Google Maps lookup caching, and Better Auth `secondaryStorage`, paired with centralized trusted client IP extraction and deterministic Next.js 16 `cacheTag` invalidation.

## Context

Three runtime surfaces relied on process-local `Map` state that resets on serverless cold starts and fails to coordinate across concurrent instances:

1. `src/features/analytics/track.ts:19-41` uses an unbounded `rateLimitMap` (`60 req / 60s`) and reads leftmost `x-forwarded-for?.split(',')[0]`, allowing proxy header spoofing to bypass limits and inflate `Unique Daily Visits`.
2. `src/features/generator/onboarding-lookup.ts:58-107` tracks a 500-entry `lookupCache` and per-user `userRequestTimestamps` array in memory, losing cross-instance protection for Google Places Enterprise lookups.
3. `src/lib/auth/server.ts:121-232` omits Better Auth `secondaryStorage` and `advanced.ipAddress`, leaving `/api/auth/*` rate limits on Better Auth's in-memory `Map` and reading untrusted `x-forwarded-for`.

Meanwhile, `POST /api/generate`, `GET /api/onboarding/slug-availability`, `POST /api/checkout`, `POST /api/checkout/verify`, `POST /api/storage/upload`, and `POST /api/storage/delete` lacked rate limits altogether. `next.config.ts:15` enables `cacheComponents: true` (deprecating Edge Runtime and disallowing legacy `@neshca/cache-handler` `< 15` adapters), `src/db/index.ts:23` caps Neon `pg` `Pool` at `max: 5` in production, and `src/features/storefront/loader.ts:39,63` attaches `cacheTag('storefront-${slugOrDomain}')` without matching `updateTag` or `revalidateTag` calls in mutation paths.

## Decision

1. **Standardize on `@upstash/ratelimit` (`2.2.4`) and `@upstash/redis` (`1.41.1`) via `src/lib/redis.ts` and `src/lib/rate-limit.ts`**.
   Use Upstash's HTTPS REST transport with `retry: { retries: 1, backoff: () => 100 }` and a `1,000` ms command/limiter timeout so rate checks avoid TCP/TLS connection exhaustion and fail fast before background retries outlive the timeout. Keep `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` optional in `src/lib/env.ts` so local dev, CI, and Vitest degrade cleanly to bounded per-isolate `Map` fallbacks without external credentials. Schedule returned `pending` promises via `after()` from `next/server` (guarded when invoked outside a Next.js request context in tests).

2. **Apply endpoint-specific rate limits and outage fallbacks**:
   - **Fail-open on low-risk and billing endpoints**: `POST /api/analytics/track` (`60 req / 60s` per IP, `fixedWindow` + `ephemeralCache`), `GET /api/onboarding/slug-availability` (`60 req / 60s` per `userId`, `fixedWindow` + `ephemeralCache`), `POST /api/checkout` (`10 req / 60s` per `tenantId`, `slidingWindow`), `POST /api/checkout/verify` (`30 req / 60s` per `tenantId`, `slidingWindow`), and `POST /api/storage/upload` plus `delete` (`30 req / 60s` per `tenantId`, `slidingWindow`).
   - **Bounded per-isolate in-memory fallback on cost-bearing endpoints**: `POST /api/onboarding/resolve-maps-link` (`15 req / 60s` per `userId`, `slidingWindow`) falls back to `15 req / 60s` per isolate, and `POST /api/generate` (`5 req / 10m` and `20 req / 24h` per `tenantId`, `slidingWindow`) falls back to a strict `2 req / 60s` per isolate during Redis outages.
   - **No IP rate limit on signed webhooks**: `POST /api/midtrans/notification` continues relying on cryptographic SHA-512 signature verification and idempotent state updates so webhook retries are never rejected with HTTP `429`.

3. **Centralize client IP parsing in `src/lib/http/client-ip.ts` (`getTrustedClientIp`)**.
   Read platform-authoritative headers (`x-vercel-forwarded-for`, `x-real-ip`) or parse `x-forwarded-for` right-to-left excluding `TRUSTED_PROXIES`, strip ports, unwrap `::ffff:` IPv4-mapped prefixes, normalize IPv6 addresses to `/64` subnets for rate-limit keys, and preserve canonical IPs for `computeVisitorHash()`. Pass matching `ipAddress` settings into `betterAuth({ advanced: { ipAddress } })`.

4. **Share Redis across Better Auth and onboarding lookup cache while fixing `cacheTag` invalidation**:
   - Wire a `SecondaryStorage` adapter (`MULTI INCR + EXPIRE NX`) into `src/lib/auth/server.ts` so Better Auth rate limits and sessions leave Neon's `pg` `Pool` (`max: 5`) unburdened without adding a `rateLimit` SQL migration.
   - Back `src/features/generator/onboarding-lookup.ts` 15-minute `lookupCache` with `@upstash/redis` (`ex: 900`, falling back to bounded local cache when Redis is unconfigured).
   - Keep Next.js 16 `'use cache'` for storefront static shells, emit `updateTag` in Server Actions and `revalidateTag(..., { expire: 0 })` in Route Handlers alongside `revalidatePath()` for `storefront-${slug}` tags, and defer `'use cache: remote'` until multi-instance storefront traffic justifies remote runtime caching.

## Considered options

- **`@unkey/ratelimit` (`3.0.0`)**: Rejected because `@unkey/api` pulls 12.86 MB unpacked, restricts algorithms to continuous decay (`10s` to `24h`), starts at $25/month for Pro, and offers no KV store for onboarding caching or Better Auth `secondaryStorage`.
- **Arcjet (`@arcjet/next@1.17.0`)**: Rejected because free usage stops at 10,000 requests/month after trial, Individual starts at $25/month, and it provides no general KV cache.
- **`rate-limiter-flexible` with `ioredis` / Redis Cloud TCP**: Rejected on serverless runtimes due to TCP/TLS cold-start handshakes and Redis Cloud's 30-connection free cap.
- **PostgreSQL `RateLimiterDrizzle` / Better Auth `database` storage**: Rejected because unauthenticated analytics beacons and auth traffic contend with Neon's `pg` `Pool` (`max: 5`).

## Consequences

- Deletes ~78 lines of custom `Map` window counters, FIFO cache eviction, and spoofable IP parsing across `src/features/analytics/track.ts` and `src/features/generator/onboarding-lookup.ts`.
- Production deployments require provisioning Upstash Redis credentials (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, 500,000 commands/month free tier covers initial estimated ~161,000 commands/month).
- Local development and CI/Vitest suites continue running offline without an Upstash database via the bounded per-isolate fallback.
