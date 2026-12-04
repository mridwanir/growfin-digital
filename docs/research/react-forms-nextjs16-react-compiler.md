# React form management for Next.js 16 and React Compiler research report

## Executive summary

MeracikWeb's form layer currently consists of **6,424 lines** across 13 Client Components (`src/features/catalog/`, `src/features/auth/`, and `src/features/dashboard/`) built with manual per-field `useState`, hand-rolled error clearing, duplicated client validation helpers, and `useTransition` wrappers around `next-safe-action@8.7.4`. The product editor alone spans **2,232 lines** across `src/features/catalog/products/product-form.tsx` (1,765 lines) and `src/features/catalog/products/variants-builder.tsx` (467 lines), where client validation drops nested variant error paths (`product-form.tsx:272`), `VariantsBuilder` syncs a separate `rowKeys` UUID array alongside parent state (`variants-builder.tsx:55-60`), and deleting one variant option wipes unsaved price drafts across all variants (`variants-builder.tsx:78,116`).

Primary-source evaluation of `@tanstack/react-form` (`1.33.6`), `react-hook-form` (`7.92.0`), `@conform-to/react` + `@conform-to/zod` (`1.21.3`), and React 19 native `useActionState` against Next.js `16.4.5` (`cacheComponents: true`, `partialPrefetching: true`, `reactCompiler: true` in `next.config.ts:15-17`), React `19.3.0`, `babel-plugin-react-compiler@1.0.0`, `zod@4.6.7`, and `@base-ui/react@1.9.0` yields four concrete decisions:

1. **Adopt `@tanstack/react-form` (`1.33.6`) selectively for multi-field, schema-validated, and dynamic-array forms, while keeping `useTransition` or `useActionState` for 1-to-2 field forms and single-button dialogs.** TanStack Form validates against `babel-plugin-react-compiler` in CI, implements Standard Schema v1 (`~standard`) natively for `zod@4.6.7` without an adapter package, isolates re-renders via `<form.Subscribe>` and `useSelector`, and pairs directly with Base UI controlled inputs (`field.state.value`, `field.handleChange`, `field.handleBlur`).
2. **Keep `next-safe-action@8.7.4` JSON Server Actions (`src/lib/safe-action.ts`) as the mutation and auth boundary instead of adopting `@tanstack/react-form-nextjs` (`createServerValidate`) or Conform's `FormData` pipeline.** Calling `createProductAction`, `updateProductAction`, `createStoreOnboardingAction`, and `updateTenantSettingsAction` from `onSubmit` preserves `tenantActionClient`, `authActionClient`, PostgreSQL SQLSTATE error mapping, `resolveActionLocale`, and `updateTag` cache invalidation while reusing MeracikWeb's existing `build<Name>Schema(tSlice, tCommon)` Zod v4 factories on both client and server.
3. **Reject `react-hook-form` v7 (`7.92.0`) under `reactCompiler: true`.** React Compiler's `DefaultModuleTypeProvider.ts` explicitly flags `useForm().watch()` as incompatible with memoization, `react-hook-form` v7 never resolved React Compiler staleness (`react-hook-form#11910`, `#12298`, and `<Controller>` breaking after `form.reset()` in `7.75+`), and the breaking v8 rewrite (`react-hook-form#12333`) remains an open beta as of December 2026 while still triggering compiler bailouts on `watch()`.
4. **Update `CODING_STANDARDS.md:46-47` and `CODING_STANDARDS.md:102` to authorize `@tanstack/react-form` for complex forms, clarify client-plus-server schema reuse, and require explicit `<Activity>` post-submit resets.** Under `cacheComponents: true`, Next.js 16 preserves up to 3 visited routes in hidden `<Activity>` boundaries (`preserving-ui-state.md:17-19`), so forms must reset state and status alerts explicitly on successful create submissions and route exit.

---

## Primary-source comparison matrix

| Dimension                               | `@tanstack/react-form` (`1.33.6`)                                                                                                                     | `react-hook-form` (`7.92.0`) + `@hookform/resolvers` (`7.0.10`)                                                                                                         | `@conform-to/react` + `@conform-to/zod` (`1.21.3`)                                                                                                         | React 19 `useActionState` (native)                                                                        |
| :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| **Package footprint (unpacked)**        | `566.9 KB` (`@tanstack/react-form@1.33.6`, depends on `@tanstack/form-core@1.33.6` + `@tanstack/react-store@^0.11.0`)                                 | `1.68 MB` (`react-hook-form`) + `1.22 MB` (`@hookform/resolvers`, depends on `@standard-schema/utils`)                                                                  | `491.9 KB` (`@conform-to/react`) + `218.4 KB` (`@conform-to/zod`, depends on `@conform-to/dom`)                                                            | `0 KB` extra runtime dependency                                                                           |
| **React Compiler (`1.0.0`) status**     | Compatible (`eslint-plugin-react-compiler` in `devDependencies`; compiler fixes in `1.27.0`, `1.27.4`, `1.33.2`)                                      | Broken on `watch()`, `formState`, `reset()`, and `<Controller>` (`7.75+`) in v7; `DefaultModuleTypeProvider.ts` bails out on `watch()`; v8 fix (`#12333`) is still beta | Compatible in v1 DOM event model; `future` `useControl` triggers false-positive `react-hooks/refs` ESLint errors (`conform#1125`)                          | Native React 19 hook; fully compiler-safe                                                                 |
| **Zod v4 (`4.6.7`) integration**        | Native Standard Schema v1 (`~standard`); **validates only**, so `onSubmit` receives `z.input` and must call `schema.parse(value)` if transforms apply | Supported via `zodResolver` (`_zod` duck-typing in `resolvers@7.0.10`) or `@hookform/resolvers/standard-schema`                                                         | Requires `@conform-to/zod/v4` subpath (`parseWithZod`); auto-coerces `FormData` strings via schema introspection                                           | Manual `schema.safeParse()` + `z.flattenError()`, or `next-safe-action` `.stateAction()`                  |
| **Fine-grained subscription API**       | `<form.Subscribe selector={...}>` and `useSelector(form.store, ...)` (`useStore` deprecated in `1.33.1`)                                              | `useWatch({ control, name })` and `useFormState({ control })` (safe under compiler, unlike `watch()` / `formState`)                                                     | DOM-first uncontrolled updates; re-renders only on validation, intent, or `lastResult` change                                                              | Component-level state (`state`, `isPending`)                                                              |
| **Dynamic arrays**                      | `mode="array"` with `pushValue`, `insertValue`, `removeValue`, `swapValues`, `moveValue`, `replaceValue`; UUID keys fixed in `1.33.2` (`#2238`)       | `useFieldArray` (`id` collides with user data `id` in v7, renamed to `key` in v8 `#12333`); nested arrays require nested components                                     | `getFieldList()` + `form.insert`, `form.remove`, `form.reorder` with auto-generated `field.key`                                                            | Manual React state + manual UUID array (status quo in `variants-builder.tsx`)                             |
| **Next.js 16 + `next-safe-action` fit** | High when calling `.action()` from `onSubmit` (JSON payloads); `@tanstack/react-form-nextjs` is optional `FormData`-only                              | Medium-high with `useController` + `.action()`, but blocked by React Compiler incompatibilities in v7                                                                   | Low with `next-safe-action`: Conform assumes `FormData` + `SubmissionResult`, bypassing JSON action contracts                                              | Direct fit with `.stateAction()` + `useStateAction` only if schemas accept `FormData` or custom `execute` |
| **Base UI (`1.9.0`) integration**       | Direct controlled props (`value`, `onValueChange`, `onBlur`) on `Input`, `Select`, `Switch`, `RadioGroup`, `Combobox`                                 | Requires `useController` per Base UI control (`<Controller>` fails after `reset()` under compiler in `7.75+`)                                                           | Requires `useControl` + hidden `<input>` / `BaseControl` per compound control (`726` lines in Conform's own example) and risks dialog blur races (`#1344`) | Direct React state binding                                                                                |

Sources: [npm `@tanstack/react-form`](https://registry.npmjs.org/@tanstack/react-form/latest), [npm `react-hook-form`](https://registry.npmjs.org/react-hook-form/latest), [npm `@hookform/resolvers`](https://registry.npmjs.org/@hookform/resolvers/latest), [npm `@conform-to/react`](https://registry.npmjs.org/@conform-to/react/latest), [npm `@conform-to/zod`](https://registry.npmjs.org/@conform-to/zod/latest).

---

## 1. React Compiler and `watch()` stale memoization analysis

### `react-hook-form` (`7.92.0`)

React Compiler transforms component bodies into memoized blocks using `Object.is` reference equality on hook return values and bindings. In `facebook/react`'s compiler type provider, `compiler/packages/babel-plugin-react-compiler/src/HIR/DefaultModuleTypeProvider.ts`, `react-hook-form` is one of four libraries hardcoded with `knownIncompatible` metadata:

- `useForm().watch` is explicitly marked with `knownIncompatible: "React Hook Form's useForm() API returns a watch() function which cannot be memoized safely."` ([`DefaultModuleTypeProvider.ts`](https://raw.githubusercontent.com/facebook/react/main/compiler/packages/babel-plugin-react-compiler/src/HIR/DefaultModuleTypeProvider.ts)).
- The official React `incompatible-library` lint documentation explains that `watch()` uses interior mutability: the function reference stays identical across renders while its hidden internal state changes, so compiler memoization (or manual `useMemo(() => watch('field'), [watch])`) freezes the returned UI value ([React `incompatible-library`](https://react.dev/reference/eslint-plugin-react-hooks/lints/incompatible-library)).

Upstream issues confirm the problem extends beyond `watch()`:

- **`react-hook-form#11910`** (opened May 20, 2024; closed Dec 23, 2024): React Compiler team member `@josephsavona` confirmed `watch()` breaks under React Compiler and recommended migrating to `useWatch({ control, name })`. Maintainer `@bluebill1049` noted that changing `watch` in v7 would be a breaking change ([`react-hook-form#11910`](https://github.com/react-hook-form/react-hook-form/issues/11910)).
- **`react-hook-form#12298`** (opened Oct 3, 2024; closed Oct 17, 2026): Running the React Compiler test suite against `react-hook-form` v7 failed 35 tests across 15 suites, covering `watch()`, `getValues()`, `getFieldState()`, `formState` (`errors`, `isDirty`, `isSubmitting`), `reset()`, and `useFormContext()`. A production Next.js 16 + `reactCompiler: true` repro documented by `@bjornwiberg` showed `<Controller render={({ field }) => ...}>` silently dropping `field.onChange` updates after `form.reset()` in `react-hook-form@7.75.0` ([`react-hook-form#12298`](https://github.com/react-hook-form/react-hook-form/issues/12298)).
- **React Hook Form v8 (`PR #12333`)**: As of December 3, 2026, PR `#12333` remains open and `react-hook-form` latest on npm is still `7.92.0` (published Nov 11, 2026 in [`CHANGELOG.md`](https://raw.githubusercontent.com/react-hook-form/react-hook-form/master/CHANGELOG.md)). V8 fixes compiler staleness by breaking reference stability on `register`, `watch`, `getValues`, `getErrors`, and `getFieldState`, renaming `useFieldArray`'s `id` to `key`, removing `watch(callback)`, and replacing `any` with `unknown` ([`react-hook-form#12333`](https://github.com/react-hook-form/react-hook-form/pull/12333)). Even against `8.0.0-beta.2`, Tim Kindberg's compatibility suite confirmed `babel-plugin-react-compiler@1.0.0` still triggers an `incompatible-library` bailout on `useForm().watch()`, leaving components unmemoized unless converted to `useWatch` ([`react-hook-form#12298`](https://github.com/react-hook-form/react-hook-form/issues/12298)).
- **`'use no memo'` opt-out cost**: React's own `'use no memo'` documentation states the directive is a temporary debugging escape hatch, not a permanent pattern ([React `'use no memo'`](https://react.dev/reference/react-compiler/directives/use-no-memo)). Placing `'use no memo'` inside a custom wrapper hook (`useFormNoMemo`) does not protect caller components (`#12298`); every component calling `useForm()` or `useFormContext()` must opt out individually, surrendering compiler optimization across MeracikWeb's largest component (`ProductForm`, 1,765 lines).

### `@tanstack/react-form` (`1.33.6`)

TanStack Form treats React Compiler as a first-class CI target (`eslint-plugin-react-compiler` is listed in `devDependencies` of [`package.json`](https://registry.npmjs.org/@tanstack/react-form/latest)):

- **Rules of Hooks compliance**: In `v0.39.0`, TanStack Form removed dynamic method-attached hooks (`form.useField` and `form.useStore`) after `eslint-plugin-react-compiler` flagged method properties as potentially non-constant hooks.
- **Fine-grained subscriptions**: Components subscribe via `<form.Subscribe selector={(state) => [...]}>` or `useSelector(form.store, selector)` (`import { useSelector } from '@tanstack/react-form'`, which replaced deprecated `useStore` in `1.33.1` per [`CHANGELOG.md`](https://raw.githubusercontent.com/TanStack/form/main/packages/react-form/CHANGELOG.md#L44)).
- **Compiler edge cases resolved in `1.27.0` through `1.33.2`**: `useField.tsx` preserves options snapshots in `useState` so React Compiler does not freeze `fieldApi`, exposes an explicit reactive `state` object via `useSelector` calls (`useField.tsx:148-246`), and in `1.33.2` (`PR #2240`) immediately recreates `FieldApi` during render when `opts.name` changes so shifted array items never read a stale `FieldApi` ([`useField.tsx:160-175`](https://raw.githubusercontent.com/TanStack/form/main/packages/react-form/src/useField.tsx)).
- **Oxlint interaction in MeracikWeb**: `oxlint.config.ts:4-18` uses `@ashtrath/oxc-config/lint` with `react: true` and without `reactDoctor`. In `node_modules/@ashtrath/oxc-config/dist/lint/index.mjs:847`, `react/no-children-prop` is configured as `'warn'`. Passing JSX child functions (`<form.Field name="name">{(field) => ...}</form.Field>`) rather than `children={(field) => ...}` avoids triggering `react/no-children-prop` warnings (documented in [Basic Concepts](https://tanstack.com/form/latest/docs/framework/react/guides/basic-concepts)).

### `@conform-to/react` (`1.21.3`)

Conform v1 (`useForm`) delegates input state and validation to native DOM events (`input`, `focusout`, `reset`, `submit`) and re-renders only when validation state, intents, or `lastResult` change ([UI Libraries Guide](https://conform.guide/integration/ui-libraries)). That works under React Compiler for native `<input>` elements, but MeracikWeb relies heavily on controlled Base UI components (`Select`, `Combobox`, `Switch`, `RadioGroup`, `Checkbox`). Connecting Base UI controls to Conform requires `@conform-to/react/future`'s experimental `useControl` hook (`BaseControl`), which hits two documented issues:

1. Accessing `control.value` and `control.register` during render triggers false-positive `react-hooks/refs` lint errors under React Compiler's `eslint-plugin-react-hooks` v6 rules, requiring manual lint suppressions (`edmundhung/conform#1125`, referencing `facebook/react#34775`) ([`conform#1125`](https://github.com/edmundhung/conform/issues/1125)).
2. `shouldValidate: 'onBlur'` inside modal dialogs causes layout shifts on close/backdrop clicks and dropped clicks on Base UI `RadioGroup` items when blur renders an inline error under a preceding field (`edmundhung/conform#1344`) ([`conform#1344`](https://github.com/edmundhung/conform/discussions/1344)).

### React 19 `useActionState`

`useActionState(reducerAction, initialState, permalink?)` returns `[state, dispatchAction, isPending]` with a stable `dispatchAction` identity and sequential action queuing ([React `useActionState`](https://react.dev/reference/react/useActionState)). It has zero compiler incompatibilities and zero library bailouts. However, it manages submission state and returned payloads only; dirty tracking, per-field touch state, blur/change validation scheduling, and dynamic nested arrays must still be built manually.

---

## 2. Zod v4 (`zod@^4.6.7`) integration

MeracikWeb installs `zod@4.6.7` (`node_modules/zod/package.json:3`) and enforces **async localized Zod v4 schema factories** (`build<Name>Schema(tSlice, tCommon)` accepting `LocaleTranslator`) without `z.config()` or global error maps (`CODING_STANDARDS.md:47,54`). Because `build<Name>Schema` functions depend only on `z` and `LocaleTranslator`, they can run on the client with `useTranslations` and on the server with `createLocaleTranslator`.

### `@tanstack/react-form`

- **Standard Schema v1 native support**: TanStack Form requires no adapter package (`@tanstack/zod-form-adapter` is legacy v0). In `packages/form-core/src/standardSchemaValidator.ts:96-98`, `isStandardSchemaValidator` checks `'~standard' in validator` and invokes `schema['~standard'].validate(value)` directly for `onChange`, `onBlur`, `onSubmit`, `onDynamic`, and async variants ([`standardSchemaValidator.ts`](https://raw.githubusercontent.com/TanStack/form/main/packages/form-core/src/standardSchemaValidator.ts)).
- **Per-parse localization**: Because a component can construct `useMemo(() => buildCreateProductSchema(tCatalog, tCommon), [tCatalog, tCommon])` and pass it into `validators: { onSubmit: schema }`, validation messages resolve in the active locale immediately without global error maps.
- **Important transform caveat**: Per TanStack Form's submission guide, Standard Schema validation does **not** forward transformed or defaulted schema outputs to `onSubmit({ value })` (`value` retains the input type `z.input<typeof schema>`) ([Submission Handling](https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling)). For MeracikWeb, this aligns cleanly with `next-safe-action`: either run `schema.safeParse(value)` once before calling the action (preserving `parsed.data` trims, normalizations, and defaults) or let the server action's `.inputSchema(...)` execute `.transform()` / `.default()` on the validated payload.
- **Error path format**: `prefixSchemaToErrors` in `standardSchemaValidator.ts:24-56` formats array indices with bracket notation (`variants[0].options[1].label`) rather than dot notation (`variants.0.options.1.label`).

### `react-hook-form` + `@hookform/resolvers` (`7.0.10`)

- `@hookform/resolvers@7.0.10` supports both Zod v3 and Zod v4 (`zod` 4.x and `zod/v4`) in `@hookform/resolvers/zod` via structural `Zod4Type<Output, Input>` and `'_zod' in schema` checks (`zod/src/zod.ts:34-36,204-260`) ([`resolvers/zod/src/zod.ts`](https://raw.githubusercontent.com/react-hook-form/resolvers/master/zod/src/zod.ts)).
- Early Zod v4 releases hit type-inference issues (`react-hook-form/resolvers#768`, `#799`, `#813`) that were fixed via PR `#777` and `Zod4Type` structural typing; `@hookform/resolvers/standard-schema` is also exported (`package.json` exports `./standard-schema`).
- Unlike TanStack Form, `zodResolver(schema)` passes the transformed `z.output` object to `handleSubmit`.

### `conform` (`@conform-to/zod@1.21.3`)

- Zod v4 requires importing `parseWithZod` and `getZodConstraint` from `@conform-to/zod/v4` (or `@conform-to/zod/v4/future`) instead of `@conform-to/zod` ([`conform-zod/v4/index.ts`](https://raw.githubusercontent.com/edmundhung/conform/main/packages/conform-zod/v4/index.ts), [`parseWithZod` docs](https://conform.guide/api/zod/parseWithZod)). Using the default entrypoint throws `Export named 'ZodEffects' not found in module`.
- `parseWithZod` accepts `FormData` or `URLSearchParams` (not plain JSON objects) and auto-coerces empty strings to `undefined` and stringified primitives to schema types via `coerceFormValue`. That clashes with MeracikWeb schemas that distinguish `null` vs `undefined` on optional fields (e.g. `src/features/catalog/schemas.ts:123-125,166-193` where `sku` transforms `''` to `null` and `stock: null` disables inventory tracking while `stock: undefined` omits it on partial updates).

### React 19 `useActionState`

- Supports `zod@4.6.7` via manual `schema.safeParse(raw)` and `z.flattenError(parsed.error)` (verified in `node_modules/zod/v4/core/errors.d.ts:157`) or via `next-safe-action`'s `.stateAction()` paired with `useStateAction`. Nested array errors (`variants.0.options.1.label`) are dropped by `z.flattenError` (which only flattens one level), requiring custom recursion such as `flattenNestedValidationErrors` in `src/lib/safe-action.ts:38-69`.

---

## 3. Dynamic field array state stability

MeracikWeb's hardest form requirements live in `VariantsBuilder` (`src/features/catalog/products/variants-builder.tsx`: nested `variants[i].options[j]` arrays with signed integer price modifiers), `ProductForm` specifications (`specRows` in `product-form.tsx:1419-1442`), `MediaGalleryField` (primary image + up to 5 gallery URLs in `media-gallery-field.tsx`), and `OnboardingStepTwo` (`weeklySchedules` in `onboarding-step-two.tsx:221-359`).

| Criterion                                          | `@tanstack/react-form` (`mode="array"`)                                                                                                                                                                                          | `react-hook-form` (`useFieldArray`)                                                                                                              | `@conform-to/react` (`getFieldList()`)                                                                                       | React 19 `useActionState` / `useState`                                                                                                        |
| :------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| **Array operations**                               | `pushValue`, `insertValue`, `removeValue`, `swapValues`, `moveValue`, `replaceValue`, `clearValues`                                                                                                                              | `append`, `prepend`, `insert`, `remove`, `swap`, `move`, `update`, `replace`                                                                     | `form.insert`, `form.remove`, `form.reorder` (v1) or `intent.insert`/`remove`/`reorder` (`future`)                           | None; manual immutable array updates                                                                                                          |
| **Key identity and DOM focus**                     | App code must supply stable row keys (e.g. UUID or `sortOrder`+counter) rather than `key={i}` (`#221`); `v1.33.2` (`#2238`) fixed stale `FieldApi` on shifted UUID-keyed rows                                                    | Generates internal `id` per row (`key` in v8 `#12333`). Clobbers a user property named `id` in v7 unless `keyName` is overridden                 | Generates and tracks `field.key` per item automatically across insert, remove, and reorder                                   | Must maintain parallel `rowKeys` state manually (`variants-builder.tsx:55-60`)                                                                |
| **Nested arrays (`variants[i].options[j]`)**       | Supported cleanly via nested `<form.Field name={`variants[${vIdx}].options`} mode="array">` inside each variant component                                                                                                        | Supported only by isolating each variant into a child component calling its own `useFieldArray({ control, name: \`variants.${vIdx}.options\` })` | Supported via chaining `getFieldList()` and `getFieldset()` ([Complex Structures](https://conform.guide/complex-structures)) | Manual nested `.map()` updates (`variants-builder.tsx:100-170`)                                                                               |
| **Dirty/touched/error path stability on mutation** | Reindexes errors via `validateArrayFieldsStartingFrom`. **Open caveats**: `removeValue` sets `isTouched = true` on shifted siblings (`#2131`), and `onChangeAsync` + `onChangeListenTo` can stick `isValidating: true` (`#2234`) | Reindexes field registrations, errors, dirty/touched maps internally; v7.91-7.92 fixed multiple `useFieldArray` reindex and stale resolver bugs  | Revalidates whole `FormData` structure cleanly on intent/blur/submit; error paths always match current DOM indices           | Index-keyed local draft state (`priceDrafts` in `variants-builder.tsx:152`) desyncs or must be wiped (`setPriceDrafts({})`) on every deletion |

Sources: [TanStack Form Arrays](https://tanstack.com/form/latest/docs/framework/react/guides/arrays), [`FieldApi.ts`](https://raw.githubusercontent.com/TanStack/form/main/packages/form-core/src/FieldApi.ts), [`TanStack/form#2131`](https://github.com/TanStack/form/issues/2131), [`TanStack/form#2234`](https://github.com/TanStack/form/issues/2234), [`TanStack/form#2238`](https://github.com/TanStack/form/issues/2238), [Conform Complex Structures](https://conform.guide/complex-structures), [Conform Intent Button](https://conform.guide/intent-button).

Key takeaway on TanStack Form's open array issues (`#2131`, `#2234`):

- MeracikWeb does not use async field-level validators (`onChangeAsync` + `onChangeListenTo`) inside dynamic arrays (only `OnboardingStepTwo`'s scalar `slug` input runs a debounced availability lookup), so `#2234` does not apply.
- `#2131` (shifted siblings becoming `isTouched = true` after `removeValue`) only matters if errors are gated solely on `isTouched` with eager `onChange`/`onBlur` schema validation on untouched sibling rows; gating array item errors on `meta.errors` produced by `onBlur` or `onSubmit` avoids premature error flashes on untouched rows.

---

## 4. Server Action ergonomics with Next.js 16 and `next-safe-action@8.7.4`

### JSON Server Actions vs `FormData` progressive enhancement

Next.js 16 supports two Server Function invocation styles (`node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md:200-284`, `server-actions.md:26-74`):

1. **JSON payload Server Actions called via `startTransition` / event handlers (`next-safe-action` `.action()`)**: Next.js dispatches actions sequentially per client and merges returned data plus `revalidatePath`/`updateTag` RSC payloads into a single HTTP Flight response (`server-actions.md:28-49`). MeracikWeb uses this pattern across every mutation (`src/features/catalog/actions.ts`, `src/features/auth/actions.ts`, `src/features/dashboard/actions.ts`).
2. **`FormData` actions bound to `<form action={...}>` (`useActionState`, Conform, `@tanstack/react-form-nextjs`)**: Enables pre-hydration submission queuing, but serializes everything as flat `FormData` entries (`string | File`).

Evaluating the two integration paths for MeracikWeb:

- **Conform (`parseWithZod`) and `@tanstack/react-form-nextjs` (`createServerValidate`, `mergeForm`, `decode-formdata`)** require `FormData` transport (`createServerValidate.ts:69-135`, `conform.guide/integration/nextjs`). Adopting either `FormData` pipeline in MeracikWeb incurs four costs:
  1. It bypasses or duplicates `src/lib/safe-action.ts` middleware (`publicActionClient`, `authActionClient`, `tenantActionClient`, `ActionAuthError`, `ActionTenantError`, PG SQLSTATE `23505`/`23503`/`22P02` error mapping).
  2. `next-safe-action@8.7.4`'s `useStateAction` (`node_modules/next-safe-action/dist/hooks-BQqmYumn.mjs:306-458`) is designed around `.stateAction()` signatures, whereas every MeracikWeb action uses `.action()` with typed JSON inputs (`UpdateProductInput`, `CreateStoreOnboardingInput`, `UpdateSettingsInput`).
  3. MeracikWeb forms distinguish `null` vs `undefined` vs `''` (`sku: null`, `categoryId: null`, `stock: null`, `variants` omitted on edit unless `variantsDirty` in `product-form.tsx:497`), which requires brittle sentinel encoding in `FormData`.
  4. Progressive enhancement before JS hydration has little practical value in MeracikWeb's authenticated dashboard forms (`ProductForm`, `GeneralSettingsTab`, `OnboardingWizard`), because `VariantsBuilder`, `MediaGalleryField` (S3 presigned upload), `BusinessTypeCombobox`, and Base UI `Select`/`Switch`/`Dialog` already require client JavaScript.

- **Recommended pattern: TanStack Form `onSubmit` calling existing `next-safe-action` `.action()` endpoints.**
  Inside `useForm({ onSubmit: async ({ value, formApi }) => ... })`, TanStack Form already tracks `isSubmitting` and `canSubmit` (`form.Subscribe`), validates client-side via `build*Schema(tSlice, tCommon)`, parses `schema.safeParse(value)` once to produce typed transforms (`CreateProductInput`, etc.), awaits the existing `next-safe-action` Server Action (`await createProductAction(parsed.data)`), and maps `result.validationErrors.fieldErrors` back to form fields via `formApi.setErrorMap({ onServer: { form: ..., fields: ... } })`.

### Nested validation error path mapping

In `src/lib/safe-action.ts:38-69`, `flattenNestedValidationErrors` walks Zod v4's nested `_errors` tree and outputs dot-joined keys such as:

```text
variants.0.options.1.label -> ["Option label is required"]
specifications.0.value     -> ["Required"]
```

In TanStack Form's `standardSchemaValidator.ts:38-44`, array paths use bracket notation:

```text
variants[0].options[1].label
specifications[0].value
```

A 10-line helper in `src/lib/safe-action-client.ts` converting `.(\d+)` segments to `[$1]` (or updating `flattenNestedValidationErrors` if all consumers standardize on TanStack Form) bridges server `validationErrors.fieldErrors` directly into `formApi.setErrorMap({ onServer: { fields } })` with zero loss of nested variant or option paths.

### Next.js 16 `cacheComponents: true` and `<Activity>` interactions

`next.config.ts:15-16` sets `cacheComponents: true` and `partialPrefetching: true`. Per `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md:17-19,144-282`:

- Next.js 16 hides up to 3 navigated routes inside React `<Activity>` (`display: none`) rather than unmounting them, preserving React state and DOM input values across route transitions.
- **Create flows (`ProductForm` in `mode === 'create'`)**: After a successful submit followed by `router.push('/dashboard/products')` (`product-form.tsx:1539-1542`), `<Activity>` keeps the create route mounted in memory. Navigating back to `/dashboard/products/new` shows the previous draft unless `form.reset()` runs before `router.push(...)` (`preserving-ui-state.md:154-180`).
- **Stale feedback banners**: Success or error alerts (`successMessage` in `product-form.tsx:1322`) remain visible on return unless cleared in a `useLayoutEffect` cleanup when `<Activity>` hides the route (`preserving-ui-state.md:188-228`).
- **Edit flows (`ProductForm` in `mode === 'edit'`, `GeneralSettingsTab`)**: When props update on navigation to a different product or tenant, keying `<ProductForm key={initialProduct?.id ?? 'new'} ... />` or resetting on `initialProduct.id` change prevents stale form state from leaking across records (`preserving-ui-state.md:260-281`).

---

## 5. Codebase audit and `CODING_STANDARDS.md` evaluation

### Current form inventory and boilerplate metrics

Measured line counts across MeracikWeb's client form files (`wc -l`):

| File                                                                  |     Lines | Primary state & validation mechanism                                                                 | Notable boilerplate or bug                                                                                                     |
| :-------------------------------------------------------------------- | --------: | :--------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| `src/features/catalog/products/product-form.tsx`                      |     1,765 | 22 `useState` calls + manual `FormBaselineSnapshot` + manual `validate*Fields()` + `useTransition`   | `buildFieldErrorMap` (`line 272`) collapses nested `variants.0.options.1.label` to `variants`; duplicates `catalog/schemas.ts` |
| `src/features/catalog/products/variants-builder.tsx`                  |       467 | Parallel `rowKeys` UUID state + `priceDrafts` map keyed by `${vIdx}:${oIdx}`                         | Deleting any variant or option wipes `priceDrafts` (`lines 78,116`) across all rows; custom error scan loop (`lines 182-201`)  |
| `src/features/catalog/products/media-gallery-field.tsx`               |       363 | Uploader state + `uploadedKeysRef` + `FieldError`                                                    | Domain-specific S3 uploader; keep as controlled field component                                                                |
| `src/features/catalog/products/update-stock-dialog.tsx`               |       288 | Local `useState` + manual regex validation + `useTransition`                                         | Small 2-field modal; easy either via `useForm` or minimal `useState`                                                           |
| `src/features/catalog/categories/category-form-dialog.tsx`            |       253 | Local `useState` + manual validation (`lines 104-109`) + `focusFirstInvalidField` + `useTransition`  | Duplicates `CATEGORY_SLUG_REGEX` / required checks                                                                             |
| `src/features/auth/components/onboarding-wizard.tsx`                  |       590 | 20 `useState` calls hoisted above Steps 1 and 2 + `useTransition`                                    | Holds all Step 2 business fields as separate state setters (`lines 259-275`)                                                   |
| `src/features/auth/components/onboarding-step-one.tsx`                |       157 | 1 input (`mapsInput`) + `fetch` lookup                                                               | Single-input lookup; does not need a form library                                                                              |
| `src/features/auth/components/onboarding-step-two.tsx`                |       807 | Controlled props from wizard + debounced slug check + `buildCreateStoreOnboardingSchema` `safeParse` | `getFirstErrorFieldId` + `Step2OperatingHoursSection` manual row patching                                                      |
| `src/features/auth/components/register-form.tsx`                      |       317 | 5 `useState` calls + `authClient.signUp.email`                                                       | Calls Better Auth HTTP client directly, not a Server Action                                                                    |
| `src/features/auth/components/login-form.tsx`                         |       313 | 2-field credentials/reset + `authClient.signIn.email`                                                | Simple 2-field auth flow                                                                                                       |
| `src/features/dashboard/components/settings/general-settings-tab.tsx` |       417 | 9 `useState` calls + manual phone regex (`lines 136-143`) + `useTransition`                          | Duplicates `buildUpdateSettingsSchema` phone validation                                                                        |
| `src/features/dashboard/components/settings/operating-hours-tab.tsx`  |       174 | 2 `useState` calls (`temporarilyClosed`, `schedules`) + `useTransition`                              | Array of 7 daily schedules                                                                                                     |
| `src/features/dashboard/components/settings/custom-domain-tab.tsx`    |       513 | Entitlement gate + 1-field WhatsApp CTA link builder                                                 | No Server Action submission (`lines 291-307`)                                                                                  |
| `src/lib/safe-action.ts` + `safe-action-client.ts`                    |       271 | `next-safe-action` clients + `flattenNestedValidationErrors` + client error extractors               | Reusable as-is; needs only a 10-line bracket-path helper for TanStack Form                                                     |
| **Total**                                                             | **6,695** |                                                                                                      |                                                                                                                                |

### Code deletion and blast-radius estimate

Adopting `@tanstack/react-form` incrementally across the five multi-field Server Action forms (`ProductForm` + `VariantsBuilder`, `OnboardingWizard` + `OnboardingStepTwo`, `GeneralSettingsTab`, `OperatingHoursTab`, and `CategoryFormDialog`) eliminates:

- **~350 lines in `product-form.tsx`** (`FormBaselineSnapshot`, `areVariantsEqual`, `areFormSnapshotsEqual`, `buildFieldErrorMap`, `mergeFieldErrors`, `validatePricingFields`, `validateInventoryFields`, `validateAdditionalFields`, `validateVariantsFields`, `collectCombinedSchemaErrors`, `clearFieldError`, and 20+ field `useState` hooks).
- **~120 lines in `variants-builder.tsx`** (`rowKeys` manual UUID array sync, `setPriceDrafts({})` index-reset workarounds, and manual `matchedInlineError` loops) by using `<form.Field name="variants" mode="array">` and nested `<form.Field name={`variants[${vIdx}].options`} mode="array">` with stable row keys.
- **~180 lines across `onboarding-wizard.tsx` / `onboarding-step-two.tsx` / `general-settings-tab.tsx` / `category-form-dialog.tsx`** (hoisted per-field setters, `clearFieldError`, and duplicate pre-submit regex checks), while preserving `MediaGalleryField` (`media-gallery-field.tsx`), `BusinessTypeCombobox`, `Step2OperatingHoursSection`, and `src/components/ui/field.tsx` intact.
- **Zero changes to server files**: `src/lib/safe-action.ts`, `src/features/catalog/actions.ts`, `src/features/catalog/schemas.ts`, `src/features/auth/actions.ts`, `src/features/auth/schemas.ts`, `src/features/dashboard/actions.ts`, and `src/features/dashboard/schemas.ts` remain untouched, minimizing blast radius and keeping every existing `.spec.ts` unit test valid.

### Concrete `CODING_STANDARDS.md` proposals

`CODING_STANDARDS.md` should be updated in three places to align standards with React Compiler and reduce custom form code:

1. **Relax `State management` (`CODING_STANDARDS.md:102`)**:
   - _Current_: "Mutation state uses React 19 action hooks. Manage loading and optimistic states with `useTransition`, `useActionState`, and `useOptimistic`."
   - _Proposed_: "Use `@tanstack/react-form` for multi-field, dynamic-array, and schema-validated forms, subscribing to state slices with `<form.Subscribe>` or `useSelector`. Keep `useTransition`, `useActionState`, and `useOptimistic` for 1-to-2 field forms, single-button action triggers, and optimistic list mutations. Never use `react-hook-form` v7 APIs (`watch()`, `formState`, `<Controller>`) under `reactCompiler: true`."
2. **Clarify client/server schema sharing in `Internal mutations run in Server Actions` (`CODING_STANDARDS.md:46-47`)**:
   - _Current_: Emphasizes `.inputSchema(async () => ...)` on the server and `useTransition` / `useAction` / `useStateAction` on the client.
   - _Proposed_: Explicitly permit passing `build<Name>Schema(tSlice, tCommon)` (with `useTranslations`) directly into `@tanstack/react-form` validators on the client via Standard Schema v1, running `schema.safeParse(value)` once in `onSubmit` when transforms/defaults apply, calling the `next-safe-action` action, and mapping `SafeActionResult.validationErrors.fieldErrors` back to field errors via a shared helper in `src/lib/safe-action-client.ts`.
3. **Add `<Activity>` form-reset rule under `cacheComponents: true` (`CODING_STANDARDS.md:100-102`)**:
   - _Proposed_: "Because Next.js 16 `cacheComponents: true` preserves hidden routes in `<Activity>`, explicitly call `form.reset()` before `router.push()` on successful create submissions, clear transient success banners on route exit via `useLayoutEffect` cleanup, and key edit forms by record ID (`key={entity.id}`)."

---

## Recommendation and migration plan

**Adopt `@tanstack/react-form` (`1.33.6`) with `next-safe-action@8.7.4` JSON actions, and leave `react-hook-form` and `conform` out of the dependency graph.**

### Concrete architecture for MeracikWeb

1. **Keep simple flows native**: Leave `LoginForm`, `RegisterAccountView`, `OnboardingStepOne`, `CustomDomainTab`, `DeleteProductsDialog`, `DeleteCategoryDialog`, `BulkActionsBar`, and `UpdateStockDialog` on minimal local state / `useTransition` / `Better Auth` client calls unless they grow dynamic arrays or multi-field cross-validation.
2. **Add a tiny shared form-hook setup in `src/components/shared/form.tsx` (or `src/hooks/use-app-form.ts`)**:
   - Use `createFormHookContexts()` and `createFormHook()` from `@tanstack/react-form` to bind MeracikWeb's existing `@/components/ui/field` (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`) and `@/components/ui/input` once, keeping `src/components/ui/` free of feature or form-library coupling (`CODING_STANDARDS.md:25`).
   - Add `toFormServerErrors(result)` in `src/lib/safe-action-client.ts` (converting `variants.0.options.1.label` to `variants[0].options[1].label`) so `onSubmit` passes `result.validationErrors.fieldErrors` cleanly into `formApi.setErrorMap({ onServer: { form, fields } })`.
3. **Migration sequence (lowest risk first)**:
   - **Step 1**: Migrate `CategoryFormDialog` (253 lines, 2 fields) to validate the `useAppForm` + Base UI `Dialog` + `next-safe-action` + `buildCreateCategorySchema` / `buildUpdateCategorySchema` pattern.
   - **Step 2**: Migrate `GeneralSettingsTab` and `OperatingHoursTab` (591 lines combined) to delete duplicate phone regex checks and manual row-state patching.
   - **Step 3**: Migrate `ProductForm` + `VariantsBuilder` (2,232 lines combined), replacing `FormBaselineSnapshot`, `buildFieldErrorMap`, `validate*Fields`, and `VariantsBuilder`'s `rowKeys`/`priceDrafts` state with `<form.Field name="variants" mode="array">` and nested `options` arrays, fixing the client-side nested variant error bug in the process.
   - **Step 4**: Migrate `OnboardingWizard` + `OnboardingStepTwo` (1,397 lines combined), keeping Step 1's lookup separate and driving Step 2 via one `useAppForm` instance seeded by `applyResolvedProfile` via `form.reset(nextValues)`.

---

## Primary sources

- **React & React Compiler**:
  - React Compiler incompatible library lint rule: https://react.dev/reference/eslint-plugin-react-hooks/lints/incompatible-library
  - React Compiler `'use no memo'` directive: https://react.dev/reference/react-compiler/directives/use-no-memo
  - React 19 `useActionState`: https://react.dev/reference/react/useActionState
  - React Compiler `DefaultModuleTypeProvider.ts` (`useForm().watch` bailout): https://raw.githubusercontent.com/facebook/react/main/compiler/packages/babel-plugin-react-compiler/src/HIR/DefaultModuleTypeProvider.ts
- **Next.js 16 local documentation (`next@16.4.5`)**:
  - `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/reactCompiler.md`
  - `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md`
  - `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`
  - `node_modules/next/dist/docs/01-app/02-guides/server-actions.md`
  - `node_modules/next/dist/docs/01-app/02-guides/forms.md`
- **TanStack Form (`@tanstack/react-form@1.33.6`, `@tanstack/react-form-nextjs@1.33.6`)**:
  - npm metadata: https://registry.npmjs.org/@tanstack/react-form/latest and https://registry.npmjs.org/@tanstack/react-form-nextjs/latest
  - Docs (Basic Concepts, Validation, Arrays, Submission Handling, SSR / Next.js): https://tanstack.com/form/latest/docs/framework/react/guides/basic-concepts, https://tanstack.com/form/latest/docs/framework/react/guides/validation, https://tanstack.com/form/latest/docs/framework/react/guides/arrays, https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling, https://tanstack.com/form/latest/docs/framework/react/guides/ssr, https://tanstack.com/form/latest/docs/framework/react/examples/next-server-actions
  - Source and changelog: https://raw.githubusercontent.com/TanStack/form/main/packages/react-form/CHANGELOG.md, https://raw.githubusercontent.com/TanStack/form/main/packages/react-form/src/useField.tsx, https://raw.githubusercontent.com/TanStack/form/main/packages/form-core/src/FieldApi.ts, https://raw.githubusercontent.com/TanStack/form/main/packages/form-core/src/standardSchemaValidator.ts, https://raw.githubusercontent.com/TanStack/form/main/packages/react-form-nextjs/src/createServerValidate.ts
  - Array and React Compiler issues: https://github.com/TanStack/form/issues/2131, https://github.com/TanStack/form/issues/2234, https://github.com/TanStack/form/issues/2238
- **React Hook Form (`react-hook-form@7.92.0`, `@hookform/resolvers@7.0.10`)**:
  - npm metadata: https://registry.npmjs.org/react-hook-form/latest and https://registry.npmjs.org/@hookform/resolvers/latest
  - Changelog and Zod v4 resolver source: https://raw.githubusercontent.com/react-hook-form/react-hook-form/master/CHANGELOG.md, https://raw.githubusercontent.com/react-hook-form/resolvers/master/zod/src/zod.ts
  - React Compiler issues and v8 PR: https://github.com/react-hook-form/react-hook-form/issues/11910, https://github.com/react-hook-form/react-hook-form/issues/12298, https://github.com/react-hook-form/react-hook-form/pull/12333
  - Resolvers Zod v4 PR and issue: https://github.com/react-hook-form/resolvers/pull/777, https://github.com/react-hook-form/resolvers/issues/813
- **Conform (`@conform-to/react@1.21.3`, `@conform-to/zod@1.21.3`)**:
  - npm metadata: https://registry.npmjs.org/@conform-to/react/latest and https://registry.npmjs.org/@conform-to/zod/latest
  - Docs: https://conform.guide/api/zod/parseWithZod, https://conform.guide/complex-structures, https://conform.guide/intent-button, https://conform.guide/integration/nextjs, https://conform.guide/integration/ui-libraries, https://conform.guide/api/react/useInputControl, https://conform.guide/api/react/future/useForm
  - Source and Base UI / React Compiler issues: https://raw.githubusercontent.com/edmundhung/conform/main/packages/conform-zod/v4/index.ts, https://raw.githubusercontent.com/edmundhung/conform/main/examples/shadcn-base-ui/src/forms.tsx, https://github.com/edmundhung/conform/issues/1125, https://github.com/edmundhung/conform/discussions/1344
- **Base UI (`@base-ui/react@1.9.0`), Zod (`zod@4.6.7`), `next-safe-action` (`8.7.4`), and MeracikWeb repository**:
  - Base UI Form docs: https://base-ui.com/react/components/form.md
  - Installed packages: `node_modules/zod/package.json`, `node_modules/zod/v4/core/errors.d.ts`, `node_modules/next-safe-action/dist/hooks-BQqmYumn.mjs`, `node_modules/next-safe-action/dist/hooks.d.mts`, `node_modules/next-safe-action/dist/index.d.mts`, `node_modules/@ashtrath/oxc-config/dist/lint/index.mjs`
  - Repo files: `package.json`, `next.config.ts`, `CODING_STANDARDS.md`, `oxlint.config.ts`, `src/lib/safe-action.ts`, `src/lib/safe-action-client.ts`, `src/lib/i18n/messages.ts`, `src/components/ui/field.tsx`, `src/components/ui/input.tsx`, `src/features/catalog/actions.ts`, `src/features/catalog/schemas.ts`, `src/features/catalog/products/product-form.tsx`, `src/features/catalog/products/variants-builder.tsx`, `src/features/catalog/products/media-gallery-field.tsx`, `src/features/catalog/products/update-stock-dialog.tsx`, `src/features/catalog/categories/category-form-dialog.tsx`, `src/features/auth/actions.ts`, `src/features/auth/schemas.ts`, `src/features/auth/components/onboarding-wizard.tsx`, `src/features/auth/components/onboarding-step-one.tsx`, `src/features/auth/components/onboarding-step-two.tsx`, `src/features/auth/components/register-form.tsx`, `src/features/auth/components/login-form.tsx`, `src/features/dashboard/actions.ts`, `src/features/dashboard/schemas.ts`, `src/features/dashboard/components/settings/general-settings-tab.tsx`, `src/features/dashboard/components/settings/operating-hours-tab.tsx`, `src/features/dashboard/components/settings/custom-domain-tab.tsx`
