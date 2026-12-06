# Drizzle ORM v1 (`1.0.0-rc.5`) PostgreSQL `jsonb` `$type<T>()` typing with Zod v4 (`4.6.7`)

## Executive summary

MeracikWeb uses `drizzle-orm@^1.0.0-rc.5`, `drizzle-kit@^1.0.0-rc.5`, and `zod@^4.6.7` (`package.json:46,62,74`). Primary-source inspection of `node_modules/drizzle-orm`, `node_modules/drizzle-kit`, official Drizzle ORM and Zod v4 documentation, and all 8 `jsonb` columns in `src/db/schema/` yields four concrete findings:

1. **`jsonb('col').$type<z.infer<typeof schema>>()` is a zero-runtime, zero-migration-drift type marker.** In `node_modules/drizzle-orm/pg-core/columns/common.js:43-45`, `PgColumnBuilder.prototype.$type()` returns `this` unchanged. In `node_modules/drizzle-kit/api-postgres.mjs:78136-78156`, DDL extraction reads only `column.notNull`, `column.default`, and `getSQLType()`, ignoring `$type<T>()` completely. Verified with `generateDrizzleJson` and `generateMigration` from `drizzle-kit/api-postgres`: changing `$type<A>()` to `$type<B>()` emits `[]` diff statements.
2. **Migration drift comes from `.default(...)` values, never from `$type<T>()`.** In `drizzle-kit@1.0.0-rc.5`, literal object or array defaults compare structurally via `parse$2` and Node `deepStrictEqual` (`api-postgres.mjs:80182-80191`), so property key order does not drift. Drift or broken SQL occurs when `.default(...)` receives non-deterministic `schema.parse(...)` values, top-level `Symbol` or `undefined` values (which serialize to invalid SQL `DEFAULT 'undefined'`), or non-JSON SQL expressions like `jsonb_build_object(...)`.
3. **Schema-First in neutral leaf modules (`src/lib/schemas/`) beats `drizzle-orm/zod` for MeracikWeb.** Drizzle v1's built-in `drizzle-orm/zod` replaces `drizzle-zod` and supports Zod v4 directly (`node_modules/drizzle-orm/zod/schema.js:9`), but maps every `jsonb` column to generic `jsonSchema` (`z.record(z.string(), z.any())`) while ignoring `.$type<T>()` (`node_modules/drizzle-orm/zod/column.js:13-17,217`). It also retains open TypeScript issues on `.omit()` and `.pick()` (`drizzle-orm#5539`), skips literal `.default(...)` propagation (`drizzle-orm#5384`), and leaks `drizzle-orm/pg-core` into client forms banned by `oxlint.config.ts:235,264`.
4. **Neutral leaf schema modules eliminate 317+ lines of duplicated and divergent contracts across 8 `jsonb` columns.** Today, `DailySchedule` and `OperatingHours` have 4 incompatible definitions, `StorefrontBlock` and `HeroBlockContent` drift between `src/db/schema/storefront.ts`, `src/features/storefront/types.ts`, and `src/features/storefront/engine/schema.ts`, and `src/features/generator/schema.ts:197,202,205` uses `z.custom<T>()` with no predicate, skipping runtime validation. Placing pure Zod v4 domain schemas in `src/lib/schemas/` lets both `src/db/schema/*` (loaded via `jiti` in `drizzle-kit` without `server-only`) and `'use client'` features consume one source of truth without cycles or client bundle leaks.

---

## Primary-source comparison matrix

| Approach                                                                              | `jsonb` runtime validation                                               | Client bundle & `oxlint` boundary safety                                                            | `drizzle-kit` `jiti` + `server-only` safety                                                                           | Migration drift risk                                                | Known limitations                                                                                                                               |
| :------------------------------------------------------------------------------------ | :----------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Current: manual interfaces in `src/db/schema/*.ts`** (`CODING_STANDARDS.md:116`)    | None at schema level; feature Zod schemas drift                          | High friction; forces `type` re-exports and duplicate Zod schemas in features                       | Safe (`import type` only, no runtime feature imports)                                                                 | Zero from types; drift risk only in `.default()`                    | 4-way drift on `OperatingHours`, 3-way drift on `StorefrontBlock`, unvalidated `z.custom<T>()` in generator                                     |
| **Drizzle-First: `drizzle-orm/zod` (`createSelectSchema` / `createInsertSchema`)**    | Generic `jsonSchema` (`z.record(z.string(), z.any())`) unless overridden | Fails for client forms; `src/features/*/index.ts` cannot import `src/db` (`oxlint.config.ts:235`)   | Safe on server only                                                                                                   | Zero                                                                | Ignores `$type<T>()`, `.omit()` / `.pick()` TS error (`#5539`), no `.default()` propagation (`#5384`), incompatible with `build<Name>Schema(t)` |
| **Schema-First via `src/features/*/schemas.ts` + `import type` in `src/db/schema/*`** | Single Zod v4 schema                                                     | Safe for features, but `features/*/schemas.ts` already imports `src/db/schema/*` (type-level cycle) | Fragile; any future runtime import from `src/features/*` hits `server-only` (`node_modules/server-only/index.js:1-4`) | Zero                                                                | Cannot share runtime `as const` enum tuples or deterministic defaults upward without risking `schema -> feature -> db` cycles                   |
| **Recommended: Schema-First in neutral leaf modules (`src/lib/schemas/*.ts`)**        | Single Zod v4 schema + optional `tCommon` localized builder              | Clean; `src/lib/*` has zero `drizzle-orm`, zero `server-only`, zero `next/*`                        | Clean; `drizzle-kit` resolves `@/*` via `getAliasesForTsconfig` (`api-postgres.mjs:77654`)                            | Zero when `$type<z.infer<typeof S>>()` and static defaults are used | Requires updating `CODING_STANDARDS.md:116` and migrating 4 schema files + feature imports                                                      |

---

## 1. How `jsonb().$type<T>()` works in Drizzle ORM `1.0.0-rc.5`

### 1.1 Type-level propagation and runtime erasure

In `node_modules/drizzle-orm/pg-core/columns/jsonb.d.ts:5-18`, `jsonb(name)` returns a `PgJsonbBuilder` extending `PgColumnBuilder` with base config:

```ts
PgColumnBuilder<{
  dataType: 'object json'
  data: unknown
  driverParam: unknown
}>
```

Calling `.$type<TType>()` on any `PgColumnBuilder` returns `Set$Type<this, TType>` (`node_modules/drizzle-orm/pg-core/columns/common.d.ts:84-88,164`):

```ts
type Set$Type<T, TType> = T & {
  readonly _: {
    $type: TType
  }
}
```

When `pgTable()` builds columns via `PgBuildColumns` and `ResolvePgColumnConfig`, `GetBaseData<T>` (`common.d.ts:108-114`) resolves the column's TypeScript `data` type by checking `$type` before falling back to `data`:

```ts
type GetBaseData<T> = T extends { $type: infer U } ? U : T extends { data: infer D } ? D : unknown
```

This `data` type flows directly into `typeof table.$inferSelect`, `typeof table.$inferInsert`, and the parameter signature of `.default(value: ResolveData<this['_']> | SQL)` and `.$defaultFn(fn: () => ResolveData<this['_']> | SQL)` (`common.d.ts:178-190`).

At runtime, `PgColumnBuilder.prototype.$type()` in `node_modules/drizzle-orm/pg-core/columns/common.js:43-45` performs zero work:

```js
$type() {
  return this;
}
```

Official PostgreSQL column documentation ([PostgreSQL column types, `orm.drizzle.team`](https://orm.drizzle.team/docs/column-types/pg)) states the same contract: `.$type<..>()` provides compile-time protection for default values, insert models, and select models, and does not check runtime values.

### 1.2 `z.infer<typeof S>` vs `z.input<typeof S>` and `.default()` interaction

In Zod v4 (`4.6.7`), `z.infer<T>` is equivalent to `z.output<T>` ([Zod Basic usage, `zod.dev/basics`](https://zod.dev/basics)). When a Zod schema has no `.default()` or `.transform()`, `z.input<typeof S>` and `z.infer<typeof S>` are identical. When a schema uses `.default(...)` or `.transform(...)` on object fields:

- **Use `z.infer<typeof Schema>` (= `z.output<typeof Schema>`) for `jsonb(...).$type<...>()`** so database select and insert types match the canonical normalized JSON shape persisted in PostgreSQL.
- **Keep `.default({})` or `.default([])` aligned with `z.infer<typeof Schema>`.** As documented in [PostgreSQL column types](https://orm.drizzle.team/docs/column-types/pg), `jsonb().$type<string[]>().default({})` fails TypeScript compilation because `{}` is not assignable to `string[]`. Similarly, if `Schema` has required keys that have Zod `.default(...)` values, `{}` is not assignable to `z.infer<typeof Schema>`, so `.default(Schema.parse({}))` is required if a DB-level default is desired, or `.notNull()` with explicit application writes should be used.

---

## 2. Migration and push serialization in `drizzle-kit` `1.0.0-rc.5`

### 2.1 How `drizzle-kit` extracts `jsonb` columns and defaults

Inspection of `node_modules/drizzle-kit/api-postgres.mjs` shows how `fromDrizzleSchema` (`78027-78157`) builds DDL snapshots from TypeScript schemas:

1. **Column metadata (`78136-78156`)**: `unwrapColumn(column)` calls `column.getSQLType()`, returning `'jsonb'` (`node_modules/drizzle-orm/pg-core/columns/jsonb.js:21-23`). The snapshot entry stores `type: "jsonb"`, `notNull`, and `default`. TypeScript `$type<T>()` metadata does not exist at runtime and never enters `snapshot.json`.
2. **Literal object/array defaults (`78005-78022`, `14851-14860`)**: When `column.default` is not `undefined` and not a `SQL` object, `defaultFromColumn` dispatches to `Jsonb.defaultFromDrizzle(value)`:

```js
defaultFromDrizzle: value => {
  return `'${stringify(value, (_, value) => {
    if (typeof value !== 'string') return value
    return value.replaceAll("'", "''")
  })}'`
}
```

Here `stringify` (`14352-14411`) serializes objects in `Object.keys(value)` order without indentation (`'{}'`, `'[]'`, `'{"a":1,"b":"x"}'`), and `createTableConvertor` / `addColumnConvertor` emit `DEFAULT ${defaultToSQL(column)}` (`79416,79466`). MeracikWeb's existing initial migration confirms this exact output in `migrations/20261202012737_lumpy_bulldozer/migration.sql:52,126,133,151,154` and `snapshot.json:1698,2634,2673` (`'{}'` and `'[]'`).

3. **Why key order and whitespace do not drift in `1.0.0-rc.5`**: During diffing for both `generate` and `push`, `api-postgres.mjs:80182-80191` checks JSON and JSONB defaults structurally:

```js
if (
  it.default &&
  ((it.$left.type === 'json' && it.$right.type === 'json') ||
    (it.$left.type === 'jsonb' && it.$right.type === 'jsonb'))
) {
  if (it.default.from !== null && it.default.to !== null) {
    const parsedLeft = parse$2(trimChar(it.default.from, "'"))
    const parsedRight = parse$2(trimChar(it.default.to, "'"))
    try {
      deepStrictEqual(parsedLeft, parsedRight)
      delete it.default
    } catch {}
  }
}
```

For `drizzle-kit push`, `defaultForColumn` (`16125-16133`) runs `trimDefaultValueSuffix(def)` (`16120-16124`, stripping `::jsonb`) and `Jsonb.defaultFromIntrospect` (`14866`, normalizing `": "` to `":"`), fixing the pre-v1 bug [#4529](https://github.com/drizzle-team/drizzle-orm/issues/4529) documented in the [v1.0.0-beta.2 release notes](https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1beta2). Empirical verification via `generateDrizzleJson` + `generateMigration` confirmed that changing `.default({ a: 1, b: 'x' })` to `.default({ b: 'x', a: 1 })` or changing `sql\`'{"a": 1, "b": "x"}'::jsonb\``to`{ a: 1, b: 'x' }`produces`[]` migration statements.

### 2.2 Concrete `.default(...)` edge cases that still break or drift

Verified empirically against `drizzle-kit@1.0.0-rc.5` (`generateDrizzleJson` / `generateMigration`):

| Edge case                                                                            | Snapshot `default` serialized      | Result in `drizzle-kit generate` / `push`                         | Root cause                                                                                   |
| :----------------------------------------------------------------------------------- | :--------------------------------- | :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| Changing `$type<A>()` to `$type<B>()`                                                | Unchanged (`null` or `'{}'`)       | No diff (`[]`)                                                    | `$type` is erased at compile time (`common.js:43-45`)                                        |
| Reordering keys in `.default({ a: 1, b: 'x' })`                                      | `'{"b":"x","a":1}'`                | No diff (`[]`)                                                    | Structural `deepStrictEqual(parse$2(...))` (`api-postgres.mjs:80187`)                        |
| `sql\`'{"a": 1}'::jsonb\``vs`{ a: 1 }`                                               | `'{"a": 1}'` vs `'{"a":1}'`        | No diff (`[]`)                                                    | `trimDefaultValueSuffix` strips `::jsonb` + `deepStrictEqual` (`16122,80187`)                |
| Non-deterministic `.default(schema.parse({}))` (e.g. `Date.now()` or `randomUUID()`) | `'{"ts":1000}'` vs `'{"ts":2000}'` | **Constant migration drift** (`ALTER TABLE ... SET DEFAULT ...`)  | `schema.parse({})` executes at module load during every CLI invocation                       |
| Top-level `Symbol('sym')` passed to `.default(...)`                                  | `"'undefined'"`                    | **Broken PostgreSQL DDL** (`invalid input syntax for type json`)  | `stringify(Symbol(...))` returns JS `undefined`, interpolated into `'${...}'` (`14855`)      |
| `Symbol` key or `undefined` property inside object default                           | Omitted (`'{"a":1}'`)              | Silent key drop; can mismatch Zod schema if key was required      | `stringify` iterates `Object.keys(value)` and skips `typeof === 'undefined'` (`14381-14383`) |
| SQL function expression `sql\`jsonb_build_object('a', 1)\`` vs literal               | `"jsonb_build_object('a', 1)"`     | **Drift if compared to literal JSON**                             | `parse$2` throws and falls back to string inequality (`80189`)                               |
| `.$defaultFn(() => schema.parse({}))`                                                | `null` (no SQL `DEFAULT`)          | Ignored by `drizzle-kit`; runs only inside `drizzle-orm` `insert` | Documented in `common.d.ts:183` and `api-postgres.mjs:78138`                                 |

**Guideline for MeracikWeb:** Keep PostgreSQL `DEFAULT` values on `jsonb` columns strictly static literals (`{}` or `[]`) or deterministic constant values, and run Zod schema `.parse(...)` at application boundaries (`next-safe-action`, API route handlers, form submission, or `drizzle-orm` `.$defaultFn()`), never inside `.default(...)` with dynamic functions.

---

## 3. Built-in `drizzle-orm/zod` vs Schema-First with Zod v4 (`4.6.7`)

### 3.1 How `drizzle-orm/zod` works in `1.0.0-rc.5`

In Drizzle ORM v1, the standalone `drizzle-zod` package is deprecated in favor of `drizzle-orm/zod` ([v1.0.0-beta.2 release notes](https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1beta2), [GitHub discussion #5371](https://github.com/drizzle-team/drizzle-orm/discussions/5371)). Inspection of `node_modules/drizzle-orm/` confirms:

- `node_modules/drizzle-orm/package.json:120` declares `"zod": "^3.25.0 || ^4.0.0"`.
- `node_modules/drizzle-orm/zod/schema.js:9` and `column.js:5` import `{ z } from "zod/v4"`. In `zod@4.6.7`, `'zod'` and `'zod/v4'` point to the identical module instance (`z === zV4` verified true in runtime check).
- `node_modules/drizzle-orm/zod/column.js:13-17,217` maps every `json` and `jsonb` column (`extractExtendedColumnType` returning `{ type: 'object', constraint: 'json' }`) to a generic `jsonSchema`:

```js
const literalSchema = z.union([z.string(), z.number(), z.boolean(), z.null()])
const jsonSchema = z.union([literalSchema, z.record(z.string(), z.any()), z.array(z.any())])
```

At runtime, `createSelectSchema(table)` has zero access to TypeScript `.$type<T>()` parameters. Running `createSelectSchema(testTable).safeParse({ theme: { layoutId: 123 } })` against a `jsonb('theme').$type<{ layoutId?: string }>()` column returned `success: true` because `jsonSchema` accepts `z.record(z.string(), z.any())`.

### 3.2 Why Schema-First outperforms `drizzle-orm/zod` for MeracikWeb

While `createSelectSchema(table, { theme: StorefrontThemeSchema })` supports direct Zod schema overrides ([Drizzle Zod docs](https://orm.drizzle.team/docs/zod)), adopting `drizzle-orm/zod` as the primary contract source introduces four blockers for MeracikWeb:

1. **No derivation benefit for `jsonb`:** You still must write the full Zod v4 schema for every `jsonb` column manually and pass it into the refinement map.
2. **Broken `.omit()` and `.pick()` TypeScript inference:** Open issue [drizzle-orm#5539](https://github.com/drizzle-team/drizzle-orm/issues/5539) documents `TS2322: Type 'true' is not assignable to type 'never'` when calling `.omit({ id: true })` or `.pick(...)` on `createInsertSchema()` results under Zod v4.
3. **No `.default(...)` propagation from columns:** Open issue [drizzle-orm#5384](https://github.com/drizzle-team/drizzle-orm/issues/5384) confirms that as of `1.0.0-rc.5`, `insertConditions` (`node_modules/drizzle-orm/zod/schema.js:43-47`) converts `column.hasDefault` only into `.optional()`, never attaching `.default(value)`.
4. **Incompatible with localized factories and client bundle boundaries:** MeracikWeb uses localized schema factories (`build<Name>Schema(t)` taking `LocaleTranslator<Namespace>`) across `next-safe-action` and `@tanstack/react-form` (`CODING_STANDARDS.md:47,54`). Passing a `pgTable` object into `createInsertSchema` inside client-shared form modules imports `drizzle-orm` and `src/db/schema/*` into browser code, violating `oxlint.config.ts:235,264` and `scripts/oxlint-plugin-boundaries.mjs:5,106-108`.

With **Schema-First**, pure Zod v4 schemas are authored once in neutral leaf modules and `z.infer<typeof Schema>` feeds `jsonb(...).$type<...>()` directly.

---

## 4. Circular imports, `drizzle-kit` module loading, `server-only`, and `oxlint` boundaries

### 4.1 Exact `drizzle-kit` CLI resolution mechanics

Reading `node_modules/drizzle-kit/api-postgres.mjs:77654-77686,77793-77820` (`cli.mjs:81384,81554`) reveals how `drizzle-kit` loads `./src/db/schema/index.ts` (`drizzle.config.ts:7`):

- On Node.js, `loadModule` detects `.ts` / `.mts` / `.cts` files and invokes `createJiti(baseDir, { interopDefault: true, alias: getAliasesForTsconfig(baseDir), requireCache: false }).import(absoluteModulePath)`.
- `getAliasesForTsconfig` parses `tsconfig.json` via `get-tsconfig` and converts trailing-`/*` `paths` entries (`"@/*": ["./src/*"]` at `tsconfig.json:10`) into `jiti` module aliases. Non-trailing wildcards are ignored (`api-postgres.mjs:77669-77673`).
- Both `drizzle-orm` and `drizzle-kit` transition to ESM-only in `1.0.0-rc.6` ([v1.0.0-rc.6 release notes](https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.6)). MeracikWeb already sets `"type": "module"` (`package.json:5`) and `"module": "Preserve"` (`tsconfig.json:5`).

### 4.2 Three failure modes when `src/db/schema/*` imports `src/features/*`

1. **`import 'server-only'` crashes CLI scripts immediately.** `node_modules/server-only/package.json:14-17` resolves `"default"` to `index.js` and `"react-server"` to `empty.js`. `node_modules/server-only/index.js:1-4` unconditionally executes `throw new Error("This module cannot be imported from a Client Component module...")`. Because `drizzle-kit` and Vitest `unit` (`vitest.config.ts:32-37`) run without `--conditions=react-server`, any transitive runtime import from `src/db/schema/*.ts` into a module containing `import 'server-only'` (such as `src/db/index.ts:8`, `@/lib/i18n/messages`, `@/lib/env`, or `@/features/*/server`) aborts `pnpm db:generate`, `pnpm db:migrate`, and `pnpm db:push`.
2. **Runtime and TypeScript cycles (`schema -> feature -> db -> relations -> schema`).** `src/features/*/index.ts` and feature modules routinely import tables, constants, or types from `@/db/schema/*` (for example, `src/features/catalog/schemas.ts:5` imports `PRODUCT_STATUSES` from `@/db/schema/catalog`, and `src/features/auth/schemas.ts:1` imports types from `@/db/schema/auth`). If `src/db/schema/*` performs a runtime import from `@/features/*`, evaluating `src/db/schema/index.ts` loops back through feature barrels into `src/db` before tables initialize.
3. **`oxlint` `boundaries/dependencies` blocks client barrels from importing `src/db/**`.** In `oxlint.config.ts:604-636` and `232-274`, `src/db` has element type `'db'`, and client barrels (`src/features/*/index.ts`) are disallowed from any `value` or `typeof` dependency on `element: { type: 'db' }` or external `drizzle-orm` (`scripts/oxlint-plugin-boundaries.mjs:5,106-108`). Therefore, placing shared Zod schemas inside `src/db/schema/*.ts` blocks client components and feature barrels from importing those schemas at runtime and risks bundling `drizzle-orm/pg-core` into browser chunks.

### 4.3 Dependency DAG that satisfies `drizzle-kit`, Next.js, Vitest, and `oxlint`

The clean dependency direction places neutral Zod v4 schemas and enum `as const` arrays in leaf modules under `src/lib/schemas/` (element type `'lib'` in `oxlint.config.ts:615`, zero `drizzle-orm`, zero `server-only`, zero `next/*`, zero `@/lib/i18n/messages`):

```text
  src/lib/schemas/<domain>.ts   (pure Zod v4 + z.infer types + const enum arrays)
         ▲              ▲
         │              │
  src/db/schema/*.ts    src/features/<slice>/{schemas,types,actions,components}.ts
  (uses z.infer in      (imports schemas for validation, forms, actions,
   .$type<T>() and       and wraps with optional tCommon localized messages)
   const enum arrays)
```

Notice how `src/lib/config/locales` (`src/lib/i18n/locales.ts`) and `src/lib/config/operating-hours.ts` already follow a partial version of this pattern (`src/db/schema/auth.ts:2` imports `AppLocale` from `@/lib/i18n/locales`). Extending this to `src/lib/schemas/` keeps `src/db/schema/` free of `features/*` runtime imports and keeps `src/features/*` free of `src/db` imports in client modules.

---

## 5. MeracikWeb codebase audit and `CODING_STANDARDS.md` evaluation

### 5.1 Complete audit of all 8 `jsonb` columns and duplicate contracts

| Table & Column (`src/db/schema/`)                       | Current `$type<T>()` & Default                                                                                     | Duplicate / Divergent Definitions Found                                                                                                                                                                                    | Concrete Drift or Bug Verified                                                                                                                                                                                                                                                                                                            |
| :------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `analytics_events.acquisition` (`analytics.ts:45`)      | `Acquisition \| null` (manual interface `analytics.ts:8-13`)                                                       | `parseAcquisition` (`src/features/analytics/acquisition.ts:7-58`), re-exported in `src/features/analytics/types.ts:1,5`                                                                                                    | No Zod schema exists for `acquisition` rows; `acquisition.ts:39-57` builds an unvalidated object                                                                                                                                                                                                                                          |
| `analytics_events.event_data` (`analytics.ts:48`)       | `AnalyticsEventData \| null` (4 manual types `analytics.ts:15-36`)                                                 | `productClickMetadataSchema`, `cartAddMetadataSchema`, `checkoutCompleteMetadataSchema` (`src/features/analytics/types.ts:20-56`), re-exported via `types.ts:1,5`                                                          | Duplicates 3 nested shapes and inline `fulfillmentMode` / `transactionIntent` literal arrays across `analytics.ts:27,30` and `types.ts:37,49-54`                                                                                                                                                                                          |
| `organization.google_place_types` (`auth.ts:110`)       | `GooglePlaceTypesPayload \| null` (manual interface `auth.ts:59-62`)                                               | `buildGooglePlaceTypesSchema` (`src/features/auth/schemas.ts:36-49`), `places-mapper.ts:93`                                                                                                                                | Duplicates `{ primaryType?: string; types: string[] }`; generator `places-mapper.ts` builds it without Zod validation                                                                                                                                                                                                                     |
| `organization.operating_hours` (`auth.ts:113`)          | `OperatingHours` (default `'{}'`, manual `DailySchedule` + `OperatingHours` at `auth.ts:34-57`)                    | 3 separate Zod schemas: `auth/schemas.ts:51-95`, `dashboard/schemas.ts:27-72`, `storefront/engine/schema.ts:90-101,229-242`; plus `generator/schema.ts:202` (`z.custom<OperatingHours>()`)                                 | **4-way drift:** `auth/schemas.ts` has `monday..sunday` and `closed`/`isOpen`; `dashboard/schemas.ts` requires `day` and drops `monday..sunday` + `isOpen`; `storefront/engine/schema.ts` uses `isClosed` instead of `closed` and enum `day`; `generator/schema.ts:202` performs **zero** runtime checks (`z.custom()` without predicate) |
| `products.image_gallery` (`catalog.ts:58`)              | `string[]` (default `'[]'`, nullable column)                                                                       | `catalog/schemas.ts:176-179`; `CatalogProduct` in `catalog/types.ts:80-82` uses `Omit<Product, 'imageGallery' \| ...>` to strip `null`                                                                                     | Column omits `.notNull()` despite `.default([])`, forcing manual `Omit<Product, ...>` override in `src/features/catalog/types.ts:80-83`                                                                                                                                                                                                   |
| `products.specifications` (`catalog.ts:65`)             | `SpecificationItem[]` (default `'[]'`, nullable column, manual interface `catalog.ts:20-23`)                       | `buildSpecificationItemSchema` (`catalog/schemas.ts:128-133`), `SpecificationItemInput` (`catalog/schemas.ts:377`), `SpecificationInput` (`catalog/types.ts:53`), `generatedProductSchema` (`generator/schema.ts:177-185`) | 3 copies of `{ label, value }` and 2 duplicate exported TS type aliases (`SpecificationItem`, `SpecificationInput`, `SpecificationItemInput`), plus `Omit<Product, ...>` null workaround                                                                                                                                                  |
| `storefront_configs.theme` (`storefront.ts:173`)        | `StorefrontTheme` (`notNull`, default `'{}'`, manual interface `storefront.ts:88-106`)                             | `buildStorefrontThemeSchema` / `StorefrontThemeSchema` (`storefront/engine/schema.ts:414-443,458`)                                                                                                                         | `StorefrontTheme` types `colorPalette` with optional `{ accent, background, foreground, primary, secondary }`, while `buildStorefrontThemeSchema` uses `z.record(z.string(), z.unknown())`, losing those field checks                                                                                                                     |
| `storefront_configs.sections` (`storefront.ts:178-181`) | `Array<StorefrontBlock \| StorefrontSection>` (`notNull`, default `'[]'`, manual interfaces `storefront.ts:12-86`) | `storefront/types.ts:11-120` (11 block content interfaces), `storefront/engine/schema.ts:82-412,457` (`StorefrontBlockSchema`), `editor/schemas.ts:33-47` (`rawSectionInputSchema`)                                        | **3-way drift:** `storefront.ts:29-36` types `StorefrontBlock` with un-discriminated `Record<string, unknown>`; `types.ts:31-42` (`HeroBlockContent`) omits `whatsappButtonText` present in `engine/schema.ts:168`; `types.ts:84-93` uses `DailySchedule` from `auth.ts` instead of `engine/schema.ts:90-101`                             |

**Legacy dead-weight inside `src/db/schema/storefront.ts`:** `ThemeConfig` (`108-117`) and `BrandingContent` (`119-163`) belong to retired `tenants` columns removed in `docs/adr/0006-path-scoped-tenancy-and-storefront-draft-architecture.md:24`, yet remain exported from `src/db/schema/storefront.ts`. Callers in `src/features/generator/schema.ts:197,205` wrap them in unvalidated `z.custom<BrandingContent>()` / `z.custom<ThemeConfig>()`, and `src/features/storefront/blocks/*.tsx` cast `tenant.brandingContent as BrandingContent` even though `Tenant` (`src/db/schema/auth.ts:95-126`) no longer has a `brandingContent` or `themeConfig` column.

### 5.2 Concrete `CODING_STANDARDS.md` evaluation and proposed diff

`CODING_STANDARDS.md:114-118` currently states:

```markdown
- **Infer model types from schemas.** Use `typeof table.$inferSelect` and `typeof table.$inferInsert`. Do not write duplicate manual TypeScript interfaces.
- **Use relational queries for structured reads.** Query through `db.query.<table-name>` with relations declared in `src/db/schema/relations.ts`.
- **Declare JSON column types explicitly.** Use `jsonb('...').$type<T>()` with named interfaces.
- **Money is an integer in IDR.** Use `bigint('...', { mode: 'number' })` for base prices and price modifiers. Never use floating-point numbers for currency.
```

Line `116` (`with named interfaces`) directly contradicts line `114` (`Do not write duplicate manual TypeScript interfaces`) whenever a `jsonb` column already requires a Zod v4 schema for Server Actions, Route Handlers, or AI generation. Because Zod schemas must exist at runtime anyway, keeping separate "named interfaces" in `src/db/schema/*.ts` guarantees ongoing duplicate maintenance and shape drift.

**Proposed `CODING_STANDARDS.md` diff:**

```diff
-- **Declare JSON column types explicitly.** Use `jsonb('...').$type<T>()` with named interfaces.
+- **Derive JSON column types from pure Zod v4 schemas.** Define reusable `jsonb` payload Zod schemas in zero-DB, zero-`server-only` leaf modules (`src/lib/schemas/`) and pass `z.infer<typeof Schema>` (or `type Foo = z.infer<typeof FooSchema>`) into `jsonb('...').$type<Foo>()`. Keep SQL `.default(...)` values on `jsonb` columns strictly static (`{}` or `[]`), and never import `src/features/*` or `server-only` modules at runtime from `src/db/schema/*`.
```

Also update `CODING_STANDARDS.md:26` to list `schemas/` alongside `src/lib/`'s canonical subfolders (`auth/`, `config/`, `email/`, `http/`, `i18n/`, `schemas/`, `storage/`).

### 5.3 Quantified deletion and maintenance-cost impact

Consolidating the 8 `jsonb` columns onto neutral leaf Zod v4 schemas in `src/lib/schemas/` and removing retired `storefront.ts` interfaces produces the following measurable reduction:

| Target file                                                                            | Current manual/duplicate LOC | Deletable or consolidatable LOC                                                       | Maintenance risk removed                                                                                            |
| :------------------------------------------------------------------------------------- | :--------------------------- | :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------ |
| `src/db/schema/analytics.ts:8-36`                                                      | 29 lines                     | 29 lines                                                                              | Eliminates `Acquisition` / `AnalyticsEventData` duplication with `analyticsTrackSchema`                             |
| `src/db/schema/auth.ts:34-62`                                                          | 29 lines                     | 29 lines                                                                              | Eliminates hand-written `DailySchedule`, `OperatingHours`, `GooglePlaceTypesPayload`                                |
| `src/db/schema/catalog.ts:20-23`                                                       | 4 lines                      | 4 lines                                                                               | Eliminates `SpecificationItem` duplicate + enables `.notNull()` alignment                                           |
| `src/db/schema/storefront.ts:12-163`                                                   | 152 lines                    | ~140 lines (after separating legacy `StorefrontSection` / `BrandingContent` cleanup)  | Eliminates un-discriminated `StorefrontBlock<T>` and stale `HeroSectionContent` / `ThemeConfig` / `BrandingContent` |
| `src/features/storefront/types.ts:11-120`                                              | 110 lines                    | ~100 lines (replaced by `z.infer` type exports from `storefront` schema)              | Eliminates `HeroBlockContent` / `OperatingHoursBlockContent` field drift vs `engine/schema.ts`                      |
| `src/features/dashboard/schemas.ts:27-35,61-72` & `src/features/auth/schemas.ts:36-95` | 81 lines                     | ~65 lines (reuses shared `buildOperatingHoursSchema` / `buildGooglePlaceTypesSchema`) | Fixes 4-way `OperatingHours` divergence (`closed` vs `isClosed`, missing weekday keys)                              |
| `src/features/generator/schema.ts:177-185,197,202,205`                                 | 12 lines                     | 12 lines                                                                              | Replaces zero-validation `z.custom<T>()` calls with real Zod v4 schemas                                             |
| **Total direct reduction**                                                             | **417 lines**                | **~379 lines removed/consolidated**                                                   | Eliminates manual interface sync across 11 files and closes 3 unvalidated JSON boundaries                           |

---

## Verification and source inventory

### External primary sources

- Drizzle ORM PostgreSQL column types (`json`, `jsonb`, `$type`, `$defaultFn`): [https://orm.drizzle.team/docs/column-types/pg](https://orm.drizzle.team/docs/column-types/pg)
- Drizzle ORM Zod integration (`drizzle-orm/zod`, `createSelectSchema`, `createInsertSchema`, refinements): [https://orm.drizzle.team/docs/zod](https://orm.drizzle.team/docs/zod)
- Drizzle Kit `generate` and `push` internals documentation: [https://orm.drizzle.team/docs/drizzle-kit-generate](https://orm.drizzle.team/docs/drizzle-kit-generate), [https://orm.drizzle.team/docs/drizzle-kit-push](https://orm.drizzle.team/docs/drizzle-kit-push)
- Drizzle ORM v1 releases and `drizzle-orm/zod` migration: [https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1beta2](https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1beta2), [https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.1](https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.1), [https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.5](https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.5), [https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.6](https://github.com/drizzle-team/drizzle-orm/releases/tag/v1.0.0-rc.6)
- Drizzle ORM upstream issues and discussions: [drizzle-orm#5371](https://github.com/drizzle-team/drizzle-orm/discussions/5371), [drizzle-orm#5539](https://github.com/drizzle-team/drizzle-orm/issues/5539) (`.omit()` / `.pick()` TS error in `drizzle-orm/zod`), [drizzle-orm#5384](https://github.com/drizzle-team/drizzle-orm/issues/5384) (column `.default()` not propagated to Zod `.default()`), [drizzle-orm#4529](https://github.com/drizzle-team/drizzle-orm/issues/4529) (`drizzle-kit push` PG `jsonb` default fix)
- Zod v4 basic usage and `z.infer` / `z.input` / `z.output`: [https://zod.dev/basics](https://zod.dev/basics)

### Installed `node_modules` inspected

- `node_modules/drizzle-orm/package.json:19-40,120`
- `node_modules/drizzle-orm/pg-core/columns/jsonb.d.ts:5-20` and `node_modules/drizzle-orm/pg-core/columns/jsonb.js:4-27`
- `node_modules/drizzle-orm/pg-core/columns/common.d.ts:84-88,108-114,164,178-202` and `node_modules/drizzle-orm/pg-core/columns/common.js:43-45,62-101`
- `node_modules/drizzle-orm/zod/index.d.ts:1-6`, `schema.js:9-81`, `column.js:5-51,208-225`, `schema.types.d.ts:8-28`, `column.types.d.ts:12-26`, `schema.types.internal.d.ts:16-24`
- `node_modules/drizzle-kit/api-postgres.mjs:14352-14411,14851-14870,16120-16141,77654-77686,77793-77820,78005-78022,78136-78156,79416,79466,80182-80191`
- `node_modules/drizzle-kit/api-postgres.d.ts:1-3`
- `node_modules/server-only/package.json:14-17` and `node_modules/server-only/index.js:1-4`
- `node_modules/zod/package.json:1-126`

### Local MeracikWeb repository files inspected

- Config, lint, and standards: `package.json:1-116`, `drizzle.config.ts:1-10`, `tsconfig.json:1-36`, `oxlint.config.ts:131-682`, `scripts/oxlint-plugin-boundaries.mjs:4-36,106-108,330-458`, `vitest.config.ts:10-82`, `CODING_STANDARDS.md:26,47,54,108-119`
- Database schemas and migrations: `src/db/index.ts:1-40`, `src/db/schema/index.ts:1-26`, `src/db/schema/relations.ts:1-133`, `src/db/schema/analytics.ts:1-68`, `src/db/schema/auth.ts:1-216`, `src/db/schema/catalog.ts:1-120`, `src/db/schema/storefront.ts:1-193`, `src/db/schema/subscription-payments.ts:1-36`, `src/db/schema/organization.spec.ts:36-106,415-436`, `migrations/20261202012737_lumpy_bulldozer/migration.sql:49-154`, `migrations/20261202012737_lumpy_bulldozer/snapshot.json:1654-2677`
- Feature schemas, types, and callers: `src/features/analytics/types.ts:1-97`, `src/features/analytics/acquisition.ts:7-58`, `src/features/analytics/track.ts:35-75`, `src/features/auth/schemas.ts:1-170`, `src/features/auth/actions.ts:141-161`, `src/features/catalog/schemas.ts:1-200,376-391`, `src/features/catalog/types.ts:53,80-85`, `src/features/catalog/actions.ts:126-127,455-463`, `src/features/dashboard/schemas.ts:27-72`, `src/features/dashboard/mutations.ts:25-47`, `src/features/editor/schemas.ts:21-58`, `src/features/storefront/types.ts:11-120`, `src/features/storefront/constants.ts:6-57`, `src/features/storefront/engine/schema.ts:79-462`, `src/features/storefront/engine/normalize.ts:113-169`, `src/features/storefront/blocks/hero.tsx:21-36`, `src/features/generator/schema.ts:165-216`, `src/features/generator/places-mapper.ts:86-102`, `src/features/generator/persistence.ts:325-490`, `src/lib/config/operating-hours.ts:1-107`, `src/lib/i18n/locales.ts:1-33`
- ADRs: `docs/adr/0004-behavioral-signal-analytics-rebuild.md`, `docs/adr/0006-path-scoped-tenancy-and-storefront-draft-architecture.md`, `docs/adr/0008-feature-sliced-architecture-and-route-groups.md`

### Runtime checks executed

- `pnpm exec drizzle-kit skills version` returned `15`.
- `eval` verification against `drizzle-orm@1.0.0-rc.5` + `zod@4.6.7` (`createSelectSchema` accepting invalid `$type`-annotated `jsonb` without refinement; `z === zV4` identity check).
- `eval` verification against `drizzle-kit@1.0.0-rc.5` (`generateDrizzleJson` + `generateMigration` across `$type<T>()` changes, reordered object default keys, `sql` default expressions, `$defaultFn()`, non-deterministic defaults, `undefined` properties, and `Symbol` defaults).
