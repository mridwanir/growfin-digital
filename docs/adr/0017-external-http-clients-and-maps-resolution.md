# 0017. Thin native fetch clients, Zod JSON Schema outputs, and first-party Maps resolution

> Status: Accepted (Track 3 external HTTP clients and Google Maps resolution plan)

MeracikWeb standardizes server-to-server HTTP integrations on native `fetch` behind a shared ~65-line `src/lib/http/client.ts` helper instead of heavyweight vendor or fetch SDKs, derives OpenAI's Responses API schema from `generatedSeedSchema` via `z.toJSONSchema()`, enforces idempotency-safe retry and timeout limits across OpenAI, Google Places, and Midtrans, and removes custom `undici` SSRF redirect expansion (`expandMapsUrlSafely()`) in favor of `mapstools.googleapis.com/v1:resolveMapsUrls`.

## Context

Three external API integrations diverged in safety, maintenance burden, and bundle footprint:

1. `src/features/generator/openai.ts:12-231` maintains a 70-line hand-rolled `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` alongside `generatedSeedSchema` (`src/features/generator/schema.ts:21-73`), runs zero retries on transient `408`/`409`/`429`/`5xx` failures, and omits a `result.status === 'incomplete'` guard before `JSON.parse()`.
2. `src/features/billing/midtrans-client.ts:39-108` omits `AbortSignal` timeouts, retries, and Zod response validation on both `POST /snap/v1/transactions` and `GET /v2/{order_id}/status`, while `src/features/billing/checkout.ts:60-80` leaves orphaned `pending` `subscription_payments` rows on Snap rejections and `src/app/api/checkout/route.ts:41-45` exposes raw `error.message` on HTTP `500`.
3. `src/features/generator/maps-url.ts:236-787` maintains 552 lines of custom IPv4/IPv6 CIDR bit-math and DNS-pinned `undici` redirect expansion backed by 387 integration test lines (`tests/integration/generator/maps-url.spec.ts`), while `src/features/generator/places-client.ts:289-328,521-546` expands short links before calling `mapstools.googleapis.com/v1:resolveMapsUrls`, duplicates four fetch/error blocks, and silently swallows HTTP `403 PERMISSION_DENIED` errors (`mapstools.googleapis.com` returned `403 ACCESS_DENIED` during Track 3 verification while GCP key enablement/API restrictions were pending).

## Decision

1. **Standardize server-to-server HTTP JSON calls on native `fetch` in `src/lib/http/client.ts`**.
   Build a zero-dependency ~65-line helper supporting `AbortSignal.any([AbortSignal.timeout(perAttemptMs), totalSignal])`, explicit opt-in `retryMethods`, `retryStatusCodes`, `Retry-After` and `retry-after-ms` parsing, `x-should-retry` headers, full-jitter exponential backoff, typed `HttpTimeoutError` and `HttpUpstreamError`, and `fetchFn` dependency injection preserving `vi.spyOn(globalThis, 'fetch')` string-URL test spies. Export `maxDuration = 30` on `src/app/api/generate/route.ts`, `src/app/api/onboarding/resolve-maps-link/route.ts`, and `src/app/api/checkout/verify/route.ts`.

2. **Derive OpenAI Responses JSON Schema from `generatedSeedSchema` via Zod `4.6.7`**.
   Delete `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` (`src/features/generator/openai.ts:12-81`), generate the strict schema with `z.toJSONSchema(generatedSeedSchema, { target: 'draft-7' })`, update the two nullable assertions in `src/features/generator/generator.spec.ts:380-381` from `['integer', 'null']` to `anyOf`, retain post-parse `.superRefine()` and `validateGeneratedSeedForIntent()` checks, and fail before `JSON.parse()` when `result.status === 'incomplete'`.

3. **Enforce idempotency-safe retry budgets and Midtrans error boundaries**:
   - **Midtrans Snap `POST /snap/v1/transactions`**: Enforce `maxRetries: 0` with a `10_000` ms timeout (`order_id` is single-use, so retrying timed-out `POST` triggers HTTP `400` or `406`), validate responses with Zod, mark the newly created `pending` `subscription_payments` row `failed` on definitive `4xx` rejections while keeping timed-out/`5xx` rows `pending` for webhook or `verify` reconciliation, and map `MidtransApiError` to sanitized HTTP `504` / `502` responses in `POST /api/checkout`.
   - **Midtrans Status `GET /v2/{order_id}/status`**: Allow `maxRetries: 2` (`6_000` ms per attempt / `15_000` ms total), validate payloads with Zod, and classify HTTP `200` JSON bodies reporting `status_code` `"407"` (expired) or `"404"` (uninitiated).
   - **OpenAI `POST /v1/responses`**: Opt in to `maxRetries: 2` on `408`, `409`, `429`, `5xx`, `x-should-retry`, and connection resets (`12_000` ms per attempt / `25_000` ms total), safe because `generateStorefrontSeed()` executes statelessly before database writes.
   - **Google Places and MapsTools (`GET /places/{id}`, `POST :searchText`, `POST :resolveMapsUrls`)**: Allow `maxRetries: 2` (`8_000` ms per attempt / `16_000` ms total, including gRPC `13` `INTERNAL` item retries on `resolveMapsUrls`), consolidate duplicated fetch blocks in `src/features/generator/places-client.ts`, and parse Google's `{ error: { code, message, status } }` payload before canceling non-OK bodies.

4. **Delete `expandMapsUrlSafely()` and `undici` in favor of `mapstools.googleapis.com/v1:resolveMapsUrls`**:
   - Delete `src/features/generator/maps-url.ts:236-787` (`expandMapsUrlSafely`, `isBlockedIpAddress`, and custom CIDR bit-math), `tests/integration/generator/maps-url.spec.ts`, `isBlockedIpAddress` tests in `src/features/generator/maps-url.spec.ts`, `lookup?: ExpandMapsUrlOptions['lookup']`, `undici` in `package.json:55`, and obsolete error codes (`SSRF_BLOCKED`, `REDIRECT_LIMIT`, `UNRESOLVED_SHORT_LINK`) across `maps-url.ts`, `places-client.ts`, `onboarding-lookup.ts`, `src/features/auth/components/onboarding-wizard.tsx`, `src/lib/i18n/messages/{en,id}/auth.json`, and `src/features/generator/generator.spec.ts:398`.
   - Keep `goo.gl` and `g.page` in `HOST_ALLOWLIST`, add `&ftid=` query extraction in `extractPlaceHints()`, and route non-search URLs without a `placeId` to `resolvePlaceIdViaMapsTools()` ($0 unlimited under `635D-A9DD-C520`, 600 QPM).
   - When `resolvePlaceIdViaMapsTools()` receives HTTP `403` or `5xx`, log the parsed Google API error loudly and still run `searchPlaceIdOnly()` when `fallbackQuery` (`placeName` or `searchQuery`) exists so desktop `/maps/place/...` URLs continue working even if `mapstools.googleapis.com` is disabled; return `UPSTREAM_ERROR` (`HTTP 502`, `fallbackToManual: true`) when no `fallbackQuery` exists (short links or `?cid=`), and `NOT_FOUND` (`fallbackToManual: true`) when `resolveMapsUrls` rejects an unsupported legacy URL.
   - Update `CODING_STANDARDS.md` to prohibit server-side HTTP fetching of user-supplied URLs in favor of first-party vendor resolution APIs (requiring an explicit ADR plus `redirect: 'manual'`, DNS-pinned `undici` `Agent`, and `node:net` `BlockList` if any future feature ever needs arbitrary outbound URL fetching).

## Considered options

- **Official `openai@7.69.0` SDK**: Rejected for one stateless endpoint because it adds 24.4 MB unpacked (91.4 kB gzip, `hasSideEffects: true`) while `zod@4.6.7` already provides `z.toJSONSchema()` natively.
- **Official `@googlemaps/places@3.1.0` SDK**: Rejected because it unconditionally pulls `google-gax@6.17.0` (16.25 MB unpacked across `@grpc/grpc-js` and `protobufjs`, even with `fallback: 'rest'`) and omits `mapstools.googleapis.com`.
- **`midtrans-client@1.4.3`**: Rejected because it bundles `axios` and `lodash` with zero timeouts and zero retries.
- **`ky@2.2.0`, `ofetch@1.5.1`, and `undici` `RetryAgent`**: Rejected because `ky` passes `Request` objects that break string-URL `globalThis.fetch` spies, `ofetch` lacks jitter and aggregate timeouts, and `undici` `RetryAgent` bypasses `globalThis.fetch` spies and omits `408`/`409`.
- **Retaining `expandMapsUrlSafely()` with `node:net` `BlockList`**: Rejected in favor of deleting all server-side outbound redirect chasing (~940 lines plus `undici`) once `mapstools.googleapis.com` is enabled and allowlisted on `GOOGLE_MAPS_API_KEY`.

## Consequences

- Removes `undici` from `package.json`, ~940 lines of SSRF/redirect/IP code and integration tests, 70 lines of duplicated OpenAI JSON Schema, and ~95 lines of duplicated Places fetch boilerplate.
- Short Google Maps links (`maps.app.goo.gl`, `goo.gl/maps`, `g.page`) and `?cid=` links require **Maps Experience agent tools** (`mapstools.googleapis.com`) to be enabled in Google Cloud Console and included in `GOOGLE_MAPS_API_KEY` API restrictions; until enabled, desktop `/maps/place/...` URLs continue working via `Text Search` while short links fall back gracefully to manual entry with a `502` status and explicit `403` server log.
- `docs/specs/onboarding-and-ai-seeding.md:73,86` and `CODING_STANDARDS.md` will be updated during Track 3 execution to reflect removal of `expandMapsUrlSafely()`.
