# Server Actions for internal dashboard mutations and Route Handlers for external endpoints

Internal mutations across auth, catalog, dashboard, and editor features use Next.js Server Actions wrapped by `next-safe-action` instead of REST Route Handlers. External consumers, including webhooks, object storage, storefront checkout polling, and analytics beacons, continue to use Route Handlers under `src/app/api/`.

## Context

The merchant dashboard previously performed internal CRUD operations by dispatching client `fetch` calls to internal Route Handlers under `src/app/api/dashboard/**`. Each mutation required an HTTP request to the route handler followed by a manual `router.refresh` call to re-render Server Components. This created two sequential network roundtrips per user interaction and forced manual loading state management across client forms.

## Decision

All internal mutations across feature modules use Server Actions located in `src/features/<domain>/actions.ts` and compose shared clients from `src/lib/safe-action.ts` powered by `next-safe-action`. Route Handlers under `src/app/api/dashboard/**` and `src/app/api/admin/route.ts` are removed.

Shared Server Action conventions:

- Return `next-safe-action` native `SafeActionResult` (`{ data, serverError, validationErrors }` with `defaultValidationErrorsShape: 'flattened'`) instead of per-feature `ActionResult<T>` unions.
- Build per-request localized Zod v4 schemas through `next-safe-action` async `.inputSchema(async () => ...)` factories (`https://next-safe-action.dev/docs/advanced/i18n`) instead of custom Standard Schema wrappers or mutating global Zod config.
- Pass entity IDs inside single-object input schemas rather than `.bindArgsSchemas(...)` so invalid ID checks return `validationErrors.fieldErrors`.
- Enforce Better Auth session checks and read-only `resolveActiveTenantContext()` inside direct `.use()` middleware in `src/lib/safe-action.ts`, with `databaseHooks.session.create.before` initializing `session.activeOrganizationId` at sign-in and zero `tenants[0]` fallback on reads.
- Keep internal database mutation helpers (such as `updateTenantSettings`) in `server-only` modules (`mutations.ts`), never as exported functions inside `'use server'` files.

Route Handlers are retained exclusively for external HTTP interfaces:

- Webhooks: `api/midtrans/notification` and `api/auth/webhook`
- Auth proxy: `api/auth/[...path]`
- Analytics beacon: `api/analytics/track`
- Checkout session creation and verification: `api/checkout` and `api/checkout/verify`
- Multipart file upload and asset deletion: `api/storage/upload` and `api/storage/delete`
- AI website generation: `api/generate`

## Considered options

- Dual API: maintaining REST Route Handlers alongside Server Actions. Rejected because it doubles endpoint maintenance, introduces divergent validation logic, and leaves unused endpoints in the production bundle.
- Colocated actions: placing actions inside each route directory, such as `src/app/dashboard/settings/actions.ts`. Rejected because placing actions in `src/features/<domain>/actions.ts` groups all feature data modifications with their schemas, queries, and shared auth middleware.
- Custom `src/lib/actions/` wrapper: maintaining an in-house action wrapper around `ActionResult<T>`. Rejected in Track 1 in favor of `next-safe-action`, which is actively maintained, supports Next.js 16 `cacheComponents` and React 19 `useActionState`, and eliminates custom wrapper maintenance at the cost of migrating callers to `SafeActionResult` and async `.inputSchema()` localization.

## Consequences

- Internal mutations execute database updates and cache revalidation in a single server roundtrip, returning typed `SafeActionResult` payloads and updated Server Component trees to the client.
- Client components manage mutation pending states with `useTransition` or `next-safe-action` hooks (`useAction`, `useStateAction`), reading `result.data`, `result.serverError`, and `result.validationErrors`.
- Only `src/lib/safe-action.ts` imports `createSafeActionClient`; feature action files consume the shared pre-wired auth and `Tenant` clients.
- External integrations and third-party webhooks retain standard HTTP endpoints without breaking changes.
