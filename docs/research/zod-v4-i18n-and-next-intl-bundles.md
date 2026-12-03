# Zod v4 error localization and next-intl App Router bundle architecture

## Executive summary

MeracikWeb runs on Next.js `16.4.5` (`cacheComponents: true`, `partialPrefetching: true`, `reactCompiler: true`), React `19.3.0`, Zod `^4.6.7`, `next-intl` `^4.16.2`, `use-intl` `^4.15.1`, and `next-safe-action` `8.7.4` (`package.json:44-58`, `next.config.ts:15-17,73-75`). Primary-source inspection of the installed libraries, official documentation, and codebase reveals two large sources of unnecessary custom code and client bundle bloat:

1. **Custom Zod manual switch dispatchers (~907 lines across 10 files).** `src/lib/i18n/zod-error-map.ts` (471 lines) maintains six manual `switch` dispatchers (`325` lines) purely to adapt `i18nKey` strings to `use-intl`'s statically typed `_Translator`. That design forced four additional manual `switch` or `if` adapters in callers (`onboarding-step-two.tsx`, `product-form.tsx`, `whatsapp.ts`, `whatsapp-client.ts`), three out-of-band `*_FIELD_MESSAGES` dictionaries, a custom `StandardSchemaV1` wrapper (`localizeSchema` in `src/lib/safe-action.ts:92-117`) that truncates nested error paths, and `220` lines of tests in `zod-error-map.spec.ts`. Zod `4.6.7` built-in locales (`zod/v4/locales/id.js` and `zod/v4/locales/en.js`) translate standard Zod constraints out of the box, though `id.ts` has UX and correctness gaps (technical phrasing, missing `issue.exact`, English `"s"` plural leak in `unrecognized_keys`, and raw regex output). Switching schemas to Zod v4 schema factories (`buildSchema(t)`) inside `next-safe-action`'s `.inputSchema(async () => ...)` pattern (plus an optional ~20-line generic `common` issue mapper or `zod/v4/locales/{id,en}.js` fallback) deletes `zod-error-map.ts`, `localizeSchema`, `*_FIELD_MESSAGES`, and all four caller switch adapters.
2. **Client bundle leakage of all 16 JSON catalogs (`192,045` bytes) and redundant `NextIntlClientProvider` nesting.** Although `(dashboard)/layout.tsx:23` and `(marketing)/[locale]/layout.tsx:34` set `messages={null}`, six `'use client'` dashboard components and `overview-csv.ts` import `createLocaleTranslator` from `@/lib/i18n/messages`, which statically imports all 16 `id` and `en` JSON files (`4,234` lines). Additionally, `(workspace)/layout.tsx:42-50` and six nested pages under `dashboard/` wrap overlapping `NextIntlClientProvider` instances that atomically overwrite ancestor messages and double-serialize `43-45 KB` of JSON per navigation. `editor-i18n.ts:11-12` also bundles both `en/editor.json` and `id/editor.json` directly into client JS while `dashboard/editor/page.tsx:24` serializes them again via RSC Flight.

---

## 1. Zod v4 (`4.6.7`) built-in locale error maps and concurrency behavior

### 1.1 Built-in `en` and `id` locale implementations

Zod v4 exports 58 locale factories from `node_modules/zod/src/v4/locales/index.ts:1-63` and individual subpath modules via `package.json:114-125` (`zod/v4/locales/en.js` and `zod/v4/locales/id.js`). Each factory returns `{ localeError: errors.$ZodErrorMap }`.

Direct comparison of `node_modules/zod/src/v4/locales/en.ts:5-136` and `node_modules/zod/src/v4/locales/id.ts:5-120` against `src/lib/i18n/zod-error-map.ts` shows how built-in locales behave across every Zod issue code:

| Issue code                                       | `zod/v4/locales/en.ts` output                                 | `zod/v4/locales/id.ts` output                                                            | `zod-error-map.ts` output (current)                             | Primary source                                                       |
| :----------------------------------------------- | :------------------------------------------------------------ | :--------------------------------------------------------------------------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------- |
| `too_small` (string, `min(1)`)                   | `"Too small: expected string to have >=1 characters"`         | `"Terlalu kecil: diharapkan string memiliki >=1 karakter"`                               | `"This field is required"` / `"Wajib diisi"`                    | `en.ts:90-98`, `id.ts:83-91`, `zod-error-map.ts:350-355`             |
| `too_small` (string, `length(4)`, `exact: true`) | `"Too small: expected string to have exactly 4 characters"`   | `"Terlalu kecil: diharapkan string memiliki >=4 karakter"` (omits `issue.exact`)         | `"Must be exactly 4 characters"` / `"Harus tepat 4 karakter"`   | `en.ts:91`, `id.ts:84`, `zod-error-map.ts:347-349`                   |
| `too_small` (number, `min(0)`)                   | `"Too small: expected number to be >=0"`                      | `"Terlalu kecil: diharapkan number menjadi >=0"`                                         | `"Value must be at least 0"` / `"Nilai minimal adalah 0"`       | `en.ts:97`, `id.ts:90`, `zod-error-map.ts:359-361`                   |
| `too_small` (array, `min(1)`)                    | `"Too small: expected array to have >=1 items"`               | `"Terlalu kecil: diharapkan array memiliki >=1 item"`                                    | `"At least 1 item is required"` / `"Minimal 1 item diperlukan"` | `en.ts:94`, `id.ts:87`, `zod-error-map.ts:356-358`                   |
| `too_big` (string/number/array)                  | `"Too big: expected <origin> to have/be <=N <unit>"`          | `"Terlalu besar: diharapkan <origin> memiliki/menjadi <=N <unit>"` (omits `issue.exact`) | `common.validation.maxLength` / `maxNumber` / `maxItems`        | `en.ts:83-89`, `id.ts:76-82`, `zod-error-map.ts:365-380`             |
| `invalid_type` (`undefined` or mismatch)         | `"Invalid input: expected string, received undefined"`        | `"Input tidak valid: diharapkan string, diterima undefined"`                             | `required` on `undefined`; `invalidType` on mismatch            | `en.ts:73-78`, `id.ts:63-71`, `zod-error-map.ts:449-452`             |
| `invalid_format` (`email`, `uuid`, `url`)        | `"Invalid email address"`, `"Invalid UUID"`, `"Invalid URL"`  | `"alamat email tidak valid"`, `"UUID tidak valid"`, `"URL tidak valid"`                  | `"Invalid email format"` / `"Format email tidak valid"`, etc.   | `en.ts:99-108`, `id.ts:92-99`, `zod-error-map.ts:382-400`            |
| `invalid_format` (`regex`)                       | `"Invalid string: must match pattern /^[a-z0-9-]+$/"`         | `"String tidak valid: harus sesuai pola /^[a-z0-9-]+$/"`                                 | `"Input format does not match..."` / field override             | `en.ts:106`, `id.ts:97`, `zod-error-map.ts:395-396`                  |
| `invalid_value` (`enum`)                         | `"Invalid option: expected one of \"DINE_IN\"\|\"DELIVERY\""` | `"Pilihan tidak valid: diharapkan salah satu dari \"DINE_IN\"\|\"DELIVERY\""`            | `"Invalid selection"` / `"Pilihan tidak valid"`                 | `en.ts:80-82`, `id.ts:72-75`, `zod-error-map.ts:453-454`             |
| `unrecognized_keys`                              | `"Unrecognized keys: ..."`                                    | `"Kunci tidak dikenali s: ..."` (English `"s"` leak)                                     | Falls back to `"Invalid input"` / `"Input tidak valid"`         | `en.ts:111-112`, `id.ts:102-103`, `zod-error-map.ts:457-458`         |
| `invalid_union`                                  | `"Invalid discriminator value. Expected ..."`                 | `"Input tidak valid"` (drops discriminator options)                                      | Falls back to `"Invalid input"` / `"Input tidak valid"`         | `en.ts:115-123`, `id.ts:106-107`, `zod-error-map.ts:457-458`         |
| `custom`                                         | `"Invalid input"`                                             | `"Input tidak valid"`                                                                    | Looks up `issue.params?.i18nKey` or `"Invalid input format"`    | `en.ts:126-127`, `id.ts:110-111`, `zod-error-map.ts:430-435,455-456` |

Verified by running `zod@4.6.7` `z.locales.id().localeError` and `z.locales.en().localeError` against the exact constraint set from `src/lib/i18n/zod-error-map.spec.ts:17-129`. Findings:

1. **Zod's built-in locales target developer diagnostics, not merchant/customer form copy.** Strings like `"Terlalu kecil: diharapkan string memiliki >=1 karakter"`, `"Input tidak valid: diharapkan string, diterima undefined"`, and raw regex exposure (`"String tidak valid: harus sesuai pola /^[a-z0-9-]+$/"`) are unsuitable as primary UI form errors.
2. **`id.ts` has four upstream bugs compared to `en.ts`.** `node_modules/zod/src/v4/locales/id.ts:77,84` omits `issue.exact` (`z.string().length(4)` prints `>=4 karakter` instead of exact length), `id.ts:64-70` prints untranslated JS type names (`string`, `array`, `number`, `undefined`), `id.ts:103` interpolates a stray English plural `"s"`, and `id.ts:106-107` omits discriminated union option hints.
3. **`z.locales` barrel vs Turbopack tree-shaking.** Official Zod v4 documentation (`https://zod.dev/error-customization#internationalization`) states explicitly: _"All locales are also exported as `z.locales`. Rollup and Webpack tree-shake that down to the ones you use; esbuild and Turbopack don't."_ Because Next.js 16 enables Turbopack (`next.config.ts:62-70`), any client module referencing `z.locales.id` pulls all 58 locale files. Subpath imports (`import id from 'zod/v4/locales/id.js'` and `import en from 'zod/v4/locales/en.js'`, exported at `node_modules/zod/package.json:120-125`) import only the single locale file.

### 1.2 Error precedence and why `z.config()` is unsafe in Next.js SSR and Server Actions

`node_modules/zod/src/v4/core/util.ts:957-978` enforces a strict error resolution order during `finalizeIssue`:

1. `iss.message` (message already attached to raw issue)
2. `iss.inst._zod.def.error` (check-level error, such as `.min(1, '...')`)
3. `iss.schema._zod.def.error` (schema-level error, such as `z.string({ error: '...' })`)
4. `ctx.error` (per-parse map passed via `schema.safeParse(input, { error })`)
5. `config.customError` (global `z.config({ customError })`)
6. `config.localeError` (global `z.config(id())`)
7. `"Invalid input"`

This precedence is documented in `https://zod.dev/error-customization#error-precedence`. Two internal mechanics make global `z.config()` unsafe for bilingual Next.js servers:

- **Process-wide singleton mutation:** `node_modules/zod/src/v4/core/core.ts:224-230` attaches `globalConfig` directly to `globalThis.__zod_globalConfig` (`node_modules/zod/src/v4/classic/tests/global-config.test.ts:17-32`), and `z.config(newConfig)` runs `Object.assign(globalConfig, newConfig)`.
- **Lazy error finalization:** `node_modules/zod/src/v4/core/parse.ts:83-95` defers `util.finalizeIssue(iss, ctx, core.config())` until `result.error` is first accessed (see also `https://zod.dev/CHANGELOG`: _"Error maps run on the first read of error... Code that swaps z.config() between the parse and the read gets the newer configuration"_). In concurrent Next.js Server Actions or SSR requests, Request A (`id`) calling `z.config(id())` and yielding across an `await` (or `safeParseAsync`) before Request B (`en`) calls `z.config(en())` corrupts Request A's locale.

**Rule:** Never call `z.config(...)` per request. Always supply localized messages via check/schema-level `error` callbacks/strings or per-parse `{ error }` options.

---

## 2. Eliminating `zod-error-map.ts`, manual switch dispatchers, and `localizeSchema`

### 2.1 Audit of current custom Zod localization code

The codebase currently maintains `907` lines of custom Zod localization code and unit tests across 10 files:

| Component                      | File and lines                                                                  | LOC | Role and defect                                                                                                                                                                                                                                |
| :----------------------------- | :------------------------------------------------------------------------------ | --: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Central switch dispatcher      | `src/lib/i18n/zod-error-map.ts:1-471`                                           | 471 | `325` lines (`17-341`) are six hand-maintained `switch` statements mapping string keys back to typed `t(...)` calls. Includes `billing.validation.*` (`97-109, 250-255`), which has zero production schema callers.                            |
| Auth client switch adapter     | `src/features/auth/components/onboarding-step-two.tsx:141-189`                  |  49 | Duplicates `common.validation.*` and `auth.onboarding.validation.*` key mapping in a local `formatters` lookup object.                                                                                                                         |
| Catalog client `if` adapter    | `src/features/catalog/products/product-form.tsx:502-536`                        |  35 | Duplicates `catalog.validation.*` and `common.validation.*` prefix slicing and type casts (`as 'validation.productNameRequired'`).                                                                                                             |
| WhatsApp server switch adapter | `src/features/storefront/utils/whatsapp.ts:73-117`                              |  45 | Duplicates `storefront.validation.*` key switching (`createFulfillmentErrorMap`).                                                                                                                                                              |
| WhatsApp client switch adapter | `src/features/storefront/utils/whatsapp-client.ts:175-202`                      |  28 | Duplicates field-name `switch` (`createFulfillmentValidationErrorMap`) because `FulfillmentSchema` carries no messages.                                                                                                                        |
| Standard Schema shim           | `src/lib/safe-action.ts:92-117`                                                 |  26 | `localizeSchema` wraps Zod schemas in a manual `StandardSchemaV1` object solely to pass `{ error: errorMap }` to `safeParseAsync`, and silently truncates nested paths (`issue.path.length > 1 ? [issue.path[0]] : issue.path` at line `111`). |
| Out-of-band field maps         | `src/features/auth/schemas.ts:87-99`, `src/features/catalog/schemas.ts:223-242` |  33 | `ONBOARDING_FIELD_MESSAGES`, `CATEGORY_FIELD_MESSAGES`, and `PRODUCT_FIELD_MESSAGES` split error semantics away from schema rules using fragile `'field.issue_code'` string keys.                                                              |
| Unit tests for dispatcher      | `src/lib/i18n/zod-error-map.spec.ts:1-220`                                      | 220 | Tests the manual switch layer rather than product behavior, including unused `billing.validation.*` keys (`141, 199`).                                                                                                                         |

### 2.2 Why the manual switch dispatchers exist and why `localizeSchema` was needed

Two constraints created this complexity:

1. **`use-intl`'s strict `StrictAppMessages` typing rejects dynamic keys.** Because `createLocaleTranslator` (`src/lib/i18n/messages.ts:69-96`) exposes `_Translator<StrictAppMessages, Namespace>`, passing a runtime string variable `key` to `t(key)` fails `tsc`. `zod-error-map.ts` solved this by enumerating every validation key in six `switch` functions, and each client component repeated the pattern.
2. **`next-safe-action` v8 calls `StandardSchemaV1["~standard"].validate`, which bypasses per-parse options.** In Zod `4.6.7`, `standardProps(inst)` (`node_modules/zod/src/v4/core/schemas.ts:338-360`) invokes `inst._zod.run` with `{ async: false }` and finalizes issues against `core.config()` (global config), not a per-parse `{ error }` map. Because MeracikWeb kept static module-level schemas without attached messages, `src/lib/safe-action.ts:92-117` had to build `localizeSchema` to intercept `~standard.validate`.

### 2.3 Clean pattern without a manual switch dispatcher

`next-safe-action` documents the idiomatic i18n pattern in `https://next-safe-action.dev/docs/advanced/i18n`: pass an `async` factory to `.inputSchema(async () => ...)` that loads translations for the current request and constructs the Zod schema with localized messages attached directly at schema/check level.

Because check-level (`iss.inst._zod.def.error`) and schema-level (`iss.schema._zod.def.error`) messages have highest precedence in Zod v4 (`node_modules/zod/src/v4/core/util.ts:973-974`), Zod's native `~standard.validate` returns localized messages directly to `next-safe-action` with zero `StandardSchemaV1` shims and zero `zod-error-map.ts`.

Verified example for MeracikWeb (`zod@4.6.7` + `next-safe-action@8.7.4`):

```ts
// src/features/catalog/schemas.ts (shared client/server schema factory, zero switch dispatcher)
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

export function buildCreateProductSchema(t: LocaleTranslator<'catalog'>) {
  const requiredName = t('validation.productNameRequired')
  const positivePrice = t('validation.basePricePositive')

  return z
    .object({
      name: z.string({ error: requiredName }).trim().min(1, requiredName),
      basePrice: z.number().int().min(1, positivePrice),
      categoryId: z.string().uuid().nullable().optional(),
      duration: z.number().int().min(1, t('validation.durationPositive')).nullable().optional(),
      imageGallery: z
        .array(z.string())
        .max(MAX_PRODUCT_GALLERY_IMAGES, t('validation.imageGalleryMax'))
        .optional(),
      lowStockThreshold: z
        .number()
        .int()
        .min(0, t('validation.thresholdNonNegative'))
        .nullable()
        .optional(),
      originalPrice: z.number().int().min(1).nullable().optional(),
      sku: z
        .string()
        .trim()
        .max(SKU_MAX_LENGTH, t('validation.skuMaxLength'))
        .transform(v => (v.length === 0 ? null : v))
        .nullable()
        .optional(),
      stock: z.number().int().min(0, t('validation.stockNonNegative')).nullable().optional(),
      // ...
    })
    .superRefine((data, ctx) => {
      if (
        data.originalPrice != null &&
        data.basePrice !== undefined &&
        data.originalPrice <= data.basePrice
      ) {
        ctx.addIssue({
          code: 'custom',
          message: t('validation.originalPriceMustExceedBase'),
          path: ['originalPrice'],
        })
      }
    })
    .transform(normalizePairedInventory)
}

export type CreateProductInput = z.infer<ReturnType<typeof buildCreateProductSchema>>
```

Usage across Server Actions and Client Components:

1. **Server Action (`src/features/catalog/actions.ts`):**
   ```ts
   export const createProductAction = tenantActionClient
     .inputSchema(async () => {
       const locale = await resolveActionLocale()
       return buildCreateProductSchema(createLocaleTranslator(locale, 'catalog'))
     })
     .action(async ({ ctx, parsedInput }) => {
       /* ... */
     })
   ```
   Wait: What about generic constraints on fields without bespoke copy (such as `categoryId: z.uuid()`, `productId: z.uuid()`, or `status: z.enum(PRODUCT_STATUSES)`)?
   - Either attach `tCommon('validation.invalidUuid')` / `tCommon('validation.invalidValue')` directly inside the factory (`buildCreateProductSchema(tCatalog, tCommon)`), OR
   - Wrap the final `safeParse` / factory with a **15-line generic fallback map** for the five generic Zod issue codes (`too_small`, `too_big`, `invalid_format`, `invalid_type`, `invalid_value`), or pass `id().localeError` / `en().localeError` from `zod/v4/locales/{id,en}.js` for technical fields. Notice that a 15-line `createCommonZodErrorMap(tCommon)` switches only on Zod's fixed `issue.code` union (5 branches), never on 60+ domain translation keys, and requires zero `FIELD_MESSAGES` or `i18nKey` plumbing.
2. **Client Component (`src/features/catalog/products/product-form.tsx`, `src/features/auth/components/onboarding-step-two.tsx`):**
   Pass `tCatalog` from `useTranslations('catalog')` (and `tCommon` from `useTranslations('common')`) straight into `buildCreateProductSchema(tCatalog, tCommon)`. With `reactCompiler: true` (`next.config.ts:17`), React Compiler handles memoization automatically, and all client-side `translateZodKey` / `translateAuthValidationKey` / `translateCommonValidationKey` switch functions disappear.
3. **Storefront pure validation (`src/features/storefront/utils/whatsapp-client.ts`):**
   Pass `validationLabels: StorefrontValidationLabels` directly into `buildFulfillmentSchema(labels)` (with `DEFAULT_VALIDATION_LABELS` default) or attach `labels.*` directly inside `parseFulfillmentWithLabels`, deleting `createFulfillmentErrorMap` (`whatsapp.ts:73-117`) and `createFulfillmentValidationErrorMap` (`whatsapp-client.ts:175-202`).
4. **Type inference and `returnValidationErrors`:**
   `type CreateProductInput = z.infer<ReturnType<typeof buildCreateProductSchema>>` preserves exact static types without instantiating the schema. For `returnValidationErrors(schema, { slug: { _errors: [...] } })` in `src/features/auth/actions.ts:118,125,235` and `src/features/catalog/actions.ts:180`, pass a tiny static error-shape schema (or construct/reuse the factory result inside the action handler).

Wait: `createProductSchema` and `createStoreOnboardingSchema` are also tested directly in `src/features/catalog/catalog.spec.ts:89-153` and integration tests (`tests/integration/auth/safe-action.spec.ts`). Exporting a `DEFAULT_LOCALE` instance (`export const createProductSchema = buildCreateProductSchema(createLocaleTranslator(DEFAULT_LOCALE, 'catalog'))` in tests, or calling the factory in unit tests) keeps `safeParse()` calls simple while keeping validation rules single-sourced. Note carefully: exporting a default instance that imports `createLocaleTranslator` must remain in a test helper or server-only file, NEVER in a client-imported `schemas.ts` file, for the client bundle reason documented in Section 4.

---

## 3. `next-intl` (`4.16.2`) client bundle minimization and Next.js 16 compatibility

### 3.1 How `NextIntlClientProvider` serializes configuration and merges nested providers

Inspecting the installed `next-intl@4.16.2` and `use-intl@4.15.1` source establishes exact runtime behavior:

1. **Server wrapper auto-serialization (`NextIntlClientProviderServer.js`):**
   `node_modules/next-intl/dist/esm/development/react-server/NextIntlClientProviderServer.js:9-32` renders the client `NextIntlClientProvider` (`shared/NextIntlClientProvider.js:5-16`) with defaults resolved from `i18n/request.ts`:
   - `formats === undefined ? await getFormats() : formats`
   - `locale ?? (await getLocaleCached())`
   - `messages === undefined ? await getMessages() : messages`
   - `now ?? (await getConfigNow())`
   - `timeZone ?? (await getTimeZone())`
     Leaving `messages` omitted (`undefined`) serializes **every message in `getRequestConfig()`** into the RSC Flight payload (`https://next-intl.dev/docs/environments/server-client-components#option-4-providing-all-messages`, confirmed in `https://github.com/amannn/next-intl/issues/1847`). Passing `messages={null}` opts out completely.
2. **Atomic replacement on nested providers (`use-intl` `IntlProvider`):**
   `node_modules/use-intl/dist/esm/development/react.js:10-56` reads `prevContext = useContext(IntlContext)` and builds the context value with:
   ```js
   formats: formats === undefined ? prevContext?.formats : formats,
   messages: messages === undefined ? prevContext?.messages : messages,
   now: now || prevContext?.now,
   timeZone: timeZone || prevContext?.timeZone
   ```
   Official docs (`https://next-intl.dev/docs/usage/configuration#nextintlclientprovider`) confirm: _"nested instances of `NextIntlClientProvider` will inherit configuration from their respective ancestors. Note however that individual props are treated as atomic, therefore e.g. `messages` need to be merged manually—if necessary."_ Passing `messages={{ catalog, common }}` in a child page **replaces** any `messages` from a parent layout provider rather than merging them, while `timeZone`, `formats`, and `now` are inherited automatically when omitted.
3. **Client JS runtime footprint:**
   Measured production ESM sizes in `node_modules/next-intl/dist/esm/production/` and `node_modules/use-intl/dist/esm/production/`:
   - `next-intl` client entry + `NextIntlClientProvider` + `use-intl` core/react/formatters/initializeConfig = `9,059` bytes minified (`288 + 215 + 208 + 2,183 + 732 + 1,112 + 4,321`).
   - `use-intl/dist/esm/production/initializeConfig-CHgjheii.js:1` imports `use-intl/format-message` (`1,196` bytes), which imports `{ IntlMessageFormat } from "intl-messageformat"` (`intl-messageformat@12.2.1`, full runtime ICU parser and AST compiler) unless `experimental.messages.precompile: true` is configured in `createNextIntlPlugin`, in which case `node_modules/next-intl/dist/esm/development/plugin/getNextConfig.js:137-149` aliases `use-intl/format-message` to `use-intl/format-message/format-only.js` (`2,505` bytes, zero `intl-messageformat` import). Note that `experimental.messages` requires Next.js 16+ and configuring `experimental.messages.path` + `format` (`https://next-intl.dev/docs/usage/plugin#messages`).

### 3.2 Official client bundle minimization strategy

Official `next-intl` documentation (`https://next-intl.dev/docs/environments/server-client-components`) ranks four options in strict performance order:

1. **Keep components as Server Components (0 client JS, 0 serialized messages):** Call `useTranslations` or `getTranslations` in RSCs (`https://next-intl.dev/docs/environments/server-client-components`).
2. **Option 1 (Preferred for Client Components): Pass translated strings as RSC props or `children`.** Server Component translates labels and passes plain strings into Client Components (`Expandable({ title, children })`). Client Components import nothing from `next-intl` or `use-intl`.
3. **Option 2: Move state to the server** (search params, cookies, DB state).
4. **Option 3: `messages={null}` at root + scoped `NextIntlClientProvider` with `pick(messages, ...)`** only around client islands that genuinely need dynamic ICU interpolation or pluralization on the client (`https://next-intl.dev/docs/environments/server-client-components#option-3-providing-individual-messages`).

### 3.3 `cacheComponents: true`, `reactCompiler: true`, and `next/root-params`

- **`setRequestLocale` is deprecated in `next-intl` `4.16.2`:** `node_modules/next-intl/dist/esm/development/server/react-server/RequestLocaleCache.js:15-20` annotates `setCachedRequestLocale` (`setRequestLocale`) with `@deprecated Please migrate to next/root-params`. Official `next-intl` v16.3+ setup docs (`https://next-intl.dev/docs/routing/setup#static-rendering`, `https://next-intl.dev/blog/nextjs-root-params#static-rendering`) state that when `i18n/request.ts` reads `next/root-params`, `setRequestLocale` can be deleted from `[locale]/layout.tsx` and `[locale]/page.tsx` (keeping `generateStaticParams` for `cacheComponents: true` per `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/next-root-params.md:54`).
- **Caveat for non-`[locale]` route groups (`(auth)` and `(dashboard)`):** `next/root-params` returns `undefined` outside `[locale]` and throws in Server Actions, Route Handlers, and Vitest (`next-root-params.md:49`). Calling `setRequestLocale(platformLocale)` in `(auth)/layout.tsx:21` and `(dashboard)/layout.tsx:18` only populates the `React.cache` slot so `RequestLocale.js:17-33` skips calling `headers()` if any child Server Component calls `getLocale()` / `getTranslations()` without an explicit `{ locale }` argument.
- **`cacheComponents: true` and `'use cache'`:** Per `https://github.com/amannn/next-intl/issues/2229`, `next-intl` `Link` and `headers()`-reading APIs cannot run inside `'use cache'` scopes. MeracikWeb already avoids `next-intl` inside `(storefront)/site/[slug]` cached loaders via `getStorefrontChromeLabels(tenantLocale)` (`src/features/storefront/i18n.server.ts`, `src/app/(storefront)/site/[slug]/page.tsx:77`).
- **`reactCompiler: true`:** `IntlProvider` (`node_modules/use-intl/dist/esm/development/react.js:25-51`) already memoizes its context object with `useMemo` keyed on `[cache, formats, formatters, getMessageFallback, locale, messages, now, onError, prevContext, timeZone]`. Passing fresh inline objects like `messages={{ billing: messages.billing, common: messages.common, dashboard: messages.dashboard }}` from an async Server Component creates a new `messages` object identity on every RSC re-render or navigation, triggering re-renders of `useTranslations` consumers beneath it. Note also that `React Compiler` (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/reactCompiler.md:6`) eliminates the need for manual `useMemo` around client translators (such as `onboarding-step-two.tsx:599`).
- **`timeZone` and `now` under `cacheComponents`:** `NextIntlClientProviderServer.js:24-29` reads `getConfigNow()` (undefined unless configured) specifically to avoid `dynamicIO` / `cacheComponents` errors, while `getTimeZone()` falls back to the server process timezone (`getConfig.js:10-12,54`). Configuring `timeZone: 'Asia/Jakarta'` once inside `src/i18n/request.ts` (or once on each route-group root `NextIntlClientProvider`) ensures every nested provider inherits `Asia/Jakarta` automatically (`react.js:47`) without repeating `timeZone="Asia/Jakarta"` on every page.

---

## 4. Audit of MeracikWeb's current `next-intl` and message catalog wiring

### 4.1 Critical finding: Client components bypass `messages={null}` by importing `@/lib/i18n/messages`

`src/lib/i18n/messages.ts:7-22,26-46,76-78` statically imports all 16 JSON catalogs (`en` and `id` across `auth`, `billing`, `catalog`, `common`, `dashboard`, `editor`, `marketing`, `storefront`) totaling **`192,045` bytes** (`4,234` lines):

| Namespace    | `en/*.json` bytes (lines) | `id/*.json` bytes (lines) |      Combined bytes |
| :----------- | ------------------------: | ------------------------: | ------------------: |
| `auth`       |              13,613 (264) |              13,850 (264) |              27,463 |
| `billing`    |               5,620 (137) |               5,843 (137) |              11,463 |
| `catalog`    |              19,890 (449) |              20,021 (449) |              39,911 |
| `common`     |                1,644 (54) |                1,646 (54) |               3,290 |
| `dashboard`  |              17,932 (405) |              18,301 (405) |              36,233 |
| `editor`     |               5,865 (165) |               6,016 (165) |              11,881 |
| `marketing`  |              19,982 (373) |              20,790 (373) |              40,772 |
| `storefront` |              10,361 (270) |              10,671 (270) |              21,032 |
| **Total**    |        **94,907 (2,117)** |        **97,138 (2,117)** | **192,045 (4,234)** |

Even though `src/app/(dashboard)/layout.tsx:23` sets `messages={null}`, multiple `'use client'` modules directly import `createLocaleTranslator` from `@/lib/i18n/messages`:

- **Dashboard sidebar client components:** `src/features/dashboard/components/sidebar/nav-main.tsx:31`, `nav-user.tsx:25`, `tenant-switcher.tsx:15` (all `'use client'`).
- **Dashboard overview client components:** `src/features/dashboard/components/overview/export-csv-button.tsx:11` (and `overview-csv.ts:7`), `kpi-cards.tsx:15`, `overview-range-select.tsx:18` (all `'use client'`).
- **Storefront barrel cross-contamination:** `src/features/auth/components/onboarding-step-two.tsx:34` (`'use client'`) imports `{ normalizeWaNumber, stripIndonesianPhonePrefix }` from `@/features/storefront`. That barrel (`src/features/storefront/index.ts:41`) re-exports `./utils` (`src/features/storefront/utils/index.ts:4-5`), which exports `seo.ts` (imports `@/lib/i18n/messages`) and `whatsapp.ts` (imports `en/storefront.json`, `id/storefront.json`, and `zod-error-map`).
- **Storefront Editor client duplication:** `src/features/editor/components/editor-i18n.ts:11-12` (`'use client'`) imports both `en/editor.json` and `id/editor.json` (`11,881` B) directly as a test fallback while `src/app/(dashboard)/dashboard/editor/page.tsx:24` also passes `messages={{ common: messages.common, editor: messages.editor }}` over RSC Flight.

Because `src/lib/i18n/messages.ts` exposes `idMessages` and `enMessages` inside `getMessagesForLocale`, every client bundle that pulls in `createLocaleTranslator` embeds **both locales and all 8 namespaces** (including `marketing.json` and `storefront.json`), plus `use-intl/core` + `intl-messageformat`.

### 4.2 Redundant and overlapping nested `NextIntlClientProvider` instances

Inspection of every `NextIntlClientProvider` under `src/app/` shows inconsistent and duplicated provider wrapping:

| Route / Layout                                             | Current `NextIntlClientProvider` props                                   | Notes and waste                                                                                                                                                                                                                                                                                                                                                |
| :--------------------------------------------------------- | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `(marketing)/[locale]/layout.tsx:34`                       | `locale={rawLocale} messages={null} timeZone="Asia/Jakarta"`             | **Exemplary.** Zero client translation messages; pages pass RSC-translated label props (`marketing/page.tsx:34`, `help/page.tsx:38-49`).                                                                                                                                                                                                                       |
| `(storefront)/site/[slug]/layout.tsx` & `page.tsx`         | None (`0` `NextIntlClientProvider`)                                      | **Exemplary.** `getStorefrontChromeLabels(tenantLocale)` passes `chrome` props (`site/[slug]/page.tsx:77-125`).                                                                                                                                                                                                                                                |
| `(auth)/layout.tsx:27-31`                                  | `messages={{ auth: messages.auth, common: messages.common }}` (~15.5 KB) | Acceptable for interactive forms, though `auth.json` contains server/SEO/email strings (`login`, `register`, `onboarding.errors`, `onboarding.step2.businessPresets`) unused on client when only `login` or `register` is rendered. Meanwhile `login/page.tsx:5-8`, `register/page.tsx:8-11`, `onboarding/page.tsx:8-11` still hardcode Indonesian `metadata`. |
| `(dashboard)/layout.tsx:23`                                | `locale={platformLocale} messages={null} timeZone="Asia/Jakarta"`        | Good root shell.                                                                                                                                                                                                                                                                                                                                               |
| `(dashboard)/(workspace)/layout.tsx:42-50`                 | `messages={{ billing, common, dashboard }}` (~43-45 KB)                  | **Unnecessary and oversized.** `DashboardShell` (`dashboard-shell.tsx:30`) and `DashboardSidebar` do not even call `useTranslations()`. Serializes 45 KB into RSC Flight on every workspace layout render.                                                                                                                                                     |
| `(workspace)/dashboard/page.tsx:28-36`                     | `messages={{ billing, common, dashboard }}` (~43-45 KB)                  | **Duplicate.** Re-serializes the exact same 3 namespaces already provided by `(workspace)/layout.tsx`. Inside `DashboardOverview`, only `CatalogRetryBanner` (`catalog-retry-banner.tsx:18`) calls `useTranslations('dashboard')` (~4 strings).                                                                                                                |
| `(workspace)/dashboard/settings/page.tsx:80-88`            | `messages={{ billing, common, dashboard }}` (~43-45 KB)                  | **Duplicate.** Re-serializes the exact same 3 namespaces already provided by `(workspace)/layout.tsx`.                                                                                                                                                                                                                                                         |
| `(workspace)/dashboard/products/page.tsx:31-38`            | `messages={{ catalog, common }}` (~21.6 KB)                              | Overwrites parent `(workspace)/layout.tsx` `messages` atomically; passes entire 449-line `catalog.json` even on the list workspace.                                                                                                                                                                                                                            |
| `(workspace)/dashboard/products/[id]/edit/page.tsx:41-48`  | `messages={{ catalog, common }}` (~21.6 KB)                              | Same atomic replacement; passes categories/workspace/delete strings unused by `ProductForm`.                                                                                                                                                                                                                                                                   |
| `(workspace)/dashboard/products/categories/page.tsx:21-28` | `messages={{ catalog, common }}` (~21.6 KB)                              | Same atomic replacement; passes all product form strings to `CategoriesManager`.                                                                                                                                                                                                                                                                               |
| `(workspace)/dashboard/products/new/page.tsx:27-35`        | `messages={{ billing, catalog, common }}` (~27.5 KB)                     | Same atomic replacement.                                                                                                                                                                                                                                                                                                                                       |
| `dashboard/editor/page.tsx:22-26`                          | `messages={{ common, editor }}` (~7.5 KB)                                | Cleanly outside `(workspace)/`, though `editor-i18n.ts` duplicates `editor.json` in client JS.                                                                                                                                                                                                                                                                 |

Notice also how `(marketing)/[locale]/layout.tsx:29` and `(marketing)/[locale]/{page,help,privacy,terms}/page.tsx` still call the `@deprecated` `setRequestLocale(rawLocale)` even though `next/root-params` (`getRootLocale()`) is already used on the preceding line and in `src/i18n/request.ts:32`.

---

## 5. Recommendations: deletions, refactors, and `CODING_STANDARDS.md` updates

### 5.1 Concrete deletions and code simplifications

Regardless of existing unit test coverage in `zod-error-map.spec.ts`, maintaining `907` lines of manual key-switch boilerplate creates ongoing drift risk whenever a validation key is added or renamed.

1. **Delete `src/lib/i18n/zod-error-map.ts` (471 lines) and `src/lib/i18n/zod-error-map.spec.ts` (220 lines).**
   - Replace static schemas + `FIELD_MESSAGES` + `params: { i18nKey }` with **Zod v4 schema factories** (`buildCreateStoreOnboardingSchema(tAuth, tCommon)`, `buildCreateProductSchema(tCatalog, tCommon)`, etc.) that bind localized messages directly to Zod checks/schemas (`z.string({ error: ... }).trim().min(1, ...)`).
   - Optionally keep one ~20-line `createCommonZodErrorMap(tCommon: LocaleTranslator<'common'>)` (switching only on Zod's 5 generic issue codes `too_small`, `too_big`, `invalid_format`, `invalid_type`, `invalid_value`) or use `zod/v4/locales/{id,en}.js` per-parse for non-form technical schemas.
2. **Delete `localizeSchema` (`src/lib/safe-action.ts:92-117`, 26 lines) and `ZodErrorTranslator` imports.**
   - Pass schema factories directly to `next-safe-action`'s `.inputSchema(async () => ...)` (`https://next-safe-action.dev/docs/advanced/i18n`), removing the `StandardSchemaV1` shim and its nested path truncation bug (`issue.path.length > 1`).
3. **Delete all 4 caller switch/if adapters (157 lines) and 3 `*_FIELD_MESSAGES` maps (33 lines):**
   - `translateCommonValidationKey`, `translateAuthValidationKey`, `createOnboardingClientErrorMap` in `src/features/auth/components/onboarding-step-two.tsx:141-189` and `ONBOARDING_FIELD_MESSAGES` in `src/features/auth/schemas.ts:87-99`.
   - `translateZodKey` in `src/features/catalog/products/product-form.tsx:502-536`, `CATEGORY_FIELD_MESSAGES`, and `PRODUCT_FIELD_MESSAGES` in `src/features/catalog/schemas.ts:223-242`.
   - `createFulfillmentErrorMap` in `src/features/storefront/utils/whatsapp.ts:73-117` and `createFulfillmentValidationErrorMap` in `src/features/storefront/utils/whatsapp-client.ts:175-202`.
   - Remove dead `billing.validation.*` keys or move any real billing schema validation to a billing schema factory.
4. **Enforce server-only isolation on `src/lib/i18n/messages.ts` (`import 'server-only'`) and eliminate client catalog leakage:**
   - Add `import 'server-only'` to `src/lib/i18n/messages.ts` so client components can never bundle all 16 JSON files (`192 KB`).
   - Refactor `src/features/dashboard/components/sidebar/{nav-main,nav-user,tenant-switcher}.tsx` and `overview/{export-csv-button,kpi-cards,overview-range-select}.tsx` to receive translated label props from RSCs (`DashboardShell` and `DashboardOverview`, following Option 1) or use `useTranslations` under a tightly scoped `NextIntlClientProvider`.
   - Refactor `CatalogRetryBanner` (`src/features/dashboard/components/catalog-retry-banner.tsx`) to accept translated label props from `DashboardOverview`, allowing deletion of the redundant `NextIntlClientProvider` blocks in `(workspace)/layout.tsx:42-50` and `dashboard/page.tsx:28-36` (`~45 KB` saved per RSC payload).
   - Remove the duplicate `NextIntlClientProvider` in `dashboard/settings/page.tsx:80-88` (if `(workspace)/layout.tsx` keeps a minimal shared slice) or drop `(workspace)/layout.tsx`'s provider completely and give `settings/page.tsx` only the exact `settings` / `billing` / `common` sub-objects needed by client tabs.
   - Remove `import enEditor` / `import idEditor` from `src/features/editor/components/editor-i18n.ts:11-12`; use `useMessages()` in production and pass explicit `messages` in `editor.spec.tsx` (like `catalog-dialogs.spec.tsx:88`).
   - Remove `export * from './utils'` (or `whatsapp` / `seo`) from the client-imported `@/features/storefront` barrel (`src/features/storefront/index.ts:41`), moving phone helpers (`normalizeWaNumber`, `stripIndonesianPhonePrefix`) into a pure zero-JSON module (`src/features/storefront/utils/phone.ts`).
   - Update `src/app/global-not-found.tsx:9` to import only `id/marketing.json` and `id/common.json` (or static copy) instead of `@/lib/i18n/messages`.
5. **Remove deprecated `setRequestLocale` in `(marketing)/[locale]/*` and centralize `timeZone`:**
   - Remove `setRequestLocale(rawLocale)` from `(marketing)/[locale]/layout.tsx:29` and `(marketing)/[locale]/{page,help,privacy,terms}/page.tsx` (already using `next/root-params`).
   - Return `timeZone: 'Asia/Jakarta'` from `src/i18n/request.ts:37-40` so nested `NextIntlClientProvider`s inherit it automatically instead of repeating `timeZone="Asia/Jakarta"`.
   - Replace hardcoded Indonesian `metadata` in `(auth)/login/page.tsx`, `register/page.tsx`, and `onboarding/page.tsx` with `generateMetadata` calling `getTranslations`.

### 5.2 Proposed updates to `CODING_STANDARDS.md`

1. **Replace the `localizeSchema` rule (`CODING_STANDARDS.md:47`):**
   - Current text: _"Validate inputs with async localized Zod v4 schemas. Use `next-safe-action`'s `.inputSchema(async () => ...)` pattern with `localizeSchema` so validation errors resolve the current request locale (`NEXT_LOCALE` cookie or explicit input locale) per invocation."_
   - Proposed replacement: _"Validate inputs with Zod v4 schema factories in `next-safe-action`. Export schema factories (`build<Name>Schema(t)`) that bind `use-intl` messages directly to Zod check/schema `error` parameters, and pass them to `.inputSchema(async () => buildSchema(t))` so `StandardSchemaV1` validation runs natively without `localizeSchema` shims, `FIELD_MESSAGES` dictionaries, or manual switch error-map dispatchers. Never call `z.config()` per request; if a per-parse fallback is required for unannotated technical checks, pass `{ error: id().localeError }` / `{ error: en().localeError }` via `zod/v4/locales/<locale>.js` (never the `z.locales` barrel under Turbopack) or a minimal `common` issue-code mapper."_
2. **Add a Client Bundle & `NextIntlClientProvider` boundary rule under `CODING_STANDARDS.md:33-40`:**
   - Proposed rule: _"Keep message catalogs server-only and minimize `NextIntlClientProvider` payloads. Mark `src/lib/i18n/messages.ts` with `import 'server-only'` and never import full message catalogs or `createLocaleTranslator` from `'use client'` modules or client-imported barrels. Set `messages={null}` on route-group root `NextIntlClientProvider`s, pass translated strings as props from Server Components to Client Components whenever client UI copy is static, and scope nested `NextIntlClientProvider`s (with picked sub-objects only, avoiding overlapping layout and page providers) strictly to interactive subtrees that require client-side ICU interpolation or pluralization."_
3. **Update the `timeZone` rule (`CODING_STANDARDS.md:39`):**
   - Pin `timeZone: 'Asia/Jakarta'` once in `src/i18n/request.ts` (and at route-group root `NextIntlClientProvider`s) rather than repeating `timeZone="Asia/Jakarta"` on every nested provider.
4. **Clarify `setRequestLocale` vs `next/root-params` (`CODING_STANDARDS.md` / `ADR-0014`):**
   - Document that routes under `[locale]` use `next/root-params` without `setRequestLocale`, reserving `setRequestLocale` only as an internal header-avoidance optimization in dynamic cookie-based layouts (`(auth)`, `(dashboard)`) if `useTranslations` / `getTranslations` is called without an explicit `{ locale }`.

---

## Primary sources cited

### External primary sources

- Zod v4 Error Customization & Precedence: `https://zod.dev/error-customization`
- Zod v4 Release Notes & Benchmarks: `https://zod.dev/v4`
- Zod v4 Core Internals: `https://zod.dev/packages/core`
- Zod v4 Changelog (lazy `.error` finalization): `https://zod.dev/CHANGELOG`
- `next-safe-action` i18n Guide: `https://next-safe-action.dev/docs/advanced/i18n`
- `next-intl` Server & Client Components (Option 1-4, `messages={null}`): `https://next-intl.dev/docs/environments/server-client-components`
- `next-intl` Request Configuration (`NextIntlClientProvider` inheritance & atomic props): `https://next-intl.dev/docs/usage/configuration`
- `next-intl` Setup & Static Rendering (`next/root-params` vs legacy `setRequestLocale`): `https://next-intl.dev/docs/routing/setup`
- `next-intl` Blog: Using `next/root-params` in Next.js 16.3: `https://next-intl.dev/blog/nextjs-root-params`
- `next-intl` Next.js Plugin (`experimental.messages.precompile`): `https://next-intl.dev/docs/usage/plugin`
- `next-intl` TypeScript Augmentation: `https://next-intl.dev/docs/workflows/typescript`
- `next-intl` 4.0 Release Notes: `https://next-intl.dev/blog/next-intl-4-0`
- `next-intl` Issue #1847 (preventing exposing all translations to client): `https://github.com/amannn/next-intl/issues/1847`
- `next-intl` Issue #2229 (`headers()` inside `'use cache'` under Next.js 16 `cacheComponents`): `https://github.com/amannn/next-intl/issues/2229`

### Installed `node_modules` primary sources

- Zod `4.6.7`: `node_modules/zod/package.json:114-126`, `node_modules/zod/src/v4/locales/index.ts:1-63`, `node_modules/zod/src/v4/locales/en.ts:5-136`, `node_modules/zod/src/v4/locales/id.ts:5-120`, `node_modules/zod/src/v4/core/core.ts:210-230`, `node_modules/zod/src/v4/core/parse.ts:83-103`, `node_modules/zod/src/v4/core/schemas.ts:336-360`, `node_modules/zod/src/v4/core/util.ts:957-992`.
- `next-intl` `4.16.2` & `use-intl` `4.15.1`: `node_modules/next-intl/package.json:19-89`, `node_modules/next-intl/dist/esm/development/shared/NextIntlClientProvider.js:1-18`, `node_modules/next-intl/dist/esm/development/react-server/NextIntlClientProviderServer.js:9-34`, `node_modules/next-intl/dist/esm/development/server/react-server/RequestLocale.js:14-34`, `node_modules/next-intl/dist/esm/development/server/react-server/RequestLocaleCache.js:15-20`, `node_modules/next-intl/dist/esm/development/server/react-server/getConfig.js:10-58`, `node_modules/next-intl/dist/esm/development/plugin/getNextConfig.js:124-261`, `node_modules/use-intl/dist/esm/development/react.js:10-56`, `node_modules/use-intl/dist/esm/production/format-message/index.js:1`, `node_modules/use-intl/dist/esm/production/format-message/format-only.js:1`.
- Next.js `16.4.5`: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/next-root-params.md:46-55,286-302`, `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheComponents.md:12-43`, `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/reactCompiler.md:6-15`.

### Repository files inspected

- `CODING_STANDARDS.md:24-50`, `package.json:44-58`, `next.config.ts:15-17,62-75`, `src/i18n/request.ts:8-41`, `src/i18n/routing.ts:1-10`
- `src/lib/i18n/locales.ts:1-33`, `src/lib/i18n/messages.ts:1-103`, `src/lib/i18n/server.ts:1-23`, `src/lib/i18n/zod-error-map.ts:1-471`, `src/lib/i18n/zod-error-map.spec.ts:1-220`, `src/lib/safe-action.ts:68-117,173-248`
- `src/features/auth/actions.ts:74-128,229-253`, `src/features/auth/schemas.ts:52-99`, `src/features/auth/components/onboarding-step-two.tsx:34,141-189,595-683`
- `src/features/catalog/actions.ts:165-247`, `src/features/catalog/schemas.ts:59-242`, `src/features/catalog/products/product-form.tsx:502-554`, `src/features/catalog/catalog.spec.ts:87-153`
- `src/features/dashboard/actions.ts:31-82`, `src/features/dashboard/components/dashboard-shell.tsx:22-57`, `src/features/dashboard/components/dashboard-overview.tsx:53-63`, `src/features/dashboard/components/catalog-retry-banner.tsx:17-55`, `src/features/dashboard/components/sidebar/nav-main.tsx:31-53`, `src/features/dashboard/components/overview/export-csv-button.tsx:11-55`, `src/features/dashboard/components/overview/kpi-cards.tsx:15-45`, `src/features/dashboard/components/overview/overview-range-select.tsx:18-36`
- `src/features/editor/actions.ts:75-159`, `src/features/editor/components/editor-i18n.ts:1-57`
- `src/features/storefront/index.ts:1-41`, `src/features/storefront/utils/index.ts:1-5`, `src/features/storefront/utils/whatsapp.ts:21-117`, `src/features/storefront/utils/whatsapp-client.ts:175-250`
- `src/app/global-not-found.tsx:1-40`, `src/app/(auth)/layout.tsx:15-45`, `src/app/(auth)/login/page.tsx:5-12`, `src/app/(auth)/register/page.tsx:8-15`, `src/app/(auth)/onboarding/page.tsx:8-15`, `src/app/(marketing)/[locale]/layout.tsx:14-40`, `src/app/(marketing)/[locale]/page.tsx:18-35`, `src/app/(marketing)/[locale]/help/page.tsx:22-52`, `src/app/(storefront)/site/[slug]/layout.tsx:9-30`, `src/app/(storefront)/site/[slug]/page.tsx:30-126`, `src/app/(storefront)/preview/[tenantSlug]/page.tsx:49-76`, `src/app/(dashboard)/layout.tsx:15-29`, `src/app/(dashboard)/(workspace)/layout.tsx:14-61`, `src/app/(dashboard)/(workspace)/dashboard/page.tsx:12-48`, `src/app/(dashboard)/(workspace)/dashboard/products/page.tsx:14-47`, `src/app/(dashboard)/(workspace)/dashboard/products/new/page.tsx:10-52`, `src/app/(dashboard)/(workspace)/dashboard/products/[id]/edit/page.tsx:17-57`, `src/app/(dashboard)/(workspace)/dashboard/products/categories/page.tsx:10-35`, `src/app/(dashboard)/(workspace)/dashboard/settings/page.tsx:25-125`, `src/app/(dashboard)/dashboard/editor/page.tsx:9-46`
