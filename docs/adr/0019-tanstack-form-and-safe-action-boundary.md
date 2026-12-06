# 0019. TanStack Form with shadcn Field primitives and next-safe-action JSON actions

> Status: Accepted (Track 4 form architecture; updates `CODING_STANDARDS.md`)

MeracikWeb standardizes dashboard, catalog, and auth submission forms on `@tanstack/react-form` (`useForm` directly with `shadcn` `Field` primitives and JSX child functions) calling existing `next-safe-action` JSON `.action()` endpoints and reusing localized Zod v4 schema factories via Standard Schema v1.

## Context

MeracikWeb runs Next.js `16.4.5` with `reactCompiler: true` and `cacheComponents: true` (`next.config.ts:15-17`), React `19.3.0`, `zod@4.6.7`, `next-safe-action@8.7.4`, and `@base-ui/react@1.9.0`. Current Track 4 form code uses manual per-field `useState` hooks, hand-rolled error clearing, and duplicated client validation helpers across `src/features/catalog/products/product-form.tsx` (1,765 lines), `src/features/catalog/products/variants-builder.tsx` (467 lines), and `src/features/auth/components/` (`onboarding-wizard.tsx`, `onboarding-step-two.tsx`, `onboarding-step-one.tsx`, `register-form.tsx`, `login-form.tsx`), producing five issues:

1. **Dropped nested variant error paths.** `buildFieldErrorMap` (`product-form.tsx:272`) collapses nested array issues such as `variants.0.options.1.label` onto the top-level `'variants'` key.
2. **Sibling draft wipe on variant/option removal.** `VariantsBuilder` keys `priceDrafts` by array index (`${variantIndex}:${optionIndex}` at `variants-builder.tsx:54,152`), forcing `handleRemoveVariant` (`line 78`) and `handleDeleteOption` (`line 116`) to call `setPriceDrafts({})` and clear unsaved edits across every sibling row.
3. **Rule ambiguity and duplicated validation.** `CODING_STANDARDS.md:102` points to React 19 action hooks without prescribing a form library, leaving each feature to reimplement dirty checks, field focus management, and phone/slug regex checks.
4. **Missing i18n and schema alignment in `login-form.tsx`.** `src/app/(auth)/layout.tsx:31-38` already passes `auth.login` and `common.validation`, and `src/lib/i18n/messages/{en,id}/auth.json` defines `auth.login.*` keys, yet `login-form.tsx` hardcodes mixed English and Indonesian strings.
5. **Hidden `<Activity>` state retention.** Under `cacheComponents: true`, Next.js 16 preserves up to three visited routes inside `<Activity mode="hidden">`, leaving submitted create drafts and transient success banners mounted across navigations unless explicitly reset.

## Decision

1. **Standardize dashboard, catalog, and auth submission forms on `@tanstack/react-form` (`1.33.6`) with `shadcn` `Field` primitives.**
   Use `useForm` directly paired with `@/components/ui/field` (`FieldGroup`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldSet`, `FieldLegend`), matching `shadcn`'s documented TanStack Form integration without introducing a `createFormHook` wrapper in `src/components/shared/`. Pass JSX child functions (`<form.Field name="...">{(field) => ...}</form.Field>`) instead of `children` props to comply with `oxlint` `react/no-children-prop`. Subscribe to form state via `<form.Subscribe>` or `useSelector`, and reserve `useTransition` and `useOptimistic` for non-form action buttons and optimistic list updates. Keep public `Storefront` search (`HeaderNavSearchTrigger`) and visitor checkout islands (`StorefrontIntent.Sheet`) exempt (`ADR-0001`). Split large forms such as `ProductForm` via a feature-local `useProductForm` hook (`export type ProductFormApi = ReturnType<typeof useProductForm>`) passed into sub-cards.
2. **Reuse `build<Name>Schema(tSlice, tCommon)` over `next-safe-action` JSON `.action()` endpoints.**
   Pass localized Zod v4 schema factories directly to `@tanstack/react-form` `validators` via Standard Schema v1 (`~standard`), call `schema.safeParse(value)` once inside `onSubmit` when `.transform()` or `.default()` outputs are required, invoke existing `next-safe-action` `.action()` endpoints, and map `SafeActionResult.validationErrors.fieldErrors` back via a dot-to-bracket path helper (`variants.0.options.1.label` to `variants[0].options[1].label`) in `src/lib/safe-action-client.ts` into `formApi.setErrorMap({ onServer: { fields } })`. Add localized client schemas in `src/features/auth/schemas.ts` (`buildLoginSchema`, `buildPasswordResetSchema`, `buildRegisterSchema`, `buildMapsLookupSchema`) and wire `LoginForm` onto existing `auth.login.*` keys.
3. **Fix dynamic array stability and `handleRemoveVariant`.**
   Use `mode="array"` for `variants` and nested `options` with stable client row keys (stripped before submission). Isolate transient raw `priceModifier` typing drafts (such as `'-'`) inside keyed `<VariantOptionRow>` components cleared on blur, deleting `priceDrafts` and parallel `rowKeys` state. Gate array item errors on `field.state.meta.errors` from `onBlur` or `onSubmit` rather than `isTouched` alone to avoid premature flashes on shifted siblings (`TanStack/form#2131`).
4. **Enforce `<Activity>` reset hygiene under `cacheComponents: true`.**
   Call `form.reset()` before `router.push()` on successful create submissions, clear transient success alerts on hide or unmount via `useLayoutEffect` cleanup, and key edit forms by record ID (`key={entity.id}`).
5. **Track 4 migration scope and `CODING_STANDARDS.md` updates.**
   Track 4 migrates `ProductForm` + `VariantsBuilder`, `OnboardingWizard` + `OnboardingStepTwo` (wiring `BusinessTypeCombobox` via controlled props without modifying its Track 5A internals), `OnboardingStepOne`, `RegisterAccountView`, and `LoginForm`. Update `CODING_STANDARDS.md:46-47, 102` to mandate `@tanstack/react-form` uniformly across all dashboard, catalog, and auth submission forms (with non-Track-4 forms `CategoryFormDialog`, `UpdateStockDialog`, `GeneralSettingsTab`, and `OperatingHoursTab` aligned as follow-up work).

## Considered options

- **`react-hook-form` (`7.92.0`) + `@hookform/resolvers` (`7.0.10`)**: Rejected because React Compiler's `DefaultModuleTypeProvider.ts` marks `useForm().watch` incompatible with memoization, v7 fails across `watch()`, `formState`, `reset()`, and `<Controller>` (`react-hook-form#11910`, `#12298`), and v8 (`#12333`) remains beta while still triggering compiler bailouts on `watch()`.
- **`@conform-to/react` + `@conform-to/zod` (`1.21.3`)**: Rejected because Conform requires `FormData` + `parseWithZod` auto-coercion (clashing with `null` vs `undefined` patch semantics in `src/features/catalog/schemas.ts` and bypassing `next-safe-action` JSON middleware), while `@conform-to/react/future` `useControl` hits `react-hooks/refs` lint errors (`conform#1125`) and dialog blur races (`conform#1344`).
- **React 19 native `useActionState` / manual `useState`**: Rejected because it leaves per-field state, dirty tracking, and nested field arrays hand-rolled across every complex form.
- **`@tanstack/react-form-nextjs` (`createServerValidate`) and `createFormHook` in `src/components/shared/form.tsx`**: Rejected because `@tanstack/react-form-nextjs` requires `FormData` instead of `next-safe-action` JSON payloads, and `shadcn` documents plain `useForm` + `@/components/ui/field` without a custom form-context wrapper.

## Consequences

- Adds `@tanstack/react-form` (`1.33.6`) to `package.json` and `optimizeDeps.include` in `vitest.config.ts:43-45` (`docs/TESTING_STANDARDS.md:82`).
- Deletes manual dirty-snapshot checks, duplicate client field validators, parallel `rowKeys` tracking, and `priceDrafts` index resets in `ProductForm`, `VariantsBuilder`, and `OnboardingWizard`.
- Leaves four non-Track-4 dashboard/catalog forms (`CategoryFormDialog`, `UpdateStockDialog`, `GeneralSettingsTab`, `OperatingHoursTab`) as tracked follow-up alignment under the updated `CODING_STANDARDS.md:102`.
