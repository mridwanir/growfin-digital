# Date serialization across React 19 Flight, Next.js 16 Cache Components, and Drizzle ORM

## Executive summary

JavaScript `Date` instances serialize and reconstruct natively across every React Server Component (RSC) and Server Function boundary in Next.js 16.4.5 with React 19.3.0. React's Flight wire protocol encodes `Date` values with the `$D` prefix and UTC ISO-8601 strings, then parses them back into real `Date` instances on both the client and the server. Inside Next.js 16 `use cache` functions, cache keys encode `Date` arguments with `encodeReply` and reconstruct them with `decodeReply`, while cached return values round-trip through Flight streams (`renderToReadableStream` and `createFromReadableStream`) so both cache misses and cache hits return real `Date` instances.

MeracikWeb's `CODING_STANDARDS.md` line 38 prohibits passing `Date` objects across the RSC and Client Component boundary. That rule forced teams to build manual DTO mappers (`src/features/catalog/serializers.ts`, `src/features/storefront/utils/serialization.ts`), duplicate `Serialized*` types (`SerializedProduct`, `SerializedCategory`, `SerializedTenant`, `SerializedSubscriptionPayment`, `SerializedOverviewTenant`), and inline `.toISOString()` conversions in pages and layouts. Meanwhile, `updateTenantSettingsAction` in `src/features/dashboard/actions.ts` already returns a Drizzle `Tenant` record containing raw `Date` fields directly across a Server Action boundary, forcing `src/features/dashboard/components/settings-client.tsx` to normalize `Date | string | null` defensively at runtime.

Relaxing `CODING_STANDARDS.md` line 38 to permit native `Date` instances across RSC and Server Action boundaries lets the codebase delete the recursive `serializeRecord` runtime walker, retire `Serialized*` timestamp remapping types, and keep Drizzle schema types (`$inferSelect`) as the single contract from PostgreSQL through UI components. JSON Route Handlers under `src/app/api/`, `localStorage` persistence, and client timezone formatting remain explicit serialization boundaries that require string representations or explicit time zones.

## 1. React 19 Flight protocol mechanics for `Date`

### Official support across Server Components and Server Functions

React 19 documents `Date` as a built-in serializable type in both directions:

- **Server-to-Client (`'use client'` props and Server Function return values)**: Official React documentation lists `Date` alongside primitives, plain objects, arrays, `Map`, `Set`, `TypedArray`, `ArrayBuffer`, Server Functions, JSX, and Promises (`https://react.dev/reference/rsc/use-client#serializable-types`).
- **Client-to-Server (`'use server'` arguments)**: Official React documentation lists `Date` alongside primitives, `Map`, `Set`, `TypedArray`, `ArrayBuffer`, `FormData`, plain objects, Server Functions, and Promises (`https://react.dev/reference/rsc/use-server#serializable-parameters-and-return-values`).

### Exact wire format (`$D` tag) and serializer paths

Next.js 16.4.5 vendors `react-server-dom-webpack` pinned to `react@19.3.0-canary-278794d7-20261002` (`node_modules/next/dist/compiled/react-server-dom-webpack/package.json:54-56`). Both the vendored Next.js runtime and upstream `facebook/react` implement `$D` serialization across four entry points:

1. **Server-to-Client (`renderToReadableStream` / `prerender`)**:
   - In `resolveModel` (`https://raw.githubusercontent.com/facebook/react/main/packages/react-server/src/ReactFlightServer.js:3566-3640`; local `node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-server.node.development.js:2353-2386`), React invokes `value.toJSON(parentPropertyName)` when present. In development mode, React logs an error for custom objects with `.toJSON()`, explicitly exempting `originalValue instanceof Date` (`ReactFlightServer.js:3584-3592`; local line 2362).
   - For a `Date` inside an object or array, `Date.prototype.toJSON()` converts the `Date` to a UTC ISO-8601 string ending in `'Z'` before `renderModelDestructive` runs. `renderModelDestructive` inspects strings ending in `'Z'`, checks `parent[parentPropertyName] instanceof Date`, and returns `serializeDateFromDateJSON(value)` (`"$D" + value`) (`ReactFlightServer.js:4089-4093, 5294-5301`; local lines 3038-3040).
   - When `renderModelDestructive` encounters an un-stringified `Date` directly, it hits `if (value instanceof Date) return serializeDate(value)` (`"$D" + value.toJSON()`) (`ReactFlightServer.js:4083-4087, 5235-5237`; local line 2996).
   - Example wire value for `new Date('2026-12-02T00:00:00.000Z')`: `"$D2026-12-02T00:00:00.000Z"`.

2. **Client-to-Server Function arguments (`encodeReply`)**:
   - `processReply` serializes arguments using `JSON.stringify(model, resolveToJSON)` (`https://raw.githubusercontent.com/facebook/react/main/packages/react-client/src/ReactFlightReplyClient.js:986-998, 1016`; local `node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-client.node.development.js:799-807`).
   - Per ECMAScript `SerializeJSONProperty`, `JSON.stringify` invokes `Date.prototype.toJSON()` before calling the `resolveToJSON(key, value)` replacer. Inside `resolveToJSON`, `value` is the `'Z'`-suffixed ISO string while `this[key]` (`parent[key]`) retains the original `Date`. React exempts `originalValue instanceof Date` from the non-plain-object dev error (`ReactFlightReplyClient.js:460-464`; local `client.node.development.js:463`), then emits `"$D" + value` when `value[value.length - 1] === 'Z' && parent[key] instanceof Date` (`ReactFlightReplyClient.js:892-901`; local `client.node.development.js:739-741`).

3. **Server deserialization (`decodeReply` / `decodeReplyFromAsyncIterable`)**:
   - `parseModelString` matches prefix `$D` and reconstructs the instance with `new Date(Date.parse(value.slice(2)))` (`https://raw.githubusercontent.com/facebook/react/main/packages/react-server/src/ReactFlightReplyServer.js:1800-1803`; local `react-server-dom-webpack-server.node.development.js:5759-5760`).

4. **Client deserialization (`createFromReadableStream` / `createFromFetch`)**:
   - `parseModelString` matches prefix `$D` and reconstructs the instance with `new Date(Date.parse(value.slice(2)))` (`https://raw.githubusercontent.com/facebook/react/main/packages/react-client/src/ReactFlightClient.js:3248-3251`; local `react-server-dom-webpack-client.node.development.js:3033-3034`).

### Edge cases: Invalid `Date`, non-plain `Date` subclasses, nesting, and timezone preservation

- **Invalid `Date` (`new Date(NaN)`) silently becomes `null` in objects, arrays, and Server Function payloads**: Because both `resolveModel` (`ReactFlightServer.js:3581`) and `encodeReply`'s `JSON.stringify` (`ReactFlightReplyClient.js:997`) invoke `Date.prototype.toJSON()` before type tagging, and ECMAScript `Date.prototype.toJSON()` returns `null` when the time value is `NaN`, an Invalid `Date` serializes on the wire as JSON `null` rather than `"$D..."`. A direct call to `renderModelDestructive` on an un-stringified `new Date(NaN)` (such as returning `new Date(NaN)` directly from a Server Component function body before `resolveModel` runs on its return value) hits `serializeDate` and produces `"$Dnull"`, which `new Date(Date.parse("null"))` decodes back into an Invalid `Date`. Do not pass unvalidated `new Date(NaN)` values across boundaries; validate dates before returning or passing them.
- **Subclasses and custom properties on `Date`**: In `resolveModel` and `encodeReply`, any own properties attached to a `Date` instance are discarded because `toJSON()` replaces the object with its ISO string. Subclasses overriding `toJSON()` to return a non-`'Z'` string or non-string trigger React's dev error for non-plain objects (`ReactFlightServer.js:3606-3629`).
- **Nested `Date` instances**: `resolveModel` recurses through plain objects and arrays (`ReactFlightServer.js:3657-3690`; local lines 2388-2419), `serializeMap` and `serializeSet` outline entries via `outlineModel` (`ReactFlightServer.js:4346-4375`), and `JSON.stringify` in `encodeReply` traverses nested objects, arrays, outlined `Map`s, and outlined `Set`s (`ReactFlightReplyClient.js:715-732`). Nested `Date` properties at any depth reconstruct as `Date` instances.
- **UTC instant preservation vs timezone offsets**: JavaScript `Date` stores only a UTC millisecond epoch timestamp. `Date.prototype.toJSON()` calls `toISOString()`, always emitting UTC (`Z`), and `new Date(Date.parse(...))` parses that exact UTC timestamp on the receiving runtime. No local timezone offset is carried or altered by Flight serialization.

## 2. Next.js 16.4.5 with `cacheComponents: true` and `partialPrefetching: true`

Next.js enables `cacheComponents: true` and `partialPrefetching: true` in `next.config.ts:15-16`. Official Next.js 16 documentation explicitly lists `Dates` as supported in both `'use cache'` arguments and return values (`https://nextjs.org/docs/app/api-reference/directives/use-cache#supported-types`; local `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache.md:157-170`). The same Flight pipeline powers `'use cache'`, `'use cache: private'`, and `'use cache: remote'` (`https://nextjs.org/docs/app/api-reference/directives/use-cache-private`).

### Passing `Date` as arguments (cache keys) to `'use cache'`

In `packages/next/src/server/use-cache/use-cache-wrapper.ts` (upstream `https://raw.githubusercontent.com/vercel/next.js/v16.4.5/packages/next/src/server/use-cache/use-cache-wrapper.ts:2361-2367, 2489-2494`; local `node_modules/next/dist/esm/server/use-cache/use-cache-wrapper.js:1497-1505, 1597-1598`):

1. Next.js constructs `cacheKeyParts = [id, args, implementationPart]` and serializes it via `encodeReply(cacheKeyParts, { temporaryReferences, signal })` from `react-server-dom-webpack/client`.
2. When arguments are plain objects, arrays, primitives, or `Date`s (no `FormData`, `Map`, `Set`, or `Blob`), `encodeReply` returns a deterministic JSON string directly. A `Date` argument appears in `serializedCacheKey` as `"$D<ISO-8601-UTC>"`, so two `Date` instances representing the same millisecond instant produce the identical cache key regardless of which timezone constructed them.
3. On a cache miss, `generateCacheEntryImpl` (`use-cache-wrapper.ts:1412-1468`; local lines 787-831) calls `decodeReply` (or `decodeReplyFromAsyncIterable` when `FormData` is returned) from `react-server-dom-webpack/server`, turning `"$D..."` back into a `Date` instance before invoking `fn(...args)`.
4. Passing a high-entropy `new Date()` timestamp (exact current millisecond) as an argument creates a new cache key on every call and defeats caching; pass truncated buckets (such as an `Asia/Jakarta` calendar date string `'YYYY-MM-DD'` or rounded hour) when time-windowed keys are needed.

### Returning `Date` from `'use cache'` functions

Unlike legacy `unstable_cache` (which used JSON serialization and converted `Date` to an ISO string), `'use cache'` serializes return values with React Flight:

1. On generation inside `generateCacheEntryImpl` (`use-cache-wrapper.ts:1507-1789`; local lines 857-1062), Next.js encodes the return value with `renderToReadableStream` (or `prerender` from `react-server-dom-webpack/static` during static/runtime prerendering). Any `Date` in the returned object, array, or JSX prop is emitted as `"$D<ISO-8601-UTC>"`.
2. `collectResult` buffers the raw Flight stream chunks (`use-cache-wrapper.ts:1242-1385`; local lines 676-783) and persists the `ReadableStream<Uint8Array>` in the cache handler and Resume Data Cache (RDC).
3. Both cache misses (consuming `returnStream = stream.tee()[0]`) and cache hits (consuming `entry.value` or `rdcResult.entry.value`) exit `cache()` through `createFromReadableStream(stream, ...)` (`use-cache-wrapper.ts:3950-3956`; local lines 2509-2515).
4. `createFromReadableStream` decodes `"$D..."` back into a real `Date` instance (`instanceof Date === true`) on both cache misses and cache hits.

### Interaction with `partialPrefetching`, static prerendering, and Server Actions

- **Static prerendering and `partialPrefetching`**: With `cacheComponents: true` and `partialPrefetching: true` (`https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents`; `https://nextjs.org/docs/app/api-reference/config/next-config-js/partialPrefetching`), prerendering uses `react-server-dom-webpack/static`'s `prerender` inside `generateCacheEntryImpl` and stores Flight streams in the RDC. `Date` instances returned by `'use cache'` (or read from PostgreSQL in dynamic Suspense boundaries) flow seamlessly into both static App Shell RSC payloads and streamed dynamic segments.
- **Synchronous `new Date()` prerender restriction**: Next.js 16 Cache Components forbids calling `new Date()` or `Date.now()` synchronously during prerendering before any uncached async I/O (`connection()`, `cookies()`, `headers()`, or uncached `db` calls), throwing `blocking-prerender-current-time` (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/io.md:6-65`; `node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md:84-105`). `Date` values read from async PostgreSQL queries (`await db.select()...`) or computed inside `'use cache'` functions do not trigger this error. Note that `src/features/storefront/loader.ts:136, 289` constructs `updatedAt: new Date()` as a fallback when no `storefrontConfigs` row exists; because it runs after `await db.select()...`, dynamic renders allow it, though moving it inside a `'use cache'` function would freeze the fallback timestamp for the cache lifetime.
- **Server Actions (`'use server'`)**: Next.js Server Actions serialize return values and re-rendered RSC trees in the same Flight response (`https://nextjs.org/docs/app/guides/server-actions#a-single-response-carries-data-and-ui`), preserving `Date` instances in both the action return value (`ActionResult<T>`) and refreshed Server Component props. Note Next.js's security guideline in `https://nextjs.org/docs/app/guides/server-actions#security`: constrain action return values to fields the UI renders (omitting internal foreign keys like `organizationId`), which is a field-projection concern rather than a `Date` serialization restriction.

## 3. Drizzle ORM (`^1.0.0-rc.5`) Date columns and runtime behavior

### `pg-core` column definitions and `node-postgres` codecs

Drizzle ORM supports `mode: 'date'` (inferred as `Date`) and `mode: 'string'` (inferred as `string`) on PostgreSQL `timestamp()` and `date()` columns (`https://orm.drizzle.team/docs/column-types`):

- **`timestamp(name, config)`** (`node_modules/drizzle-orm/pg-core/columns/timestamp.js:70-74`, `timestamp.d.ts:46-52`): Defaults to `mode: 'date'`.
  - When `mode: 'date'` and `withTimezone: true`, `PgTimestamp` sets `codec = "timestamptz"` (`timestamp.js:28`).
  - When `mode: 'date'` and `withTimezone: false`, `PgTimestamp` sets `codec = "timestamp"`.
  - When `mode: 'string'`, `PgTimestampString` sets `codec = "timestamptz:string"` or `"timestamp:string"` (`timestamp.js:60`).
- **`node-postgres` runtime decoding** (`src/db/index.ts:1-38` uses `drizzle-orm/node-postgres` with `pg.Pool`):
  - `NodePgSession` overrides `pg`'s default type parsers for `TIMESTAMPTZ`, `TIMESTAMP`, `DATE`, and `INTERVAL` to `noop` (`node_modules/drizzle-orm/node-postgres/session.js:10-24`), passing raw PostgreSQL wire strings to Drizzle's codec layer instead of letting `pg` parse them with Node's local timezone.
  - `nodePgCodecs` (`node_modules/drizzle-orm/node-postgres/codecs.js:33-50`) defines:
    - `timestamptz`: `normalize: textToDate` (`(v) => new Date(v)` in `node_modules/drizzle-orm/pg-core/codecs.js:745`). PostgreSQL returns `timestamptz` with an explicit offset (for example `+00`), so `new Date(v)` yields the exact UTC instant.
    - `timestamp`: `normalize: textToDateWithTz` (`(v) => new Date(v + "+0000")` in `pg-core/codecs.js:746`), forcing UTC interpretation on offset-less Postgres timestamps.
    - `timestamptz:string` / `timestamp:string`: no `normalize` decoder; returns raw PostgreSQL wire text (for example `"2026-11-30 08:15:30.123456+00"`, not RFC 3339 / ISO-8601 `"2026-11-30T08:15:30.123Z"`), whose formatting depends on the database session `timezone` and `DateStyle` (`https://orm.drizzle.team/docs/column-types`; `https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1rc6`).

### Current MeracikWeb schema declarations

Every timestamp column in MeracikWeb already uses `timestamp('...', { mode: 'date', withTimezone: true })`:

- `src/db/schema/catalog.ts:55, 68`: `products.createdAt`, `products.updatedAt`
- `src/db/schema/auth.ts:104, 107, 116, 119`: `organization.createdAt`, `organization.domainActiveUntil`, `organization.siteActiveUntil`, `organization.updatedAt` (plus Better Auth tables `user`, `session`, `invitation`, `account`, `verification`)
- `src/db/schema/storefront.ts:218`: `storefrontConfigs.updatedAt`
- `src/db/schema/subscription-payments.ts:15, 17, 23`: `subscriptionPayments.createdAt`, `subscriptionPayments.paidAt`, `subscriptionPayments.updatedAt`
- `src/db/schema/analytics.ts:46`: `analyticsEvents.createdAt`

Changing Drizzle columns to `mode: 'string'` is **not** recommended for MeracikWeb: PostgreSQL's raw wire strings (`"YYYY-MM-DD HH:mm:ss.ffffff+00"`) vary with server `timezone`/`DateStyle`, lack ISO-8601 `'T'`/`'Z'` guarantees for lexicographical sorting or client parsing, and lose native `Date` compatibility with `next-intl`'s `formatter.dateTime(date)` (`src/lib/i18n/format.ts:24-28`) and Drizzle query predicates (`gte(analyticsEvents.createdAt, bounds.currentStart)` in `src/features/analytics/queries.ts:179`). Keeping `mode: 'date', withTimezone: true` is the cleanest choice.

## 4. MeracikWeb codebase audit and `CODING_STANDARDS.md` evaluation

### Existing Date serialization boilerplate and blast radius

Because `CODING_STANDARDS.md:38` states _"Never pass Date objects, classes, or unneeded database fields across the boundary"_, the codebase currently maintains multiple overlapping DTO layers and manual serializers:

| Mechanism                                   | Location                                                                                                                                                                                                                                                                                                          | What it does                                                                                                                                                                                                    | Ongoing cost and anomalies                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manual product/category mapper              | `src/features/catalog/serializers.ts:1-71`, `src/features/catalog/types.ts:120-140`, `src/features/catalog/queries.ts:50-153`                                                                                                                                                                                     | Copies 20+ `Product` fields and all `Variant`/`Option` fields by hand just to call `.toISOString()` on `createdAt` and `updatedAt` and drop `organizationId`.                                                   | Every new `products` column requires editing schema, `serializeProduct`, `SerializedProduct` `Omit<...>`, and 5+ test fixture builders (`catalog.spec.ts:307`, `serializers.spec.ts:5`, `catalog-dialogs.spec.tsx:39`, `product-form.spec.tsx:51`, `products-workspace.spec.tsx:35`). Client catalog UI does not even render `createdAt` or `updatedAt`; `filters.ts:184, 208` only sorts by `createdAt` via `b.createdAt.localeCompare(a.createdAt)`.                                                                                                                                                         |
| Recursive object walker (`serializeRecord`) | `src/features/storefront/utils/serialization.ts:1-31`, `src/features/storefront/types.ts:150-152`                                                                                                                                                                                                                 | Recursively clones every object and array on the server (and client) to turn `Date` into `string`, exposing `Serializable<T>`.                                                                                  | Called redundantly **twice** in production storefront rendering: `src/app/(storefront)/site/[slug]/page.tsx:96-99` serializes `tenant`, `config`, `categories`, and `products`, then passes them to `RoastCraftRenderer` (`src/features/storefront/engine/renderer.tsx:151-153`), which walks and clones `tenant`, `categories`, and `products` a second time. Also invoked in `src/app/(storefront)/preview/[tenantSlug]/page.tsx:68-73`, `src/features/storefront/preview/preview-client.tsx:131`, `src/app/(dashboard)/dashboard/editor/page.tsx:30-35`, and `src/features/editor/components/root.tsx:367`. |
| Re-parsing strings back into `Date`         | `src/features/storefront/preview/preview-client.tsx:47-50`, `src/features/editor/components/root.tsx:318-322, 347-363`, `src/features/billing/policy.ts:89-92`, `src/features/dashboard/components/settings/plan-billing-tab.tsx:288, 711`, `src/features/dashboard/components/settings/custom-domain-tab.tsx:78` | Client components immediately reconstruct `new Date(...)` from the ISO strings that `serializeRecord` or `.toISOString()` just produced.                                                                        | Pure round-trip waste (`Date -> string -> Date`) plus dual union types (`Date \| string \| null`) in `TenantEntitlementInput` (`policy.ts:15-24`), `ProductWithVariants` (`src/features/storefront/catalog/types.ts:46-47`), and `RoastCraftRendererProps` (`renderer.tsx:53-56`).                                                                                                                                                                                                                                                                                                                             |
| Inline `.toISOString()` DTOs in dashboard   | `src/app/(dashboard)/(workspace)/layout.tsx:23-33`, `src/app/(dashboard)/(workspace)/dashboard/settings/page.tsx:48-77`, `src/features/dashboard/queries.ts:111-121`, `src/features/dashboard/types.ts:40-55`                                                                                                     | Hand-picks tenant/payment fields and converts `domainActiveUntil`, `siteActiveUntil`, `createdAt`, and `paidAt` to strings (`TenantSettingsData`, `SerializedSubscriptionPayment`, `SerializedOverviewTenant`). | Diverges from `updateTenantSettingsAction` (`src/features/dashboard/actions.ts:251`), which returns `ActionResult<TenantSettings>` (`Tenant`, with real `Date` fields). `settings-client.tsx:100-115` must check `instanceof Date` to re-stringify action responses back into `TenantSettingsData` strings.                                                                                                                                                                                                                                                                                                    |

Note on `src/features/catalog/filters.ts:184, 208`: If `Product` keeps `createdAt: Date`, `compareProducts` switches from `b.createdAt.localeCompare(a.createdAt)` to `b.createdAt.getTime() - a.createdAt.getTime()`, which is faster (integer subtraction vs locale collation) and unambiguous.

### Real serialization and hydration boundaries that remain

Relaxing the RSC `Date` rule does **not** eliminate all `Date` conversion points. Four real boundaries still require care:

1. **Hydration timezone mismatch when formatting `Date` (or ISO strings) for display**:
   - Calling `.toLocaleDateString()` or `Intl.DateTimeFormat()` without an explicit `timeZone` in a Client Component causes React hydration mismatches whenever the Node.js server timezone (typically `UTC`) differs from the visitor's browser timezone (for example `Asia/Jakarta`) (`https://nextjs.org/docs/app/guides/preventing-flash-before-hydration#dates-and-formatting`).
   - MeracikWeb already solves this in the dashboard by passing `timeZone="Asia/Jakarta"` on `NextIntlClientProvider` (`src/app/(dashboard)/(workspace)/layout.tsx:45`, `src/app/(dashboard)/(workspace)/dashboard/settings/page.tsx:82`) and pinning `timeZone: 'Asia/Jakarta'` in `createLocaleFormatter` (`src/lib/i18n/format.ts:5, 24-28`). Any Client Component formatting a `Date` prop with `useFormatter().dateTime(date, ...)` under that provider, or with `createLocaleFormatter(locale).dateTime(date, ...)`, produces identical SSR and client HTML. (Note: `src/i18n/request.ts:37-40` does not set a default `timeZone` globally for `getRequestConfig`, so `NextIntlClientProvider` or `createLocaleFormatter` must continue supplying `timeZone`.)
2. **External JSON Route Handlers (`src/app/api/`)**:
   - Standard `NextResponse.json(...)` uses `JSON.stringify`, which turns `Date` values into UTC ISO-8601 strings for HTTP JSON consumers (webhooks, checkout verification, upload endpoints). External JSON schemas and `zod` client parsers (`plan-billing-tab.tsx:96-106`) must expect ISO strings from `/api/*` endpoints.
3. **Browser storage (`localStorage`) and `postMessage` payloads**:
   - Cart persistence (`CODING_STANDARDS.md:77`) serializes to JSON strings in `localStorage` and validates with Zod. Keep `z.iso.datetime()` or string timestamps in `localStorage` schemas.
4. **Vitest / unit test fixtures**:
   - Unit tests that construct mock `SerializedProduct` (`src/features/catalog/catalog.spec.ts`, `src/features/catalog/products/*.spec.tsx`) or `SerializedSubscriptionPayment` (`plan-billing-tab.spec.tsx`) currently pass ISO strings. Migrating those slices to `Date` requires updating their mock factories to `new Date(...)` (matching existing storefront and editor specs such as `src/features/storefront/utils/seo.spec.ts:16-31` and `src/features/editor/components/editor.spec.tsx:40-56`, which already pass `Date` objects).

### Proposed `CODING_STANDARDS.md` update

Update `CODING_STANDARDS.md` line 38 to distinguish security/projection hygiene (omitting internal columns like `organizationId` and secrets, and banning custom class instances/functions) from `Date` objects, which React 19 Flight handles natively.

**Current (`CODING_STANDARDS.md:38`)**:

```markdown
- **Props across the boundary are plain serialized records.** Pass normalized Drizzle records with prices as integer IDR. Never pass Date objects, classes, or unneeded database fields across the boundary.
```

**Proposed replacement**:

```markdown
- **Props across the boundary are React-serializable records with minimal fields.** Pass normalized Drizzle records (or explicit UI projections that omit internal fields like `organizationId` and secrets) with prices as integer IDR. Native `Date` instances are supported across RSC, `'use cache'`, and Server Action boundaries via React 19 Flight; never pass custom class instances, functions (except Server Actions), Symbols, or unneeded database fields. Pin an explicit `timeZone` (e.g. `Asia/Jakarta` via `NextIntlClientProvider` or `createLocaleFormatter`) whenever formatting a `Date` in a Client Component, and convert `Date` values to ISO-8601 strings only at `JSON.stringify` boundaries (`/api/*` route handlers, `localStorage`, and CSV exports).
```

### Concrete simplification impact if adopted

1. **Delete `src/features/storefront/utils/serialization.ts`** (`Serializable<T>`, `serializeRecord`) and remove all 12 call sites across `src/app/(storefront)/site/[slug]/page.tsx`, `src/app/(storefront)/preview/[tenantSlug]/page.tsx`, `src/app/(dashboard)/dashboard/editor/page.tsx`, `src/features/storefront/engine/renderer.tsx`, `src/features/storefront/preview/preview-client.tsx`, `src/features/editor/components/root.tsx`, and `tests/integration/storefront/storefront-catalog-rsc.spec.ts`, eliminating double recursive cloning on every storefront render and removing `Date` reconstruction boilerplate in `root.tsx:318-363` and `preview-client.tsx:47-50`.
2. **Simplify `src/features/catalog/serializers.ts` and `src/features/catalog/types.ts`**: Replace manual 20-field `Date`-converting `serializeProduct` with a lean projection omitting `organizationId` (or Drizzle `columns: { organizationId: false }`), keep `createdAt: Date` / `updatedAt: Date` directly from `Product`, replace `b.createdAt.localeCompare(a.createdAt)` in `src/features/catalog/filters.ts:184, 208` with `b.createdAt.getTime() - a.createdAt.getTime()`, and eliminate `Serialized*` timestamp type drift.
3. **Unify dashboard tenant/payment types**: Remove `.toISOString()` conversions and `Date | string` union guards in `src/app/(dashboard)/(workspace)/layout.tsx:28-30`, `src/app/(dashboard)/(workspace)/dashboard/settings/page.tsx:57-71`, `src/features/dashboard/queries.ts:115-118`, `src/features/dashboard/components/settings-client.tsx:104-111`, `src/features/billing/policy.ts:15-24, 89-92`, `src/features/dashboard/components/settings/plan-billing-tab.tsx:288, 711`, and `src/features/dashboard/components/settings/custom-domain-tab.tsx:78`.

## Verification and source inventory

- **React 19 Flight protocol**:
  - `https://react.dev/reference/rsc/use-client` (serializable RSC props)
  - `https://react.dev/reference/rsc/use-server` (serializable Server Function arguments and return values)
  - `https://raw.githubusercontent.com/facebook/react/main/packages/react-server/src/ReactFlightServer.js` (lines 3566-3690, 4083-4093, 5235-5301)
  - `https://raw.githubusercontent.com/facebook/react/main/packages/react-server/src/ReactFlightReplyServer.js` (lines 1800-1803)
  - `https://raw.githubusercontent.com/facebook/react/main/packages/react-client/src/ReactFlightReplyClient.js` (lines 460-480, 892-901, 986-1016)
  - `https://raw.githubusercontent.com/facebook/react/main/packages/react-client/src/ReactFlightClient.js` (lines 3248-3251)
  - Local vendored runtime: `node_modules/next/dist/compiled/react-server-dom-webpack/package.json:54-56`, `node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-server.node.development.js:2353-2386, 2996, 3038-3040, 4183-4196, 5759-5760`, `node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-client.node.development.js:739-741, 3033-3034`
- **Next.js 16.4.5 Cache Components and App Router**:
  - `https://nextjs.org/docs/app/api-reference/directives/use-cache` (local `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache.md:146-170`)
  - `https://nextjs.org/docs/app/api-reference/directives/use-cache-private` (local `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-cache-private.md`)
  - `https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents` (local `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheComponents.md`)
  - `https://nextjs.org/docs/app/api-reference/config/next-config-js/partialPrefetching` (local `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/partialPrefetching.md`)
  - `https://nextjs.org/docs/app/getting-started/server-and-client-components`
  - `https://nextjs.org/docs/app/guides/server-actions` (local `node_modules/next/dist/docs/01-app/02-guides/server-actions.md:91`)
  - `https://nextjs.org/docs/app/guides/preventing-flash-before-hydration` (local `node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md`)
  - `https://raw.githubusercontent.com/vercel/next.js/v16.4.5/packages/next/src/server/use-cache/use-cache-wrapper.ts` (lines 1242-1789, 2361-2494, 3950-3956; local `node_modules/next/dist/esm/server/use-cache/use-cache-wrapper.js:676-1084, 1497-1598, 2509-2515`)
- **Drizzle ORM (`^1.0.0-rc.5`)**:
  - `https://orm.drizzle.team/docs/column-types`
  - `https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1rc6`
  - Local source: `node_modules/drizzle-orm/pg-core/columns/timestamp.js:18-74`, `node_modules/drizzle-orm/pg-core/columns/timestamp.d.ts:46-52`, `node_modules/drizzle-orm/pg-core/columns/date.js:16-54`, `node_modules/drizzle-orm/node-postgres/session.js:10-24`, `node_modules/drizzle-orm/node-postgres/codecs.js:33-50`, `node_modules/drizzle-orm/pg-core/codecs.js:745-746`
- **MeracikWeb codebase**:
  - `CODING_STANDARDS.md:38`, `next.config.ts:15-16`, `src/db/index.ts:1-38`, `src/db/schema/*.ts`, `src/features/catalog/*`, `src/features/storefront/*`, `src/features/dashboard/*`, `src/features/editor/components/root.tsx`, `src/features/billing/policy.ts`, `src/app/(storefront)/site/[slug]/page.tsx`, `src/app/(storefront)/preview/[tenantSlug]/page.tsx`, `src/app/(dashboard)/(workspace)/layout.tsx`, `src/app/(dashboard)/(workspace)/dashboard/settings/page.tsx`, `src/lib/i18n/format.ts`, `src/i18n/request.ts`, `tests/integration/storefront/storefront-catalog-rsc.spec.ts`
