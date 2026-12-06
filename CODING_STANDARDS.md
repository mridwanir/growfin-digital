# Coding standards

The rules a human or an agent holds in their head while writing and reviewing code here. Each rule's essence is here. The longer reasoning lives in the ADR or document it links.

## Directory & module boundaries

Code is organized by vertical domain slices (`src/features/`), thin App Router surfaces (`src/app/`), centralized database schemas (`src/db/schema/`), and shared UI/infra layers. See `docs/adr/0008-feature-sliced-architecture-and-route-groups.md`.

- **`src/app/` is thin route wiring only.** Group pages into Route Groups: `(marketing)`, `(auth)`, `(dashboard)`, and `(storefront)`, with `api/` for external endpoints. Keep domain logic and UI components inside `src/features/`.
- **Features live in `src/features/<name>/`.** Canonical slices are `auth`, `storefront`, `editor`, `dashboard`, `billing`, `analytics`, and `generator`. Standardize on `components/`, `actions.ts`, `queries.ts` (or `loader.ts`), `schemas.ts`/`types.ts`, domain files, and colocated `.spec.ts`/`.spec.tsx` tests. Add sub-domain folders only for large features (such as `storefront/cart`, `storefront/catalog`, `storefront/layouts`, `storefront/sections`).

  ```text
  src/features/<slice>/
  ├── index.ts        # Client/shared public barrel (no server code or node builtins)
  ├── server.ts       # Server-only entry point (import 'server-only')
  ├── actions.ts      # Server Actions ('use server')
  ├── queries.ts      # Direct database loaders/queries (optional, or in server.ts)
  ├── types.ts        # Shared TypeScript contracts and schemas
  ├── components/     # Feature-internal UI components
  └── [subdomain]/    # Sub-domain folders for complex slices (e.g. storefront/catalog)
  ```

- **No cross-feature deep imports.** Features may only import another feature's explicit public entry points, never its internal `components/` or private helpers.
- **Split client and server entry points.** Never mix `'use client'` exports and server-only (`@/db`, `next/headers`) exports in the same `index.ts` barrel. Expose `index.ts` for client/shared exports and `server.ts` (or `actions.ts` / `queries.ts`) for server-only code.
- **Keep `src/components/ui/`, `src/components/shared/`, `src/components/brand/`, and `src/hooks/` truly shared.** Keep `src/components/ui/` strictly for pure `shadcn` (`base-nova`) primitives styled with FigCraft Tier 2 tokens, with zero imports from `@/features/*`, `@/db*`, `@/i18n/*`, or `next/*`. Keep presentational `ui/` primitives (`table.tsx`, `pagination.tsx`) RSC-safe without `'use client'`, and accept localized accessible labels via caller props rather than hardcoding English `aria-label` strings in `src/components/ui/`. Place app-composed controls shared across features (such as `ChoiceCard`, `LocaleSwitcher`, and `DataPagination`) in `src/components/shared/`, and adopt matching `ui/` primitives (`combobox`, `alert-dialog`, `toast`, `table`, `pagination`) instead of parallel custom implementations.
- **Keep `src/lib/` for infrastructure adapters and shared utilities only.** (`auth/`, `config/`, `email/`, `http/`, `i18n/`, `schemas/`, `storage/`, `csv.ts`, `csv-download.ts`, `env.ts`, `rate-limit.ts`, `redis.ts`, `safe-action.ts`, `utils.ts`). Feature-specific logic belongs in `src/features/<name>/`.
- **Isolate transactional email templates and delivery.** Author `react-email` JSX templates in `src/emails/` with `use-intl/core`, render HTML explicitly via `renderEmailHtml` in `src/lib/email/render.ts`, and dispatch through `sendTransactionalEmail` in `src/lib/email/resend.ts`.
- **Contain Better Auth's `organization` at the boundary.** `Tenant` is the canonical domain term (`GLOSSARY.md`). Keep `organization` references inside `src/db/schema/auth.ts` and `src/lib/auth/`, translate `session.activeOrganizationId` inside `src/lib/auth/` and `src/features/auth/server.ts`, and expose only `Tenant` types and helpers to `src/features/` and `src/app/` without leaking `organization` aliases or phantom `user.role` / `Customer` fixtures.
- **Mirror features in tests.** Keep unit (`.spec.ts`) and component (`.spec.tsx`) tests colocated inside `src/features/<name>/`, and organize `tests/integration/<name>/` by feature.

## Architectural boundaries

### Server Components fetch, Client Components interact

- **Server Components render data shells.** Fetch data directly from PostgreSQL through Drizzle or domain loaders in `src/features/<domain>/queries.ts` (or `loader.ts`).
- **Client Components are isolated interactive islands.** Use `'use client'` only on interactive leaves, such as cart drawers, customization dialogs, and search inputs.
- **Guard server modules with `import 'server-only'`.** Add `import 'server-only'` at the top of server-only modules (`src/db/index.ts`, `src/lib/auth/server.ts`, feature `server.ts` / `queries.ts` / `loader.ts`) so accidental imports into Client Components fail at build time.
- **Never import database clients into Client Components.** Files containing `'use client'` must never import `@/db`, `drizzle-orm`, or server authentication modules.
- **Pass native `Date` instances and minimal serialized records across boundaries.** Native `Date` objects pass across React Server Components, `'use cache'`, and Server Actions via React 19 Flight (`$D` encoding), with prices stored as integer IDR. Keep explicit minimal field projections that omit `organizationId` and sensitive columns, never pass custom class instances (including `TZDate`, `TZDateMini`, or `Temporal` objects), `Symbol`s, or non-action functions across boundaries, default platform formatting to `'Asia/Jakarta'` in `src/i18n/request.ts`, and handle multi-zone Indonesian `Tenant Timezone` (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) bounds, `Visitor Hash` daily salt rotation, and formatting via cached `Intl.DateTimeFormat` (`formatToParts`) and parameterized `createLocaleFormatter` without fixed `UTC+7` (`WIB_OFFSET_MS`) or `+07:00` arithmetic (`ADR-0020`). Convert `Date` values to ISO-8601 strings at `JSON.stringify` boundaries (API Route Handlers, `localStorage` persistence, and CSV exports).

### UI primitives, tables, charts, and interactions

- **Use `@base-ui/react/toast`, `@/components/ui/alert-dialog`, and `@/components/ui/combobox` consistently.** Mount `<Toaster />` from `@/components/ui/toast` once at persistent route-group layouts (`(dashboard)`, `(auth)`) outside `<Activity>` boundaries, patch `@base-ui/react@1.9.0` focus/visibility traps (`tabIndex={-1}` on `Toast`, accessible `ToastClose`) with localized label props, and limit toasts strictly to transient confirmations; reject `sonner`. Keep inline `<Alert>` banners for persistent form validation errors. Use `@/components/ui/alert-dialog` for destructive delete confirmations without unmounting focused actions while open, and use `@/components/ui/combobox` (`ComboboxGroup` and `ComboboxItem`) for searchable grouped pickers rather than custom `Popover` + `Input` widgets.
- **Standardize tables on RSC-safe `@/components/ui/table` and `@/components/shared/` `DataPagination`.** Keep `src/components/ui/table.tsx` and `src/components/ui/pagination.tsx` free of `'use client'`, render `<Table>` primitives with `scope="col"` on header cells and `data-state="selected"` on selected rows instead of raw `<table>` markup, and share one localized `DataPagination` component in `src/components/shared/` while leaving `ui/pagination.tsx` as pure link primitives without hardcoded English labels. Default server-paginated tables to RSC `<Table>` + `nuqs` (`shallow: false` with `useTransition`) and bounded client tables to `<Table>` + `nuqs` (`shallow: true`) + pure filter/sort helpers. Ban `@tanstack/react-table` v8 (`useReactTable`) and `'use no memo'` directives under `reactCompiler: true`; reserve `@tanstack/react-table` v9 (`>= 9.3.1` `useTable` with explicit `tableFeatures()` and `<Subscribe>` or primitive cell props) strictly for grids requiring three or more simultaneous interactive client features.
- **Render low-cardinality dashboard charts as Server Component SVG or semantic HTML.** For analytics up to `100` points per series, compute SVG geometry (`viewBox` + `aspect-*`) and localized strings in Server Components using `--color-chart-*` tokens (`src/styles/globals.css`) paired with accessible data fallbacks (`sr-only` `<table>` or visible breakdown list per WCAG 2.2 SC `1.1.1`), and isolate interactive hover, touch, and keyboard tooltips (WCAG 2.2 SC `1.4.13`) inside a thin `'use client'` overlay built on `@/components/ui/tooltip`. Do not add `recharts`, `shadcn` `chart`, or external charting packages without an explicit ADR justifying dense multi-series client exploration (`> 500` points, zoom, or brush).
- **Default ordered lists to accessible Up/Down button controls.** For ordered lists (`Product Category`, `Storefront Block`, product gallery photos, `Variant Option`s, and keyed `Storefront Editor` inspector sub-lists), use `Button` `size="icon-sm"` (`ArrowUp`/`ArrowDown` or `ArrowLeft`/`ArrowRight`) controls spaced with `gap-3`, paired with `role="status"` `aria-live="polite"` announcements and focus retention across async transitions or boundary positions (`aria-disabled` or sibling focus handoff). Add a "Move to top" / "Move to bottom" row action and batched persistence for `> 15`-item category lists. Do not add HTML5 `draggable` row handlers or third-party DnD packages (`@dnd-kit/*`, `@hello-pangea/dnd`, `@formkit/drag-and-drop`, `motion` `Reorder`, `react-aria-components`) without an ADR demonstrating a `> 15`-item workflow, React 19 `<StrictMode>` + `reactCompiler: true` safety, and WCAG 2.2 SC `2.5.7` single-pointer compliance.

### Internal mutations run in Server Actions

Internal state changes run through `next-safe-action` Server Actions in `src/features/<domain>/actions.ts`, not internal REST route handlers.

- **Centralize `createSafeActionClient` in `src/lib/safe-action.ts`.** Import `publicActionClient`, `authActionClient`, and `tenantActionClient` from `@/lib/safe-action` (`import 'server-only'`). Never call `createSafeActionClient` inside feature modules.
- **Return native `SafeActionResult` directly.** Do not define feature-local `ActionResult<T>` types. `src/lib/safe-action.ts` configures `defaultValidationErrorsShape: 'flattened'`. Invoke `.action()` Server Actions directly inside `@tanstack/react-form` `onSubmit` handlers, and map `SafeActionResult` validation and server errors into `formApi.setErrorMap({ onServer: ... })` via `toFormServerErrors` in `@/lib/safe-action-client`. Keep `useTransition` for non-form action triggers.
- **Validate inputs with localized Zod v4 schema factories.** Pass pure schema factories (`build<Name>Schema(t)` taking `LocaleTranslator<Namespace>`) directly into `next-safe-action`'s `.inputSchema(async () => ...)` callback on the server and into `@tanstack/react-form` `validators` on the client via Standard Schema v1 (`~standard`), without `localizeSchema` or global error maps. Call `schema.safeParse(value)` once inside `onSubmit` when `.transform()` or `.default()` outputs are required. Attach `{ handleValidationErrorsShape: flattenNestedValidationErrors }` from `@/lib/safe-action` on actions with multi-segment nested inputs such as product variants and options so nested field paths stay intact. Reserve `zod/v4/locales/<locale>.js` subpath imports strictly for external Route Handlers when localized technical diagnostics are needed, and never call `z.config()` per request.
- **Use single-object payloads for entity updates.** Pass the target record ID inside the single validated input object so invalid identifier checks report structured `validationErrors.fieldErrors`.
- **Enforce auth, `Tenant` scoping, and error mapping in shared middleware.** `authActionClient` and `tenantActionClient` verify sessions and active `Tenant` ownership before mutations run. `handleServerError` re-throws Next.js navigation control-flow errors, maps PostgreSQL SQLSTATE codes (`23505`, `23503`, `22P02`) to safe localized messages, and logs unexpected exceptions on the server.
- **Keep internal database mutation helpers outside `'use server'` modules.** Place non-action mutation helpers (such as `updateTenantSettings` in `src/features/dashboard/mutations.ts`) in `server-only` `mutations.ts` modules so unauthenticated helpers are never exposed as callable Server Function endpoints.

### Internationalization and client bundle isolation

- **Type shared i18n helpers with `LocaleTranslator` instead of pulling message loaders.** Use `import type { LocaleTranslator }` for shared schema factories and label builders so client modules and browser tests stay decoupled from server message catalogs.
- **Prefer Server Component translated props and scoped `NextIntlClientProvider` leaves.** Keep `messages={null}` on `(dashboard)` and `(marketing)` root layouts, resolve static Server Components directly with `getTranslations` or `createLocaleTranslator`, and pass pre-translated `labels` props (`Option 1`, typed in `labels.ts`) to static dashboard and marketing client controls. Only wrap `NextIntlClientProvider` on interactive form or editor routes (`(auth)` layout, settings, product forms, and `Storefront Editor`), picking only the exact consumed message sub-objects, inheriting the default `'Asia/Jakarta'` `timeZone` from `src/i18n/request.ts`, and passing the active `Tenant Timezone` where tenant-local timestamps render (`ADR-0020`).
- **Resolve `[locale]` routes via `next/root-params` and `generateStaticParams`.** Routes under `(marketing)/[locale]` read `locale` from `next/root-params`, while cookie-driven `(auth)` and `(dashboard)` layouts bind request locale at the root boundary via `getPlatformRequestLocale` and `setRequestLocale`.
- **Separate public `Storefront` chrome from `NextIntlClientProvider` and server utilities.** Keep public `Storefront` routes free of `NextIntlClientProvider`, resolve `StorefrontChromeMessages` on the server via `src/features/storefront/server.ts` (`i18n.server.ts`, `seo.ts`), and isolate client-safe phone and WhatsApp formatting helpers in `src/features/storefront/utils/phone.ts` and `whatsapp-client.ts` using `use-intl/core` `createTranslator` for dynamic interpolation.

### Route handlers serve external consumers and HTTP-status client lookups

Route handlers under `src/app/api/` exist for external consumers and client lookups that depend on HTTP status codes:

- Webhooks: `api/midtrans/notification`
- Auth handler: `api/auth/[...all]`
- Analytics beacon: `api/analytics/track`
- Checkout session creation: `api/checkout`, `api/checkout/verify`
- Storage: `api/storage/upload`, `api/storage/delete`
- AI generation: `api/generate`
- Pre-auth IP-rate-limited onboarding lookups: `api/onboarding/resolve-maps-link`, `api/onboarding/slug-availability`

Validate request bodies with Zod, verify cryptographic signatures on webhooks, export `maxDuration = 30` on external API routes (`api/generate`, `api/onboarding/resolve-maps-link`, `api/checkout/verify`), and return typed responses using `NextResponse.json`.

### Distributed rate limiting, caching, and trusted IP extraction

See `docs/adr/0016-serverless-rate-limiting-and-caching.md`.

- **Route distributed rate limits and TTL caches through `src/lib/`.** Use `@/lib/rate-limit` (`@upstash/ratelimit`) for rate limits and `@/lib/redis` (`@upstash/redis` or `createRedisTtlCache`) for TTL caches, keeping bounded per-isolate `Map` fallbacks inside `src/lib/`.
- **Extract client IPs through `getTrustedClientIp`.** Never parse leftmost `x-forwarded-for` values in features or routes. Use `getTrustedClientIp` in `src/lib/http/client-ip.ts` (and matching `advanced.ipAddress` config in `src/lib/auth/server.ts`), passing IPv6 `/64`-masked `rateLimitIp` to rate limiters and canonical unmasked `rawIp` to `computeVisitorHash()`.
- **Schedule background `pending` promises with `after()`.** Pass non-blocking promises from rate limiters and analytics handlers to `after()` from `next/server` via `scheduleBackgroundTask()`, guarded safely when invoked outside a Next.js request scope in tests.
- **Keep `updateTag` and `revalidateTag` in parity with `revalidatePath()`.** Whenever a mutation invalidates public `Storefront` data tagged with ``cacheTag(`storefront-${slugOrDomain}`)``, call `updateTag()` inside Server Actions and `revalidateTag(tag, { expire: 0 })` inside Route Handlers or shared helpers for both `tenant.slug` and `tenant.customDomain` when present.

### Outbound HTTP clients, Zod v4 schemas, and URL resolution

See `docs/adr/0017-external-http-clients-and-maps-resolution.md`.

- **Derive external JSON Schemas with `z.toJSONSchema()`.** Generate structured-output JSON Schemas via `z.toJSONSchema(schema, { target: 'draft-07' })` instead of duplicating hand-rolled schemas, and keep post-parse `.parse()` validation for `.superRefine()` rules.
- **Route server-to-server JSON calls through `@/lib/http/client`.** Enforce bounded per-attempt and total `AbortSignal` timeouts, set `maxRetries: 0` on non-idempotent `POST` calls without upstream idempotency keys, opt into retries only for idempotent or stateless calls, and cancel response bodies on non-OK errors.
- **Ban server-side HTTP fetching of user-supplied URLs.** Resolve external resources through first-party vendor APIs (such as `mapstools.googleapis.com/v1:resolveMapsUrls`) rather than fetching or chasing redirects on user-supplied URLs. Any future feature that requires arbitrary outbound URL fetches requires an explicit ADR plus `redirect: 'manual'`, a DNS-pinned `undici` dispatcher, and `node:net` `BlockList`.

### CSV exports and transactional email delivery

- **Use shared CSV serialization and download utilities.** Serialize CSV exports through `@/lib/csv` (`serializeCsv`, `createCsvStream`, `sanitizeCsvCell`), which provides RFC 4180 quoting, UTF-8 BOM, CRLF line endings, finite `number` and `bigint` negative preservation, and OWASP CWE-1236 formula neutralization. Trigger browser downloads through `@/lib/csv-download` (`triggerCsvDownload`, `formatDateStampInTimeZone`) using the active `Tenant Timezone` (`'Asia/Jakarta'` default) for date-stamped filenames (`ADR-0020`).
- **Set hardened headers on streaming CSV Route Handlers.** Return `Content-Type: text/csv; charset=utf-8`, RFC 6266 `Content-Disposition: attachment; filename="..."`, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`.
- **Enforce transactional email delivery and sanitization checks.** Validate dynamic URLs with `sanitizeEmailHref` (`http:`, `https:`, `mailto:` only), strip `\r` and `\n` from subjects with `sanitizeEmailSubject`, validate `Tenant` slugs against `^[a-z0-9-]+$` before building `Storefront` links, check `{ data, error }` in `sendTransactionalEmail`, and attach `idempotencyKey` (such as `invoice/${orderId}`) on invoice sends.

## State management

### State lives at the narrowest scope

- **Scope URL search parameter state with `nuqs` to `(dashboard)`.** Mount `NuqsAdapter` strictly in `src/app/(dashboard)/layout.tsx`. Use `useQueryState` or `useQueryStates` with `shallow: true` and `history: 'replace'` for client-filtered views such as catalog products and settings tabs, and use `shallow: false` with `useTransition` for server-queried views such as overview date ranges. On the server, resolve query parameters with `nuqs/server` `createSearchParamsCache` or `createLoader` outside any `'use cache'` boundary, and wrap URL-reading client islands in explicit `<Suspense>` boundaries so Next.js 16 `cacheComponents: true` static shells remain valid. Keep `(auth)` plan hints server-only via `await searchParams`.
- **Exempt public `Storefront` filters from URL state.** Coordinate header search, featured category triggers, and unscoped catalog grids through `StorefrontCatalogFilterProvider` React Context and `@base-ui/react/tabs` (`activateOnFocus={true}`, `loopFocus={true}`) inside `RoastCraftRenderer` with zero `window` `CustomEvent` buses. Keep `/site/[slug]` URLs unparameterized so `'use cache'` stays single-keyed per tenant and locale.
- **Standardize dashboard, catalog, and auth submission forms on `@tanstack/react-form`.** Use `useForm` paired with `@/components/ui/field` primitives and JSX child functions (`<form.Field name="...">{field => ...}</form.Field>`, never a `children` prop) for submission forms, and subscribe to form state with `<form.Subscribe>` or `useSelector` (`ADR-0019`). Ban `react-hook-form` and `'use no memo'` directives under `reactCompiler: true`. Exempt public `Storefront` search and visitor checkout islands per `ADR-0001`, and reserve `useTransition` and `useOptimistic` for non-form action triggers and optimistic list updates. Under Next.js 16 `<Activity>` (`cacheComponents: true`), call `form.reset()` before `router.push()` on successful create submissions, clear transient banners in `useLayoutEffect` cleanup, and pass `key={entity.id}` on edit forms.
- **Scope Zustand stores to provider-bounded interactive workspaces and the visitor shopping cart.** Use `createStore` from `zustand/vanilla` initialized inside `useState(() => create...Store(init))` and distributed via React Context, never module-level `create()` singletons, for complex multi-panel client state such as `Storefront Editor` and the tenant-scoped visitor cart (`ADR-0002`, `ADR-0018`). Subscribe through fine-grained selectors (`useStore` + `useShallow`), and do not use Zustand for server-fetched cache state or simple local component state.
- **Scope storage keys by tenant ID.** Use `growfin_cart_${tenantId}` to prevent cross-tenant data leaks.
- **Validate persisted state on hydration.** Parse `localStorage` payloads through a versioned Zod schema. Reset corrupted payloads to an empty cart without crashing the page.
- **Subscribe through fine-grained selectors.** Use `useCartItemCount` or `useCartTotal` so components re-render only when their consumed slice changes.

## Database and Drizzle

Database schema definitions and migrations stay centralized in `src/db/schema/`.

### Schema is the single source of truth

- **Infer model types from schemas.** Use `typeof table.$inferSelect` and `typeof table.$inferInsert`. Do not write duplicate manual TypeScript interfaces.
- **Use relational queries for structured reads.** Query through `db.query.<table-name>` with relations declared in `src/db/schema/relations.ts`.
- **Derive JSON column types from pure Zod v4 schemas.** Author canonical `jsonb` payload Zod v4 schemas in zero-DB, zero-`server-only` leaf modules (`src/lib/schemas/`) and pass `z.infer<typeof Schema>` into `jsonb('...').$type<T>()`. Keep SQL `.default(...)` values strictly static literals (`{}` or `[]`), never import `src/features/*` or `server-only` modules at runtime from `src/db/schema/*`, use `StorefrontBlock[]` (`blocks: jsonb('sections').$type<StorefrontBlock[]>()`) without legacy `StorefrontSection` / `BrandingContent` / `ThemeConfig` types, and keep one canonical `OperatingHours` `schedules` schema (`isClosed`, no legacy top-level `openTime`/`closeTime` or `monday..sunday` keys).
- **Money is an integer in IDR.** Use `bigint('...', { mode: 'number' })` for base prices and price modifiers. Never use floating-point numbers for currency.
- **Keep `timestamptz` predicates sargable and validate parameterized SQL timezones.** Store timestamps as `timestamp('...', { mode: 'date', withTimezone: true })`, filter time windows with UTC `Date` bounds (`col >= start AND col <= end`) so composite B-tree indexes remain usable, apply 3-argument `date_trunc('day', col, $tz)` or `AT TIME ZONE $tz` only in `SELECT` / `GROUP BY`, and validate dynamic timezone strings against the Indonesian Zod allowlist (`ADR-0020`).
- **Production migrations run through `drizzle-kit generate`.** Commit generated SQL files under `migrations/`. Do not use `drizzle-kit push` for production databases.

## Types

### Every `any` is a leak

- **No `any` or loose type assertions.** Use `unknown` and narrow with type guards or Zod schemas.
- **Use exact Drizzle types for component props.** Type catalog props with schema types, such as `ProductWithVariants` or `Category`.
- **Infer Better Auth session and user types from `typeof auth.$Infer.Session`.** Export `AuthSession = typeof auth.$Infer.Session` and `AuthUser = AuthSession['user']` from `src/lib/auth/server.ts`, return `AuthSession | null` natively from `auth.api.getSession({ headers })` and `getSession()`, and wire `organizationClient({ schema: inferOrgAdditionalFields<typeof auth>() })` in `src/lib/auth/client.ts` using `import type { auth }`. Never add `Object.assign` auth-instance wrappers, `{ data, error: null }` server envelopes, manual `SessionPayload` / `SessionResult` / `BetterAuthServer` interfaces, or nonexistent `user.role` fields, while keeping Drizzle `typeof organization.$inferSelect` as the canonical `Tenant` entity type.

## Name casing conventions

- **Filenames**: kebab-case (`cart-drawer.tsx`, `whatsapp-client.ts`, `customization-dialog.tsx`).
- **Components and types**: PascalCase (`ProductCatalog`, `StorefrontCartDrawer`, `CartLineItem`).
- **Functions and database columns**: camelCase (`calculateItemSubtotal`, `basePrice`, `tenantId`).
- **Constants**: uppercase snake case (`DATABASE_URL`, `ANALYTICS_HASH_SECRET`).
