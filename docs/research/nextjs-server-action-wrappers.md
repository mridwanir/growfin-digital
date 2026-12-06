# Next.js 16 Server Action wrappers and boilerplate reduction research report

## Executive summary

MeracikWeb defines 15 exported Server Actions across four files (`src/features/auth/actions.ts`, `src/features/catalog/actions.ts`, `src/features/dashboard/actions.ts`, and `src/features/editor/actions.ts`), totaling 2,172 lines. Approximately 718 lines (33%) repeat the same request-scaffolding logic: locale resolution, Better Auth session and active tenant verification, Zod v4 parsing with `createZodErrorMap`, `ActionResult<T>` normalization, and PostgreSQL error mapping.

This report evaluates three approaches against Next.js `16.4.5` (`cacheComponents: true`), React `19.3.0`, Zod `^4.6.7`, and Better Auth `^1.7.27`:

1. **Adopt `next-safe-action` (`8.7.4`).** It ships zero runtime dependencies, stays actively maintained (released November 2026), supports Next.js 16 `cacheComponents` and React 19 `useActionState` (`useStateAction` and `useOptimisticStateAction`), and provides composable `.use()` and `.useValidated()` middleware. Adopting it directly breaks MeracikWeb's `ActionResult<T>` contract (`{ success, data }` vs `{ data, serverError, validationErrors }`), bypasses Zod v4 per-parse `createZodErrorMap` unless schemas are wrapped in a custom Standard Schema shim, and treats bound argument failures as `serverError` rather than `fieldErrors`.
2. **Reject `zsa`, `@conform-to/react`, `@orpc/next`, and micro-wrappers.** `zsa` is unmaintained for Next.js 15+ and pins Zod v3 (`^3.23.5`). Conform targets `FormData` and `URLSearchParams` rather than MeracikWeb's nested JSON payloads. `@orpc/next` replaces the Server Action contract with an RPC procedure router (`[error, data]` tuples). Micro-wrappers such as `server-action-handler` do not handle authentication, tenant resolution, or Zod v4 contextual error maps.
3. **Build a thin internal helper in `src/lib/actions/` (~80 to 110 lines).** A shared server-only builder (`createAction` plus a shared PostgreSQL error extractor) preserves `ActionResult<T>`, reuses `createZodErrorMap` and `z.flattenError()`, consolidates tenant resolution, and supports an optional `useActionState` reducer adapter. This deletes ~480 to 530 lines of duplicated server boilerplate and fixes security and i18n gaps without adding dependencies or rewriting 11 client components and 5 integration test suites.

---

## Audit of current Server Actions and standards

### Current standards in `CODING_STANDARDS.md` and `ADR-0005`

- `CODING_STANDARDS.md:40-55` mandates that internal mutations run in `src/features/<domain>/actions.ts`, verify authentication at entry, validate all inputs with Zod before database writes, sanitize exceptions, and return `ActionResult<T>`:

```ts
export type ActionResult<T> =
  | { data: T; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }
```

- `CODING_STANDARDS.md:74` requires mutation UI state to use React 19 action hooks (`useTransition`, `useActionState`, `useOptimistic`).
- `docs/adr/0005-dashboard-server-actions-and-route-handler-boundaries.md:11, 30` notes an outdated path (`src/lib/dashboard/actions.ts`, since refactored into feature slices under `src/features/*/actions.ts`) and states that client components manage pending states with `useTransition`.

### Quantified boilerplate across all four action files

Every `'use server'` module in `src/features/` re-implements its own copy of `ActionResult<T>` and request plumbing:

| File                                | Total lines | Exported actions | Shared helper lines | Per-action boilerplate lines | Total boilerplate (%) | Reference lines                                                                                          |
| :---------------------------------- | ----------: | ---------------: | ------------------: | ---------------------------: | --------------------: | :------------------------------------------------------------------------------------------------------- |
| `src/features/auth/actions.ts`      |         307 |                1 |                  14 |                           23 |              37 (12%) | `46-48, 76-86, 96-112, 187, 300-306`                                                                     |
| `src/features/catalog/actions.ts`   |       1,165 |               10 |                 181 |                          265 |             446 (38%) | `69-249, 361-416, 423-510, 516-582, 588-632, 638-733, 740-864, 870-922, 1035-1058, 1064-1093, 1099-1164` |
| `src/features/dashboard/actions.ts` |         292 |    1 (+1 helper) |                 121 |                           22 |             143 (49%) | `47-167, 252-265, 284-291`                                                                               |
| `src/features/editor/actions.ts`    |         408 |                3 |                  51 |                           41 |              92 (23%) | `27-77, 146-155, 234-240, 244-248, 322-328, 332-336, 401-407`                                            |
| **Total**                           |   **2,172** |           **15** |             **367** |                      **351** |         **718 (33%)** |                                                                                                          |

Specific repeated blocks and inconsistencies found in the audit:

1. **Duplicate `ActionResult<T>` types.** Defined independently in `src/features/auth/actions.ts:46-48` (adds optional `redirect?: string`), `src/features/catalog/types.ts:10-12`, `src/features/dashboard/types.ts:13-15`, and `src/features/editor/actions.ts:27-29`.
2. **Duplicate locale resolution.** `resolveActionLocale` appears verbatim in `src/features/catalog/actions.ts:69-76` and `src/features/dashboard/actions.ts:47-54`. `src/features/auth/actions.ts:76-86` adds an `input.locale` precedence check, while `src/features/editor/actions.ts` omits locale resolution completely and returns hardcoded English strings (`'Unauthorized'`, `'Tenant not found or forbidden'`, `'Failed to save storefront draft'` at lines `36, 39, 44, 238, 312, 326, 350, 405`).
3. **Duplicate and redundant tenant checks.** `resolveActiveTenantContext` (`src/features/auth/server.ts:69-150`) already checks `sessionData.session?.activeOrganizationId` and `better-auth.active_organization_id` / `__Secure-better-auth.active_organization_id` cookies. Both `resolveActiveCatalogTenant` (`src/features/catalog/actions.ts:78-116`) and `resolveActiveStore` (`src/features/dashboard/actions.ts:56-94`) re-read the same cookies and re-check `tenantContext.currentTenant.id !== requestedOrgId`. `resolveActiveEditorTenant` (`src/features/editor/actions.ts:31-51`) omits the cookie fallback.
4. **Duplicate Zod v4 parsing and deprecated `.flatten()`.** `validateInput` is duplicated across `catalog/actions.ts:118-137`, `dashboard/actions.ts:96-115`, and `editor/actions.ts:53-68` (plus inline in `auth/actions.ts:102-112` and `validateEntityId` in `catalog/actions.ts:141-162`). All four files call `parsed.error.flatten()`, which is marked `@deprecated` in Zod `4.6.7` (`node_modules/zod/src/v4/classic/errors.ts:13-14`) in favor of `z.flattenError(parsed.error)` (`https://zod.dev/error-formatting`).
5. **Duplicate PostgreSQL error extraction.** `extractPgErrorInfo`, `readStringProperty`, and SQLSTATE mapping (`23505`, `23503`, `22P02`) are copy-pasted between `src/features/catalog/actions.ts:164-249` and `src/features/dashboard/actions.ts:117-167`, while `editor/actions.ts:70-77` lacks PostgreSQL error handling.
6. **Exposed non-action helper in a `'use server'` file.** `src/features/dashboard/actions.ts:1` places `'use server'` at module scope and exports `updateTenantSettings(tenantId, userId, input)` at line `173-207`, which is re-exported by `src/features/dashboard/server.ts:3`. Per Next.js documentation (`node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md:38`, `https://nextjs.org/docs/app/guides/server-actions#security`), module-level `'use server'` marks every export in the file as a POST-callable Server Function. Moving internal mutation helpers out of `'use server'` files prevents accidental exposure.

### Client caller patterns

Grep across `src/` shows **zero** usages of `useActionState` today. All 11 mutation callers invoke Server Actions imperatively as JSON-accepting async functions:

- **Ten callers use `useTransition` with `startTransition(async () => ...)`:** `category-form-dialog.tsx:60,120-142`, `categories-manager.tsx:84,119`, `delete-category-dialog.tsx:40,51`, `bulk-actions-bar.tsx:51,63,82`, `delete-products-dialog.tsx:43,69-70`, `product-form.tsx:1352,1529-1531`, `update-stock-dialog.tsx:74,117`, `general-settings-tab.tsx:85,154-166`, `operating-hours-tab.tsx:36,49`, and `src/features/editor/components/root.tsx:380-382,510-524,647,701,711`.
- **One caller uses manual `useState` loading.** `src/features/auth/components/onboarding-wizard.tsx:493-516` wraps `await createStoreOnboardingAction(payload)` in `try/catch/finally` with `setSubmitLoading`.

Callers consistently pass plain objects (including nested arrays for variants, operating hours schedules, and storefront blocks) or single IDs (`deleteProductCategoryAction(targetId)`, `updateProductCategoryAction(category.id, payload)`), then inspect `result.success`, `result.fieldErrors`, and `result.error` synchronously after `await`.

---

## Primary-source evaluation of candidate solutions

### 1. `next-safe-action` (`v8.7.4`)

- **Maintenance, dependencies, and bundle size.** Published by Edoardo Ranghieri under MIT license, with `v8.7.4` released November 24, 2026 (`https://github.com/next-safe-action/next-safe-action/releases`, `https://registry.npmjs.org/next-safe-action/latest`). It has zero runtime dependencies (`dependencies` is absent in `packages/next-safe-action/package.json`), unpacked tarball size is 311,740 bytes, `dist/index.mjs` is 35,452 bytes (server), `dist/hooks-BQqmYumn.mjs` is 21,894 bytes (client), and `dist/errors-BpS4l4o3.mjs` is 4,879 bytes (`https://unpkg.com/next-safe-action@8.7.4/?meta`). Peer dependencies are `next >= 14.0.0`, `react >= 18.2.0`, and `react-dom >= 18.2.0`.
- **Next.js 16 and `cacheComponents` compatibility.** Tested against `next@^16.4.6` in `package.json` (`https://registry.npmjs.org/next-safe-action/latest`). In `v8.5.5` and `v8.6.0`, `returnValidationErrors` and `returnServerError` encode error payloads into `error.digest` (`packages/next-safe-action/src/validation-errors.ts:74-103`) so custom validation and expected server errors survive Next.js 16 `'use cache'` RSC boundaries, and `FrameworkErrorHandler` re-throws `redirect()`, `notFound()`, `forbidden()`, and `unauthorized()` (`https://next-safe-action.dev/docs/concepts/error-handling`).
- **React 19 `useActionState`, `useTransition`, and hooks.**
  - `.action()` produces `SafeActionFn` (`(...inputs) => Promise<SafeActionResult>`), which works with direct `await`, `startTransition`, `useAction`, and `useOptimisticAction` (`https://next-safe-action.dev/docs/api/safe-action-client`, `https://next-safe-action.dev/docs/guides/hooks`).
  - `.stateAction()` produces `SafeStateActionFn` (`(prevResult, input) => Promise<SafeActionResult>`), compatible with React 19 `useActionState` directly or with `next-safe-action/hooks`'s `useStateAction` and `useOptimisticStateAction` (`https://next-safe-action.dev/docs/api/hooks-api`). Releases `v8.6.1`, `v8.7.0`, and `v8.7.1` specifically fixed React 19 transition-lane withholding inside `<form action={...}>`, queued `useActionState` promise resolution, and stale `reset()` dispatches (`https://github.com/next-safe-action/next-safe-action/releases`, `packages/next-safe-action/src/hooks.ts:261-289`, `packages/next-safe-action/src/hooks-shared.ts:75-106`).
  - `useStateAction` wraps the action in client JS and therefore does not provide no-JS progressive enhancement; `next-safe-action` documents using React's `useActionState` directly when no-JS submission is required (`https://next-safe-action.dev/docs/guides/hooks`).
- **Middleware context chaining and Better Auth.**
  - `createSafeActionClient().use(mw).use(mw)` chains context types (`Ctx & NextCtx`), and `.useValidated()` runs post-validation middleware with typed `parsedInput` (`https://next-safe-action.dev/docs/guides/middleware`, `packages/next-safe-action/src/safe-action-client.ts:72-177`).
  - `@next-safe-action/adapter-better-auth` (`0.1.7`, `https://registry.npmjs.org/@next-safe-action/adapter-better-auth/latest`) fetches `auth.api.getSession({ headers: await headers() })` and calls `unauthorized()` unless a custom `authorize` callback overrides it (`packages/adapter-better-auth/src/index.ts:44-63`, `https://next-safe-action.dev/docs/integrations/better-auth`). Using default `unauthorized()` requires enabling `experimental.authInterrupts: true`, and MeracikWeb still needs its own middleware for `resolveActiveTenantContext()` and locale resolution.
- **Zod v4 compatibility and `createZodErrorMap` friction.**
  - `next-safe-action` v8 dropped Zod-specific adapters and validates any `StandardSchemaV1` schema by calling `schema["~standard"].validate(value)` (`https://next-safe-action.dev/docs/migrations/v7-to-v8`, `packages/next-safe-action/src/standard-schema.ts:104-106`).
  - In Zod `4.6.7`, `standardProps(inst)` in `node_modules/zod/src/v4/core/schemas.ts:338-359` invokes `inst._zod.run` and finalizes issues against `core.config()` (the global config), ignoring per-parse `error` maps. Standard Schema v1 (`https://github.com/standard-schema/standard-schema`) has no per-parse error-map hook.
  - Passing MeracikWeb's module-level schemas (such as `createProductSchema` or `createStoreOnboardingSchema`) directly to `.inputSchema(schema)` bypasses `createZodErrorMap(rootT, { fieldMessages })` (`src/lib/i18n/zod-error-map.ts:460-469`). Making `createZodErrorMap` work in `next-safe-action` requires either wrapping every schema in a custom `StandardSchemaV1` shim inside `.inputSchema(async () => ...)` or rebuilding schemas per request inside async schema factories (`https://next-safe-action.dev/docs/advanced/i18n`), which contradicts MeracikWeb's schema-level `i18nKey` design (`docs/specs/i18n-and-localization.md:105, 259`).
- **Result shape, `error` string, and `bindArgsSchemas` friction.**
  - `SafeActionResult` (`packages/next-safe-action/src/index.types.ts:156-164`) uses `{ data?, serverError?, validationErrors? }` rather than `{ success, data }` / `{ success, error, fieldErrors }`. `defaultValidationErrorsShape: 'flattened'` produces `{ formErrors: string[], fieldErrors: Record<string, string[]> }` without a top-level `error: string` summary (`https://next-safe-action.dev/docs/concepts/input-validation`).
  - In `v8`, invalid `bindArgsSchemas` throw `ActionBindArgsValidationError`, surfacing as `serverError` rather than `validationErrors` (`https://next-safe-action.dev/docs/migrations/v7-to-v8`, `packages/next-safe-action/src/action-builder.ts:124-126`). MeracikWeb actions such as `updateProductCategoryAction(categoryId, input)` and `updateProductAction(productId, input)` currently validate `categoryId` / `productId` into `fieldErrors` (`src/features/catalog/actions.ts:141-162`, tested in `tests/integration/catalog/catalog-actions.spec.ts`), so migrating them requires changing signatures to single-object payloads.

### 2. Ecosystem alternatives evaluated and rejected

| Candidate                                                    | Latest version & status                                     | Primary evidence                                                                                                                                                                        | Why rejected for MeracikWeb                                                                                                                                                                                                                                |
| :----------------------------------------------------------- | :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`zsa`** (`IdoPesok/zsa`)                                   | `0.6.0` (Aug 2024); last repo commit Jan 2025               | `https://github.com/IdoPesok/zsa` README: _"does not support Next.js 15... I recommend checking out next-safe-action"_; `https://registry.npmjs.org/zsa/latest` pins `"zod": "^3.23.5"` | Unmaintained; explicitly incompatible with Next.js 15/16 and Zod v4.                                                                                                                                                                                       |
| **Conform** (`@conform-to/react`, `@conform-to/zod`)         | `1.21.3` (active); supports Zod v4 via `@conform-to/zod/v4` | `https://conform.guide/api/zod/parseWithZod`, `https://conform.guide/integration/nextjs`, `https://registry.npmjs.org/@conform-to/zod/latest`                                           | Designed for `FormData` / `URLSearchParams` submissions with `useForm` and `useActionState`. MeracikWeb actions accept structured JSON objects (nested arrays, variants, theme/section ASTs) and return `ActionResult<T>`, not Conform `SubmissionResult`. |
| **`@orpc/next`** (oRPC)                                      | `1.14.11` (active, `next >= 16.2.7`, `react >= 19.2.7`)     | `https://orpc.dev/docs/integrations/next.md`, `https://registry.npmjs.org/@orpc/next/latest`                                                                                            | Pulls in `@orpc/server`, `@orpc/client`, `@orpc/shared`, and `@orpc/openapi` and replaces Next.js action return values with oRPC `[error, data]` tuples and `ORPCError` serialization. Heavy architectural shift for internal mutations.                   |
| **`server-action-handler`** (`gsaroa/server-action-handler`) | Early stage (0 GitHub stars)                                | `https://github.com/gsaroa/server-action-handler`                                                                                                                                       | Only wraps `try/catch` and duck-typed `ZodError`; no auth/tenant middleware, no Zod v4 `error` map injection, and incompatible `ActionResult` error object shape.                                                                                          |

### 3. Thin internal helper (`src/lib/actions/`)

A custom server-only wrapper module in `src/lib/actions/` (~80 to 110 lines across two files: `src/lib/actions/safe-action.ts` and `src/lib/actions/pg-errors.ts`) models MeracikWeb's exact pipeline:

1. **Shared `ActionResult<T>` contract.** Exported once from `src/lib/actions/types.ts` (client-safe types file, preserving `{ data: T; redirect?: string; success: true } | { error: string; fieldErrors?: Record<string, string[]>; success: false }`) and re-exported by feature `types.ts` and `actions.ts`.
2. **Composable context presets:**
   - `resolveLocale` (with optional `input.locale` override for onboarding).
   - `requireUser` (via `auth.getSession(customHeaders)`) for pre-tenant actions such as `createStoreOnboardingAction`.
   - `requireTenant` (via `resolveActiveTenantContext()`) for merchant actions (`catalog`, `dashboard`, `editor`).
3. **First-class Zod v4 and `createZodErrorMap` integration:**
   - Validates `input` with `schema.safeParse(input, { error: createZodErrorMap(rootT, fieldMessages ? { fieldMessages } : undefined) })`.
   - Extracts `z.flattenError(parsed.error).fieldErrors` instead of the deprecated `parsed.error.flatten()`.
   - Supports optional entity ID validation (`idSchema` + field name) so `updateProductCategoryAction(categoryId, input)` and `updateProductAction(productId, input)` keep their existing caller signatures and `fieldErrors` contracts.
4. **Centralized PostgreSQL and unexpected error handling:**
   - Shared `extractPgErrorInfo` and configurable SQLSTATE handlers (`23505`, `23503`, `22P02`) with safe domain fallback messages and structured `console.error` logging.
   - Re-throws Next.js navigation control-flow errors if an action calls `redirect()`, `notFound()`, `forbidden()`, or `unauthorized()`, preventing `try/catch` from swallowing navigation.
5. **Optional `useActionState` adapter.** A 5-line `toStateAction` helper converts `(input) => Promise<ActionResult<T>>` into `(prevState: ActionResult<T> | null, payload: Input) => Promise<ActionResult<T>>` for any future form wired to React 19 `useActionState` (`<form action={formAction}>`) without duplicating validation or auth logic.

Sketch of the internal helper API (~90 lines total):

```ts
// src/lib/actions/safe-action.ts (server-only)
export function createAction<
  TOutput,
  TNamespace extends MessageNamespace,
  TSchema extends z.ZodType | undefined = undefined,
>(
  options: {
    name: string
    namespace: TNamespace
    auth: 'user' | 'tenant' | 'none'
    schema?: TSchema
    fieldMessages?: Record<string, string>
    fallbackErrorKey: string
    resolveLocale?: (input: unknown) => Promise<AppLocale>
    mapPgError?: (pg: PgErrorInfo, t: LocaleTranslator<TNamespace>) => ActionResult<TOutput> | null
  },
  handler: (ctx: ActionContext<TNamespace, TSchema>) => Promise<ActionResult<TOutput>>,
): (input: unknown, customHeaders?: Headers) => Promise<ActionResult<TOutput>>
```

---

## Comparison across key dimensions

| Dimension                          | Current manual boilerplate                             | `next-safe-action` (`8.7.4`)                                                                                                          | Thin internal helper (`src/lib/actions/`)                                                     |
| :--------------------------------- | :----------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------- |
| **Runtime dependencies**           | 0                                                      | 0 (`35.5 KB` server, `21.9 KB` client hooks `mjs`)                                                                                    | 0 (`0 KB` client bundle addition)                                                             |
| **Next.js 16 (`cacheComponents`)** | Manual; no `redirect` re-throw guard                   | Full support (digest encoding, `FrameworkErrorHandler`)                                                                               | Full support when re-throwing framework navigation errors                                     |
| **React 19 `useActionState`**      | Not supported without manual `(prev, input)` signature | Built-in via `.stateAction()` + `useStateAction` / `useOptimisticStateAction`                                                         | Supported via 5-line `toStateAction` adapter; existing `useTransition` callers untouched      |
| **Zod v4 + `createZodErrorMap`**   | Works natively (`safeParse(input, { error })`)         | Friction: `~standard.validate` skips per-parse error maps; requires schema wrapper shim                                               | Works natively (`safeParse(input, { error })`) + upgrades `.flatten()` to `z.flattenError()`  |
| **Middleware & tenant chaining**   | Copy-pasted per file; drifted in `editor/actions.ts`   | First-class `.use()` / `.useValidated()`; Better Auth adapter needs custom tenant layer                                               | Composable `'user' \| 'tenant'` presets around `resolveActiveTenantContext()`                 |
| **TypeScript strict inference**    | Manual `ActionResult<T>` annotations per action        | Full inference across `ctx`, `parsedInput`, `outputSchema`, and hook discriminated unions                                             | Full inference for `parsedInput` and `ActionResult<T>` from `schema` + `handler`              |
| **Migration blast radius**         | Status quo (~718 lines duplicated)                     | **High**: rewrites 15 actions, 11 client components, 6 component spec mocks, 5 integration test suites (or adds an impedance adapter) | **Low**: rewrites only 4 `actions.ts` files; zero client or integration test contract changes |
| **Maintenance cost**               | High (4 divergent copies)                              | Low upstream maintenance, moderate adapter maintenance for i18n/ActionResult                                                          | Very low (~100 lines owned in-repo, matching existing `src/lib/` patterns)                    |

---

## Migration scope and architectural recommendations

### Recommended choice: thin internal helper in `src/lib/actions/`

Adopt a thin internal helper in `src/lib/actions/` instead of `next-safe-action` right now:

1. **Zero client churn.** All 11 client callers and all 5 integration test suites (`tests/integration/catalog/catalog-actions.spec.ts`, `tests/integration/dashboard/dashboard-actions.spec.ts`, `tests/integration/editor/editor-draft-publish.spec.ts`, `tests/integration/auth/onboarding-locale.spec.ts`, `tests/integration/auth/onboarding-wizard.spec.ts`) keep working unchanged.
2. **Maximum code deletion.** Replaces ~480 to 530 lines of duplicated scaffolding across the 4 action files with ~100 lines in `src/lib/actions/`.
3. **Resolves real defects uncovered during the audit:**
   - Moves `updateTenantSettings` (`src/features/dashboard/actions.ts:173-207`) out of `'use server'` into `src/features/dashboard/mutations.ts` (or makes it module-private) so an unauthenticated internal helper cannot be invoked as a Server Action.
   - Brings `src/features/editor/actions.ts` onto localized errors (`createLocaleTranslator`, `createZodErrorMap`) and unified tenant cookie resolution.
   - Replaces deprecated `parsed.error.flatten()` with `z.flattenError(parsed.error)` across all actions.
   - Removes redundant cookie re-checking in `catalog/actions.ts:89-105` and `dashboard/actions.ts:67-83` because `resolveActiveTenantContext()` (`src/features/auth/server.ts:80-100`) already performs cookie and fallback resolution.

### When to revisit `next-safe-action`

Re-evaluate `next-safe-action` (`8.x`) only if MeracikWeb introduces optimistic queued mutations (such as drag-and-drop catalog or editor reordering where `useOptimisticStateAction` prevents out-of-order writes) or adopts a unified client mutation hook (`useAction`) across new dashboard slices (`orders`, `customers`, `discounts`, `campaigns`) and approves migrating `ActionResult<T>` to `SafeActionResult`.

---

## Proposed updates to `CODING_STANDARDS.md` and `ADR-0005`

### Proposed `CODING_STANDARDS.md` changes

1. **Centralize `ActionResult<T>` and Server Action wrapper usage** (updating `CODING_STANDARDS.md:40-55`):
   - Replace the inline `ActionResult<T>` snippet with a reference to the single canonical type in `src/lib/actions/types.ts` (including optional `redirect?: string`, or standardize `createStoreOnboardingAction` to return `redirectUrl` inside `data` only, removing the top-level `redirect` field from `ActionResult<T>` since `onboarding-wizard.tsx:509` already reads `result.data?.redirectUrl`).
   - Require all `'use server'` actions to use the shared action builder in `src/lib/actions/` for auth/tenant verification, Zod v4 validation (`z.flattenError` + `createZodErrorMap`), and sanitized error mapping.
2. **Ban non-action exports in `'use server'` files** (new rule under `CODING_STANDARDS.md:40-55`):
   - State explicitly: _"Export only authenticated or intentionally public Server Actions from `'use server'` files. Place reusable database mutation helpers in `server.ts` or `mutations.ts` with `import 'server-only'`, never as exported functions in `actions.ts`."_
3. **Clarify `useTransition` vs `useActionState`** (updating `CODING_STANDARDS.md:74`):
   - Replace _"Manage loading and optimistic states with `useTransition`, `useActionState`, and `useOptimistic`"_ with concrete guidance: _"Use `useTransition` for imperative JSON mutations returning `ActionResult<T>`. Use `useActionState` (with a `(prevState, payload)` form adapter) only for `<form action={...}>` progressive enhancement or queued sequential submissions, and `useOptimistic` for immediate optimistic feedback."_
   - Note that `src/features/auth/components/onboarding-wizard.tsx:496-515` can drop manual `submitLoading` state in favor of `useTransition`.

### Proposed `docs/adr/0005-dashboard-server-actions-and-route-handler-boundaries.md` updates

1. **Fix stale file path** (`docs/adr/0005:11, 25`). Update `src/lib/dashboard/actions.ts` to `src/features/<domain>/actions.ts` to match `CODING_STANDARDS.md:16` and `ADR-0008`.
2. **Document shared Server Action pipeline.** Add a decision note specifying that feature `actions.ts` modules compose the shared server-only wrapper in `src/lib/actions/` so auth, tenant resolution, localized Zod v4 validation, and error sanitization stay uniform across slices.

---

## Primary sources cited

- Next.js Server Actions and Mutations guide: https://nextjs.org/docs/app/guides/server-actions (and local `node_modules/next/dist/docs/01-app/02-guides/server-actions.md`, `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`, `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/cacheTag.md`)
- React `useActionState` reference: https://react.dev/reference/react/useActionState
- `next-safe-action` npm manifest (`8.7.4`): https://registry.npmjs.org/next-safe-action/latest
- `next-safe-action` package files (`8.7.4`): https://unpkg.com/next-safe-action@8.7.4/?meta
- `next-safe-action` releases: https://github.com/next-safe-action/next-safe-action/releases
- `next-safe-action` source (`packages/next-safe-action/src/`): `standard-schema.ts` (https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/next-safe-action/src/standard-schema.ts), `action-builder.ts` (https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/next-safe-action/src/action-builder.ts), `validation-errors.ts` (https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/next-safe-action/src/validation-errors.ts), `safe-action-client.ts` (https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/next-safe-action/src/safe-action-client.ts), `index.types.ts` (https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/next-safe-action/src/index.types.ts), `hooks.ts` (https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/next-safe-action/src/hooks.ts), `hooks-shared.ts` (https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/next-safe-action/src/hooks-shared.ts)
- `next-safe-action` documentation: https://next-safe-action.dev/docs/concepts/action-result, https://next-safe-action.dev/docs/concepts/input-validation, https://next-safe-action.dev/docs/concepts/error-handling, https://next-safe-action.dev/docs/api/safe-action-client, https://next-safe-action.dev/docs/api/hooks-api, https://next-safe-action.dev/docs/guides/middleware, https://next-safe-action.dev/docs/guides/hooks, https://next-safe-action.dev/docs/advanced/i18n, https://next-safe-action.dev/docs/integrations/better-auth, https://next-safe-action.dev/docs/migrations/v7-to-v8
- `@next-safe-action/adapter-better-auth` (`0.1.7`): https://registry.npmjs.org/@next-safe-action/adapter-better-auth/latest and https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/packages/adapter-better-auth/src/index.ts
- Standard Schema v1 specification: https://github.com/standard-schema/standard-schema
- Zod v4 error customization and formatting: https://zod.dev/error-customization, https://zod.dev/error-formatting (and local `node_modules/zod/src/v4/core/schemas.ts:338-359`, `node_modules/zod/src/v4/classic/errors.ts:13-14`)
- `next-intl` Server Actions and Zod guidance: https://next-intl.dev/docs/environments/actions-metadata-route-handlers
- `zsa` (`0.6.0`): https://github.com/IdoPesok/zsa, https://github.com/IdoPesok/zsa/commits/main, https://registry.npmjs.org/zsa/latest
- Conform (`1.21.3`): https://conform.guide/integration/nextjs, https://conform.guide/api/zod/parseWithZod, https://registry.npmjs.org/@conform-to/react/latest, https://registry.npmjs.org/@conform-to/zod/latest
- `@orpc/next` (`1.14.11`): https://orpc.dev/docs/integrations/next.md, https://registry.npmjs.org/@orpc/next/latest
- `server-action-handler`: https://github.com/gsaroa/server-action-handler
