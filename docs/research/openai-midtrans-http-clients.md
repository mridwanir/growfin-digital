# OpenAI and Midtrans HTTP clients, retries, and structured outputs research report

## Executive summary

MeracikWeb calls three external HTTP JSON APIs from Next.js `16.4.5` server modules using raw `fetch` with inconsistent timeout, retry, schema, and error handling:

1. OpenAI Responses API (`src/features/generator/openai.ts:185-205`) sends `POST https://api.openai.com/v1/responses` with a 12,000 ms `AbortSignal.timeout`, zero retries, a 70-line hand-rolled `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` (`src/features/generator/openai.ts:12-81`) duplicating `generatedSeedSchema` (`src/features/generator/schema.ts:21-73`), and a 32-line `extractResponseText()` parser (`src/features/generator/openai.ts:135-166`) that does not check `response.status === 'incomplete'`.
2. Midtrans Snap API (`src/features/billing/midtrans-client.ts:39-80`) sends `POST /snap/v1/transactions` with zero timeout (`AbortSignal` omitted), zero retries, and no runtime schema validation on the response body.
3. Midtrans Core Status API (`src/features/billing/midtrans-client.ts:82-108`) sends `GET /v2/{order_id}/status` with zero timeout and zero retries, even though status verification is a read-only call invoked synchronously by `verifyCheckoutPayment()` (`src/features/billing/checkout.ts:216`).

Evaluation of `openai@7.69.0`, `ky@2.2.0`, `ofetch@1.5.1`, `undici@8.14.0` (`RetryAgent` and `interceptors.retry`), `p-retry@9.0.0`, `midtrans-client@1.4.3`, and native `fetch` yields four concrete findings:

1. **Do not retry `POST /snap/v1/transactions` automatically.** Midtrans `order_id` is a unique single-use transaction identifier, not an idempotency key (`https://docs.midtrans.com/docs/snap-snap-integration-guide`, `https://docs.midtrans.com/reference/code-4xx`). If Midtrans creates a Snap token and the HTTP response drops or times out, retrying with the same `order_id` triggers HTTP `400` (`"transaction_details.order_id has already been taken"`) or HTTP `406` (`"order_id has been paid and utilized"`). Retrying `GET /v2/{order_id}/status` is safe.
2. **Distinguish per-attempt timeouts from aggregate deadlines.** `openai` (`https://github.com/openai/openai-node/blob/master/src/client.ts`) and `ofetch` apply `timeout` per attempt, which allows total latency to multiply across retries plus `Retry-After` delays. `ky@2.2.0` enforces both `timeout` per attempt and `totalTimeout` across the entire pipeline (`https://github.com/sindresorhus/ky/blob/main/source/core/Ky.ts`). Native `fetch` achieves the same bound with `AbortSignal.any([AbortSignal.timeout(perAttemptMs), totalSignal])`, as `src/features/generator/maps-url.ts:592-593` already does.
3. **Delete `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` regardless of client choice.** Both `openai@7.69.0` (`zodTextFormat` in `https://github.com/openai/openai-node/blob/master/src/helpers/zod.ts`) and Zod `4.6.7` natively (`z.toJSONSchema(generatedSeedSchema, { target: 'draft-7' })`, verified in `node_modules/zod/v4/classic/external.d.ts:11`) generate valid strict JSON Schema from `generatedSeedSchema`. Because `.superRefine()` business rules cannot be represented in JSON Schema, post-parse Zod validation must remain in both paths.
4. **Use a shared ~60-line native `fetch` retry/timeout helper in `src/lib/http/client.ts` plus `z.toJSONSchema()` for both OpenAI and Midtrans, or adopt `ky@2.2.0` if team preference favors a packaged Fetch wrapper.** Reject `openai@7.69.0` for a single endpoint (24.4 MB unpacked, 4,197 files, 91.4 kB gzip, no `sideEffects: false`), reject `ofetch@1.5.1` (no `Retry-After`, no jitter, no aggregate timeout), reject `undici` `RetryAgent` (omits `408`/`409`, defaults `throwOnError: true`, bypasses `globalThis.fetch` Vitest spies), and reject `midtrans-client@1.4.3` (bundles `axios` and `lodash`, zero timeouts, zero retries).

---

## Current codebase inventory and failure modes

### OpenAI Responses API integration

| Concern               | Current implementation                                                      | Location                                           | Observed risk                                                                                                                                                                      |
| :-------------------- | :-------------------------------------------------------------------------- | :------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transport and timeout | Native `fetch` with `AbortSignal.timeout(12_000)`                           | `src/features/generator/openai.ts:182-187`         | Zero retries on transient `429`, `502`, `503`, `504`, or connection resets                                                                                                         |
| Schema definition     | Hand-rolled `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` (70 lines)                 | `src/features/generator/openai.ts:12-81`           | Manual sync burden against `generatedSeedSchema` (`src/features/generator/schema.ts:21-73`); omits `minLength`, `minItems`, `maxItems`, `minimum`, and `exclusiveMinimum`          |
| Response extraction   | `OpenAiResponsesApiPayload` and `extractResponseText()` (32 lines)          | `src/features/generator/openai.ts:135-166`         | Checks `output_text` and `refusal`, but does not check `result.status === 'incomplete'` before `JSON.parse()`                                                                      |
| Post-parse validation | `generatedSeedSchema.parse()` + `validateGeneratedSeedForIntent()`          | `src/features/generator/openai.ts:224-228`         | Required because `.superRefine()` rules (`originalPrice > basePrice`, `priceModifier === 0`, `appointment_booking` duration) are not expressible in JSON Schema                    |
| Caller error handling | `generateCatalogForTenant()` classifies timeout via `isTimeoutError()`      | `src/features/generator/generator.ts:32-39, 81-98` | Maps timeout to HTTP `504` and other errors to HTTP `502`; `createStoreOnboardingAction()` swallows error and falls back to `seed = null` (`src/features/auth/actions.ts:133-151`) |
| Test coverage         | Asserts `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` structure and barrel isolation | `src/features/generator/generator.spec.ts:352-392` | Pins `originalPrice.type` and `duration.type` to `['integer', 'null']`; no `fetch` unit test covers `generateStorefrontSeed()`                                                     |

### Midtrans Snap and Status API integration

| Concern                | Current implementation                                                                                    | Location                                                                                 | Observed risk                                                                                                                                                                            |
| :--------------------- | :-------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Snap creation (`POST`) | Native `fetch` to `/snap/v1/transactions`                                                                 | `src/features/billing/midtrans-client.ts:39-80`                                          | No `AbortSignal` timeout; serverless function can hang until platform deadline if Midtrans stalls                                                                                        |
| Snap DB ordering       | Inserts `subscription_payments` row (`pending`) before Snap call; does not store `token` or `redirectUrl` | `src/features/billing/checkout.ts:60-87`, `src/db/schema/subscription-payments.ts:10-28` | If Snap call fails or times out, an orphaned `pending` row remains in PostgreSQL and `POST /api/checkout` returns HTTP `500` with raw error text (`src/app/api/checkout/route.ts:41-45`) |
| Status lookup (`GET`)  | Native `fetch` to `/v2/{order_id}/status`                                                                 | `src/features/billing/midtrans-client.ts:82-108`                                         | No `AbortSignal` timeout and zero retries on transient `5xx` or `429` during user-triggered verification (`src/features/billing/checkout.ts:216`)                                        |
| Response validation    | Type assertions (`as { redirect_url: string; token: string }`, `as MidtransStatusResponse`)               | `src/features/billing/midtrans-client.ts:74, 107`                                        | No runtime Zod check; does not inspect body `status_code` (Midtrans Core API can return HTTP `200` with body `"status_code": "407"` for expired transactions)                            |
| Test coverage          | `vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(...)`                                                | `src/features/billing/billing.spec.ts:610-698`                                           | Asserts `fetchSpy` was called with `(urlString, expect.objectContaining({ method }))`; switching `fetch` first argument to a `Request` instance breaks those assertions                  |

### Existing `fetch` and `undici` patterns in the repository

Two newer modules in `src/features/generator/` already establish timeout and error-classification patterns that `openai.ts` and `midtrans-client.ts` lack:

- `src/features/generator/places-client.ts:21, 91-189` uses `AbortSignal.timeout(8000)`, cancels non-OK response bodies (`await response.body?.cancel()`), maps `TimeoutError` / `AbortError` / `429` / `404` / `5xx` into typed `PlacesApiError` codes, and accepts `fetchFn?: typeof fetch` for unit tests.
- `src/features/generator/maps-url.ts:592-606, 722-734` composes per-hop and total timeouts with `AbortSignal.any([hopSignal, totalSignal])` and dynamically imports `fetch` and `Agent` from `undici` (`undici ^8.14.0` in `package.json:55`) so the `Agent` dispatcher matches the `fetch` implementation.
- `src/lib/http/request.ts:5-29` already holds shared route request utilities, though it is not yet listed under `src/lib/` in `CODING_STANDARDS.md:26` and still calls deprecated `zodError.flatten()` at `src/lib/http/request.ts:25` (`node_modules/zod/v4/classic/errors.js` deprecates `.flatten()` in favor of `z.flattenError()`).

---

## Comparison of HTTP client and retry options

All package metadata, sizes, dependencies, and behaviors below come directly from npm registry manifests (`https://registry.npmjs.org/<pkg>/latest`), Bundlephobia build measurements (`https://bundlephobia.com/api/size?package=<pkg>`), installed `node_modules/undici` (`8.14.0`), and upstream source code.

| Criterion                       | `openai` (`7.69.0`)                                               | `ky` (`2.2.0`)                                                        | `ofetch` (`1.5.1`)                                       | `undici` (`8.14.0` `RetryAgent`)                                      | `p-retry` (`9.0.0`)                                                        | Native `fetch` + internal helper                                             |
| :------------------------------ | :---------------------------------------------------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------- | :--------------------------------------------------------------------------- |
| Unpacked npm size               | 24,438,497 B (4,197 files)                                        | 602,993 B (96 files)                                                  | 63,925 B (19 files)                                      | Already in `package.json:55`                                          | 39,305 B (5 files)                                                         | 0 B                                                                          |
| Minified / gzipped              | 422.1 kB / 91.4 kB                                                | 30.9 kB / 10.7 kB                                                     | 9.5 kB / 3.9 kB                                          | Already installed                                                     | 4.9 kB / 1.9 kB                                                            | ~1.5 kB / ~0.7 kB                                                            |
| Runtime dependencies            | 0 (7 optional peer deps)                                          | 0                                                                     | 3 (`ufo`, `destr`, `node-fetch-native`)                  | 0 new                                                                 | 1 (`is-network-error`)                                                     | 0                                                                            |
| `sideEffects: false`            | No (`hasSideEffects: true`)                                       | Yes                                                                   | Yes                                                      | CommonJS package                                                      | Yes                                                                        | Yes                                                                          |
| Default retry count             | 2                                                                 | 2                                                                     | 1 (`GET`/`HEAD`), 0 (payload methods)                    | 5                                                                     | 10                                                                         | Configurable (recommended: 2 for idempotent, 0 for Midtrans `POST`)          |
| Retries `POST` by default       | Yes                                                               | No (`get`, `put`, `head`, `delete`, `options`, `trace`, `query` only) | No (`isPayloadMethod` sets `retries = 0`)                | No (`GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE`, `TRACE`, `QUERY` only) | Method-agnostic (caller decides)                                           | Opt-in per request                                                           |
| Default retry status codes      | `408`, `409`, `429`, `>= 500`                                     | `408`, `413`, `429`, `500`, `502`, `503`, `504`                       | `408`, `409`, `425`, `429`, `500`, `502`, `503`, `504`   | `429`, `500`, `502`, `503`, `504` (`408`, `409` excluded)             | None (caller must throw on HTTP status)                                    | Configurable (`408`, `409`, `429`, `500`, `502`, `503`, `504`)               |
| Retries on timeout              | Yes (if body non-streaming)                                       | No by default (`retryOnTimeout: false`)                               | Yes (unless aborted without `options.timeout`)           | Only transport socket errors, not `AbortSignal.timeout`               | Yes (except `AbortError` if unwrapped)                                     | Configurable per endpoint                                                    |
| `Retry-After` support           | `retry-after-ms`, `retry-after` (cap 60 s)                        | `Retry-After` + `RateLimit-*` on `afterStatusCodes`                   | No                                                       | `Retry-After` (cap `maxTimeout`, default 30 s)                        | No (unless custom `shouldRetry` / `minTimeout`)                            | Yes (`retry-after-ms` and `Retry-After`)                                     |
| Backoff and jitter              | Exp 0.5 s to 8 s, 0% to 25% negative jitter                       | Exp `0.3 * 2^(n-1)` s (300 ms, 600 ms), opt-in `jitter: true`         | Fixed `retryDelay` (default `0` ms), no jitter           | Exp `0.5 * 2^(n-1)` s, no jitter                                      | Exp `1 * 2^(n-1)` s, opt-in `randomize: true` (1x to 2x)                   | Exp + full jitter (`Math.random() * cap`)                                    |
| Timeout scope                   | Per attempt (default 10 min); aggregate requires `options.signal` | Both per-attempt `timeout` (10 s) and `totalTimeout`                  | Per attempt only; no aggregate option                    | Aggregate via `fetch` `signal`; no per-attempt timer                  | `maxRetryTime` aggregate; caller handles per-attempt `AbortSignal.timeout` | `AbortSignal.any([attempt, total])`                                          |
| Next.js 16 Node/Edge            | Node `>= 22` and Edge; `node:` checks guarded                     | Standard Web Fetch + `AbortSignal`                                    | Standard Web Fetch; Node entry loads `node-fetch-native` | Node.js only (`undici.fetch`, incompatible with Edge)                 | Standard JS + `AbortSignal`                                                | Standard Web Fetch + `AbortSignal`                                           |
| `vi.spyOn(globalThis, 'fetch')` | Works (calls `globalThis.fetch(url, init)`), or DI `fetch` option | Calls `globalThis.fetch(Request)` (breaks string URL spy assertions)  | Calls `globalThis.fetch(url, init)`                      | Bypassed (`import { fetch } from 'undici'` required)                  | Calls whatever `fetch` the callback invokes                                | Identical `(url, init)` signature; preserves existing spies and `fetchFn` DI |

Primary sources for the table above:

- `openai@7.69.0`: `https://registry.npmjs.org/openai/latest`, `https://bundlephobia.com/api/size?package=openai@7.69.0`, `https://github.com/openai/openai-node/blob/master/package.json`, `https://github.com/openai/openai-node/blob/master/src/client.ts`
- `ky@2.2.0`: `https://registry.npmjs.org/ky/latest`, `https://bundlephobia.com/api/size?package=ky@2.2.0`, `https://github.com/sindresorhus/ky/blob/main/source/core/Ky.ts`, `https://github.com/sindresorhus/ky/blob/main/source/utils/normalize.ts`
- `ofetch@1.5.1`: `https://registry.npmjs.org/ofetch/latest`, `https://bundlephobia.com/api/size?package=ofetch@1.5.1`, `https://github.com/unjs/ofetch/blob/main/src/fetch.ts`, `https://github.com/unjs/ofetch/blob/main/src/utils.ts`
- `undici@8.14.0`: `node_modules/undici/package.json`, `node_modules/undici/lib/handler/retry-handler.js`, `node_modules/undici/lib/dispatcher/retry-agent.js`, `node_modules/undici/docs/docs/api/RetryHandler.md`, `node_modules/undici/docs/docs/best-practices/undici-vs-builtin-fetch.md`
- `p-retry@9.0.0`: `https://registry.npmjs.org/p-retry/latest`, `https://bundlephobia.com/api/size?package=p-retry@9.0.0`, `https://github.com/sindresorhus/p-retry/blob/main/index.js`

---

## Detailed technical analysis

### 1. Retry semantics on non-idempotent `POST` requests

#### OpenAI `POST /v1/responses`

In `openai@7.69.0` (`https://github.com/openai/openai-node/blob/master/src/client.ts`), `OpenAI.prototype.makeRequest()` retries all HTTP verbs, including `POST`, up to `maxRetries` times (default `2`). Its `shouldRetry(response)` logic obeys the server's `x-should-retry: true` or `x-should-retry: false` header first, then retries HTTP `408` (Request Timeout), `409` (Lock Conflict), `429` (Rate Limit), and any status `>= 500`, plus connection errors and per-attempt timeouts whenever the request body is replayable (`!hasStreamingBody`). Notably, `OpenAI` declares `protected idempotencyHeader?: string` on the base class (`src/client.ts`) but leaves it `undefined` on `OpenAI` (`tests/client-behavior.test.ts` subclasses `IdempotentOpenAI` only in tests), so OpenAI endpoints do not receive an `Idempotency-Key` header by default.

For MeracikWeb, retrying `POST /v1/responses` on transient `408`, `409`, `429`, `5xx`, or connection resets is safe because `generateStorefrontSeed()` (`src/features/generator/openai.ts:172-231`) sends a stateless generation prompt without `previous_response_id` or `store: true` retrieval, and all PostgreSQL writes (`seedExistingTenantCatalog()` in `src/features/generator/generator.ts:100-103` and `db.transaction()` in `src/features/auth/actions.ts:155`) happen strictly after `generateStorefrontSeed()` resolves. If using `ky` or an internal fetch helper instead of the `openai` SDK, `POST` retries must be opted into explicitly because both `ky` (`source/utils/normalize.ts`) and `undici` (`node_modules/undici/lib/handler/retry-handler.js:139`) exclude `POST` by default.

#### Midtrans Snap `POST /snap/v1/transactions` vs Status `GET /v2/{order_id}/status`

Midtrans documentation defines strict single-use semantics for `order_id` on `POST /snap/v1/transactions`:

- `https://docs.midtrans.com/docs/snap-snap-integration-guide` states under `order_id`: "One ID could be used only once for the order of the material."
- `https://docs.midtrans.com/reference/backend-integration` states in the OpenAPI schema for `/snap/v1/transactions`: "Unique transaction ID. A single ID could be used only once by a Merchant."
- `https://docs.midtrans.com/reference/code-4xx` and `https://docs.midtrans.com/docs/error-code-and-response-code` define HTTP `406` (`"order_id has been paid and utilized, please use another order ID"`), while `https://docs.midtrans.com/docs/technical-faq` documents HTTP `400` (`{ "error_messages": [ "transaction_details.order_id has already been taken" ] }`) when `POST /snap/v1/transactions` is called a second time with an existing `order_id`.

In `src/features/billing/checkout.ts:60-79`, `createCheckoutSession()` commits a new `subscription_payments` row with UUID `newPayment.id` before calling `createSnapTransaction({ orderId: newPayment.id, ... })`. Because `subscription_payments` (`src/db/schema/subscription-payments.ts:10-28`) does not store the Snap `token` or `redirectUrl` and Midtrans does not return the existing Snap token on a duplicate `POST`, retrying `POST /snap/v1/transactions` after a timeout or ambiguous `502`/`504` response risks receiving a `400`/`406` duplicate-order error that obscures the original failure. Therefore, `createSnapTransaction()` must run with **`maxRetries: 0`**. (Notice `ky` and `ofetch` exclude `POST` retries by default, which matches this safety requirement automatically; `openai`-style global `POST` retry would be unsafe here.)

By contrast, `fetchMidtransStatus(orderId)` (`GET /v2/{order_id}/status`, `src/features/billing/midtrans-client.ts:82-108`) is a strictly idempotent read (`https://docs.midtrans.com/reference/get-transaction-status`). Retrying `GET /v2/{order_id}/status` up to `2` times on network errors, timeouts, `429`, and `5xx` improves checkout verification resilience when merchants click "Verify payment" (`src/app/api/checkout/verify/route.ts:69`).

Two Midtrans response quirks verified from primary sources also belong in `midtrans-client.ts`:

1. Midtrans Core API `GET /v2/{order_id}/status` can return HTTP `200` with a JSON `status_code` field of `"407"` (expired transaction) or `"404"` (transaction not yet initiated in Snap), as shown in Midtrans's own Node client (`https://github.com/Midtrans/midtrans-nodejs-client/blob/master/lib/httpClient.js` lines `61-72` explicitly check `res.data.status_code >= 400 && res.data.status_code != 407`) and status reference (`https://docs.midtrans.com/reference/status-codes`).
2. `midtrans-client@1.4.3` (`https://github.com/Midtrans/midtrans-nodejs-client/blob/master/package.json` and `lib/httpClient.js`) pulls in `axios ^1.9.0` and `lodash ^4.17.21`, configures no timeout on `axios.create()`, and performs no retries, offering less safety than MeracikWeb's existing `fetch` wrapper.

#### `undici` `RetryAgent` and `interceptors.retry` caveats

Inspection of installed `undici@8.14.0` (`node_modules/undici/lib/handler/retry-handler.js:128-154, 182-201, 542-561` and `node_modules/undici/docs/docs/api/RetryHandler.md:63-71`) reveals three operational traps:

1. **`throwOnError` defaults to `true`.** When `statusCode` is in `statusCodes` (e.g., `429` or `500`), `RetryHandler.onResponseEnd()` throws `RequestRetryError` instead of forwarding the HTTP `Response` to `fetch()`, discarding the upstream JSON error body unless `throwOnError: false` is set.
2. **Global `fetch` dispatcher mismatch.** Node.js built-in `globalThis.fetch` uses Node's bundled `undici` version rather than `undici@8.14.0` in `node_modules/`. Passing an `undici@8` `RetryAgent` to `globalThis.fetch` risks `UND_ERR_INVALID_ARG` (`invalid onRequestStart method`, documented in `https://github.com/openai/openai-node/blob/master/src/client.ts` and `node_modules/undici/docs/docs/best-practices/undici-vs-builtin-fetch.md:84-109`). Using `import { fetch } from 'undici'` solves the mismatch, as in `src/features/generator/maps-url.ts:605`, but bypasses `vi.spyOn(globalThis, 'fetch')` in Vitest (`src/features/billing/billing.spec.ts:612`).
3. **Default `statusCodes` omit `408` and `409`.** `RetryHandler` retries `[500, 502, 503, 504, 429]` by default (`node_modules/undici/lib/handler/retry-handler.js:141`).

### 2. Timeout behavior and Next.js 16 interaction

Per-attempt timeouts and aggregate operation timeouts solve different failure modes:

- **Per-attempt timeout (`AbortSignal.timeout(perAttemptMs)`)** ensures a single stalled TCP socket or stalled TLS handshake fails fast enough to leave time for a retry.
- **Aggregate timeout (`totalSignal = AbortSignal.timeout(totalMs)`)** prevents `N` retries plus `Retry-After` or exponential backoff sleeps from exceeding the caller's HTTP budget or the serverless execution limit.

Library behavior differs sharply here:

| Library                 | Per-attempt timeout                                                                                                                                    | Aggregate timeout across retries and backoff                                                                                                                                                                                                              |
| :---------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai@7.69.0`         | `timeout` option (default `600_000` ms / 10 min) runs per attempt inside `fetchWithTimeout()` and `parseResponseWithTimeout()` (`src/client.ts`).      | None built in. With `timeout: 12_000` and `maxRetries: 2`, three attempts plus two `Retry-After: 60` delays can block up to ~156 s unless caller passes `signal: AbortSignal.timeout(totalMs)` in `RequestOptions`.                                       |
| `ky@2.2.0`              | `timeout` option (default `10_000` ms) bounds each attempt and separately bounds response body reads (`source/utils/timeout.ts`, `source/core/Ky.ts`). | `totalTimeout` option (default `false`) tracks `this.#deadline` from pipeline start across hooks, retries, backoff timers, and body parsing (`source/core/Ky.ts`).                                                                                        |
| `ofetch@1.5.1`          | `timeout` creates a fresh `AbortSignal.timeout(context.options.timeout)` on every recursive `$fetchRaw()` attempt (`src/fetch.ts:171-178`).            | None built in. Caller must supply an outer `signal` manually, and `ofetch` spreads `context.options` across retries.                                                                                                                                      |
| `undici` `RetryHandler` | None per attempt on `RetryHandler` (`Agent` only exposes `headersTimeout`/`bodyTimeout` defaulting to 300 s).                                          | Passing `signal: AbortSignal.timeout(totalMs)` to `undici.fetch()` cancels in-flight attempts and clears pending `retryTimer` backoffs via `#onAbort` (`retry-handler.js:644-670`).                                                                       |
| Native `fetch` helper   | `AbortSignal.timeout(perAttemptMs)` created inside each loop iteration.                                                                                | `AbortSignal.timeout(totalMs)` created once before the loop, combined via `AbortSignal.any([attemptSignal, totalSignal])` (`https://nodejs.org/api/globals.html#static-method-abortsignalanysignals`) and passed to backoff `setTimeout` abort listeners. |

#### Next.js `16.4.5` execution constraints

`next.config.ts:15-19` enables `cacheComponents: true`. Per Next.js documentation bundled in `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/runtime.md:23-24` and `maxDuration.md:6-18`:

- Edge Runtime is deprecated and unsupported with `cacheComponents: true`; all Route Handlers and Server Actions execute on the Node.js runtime (`node >= 22.19.0` per `node_modules/undici/package.json:138`).
- Route Handlers (`src/app/api/generate/route.ts`, `src/app/api/checkout/route.ts`, `src/app/api/checkout/verify/route.ts`) and Server Actions (`createStoreOnboardingAction()` in `src/features/auth/actions.ts`, bounded by the hosting page's `maxDuration`) are governed by platform `maxDuration` limits (commonly 10 s to 60 s on serverless tiers unless exported explicitly).

Budgeting concrete numbers for MeracikWeb's callers:

- **OpenAI generation (`POST /api/generate` and `createStoreOnboardingAction`)**: keep `perAttemptTimeoutMs: 12_000` (matching current `timeoutMs = 12_000` at `src/features/generator/openai.ts:182`), `maxRetries: 2`, and `totalTimeoutMs: 25_000` (with `export const maxDuration = 30` or `60` on `src/app/api/generate/route.ts` if deployed on platforms with short defaults). `isTimeoutError()` in `src/features/generator/generator.ts:32-39` already checks `error.name === 'TimeoutError'`, `error.name === 'AbortError'`, and `'timed out'`, which matches `AbortSignal.timeout()` (`DOMException` with `name: 'TimeoutError'`), `ky`'s `TimeoutError`, and `openai`'s `APIConnectionTimeoutError` (`message: 'Request timed out.'`).
- **Midtrans Snap (`POST /api/checkout`)**: set single-attempt timeout `10_000` ms (`retries: 0`).
- **Midtrans Status (`POST /api/checkout/verify`)**: set `perAttemptTimeoutMs: 6_000`, `maxRetries: 2`, `totalTimeoutMs: 15_000`.

### 3. Structured output helpers vs `z.toJSONSchema()` vs hand-rolled schema

#### Does `openai@7.69.0` support Zod v4 (`^4.6.7`)?

**Yes.** Older `openai@5.10.x` releases broke on Zod v4 (`https://github.com/openai/openai-node/issues/1597`, `https://github.com/openai/openai-node/issues/1602`), because `_vendor/zod-to-json-schema` only understood Zod v3 internals. Current `openai@7.69.0` declares `"zod": "^3.25 || ^4.0"` in `peerDependencies` (`https://registry.npmjs.org/openai/latest`) and implements dual Zod v3 / Zod v4 dispatch in `src/helpers/zod.ts:135-193, 359-377` (`https://github.com/openai/openai-node/blob/master/src/helpers/zod.ts`). When given a Zod v4 schema (`'_zod' in zodObject`), `zodTextFormat()` calls `z4.toJSONSchema(schema, { target: 'draft-7', ... })` and normalizes the output through `toStrictJsonSchema()` (`https://github.com/openai/openai-node/blob/master/src/lib/transform.ts:167-205`).

#### Direct verification against MeracikWeb's `generatedSeedSchema` (`zod@4.6.7`)

Running `z.toJSONSchema(generatedSeedSchema, { target: 'draft-7' })` locally against installed `zod@4.6.7` with the exact structure of `src/features/generator/schema.ts:21-73` (including `.trim()`, `.min()`, `.max()`, `.int()`, `.positive()`, `.nonnegative()`, `.nullable()`, and `.superRefine()`) succeeded without throwing and produced:

1. Root object with `"$schema": "http://json-schema.org/draft-07/schema#"`, `"additionalProperties": false`, and all 5 properties (`categories`, `heroSubtitle`, `heroTitle`, `products`, `tagline`) in `required`.
2. Nested objects all carrying `"additionalProperties": false` and complete `required` arrays.
3. Array bounds `"minItems": 2, "maxItems": 4` on `categories` and `"minItems": 4, "maxItems": 6` on `products`.
4. String `"minLength": 1` and integer `"minimum"`, `"exclusiveMinimum": 0`, `"maximum": 9007199254740991` constraints.
5. Nullable integers (`duration` and `originalPrice`) represented as `"anyOf": [{ "type": "integer", "exclusiveMinimum": 0, "maximum": 9007199254740991 }, { "type": "null" }]` instead of `"type": ["integer", "null"]`.

Verification against OpenAI's Responses API Structured Outputs specification (`https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses`) and `openai-node/docs/helpers.md:69-72`:

- `anyOf` with `type: 'null'`, `minItems`, `maxItems`, `minimum`, `maximum`, and `exclusiveMinimum` are all explicitly supported on standard OpenAI models (`gpt-4o` and newer, including MeracikWeb's `gpt-6.2-sol` default in `src/lib/env.ts:24`).
- `minLength` is rejected only on **fine-tuned** models (`https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses#some-type-specific-keywords-are-not-yet-supported`, `https://github.com/openai/openai-node/blob/master/docs/helpers.md:71-72`). If fine-tuned models are ever targeted, passing `unrepresentable: 'any'` does not strip `minLength`, so either omit `.min(1)` on schema or strip `minLength` in a tiny recursive JSON schema sanitizer if needed; for base/frontier models, OpenAI accepts it directly.
- `.superRefine()` checks in `src/features/generator/schema.ts:32-40, 52-60` and `validateGeneratedSeedForIntent()` (`schema.ts:77-97`) are ignored by `z.toJSONSchema()`, so calling `generatedSeedSchema.parse()` and `validateGeneratedSeedForIntent()` after receiving the JSON response remains mandatory.
- **Test impact (`src/features/generator/generator.spec.ts:352-383`)**: Lines `380-381` currently assert `expect(productProps.originalPrice.type).toEqual(['integer', 'null'])` and `expect(productProps.duration.type).toEqual(['integer', 'null'])`. Replacing `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` with `z.toJSONSchema()` changes nullable properties to `anyOf`, so those two assertions must be updated to accept `anyOf` (or the hand-rolled schema test can be replaced with a test verifying the generated schema satisfies OpenAI strict constraints).

#### Comparison of structured output approaches

| Approach                                                                      | Hand-rolled schema deleted? | `extractResponseText()` deleted?                         | Extra package weight                | Zod v4 native? |
| :---------------------------------------------------------------------------- | :-------------------------- | :------------------------------------------------------- | :---------------------------------- | :------------- |
| Current hand-rolled `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` + `fetch`            | No (70 lines kept)          | No (32 lines kept)                                       | 0 B                                 | N/A            |
| `z.toJSONSchema(generatedSeedSchema, { target: 'draft-7' })` + `fetch` helper | Yes (70 lines deleted)      | No (~30 lines kept; add `status === 'incomplete'` check) | 0 B (`zod@4.6.7` already installed) | Yes            |
| `openai@7.69.0` `responses.parse()` + `zodTextFormat()`                       | Yes (70 lines deleted)      | Yes (32 lines deleted)                                   | +24.4 MB unpacked / 91.4 kB gzip    | Yes            |

### 4. Serverless bundle impact and testability

1. **Bundle size and tree-shaking**:
   - `openai@7.69.0` is `24,438,497` bytes unpacked (`4,197` files) on disk and `422.1` kB minified (`91.4` kB gzip) per `https://registry.npmjs.org/openai/latest` and `https://bundlephobia.com/api/size?package=openai@7.69.0`. Its `package.json` omits `"sideEffects": false` (`hasSideEffects: true`), and `new OpenAI()` eagerly constructs 28 API resource classes (`src/client.ts:2612-2676`) including Chat, Assistants, Realtime, Audio, Images, Videos, Batches, VectorStores, and Evals. Installing it solely for one `POST /v1/responses` JSON call adds ~91 kB gzipped to the serverless function bundle for `api/generate` and onboarding Server Actions.
   - `ky@2.2.0` is `602,993` bytes unpacked (`96` files), `30.9` kB minified (`10.7` kB gzip), zero dependencies, and sets `"sideEffects": false`.
   - `ofetch@1.5.1` is `63,925` bytes unpacked, `9.5` kB minified (`3.9` kB gzip), with 3 dependencies (`ufo`, `destr`, `node-fetch-native`).
   - `p-retry@9.0.0` is `39,305` bytes unpacked, `4.9` kB minified (`1.9` kB gzip), with 1 dependency (`is-network-error`).
   - An internal `src/lib/http/client.ts` helper (~60 lines) built on native `fetch`, `AbortSignal.timeout`, and `AbortSignal.any` adds zero npm dependencies and ~0.7 kB gzipped.

2. **Testability with Vitest**:
   - `src/features/billing/billing.spec.ts:612-692` spies on `globalThis.fetch` and asserts `expect(fetchSpy).toHaveBeenCalledWith('https://app.sandbox.midtrans.com/snap/v1/transactions', expect.objectContaining({ method: 'POST' }))`.
   - Switching `midtrans-client.ts` to `ky` causes `ky` to invoke `globalThis.fetch(new Request(url, ...))` (`https://github.com/sindresorhus/ky/blob/main/source/core/Ky.ts`), passing a `Request` object as argument 0 instead of the URL string and breaking those existing `toHaveBeenCalledWith(urlString, ...)` assertions.
   - Switching `midtrans-client.ts` to `undici.fetch` breaks `vi.spyOn(globalThis, 'fetch')` completely unless `MockAgent` or `fetchFn` DI is added.
   - Keeping native `fetch(url, init)` inside a shared `src/lib/http/client.ts` helper (supporting both `globalThis.fetch` spies and optional `fetchFn` injection, matching `src/features/generator/places-client.ts:75`) preserves every existing assertion in `billing.spec.ts` without test rewrites.

---

## Recommendations

### OpenAI (`src/features/generator/openai.ts`)

**Primary recommendation: keep native `fetch` via a shared `src/lib/http/client.ts` helper and replace `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` with `z.toJSONSchema(generatedSeedSchema, { target: 'draft-7' })`.**

Concrete changes:

1. **Delete `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` (`src/features/generator/openai.ts:12-81`, 70 lines).** Cache `const STOREFRONT_SEED_JSON_SCHEMA = z.toJSONSchema(generatedSeedSchema, { target: 'draft-7' })` at module initialization (or remove `$schema` if desired; OpenAI ignores/accepts draft-7 metadata). Update `src/features/generator/generator.spec.ts:352-383` to assert `anyOf` nullable fields instead of `type: ['integer', 'null']`.
2. **Guard `result.status === 'incomplete'` in `extractResponseText()` (`src/features/generator/openai.ts:147-166`).** Add `status?: string; incomplete_details?: { reason?: string }` to `OpenAiResponsesApiPayload` and fail before `JSON.parse()` when `result.status === 'incomplete'`.
3. **Use `fetchWithRetry` from `src/lib/http/client.ts` with explicit `POST` retry opt-in.** Configure `retryMethods: ['POST']`, `maxRetries: 2`, `retryStatusCodes: [408, 409, 429, 500, 502, 503, 504]`, `respectShouldRetryHeader: true` (`x-should-retry`), `perAttemptTimeoutMs: options?.timeoutMs ?? 12_000`, `totalTimeoutMs: Math.max((options?.timeoutMs ?? 12_000) * 2 + 1_000, 25_000)`, full jitter exponential backoff (`500` ms base, `4_000` ms cap), and `Retry-After` / `retry-after-ms` capping at `5_000` ms inside the remaining total budget.

**When to switch to `openai@7.69.0` later:** If MeracikWeb adds SSE streaming (`responses.stream()`), multi-turn Responses tool calling (`zodResponsesFunction`), or batch/file APIs, adopt `openai@7.69.0` with `client.responses.parse()` and `zodTextFormat(generatedSeedSchema, 'storefront_seed')`. Configure `new OpenAI({ apiKey, timeout: 12_000, maxRetries: 2 })` and pass `{ signal: AbortSignal.timeout(25_000) }` per request so retries remain bounded.

### Midtrans (`src/features/billing/midtrans-client.ts`)

**Primary recommendation: keep native `fetch` via the shared `src/lib/http/client.ts` helper, add mandatory timeouts, disable retries on Snap `POST`, enable retries on Status `GET`, and validate responses with Zod.**

Concrete changes:

1. **`createSnapTransaction()` (`src/features/billing/midtrans-client.ts:39-80`)**:
   - Use `maxRetries: 0` (never retry `POST /snap/v1/transactions` with the same `order_id`).
   - Add `perAttemptTimeoutMs: 10_000` (`totalTimeoutMs: 10_000`) so stalled Midtrans sockets cannot hang a Route Handler indefinitely.
   - Parse the JSON response with a Zod schema (`z.object({ redirect_url: z.string().url(), token: z.string().min(1) })`) instead of `as { redirect_url: string; token: string }`.
   - Wrap errors in a typed `MidtransApiError` (with `status`, `code`: `'TIMEOUT' | 'UPSTREAM_ERROR' | 'VALIDATION_ERROR'`) and cancel error response bodies cleanly if needed after reading text.
2. **`fetchMidtransStatus()` (`src/features/billing/midtrans-client.ts:82-108`)**:
   - Use `maxRetries: 2` (`retryMethods: ['GET']`, `retryStatusCodes: [408, 429, 500, 502, 503, 504]`), `perAttemptTimeoutMs: 6_000`, `totalTimeoutMs: 15_000`.
   - Validate JSON responses with a Zod schema extending `midtransNotificationSchema` / `MidtransStatusResponse` fields, and explicitly classify body `status_code` errors (`>= 400` other than `'407'` expired).
3. **`checkout.ts` and `checkout/route.ts` resilience (`src/features/billing/checkout.ts:60-80`, `src/app/api/checkout/route.ts:41-45`)**:
   - Catch `MidtransApiError` in `createCheckoutSession()` or `POST /api/checkout` so upstream timeouts return `504` and upstream HTTP failures return `502` with a sanitized message instead of leaking raw Midtrans bodies in `500` responses. (Marking the orphaned `pending` `subscription_payments` row as `failed` on non-ambiguous `4xx` rejections is also worth considering in implementation.)

---

## Code deletion and `src/lib/http/` consolidation analysis

| File                                      | Candidate removal or simplification                                                                                                                                                                                                                                | Estimated line delta                              | Net effect                                                                                                                |
| :---------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------ |
| `src/features/generator/openai.ts`        | Delete `OPENAI_STOREFRONT_SEED_JSON_SCHEMA` (`12-81`) and replace with `z.toJSONSchema(generatedSeedSchema, { target: 'draft-7' })`; use `fetchJsonWithRetry` from `@/lib/http/client`                                                                             | -75 lines                                         | Eliminates schema drift between `schema.ts` and `openai.ts`; adds `408`/`409`/`429`/`5xx` retries and total timeout bound |
| `src/features/generator/generator.ts`     | Delete `isTimeoutError()` (`32-39`) if callers check `error instanceof HttpTimeoutError` from `@/lib/http/client`                                                                                                                                                  | -8 lines                                          | Unifies timeout detection across `openai.ts`, `places-client.ts`, and `midtrans-client.ts`                                |
| `src/features/generator/places-client.ts` | Optionally replace per-function `fetchImpl` + `AbortSignal.timeout` + `classifyNetworkError` boilerplate (`122-189, 293-321, 358-378, 408-428`) with `@/lib/http/client`                                                                                           | -45 to -60 lines                                  | One timeout/cancel/retry/logging convention across Google Places, OpenAI, and Midtrans                                    |
| `src/features/billing/midtrans-client.ts` | Replace duplicate `fetch` + `!response.ok` error blocks (`53-72, 87-105`) with `@/lib/http/client` + Zod response parsing                                                                                                                                          | ~0 net (replaces boilerplate with Zod + timeouts) | Closes missing-timeout bug on both Midtrans endpoints and eliminates unsafe `as` casts                                    |
| `src/lib/http/client.ts` (new)            | Shared ~65-line Web Fetch helper supporting `perAttemptTimeoutMs`, `totalTimeoutMs`, `maxRetries`, `retryMethods`, `retryStatusCodes`, `Retry-After` / `retry-after-ms`, `x-should-retry`, full jitter, `fetchFn` DI, and `HttpTimeoutError` / `HttpUpstreamError` | +65 lines                                         | Zero dependencies; compatible with `vi.spyOn(globalThis, 'fetch')` and `fetchFn` DI                                       |

Note also an unrelated cleanup discovered during inspection: `src/lib/http/request.ts:25` calls `zodError.flatten()`, which is deprecated in `zod@4.6.7` in favor of `z.flattenError(zodError)`.

---

## Proposed `CODING_STANDARDS.md` updates

`CODING_STANDARDS.md` currently governs Route Handlers (`CODING_STANDARDS.md:52-63`), Server Actions (`CODING_STANDARDS.md:41-50`), transactional email (`CODING_STANDARDS.md:69`), and `src/lib/` allowlists (`CODING_STANDARDS.md:26`), while saying nothing about outbound server HTTP clients, timeouts, retries, or JSON Schema derivation.

Propose these exact edits to `CODING_STANDARDS.md`:

1. **Update `src/lib/` directory list at `CODING_STANDARDS.md:26`:**
   - Current: ``(`auth/`, `email/`, `storage/`, `csv.ts`, `csv-download.ts`, `safe-action.ts`, `env.ts`, `utils.ts`)``
   - Proposed: ``(`auth/`, `email/`, `http/`, `storage/`, `csv.ts`, `csv-download.ts`, `safe-action.ts`, `env.ts`, `utils.ts`)`` (reflects existing `src/lib/http/request.ts` and new `src/lib/http/client.ts`).
2. **Add a concise subsection under `## Architectural boundaries` (after `### Route handlers serve external consumers only`, `CODING_STANDARDS.md:64`):**

```markdown
### Outbound HTTP integrations enforce bounded timeouts and idempotency-safe retries

- **Route server-to-server JSON requests through `@/lib/http/client`.** Never call bare `fetch` without an `AbortSignal` timeout. Bound every request with an explicit per-attempt timeout and, when retrying, an aggregate `totalTimeoutMs` via `AbortSignal.any`.
- **Never auto-retry non-idempotent `POST` requests without upstream idempotency guarantees.** Enable retries only for idempotent `GET`/`HEAD` requests (such as Midtrans status checks and Google Places lookups) or stateless endpoints (such as OpenAI `/v1/responses` generation). Midtrans Snap creation (`POST /snap/v1/transactions`) must run with `maxRetries: 0` because `order_id` is single-use.
- **Derive JSON Schemas from Zod schemas.** Use `z.toJSONSchema(schema, { target: 'draft-7' })` (or an SDK helper built on it) rather than maintaining a duplicate manual JSON Schema object, and keep post-parse Zod validation for `.superRefine()` invariants.
```

---

## Primary-source references

- Repository files inspected:
  - `package.json:55-58` (`undici ^8.14.0`, `zod ^4.6.7`, `next 16.4.5`)
  - `next.config.ts:15-19` (`cacheComponents: true`, `serverExternalPackages`)
  - `CODING_STANDARDS.md:26, 41-69`
  - `src/lib/env.ts:22-25, 42-44`
  - `src/lib/http/request.ts:5-29`
  - `src/features/generator/openai.ts:10-231`
  - `src/features/generator/generator.ts:32-39, 71-103`
  - `src/features/generator/schema.ts:21-97`
  - `src/features/generator/generator.spec.ts:352-392`
  - `src/features/generator/places-client.ts:21, 91-189, 293-428`
  - `src/features/generator/maps-url.ts:592-606, 722-734`
  - `src/features/auth/actions.ts:130-151`
  - `src/features/billing/midtrans-client.ts:13-108`
  - `src/features/billing/checkout.ts:60-87, 189-266`
  - `src/features/billing/billing.spec.ts:610-698`
  - `src/db/schema/subscription-payments.ts:10-28`
  - `src/app/api/generate/route.ts:9-49`
  - `src/app/api/checkout/route.ts:9-45`
  - `src/app/api/checkout/verify/route.ts:52-85`
- Installed `node_modules` primary files:
  - `node_modules/zod/package.json:1-147`, `node_modules/zod/v4/classic/external.d.ts:11`, `node_modules/zod/v4/core/json-schema-processors.d.ts:59`
  - `node_modules/undici/package.json:1-140`, `node_modules/undici/lib/handler/retry-handler.js:100-380, 535-670`, `node_modules/undici/lib/dispatcher/retry-agent.js:7-48`, `node_modules/undici/lib/interceptor/retry.js:1-19`, `node_modules/undici/docs/docs/api/RetryHandler.md`, `node_modules/undici/docs/docs/api/RetryAgent.md`, `node_modules/undici/docs/docs/api/Interceptors.md`, `node_modules/undici/docs/docs/best-practices/undici-vs-builtin-fetch.md`
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/runtime.md:18-25`, `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/maxDuration.md:1-18`
- External official documentation, source repositories, and package manifests:
  - `openai@7.69.0` npm manifest: `https://registry.npmjs.org/openai/latest`
  - `openai@7.69.0` bundle size: `https://bundlephobia.com/api/size?package=openai@7.69.0`
  - `openai/openai-node` source and docs: `https://github.com/openai/openai-node/blob/master/package.json`, `https://github.com/openai/openai-node/blob/master/src/client.ts`, `https://github.com/openai/openai-node/blob/master/src/helpers/zod.ts`, `https://github.com/openai/openai-node/blob/master/src/lib/transform.ts`, `https://github.com/openai/openai-node/blob/master/src/lib/ResponsesParser.ts`, `https://github.com/openai/openai-node/blob/master/docs/configuration.md`, `https://github.com/openai/openai-node/blob/master/docs/structured-outputs.md`, `https://github.com/openai/openai-node/blob/master/docs/helpers.md`, `https://github.com/openai/openai-node/blob/master/tests/client-behavior.test.ts`
  - OpenAI Structured Outputs API docs: `https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses`
  - `ky@2.2.0` npm manifest, bundle size, and source: `https://registry.npmjs.org/ky/latest`, `https://bundlephobia.com/api/size?package=ky@2.2.0`, `https://github.com/sindresorhus/ky/blob/main/readme.md`, `https://github.com/sindresorhus/ky/blob/main/source/core/Ky.ts`, `https://github.com/sindresorhus/ky/blob/main/source/utils/normalize.ts`, `https://github.com/sindresorhus/ky/blob/main/source/utils/timeout.ts`
  - `ofetch@1.5.1` npm manifest, bundle size, and source: `https://registry.npmjs.org/ofetch/latest`, `https://bundlephobia.com/api/size?package=ofetch@1.5.1`, `https://github.com/unjs/ofetch/blob/main/src/fetch.ts`, `https://github.com/unjs/ofetch/blob/main/src/utils.ts`
  - `p-retry@9.0.0` npm manifest, bundle size, and source: `https://registry.npmjs.org/p-retry/latest`, `https://bundlephobia.com/api/size?package=p-retry@9.0.0`, `https://github.com/sindresorhus/p-retry/blob/main/index.js`
  - Midtrans Snap, Core Status, and error documentation: `https://docs.midtrans.com/docs/snap-snap-integration-guide`, `https://docs.midtrans.com/reference/backend-integration`, `https://docs.midtrans.com/reference/sample-response`, `https://docs.midtrans.com/reference/code-4xx`, `https://docs.midtrans.com/reference/status-codes`, `https://docs.midtrans.com/docs/error-code-and-response-code`, `https://docs.midtrans.com/docs/technical-faq`, `https://docs.midtrans.com/reference/get-transaction-status`
  - `midtrans-client@1.4.3` official repository: `https://github.com/Midtrans/midtrans-nodejs-client/blob/master/package.json`, `https://github.com/Midtrans/midtrans-nodejs-client/blob/master/lib/httpClient.js`
  - Node.js `AbortSignal.timeout` and `AbortSignal.any`: `https://nodejs.org/api/globals.html#static-method-abortsignaltimeoutdelay`
