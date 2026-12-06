# Indonesian timezone analytics and reporting architecture

## Executive summary

MeracikWeb should standardize multi-timezone Indonesian analytics and reporting on **PostgreSQL `timestamptz` range bounds plus PostgreSQL 3-argument `date_trunc(..., timeZone)` and `AT TIME ZONE`**, paired with **native `Intl.DateTimeFormat` (`formatToParts`)** and **`next-intl` / `use-intl` parameterized `timeZone` formatting**. Adding `@date-fns/tz`, `date-fns`, or a `Temporal` polyfill is unnecessary for MeracikWeb's requirements and introduces either React 19 Flight serialization hazards or client bundle weight.

Key findings from primary-source verification and local codebase auditing:

1. **PostgreSQL `timestamptz` bounds + 3-arg `date_trunc` preserves B-tree indexes and supports all Indonesian zones.** Filtering `analytics_events.created_at` with UTC `timestamptz` bounds (`created_at >= currentStart AND created_at <= currentEnd`) hits the `(organization_id, created_at)` B-tree index (`Bitmap Index Scan` verified on PostgreSQL 18.6 via PGlite). Wrapping `created_at` in `(created_at AT TIME ZONE ...)::date` inside `WHERE` forces a `Seq Scan`. PostgreSQL 12+ 3-argument `date_trunc('day', col, $tz)` is `IMMUTABLE` (`provolatile = 'i'`) and returns `timestamptz`, while PostgreSQL 16+ 4-argument `generate_series(start, stop, step, $tz)` is `IMMUTABLE` and handles zero-fill series generation inside SQL if needed.
2. **Fixed `+7 * 3600_000` (`WIB_OFFSET_MS`) arithmetic fails silently outside modern `Asia/Jakarta`.** Fixed offset math breaks as soon as a tenant operates in `Asia/Makassar` (`WITA`, `UTC+8`) or `Asia/Jayapura` (`WIT`, `UTC+9`), fails for pre-1988 `Asia/Pontianak` (`UTC+8`) and pre-1964 `Asia/Jakarta` (`+07:30`/`+08:00`/`+09:00`) history, and cannot adapt if Indonesian time zone law changes.
3. **`@date-fns/tz@1.5.0` (`TZDate` / `TZDateMini`) breaks React 19 Flight `Date` semantics across RSC boundaries.** `TZDate` overrides `toISOString()` to emit `±HH:MM` instead of `'Z'`. Because React Flight (`resolveModel` and `encodeReply`) only emits `$D` tags when `value.toJSON()` ends with `'Z'` and `parent[key] instanceof Date`, a `TZDate` inside a prop object degrades into a plain `string`, whereas `TZDateMini` emits `'Z'` and reconstructs on the client as a plain `Date`, silently losing `.timeZone`. Passing either class also violates `CODING_STANDARDS.md:39`.
4. **TC39 `Temporal` is Stage 4 and enabled in Node 26, but is not yet browser Baseline.** `Temporal` shipped by default in Node.js 26.0.0 (`2026-05-05`), Firefox 139 (`2025-05-27`), and Chrome 144 (`2026-01-13`), but Safari 27.3 is still in Beta (`2026-11-16`) and MDN marks `Temporal` as "Limited availability" (not Baseline). Client-side usage would require `temporal-polyfill@1.0.9` (`19.1 kB` min+gzip) or `@js-temporal/polyfill@0.5.1` (`52.1 kB` min+gzip). Native `Intl.DateTimeFormat` with `formatToParts()` solves every current JS boundary calculation with `0 B` of dependencies.
5. **Audit uncovered an active UTC-vs-WIB bug in `computeVisitorHash` and hardcoded `+07:00` strings across 11 app/i18n files.** `src/features/analytics/visitor-hash.ts:8` rotates its daily HMAC salt on UTC midnight (`new Date().toISOString().slice(0, 10)`), splitting a single Indonesian day at `07:00 WIB` (`08:00 WITA`, `09:00 WIT`) and double-counting visitors who browse both before and after `07:00 WIB`. Consolidating windowing, date-stamp formatting, and `use-intl` formatters around an explicit IANA zone (`INDONESIAN_TIME_ZONES`) eliminates two duplicate `WIB_OFFSET_MS` helpers and prepares `Tenant` (`organization`) for multi-timezone expansion.

---

## Primary-source comparison matrix

| Dimension                       | `@date-fns/tz` (`1.5.0`) + `date-fns` (`4.4.0`)                                                                                          | Native `Intl.DateTimeFormat` + `next-intl` (`4.16.2`)              | TC39 `Temporal` (native / polyfill)                                                                                          | PostgreSQL `AT TIME ZONE` & `date_trunc(..., tz)`                                                                                      | Fixed `UTC+7` offset (`7 * 3600_000`)             |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Package & runtime footprint     | `TZDateMini` `1.34 KB` (`18,809 B` ESM), `TZDate` `1.69 KB` (`2,379 B` ESM wrapper), `100,524 B` unpacked; `date-fns` `10.9 MB` unpacked | `0 B` extra; built into ECMAScript/ICU and `use-intl@4.15.1`       | Native in Node `26.0.0+`, Chrome `144+`, Firefox `139+`, Safari `27.3` Beta; `temporal-polyfill@1.0.9` is `19.1 kB` min+gzip | `0 B` JS bundle; executes inside PostgreSQL (`12+` / `16+`)                                                                            | `0 B`; ~5 lines of arithmetic                     |
| IANA tzdb & historical rules    | Delegates to runtime `Intl.DateTimeFormat` (`tzOffset/index.ts`)                                                                         | Uses runtime ICU/IANA tzdb                                         | Uses engine/OS IANA tzdb (or `Intl.DateTimeFormat` in polyfills)                                                             | Uses PostgreSQL server IANA tzdb (`pg_timezone_names`)                                                                                 | None; assumes static `+07:00` for all dates       |
| Multi-zone (`WIB`/`WITA`/`WIT`) | Supported via IANA strings                                                                                                               | Supported via `timeZone` option and `formatToParts()`              | Supported via `Temporal.ZonedDateTime`                                                                                       | Supported via validated `$tz` text parameter                                                                                           | Fails for `WITA` (`+08:00`) and `WIT` (`+09:00`)  |
| Next.js 16 Flight (`$D`) safety | **Unsafe**: `TZDate` inside props degrades to `string`; `TZDateMini` strips `.timeZone` to plain `Date`                                  | Safe: pass native `Date` (`$D`) or plain `YYYY-MM-DD` keys         | Custom class instances are not Flight-serializable; must convert to `Date` or string                                         | Returns native `Date` (via `timestamptz`) or `string` bucket keys                                                                      | Returns native `Date` or `string`                 |
| B-tree index usability          | N/A (computes JS `Date` bounds that hit `created_at` B-tree index)                                                                       | N/A (computes JS `Date` bounds that hit `created_at` B-tree index) | N/A (computes `epochMilliseconds` bounds for `Date`)                                                                         | **Indexed** when filtering `created_at >= $start AND created_at <= $end`; **unindexed `Seq Scan`** if wrapping `created_at` in `WHERE` | Indexed when computing UTC bounds for SQL `WHERE` |
| Browser Baseline (Dec 2026)     | Baseline (relies on ES + `Intl.DateTimeFormat`)                                                                                          | Baseline across all browsers and Node LTS                          | **Not Baseline** (`Limited availability` on MDN; Safari 27.3 still Beta)                                                     | Server-only (PostgreSQL)                                                                                                               | Baseline                                          |
| Invalid timezone behavior       | Sets timestamp to `NaN` (`Invalid Date`)                                                                                                 | Throws `RangeError` synchronously                                  | Throws `RangeError` synchronously                                                                                            | Throws PostgreSQL SQLSTATE `22023` (`time zone "..." not recognized`)                                                                  | Silent wrong result                               |

---

## 1. Indonesian IANA zones, tzdb history, and fixed-offset risks

Indonesia spans three statutory civil timezones defined by Presidential Decree No. 41 of 1987 (effective January 1, 1988) and tracked in the IANA Time Zone Database (`https://raw.githubusercontent.com/eggert/tz/main/zone1970.tab:174-177` and `https://raw.githubusercontent.com/eggert/tz/main/asia:1321-1394`):

| Indonesian region                                                      | Statutory abbreviation          | Primary IANA identifier | Current UTC offset | Secondary / legacy IANA identifiers in `tzdb`                                        |
| ---------------------------------------------------------------------- | ------------------------------- | ----------------------- | ------------------ | ------------------------------------------------------------------------------------ |
| Sumatra, Java, Madura, West & Central Kalimantan                       | `WIB` (Waktu Indonesia Barat)   | `Asia/Jakarta`          | `+07:00`           | `Asia/Pontianak` (West & Central Kalimantan; was `WITA` `+08:00` until `1988-01-01`) |
| Bali, East/South/North Kalimantan, Sulawesi, West & East Nusa Tenggara | `WITA` (Waktu Indonesia Tengah) | `Asia/Makassar`         | `+08:00`           | `Asia/Ujung_Pandang` (link alias to `Asia/Makassar`)                                 |
| Maluku, North Maluku, Papua provinces                                  | `WIT` (Waktu Indonesia Timur)   | `Asia/Jayapura`         | `+09:00`           | None                                                                                 |

Checking PostgreSQL's `pg_timezone_names` system view (verified against PostgreSQL 18.6 via local `@electric-sql/pglite@0.5.15`) confirms all five identifiers exist in PostgreSQL with `is_dst = false` and exact abbreviations (`WIB`, `WITA`, `WIT`):

```text
Asia/Jakarta       | abbrev: WIB  | utc_offset: 07:00:00 | is_dst: false
Asia/Pontianak     | abbrev: WIB  | utc_offset: 07:00:00 | is_dst: false
Asia/Makassar      | abbrev: WITA | utc_offset: 08:00:00 | is_dst: false
Asia/Ujung_Pandang | abbrev: WITA | utc_offset: 08:00:00 | is_dst: false
Asia/Jayapura      | abbrev: WIT  | utc_offset: 09:00:00 | is_dst: false
```

IANA `asia` (`lines 1321-1394`) also records why fixed-offset arithmetic diverges from real tzdb rules even without recurring DST:

- `Asia/Jakarta` cycled through `+07:07:12`, `+07:20`, `+07:30`, `+09:00` (1942-1945), `+07:30`, `+08:00` (1950-1964), and settled on `+07:00` (`WIB`) in 1964.
- `Asia/Pontianak` observed `WITA` (`+08:00`) from 1964 until `1988-01-01`, when it switched to `WIB` (`+07:00`).
- `Asia/Jayapura` observed `+09:30` from `1944-09-01` until 1964 before adopting `WIT` (`+09:00`).

While modern post-1988 Indonesian timestamps have no seasonal DST transitions, canonicalizing tenant timezones to IANA identifiers (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) instead of fixed `+7/+8/+9` millisecond constants protects against two real failure modes: (1) adding `WITA`/`WIT` or general tenant-selectable zones, and (2) future statutory timezone unification (Indonesia has periodically evaluated unifying onto `UTC+8`, which an OS/PostgreSQL `tzdata` update handles cleanly when queries reference IANA zone names).

For canonical storage on `Tenant`, MeracikWeb should store the three primary `zone1970.tab` zones (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`, plus `Asia/Pontianak` only if historical pre-1988 distinction is needed; for modern business operations `Asia/Jakarta` covers all `WIB` provinces and avoids UI confusion between Jakarta and Pontianak).

---

## 2. `@date-fns/tz` and `date-fns` v4 evaluation

### Package versions, footprint, and runtime mechanics

Per the npm registry manifests:

- `@date-fns/tz@1.5.0` (`https://registry.npmjs.org/@date-fns/tz/latest`): `0` runtime dependencies, MIT license, `100,524` bytes unpacked (`36` files). Built ESM file sizes from jsDelivr (`https://data.jsdelivr.com/v1/packages/npm/@date-fns/tz@1.5.0`): `date/index.js` (`2,379` bytes), `date/mini.js` (`18,809` bytes unminified with comments; documented in `https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/README.md` as `1.34 KB` minified for `TZDateMini` and `1.69 KB` minified for `TZDate`), `tz/index.js` (`498` bytes), `tzOffset/index.js` (`2,211` bytes), `tzName/index.js` (`1,473` bytes), `tzScan/index.js` (`2,304` bytes).
- `date-fns@4.4.0` (`https://registry.npmjs.org/date-fns/latest`): `0` runtime dependencies, `10,902,084` bytes unpacked (`5,136` files).

Neither `date-fns` nor `@date-fns/tz` ships its own IANA tzdb copy. In `tzOffset/index.ts` (`https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/src/tzOffset/index.ts`), `@date-fns/tz` instantiates and caches `new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).format`, splits on `"GMT"`, and parses the offset string (falling back to regex parsing of fixed `±HH:MM` strings). In `tz/index.ts` (`https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/src/tz/index.ts`), `tz(timeZone)` returns `(value) => TZDate.tz(timeZone, +new Date(value))` for `date-fns` v4 `{ in: tz(...) }` context options.

`TZDateMini` (`https://cdn.jsdelivr.net/npm/@date-fns/tz@1.5.0/date/mini.js`) subclasses `Date` and maintains two `Date` objects internally: `this` (the real UTC epoch timestamp) and `this.internal` (a shifted `Date` whose UTC getters/setters mirror the target zone's wall-clock components). Invalid zone names cause `tzOffset` to return `NaN`, setting the timestamp to `NaN` rather than throwing.

### Next.js 16 and React 19 Flight serialization hazard

As verified in `docs/research/nextjs-react-date-serialization.md:20-45` and directly in Next.js 16.4.5's vendored Flight runtime (`node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-server.node.development.js:2353-2386, 2996, 3038-3040` and `react-server-dom-webpack-client.node.development.js:739-741`), `TZDate` and `TZDateMini` behave inconsistently and unsafely across RSC and Server Action boundaries:

1. **`TZDate` overrides `toISOString()` to emit `±HH:MM` instead of `'Z'`** (`https://cdn.jsdelivr.net/npm/@date-fns/tz@1.5.0/date/index.js:17-21`):
   ```js
   toISOString() {
     const [sign, hours, minutes] = this.tzComponents();
     const tz = `${sign}${hours}:${minutes}`;
     return this.internal.toISOString().slice(0, -1) + tz;
   }
   ```
   When `TZDate` is nested inside a prop object or array, `resolveModel` calls `value.toJSON()`, which invokes `Date.prototype.toJSON` -> `this.toISOString()` -> `"2026-12-01T00:00:00.000+07:00"`. Next, `renderModelDestructive` checks `"Z" === value[value.length - 1] && parent[parentPropertyName] instanceof Date` (line `3038-3040`). Because the string ends in `"+07:00"`, **not `'Z'`**, Flight does **not** emit a `"$D"` tag. The Client Component receives a plain `string`, breaking any code expecting a `Date` or `TZDate`. Even when returned as a top-level value (line `2996`, emitting `"$D2026-12-01T00:00:00.000+07:00"`), client deserialization runs `new Date(Date.parse(...))` (`react-server-dom-webpack-client.node.development.js:3033-3034`), producing a plain `Date` without `.timeZone`.
2. **`TZDateMini` inherits `Date.prototype.toISOString()` (emitting `'Z'`)**, so Flight emits `"$D..."`, and the client reconstructs a plain `Date` instance, silently dropping `this.timeZone` and `this.internal`. Subsequent calls to `.getHours()` on the client then evaluate in the browser's local timezone rather than the tenant's Indonesian timezone.
3. **`CODING_STANDARDS.md:39` ban**: `CODING_STANDARDS.md:39` forbids passing custom class instances across RSC, `'use cache'`, and Server Action boundaries.

### Assessment for MeracikWeb

MeracikWeb is not currently using `date-fns` (`package.json:36-64`). Adding `date-fns` + `@date-fns/tz` solely to compute analytics day boundaries or format `YYYY-MM-DD` buckets adds two packages for arithmetic that PostgreSQL and `Intl.DateTimeFormat` already perform natively without Flight-serialization traps. `@date-fns/tz` would only earn its keep if MeracikWeb later built complex client-side calendar/scheduler UIs (like multi-week drag-and-drop booking grids) requiring `date-fns` date-fns-tz component mutations.

---

## 3. Native `Intl` and TC39 `Temporal` evaluation

### Native `Intl.DateTimeFormat` and `formatToParts()`

`Intl.DateTimeFormat` (`https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/formatToParts`) accepts an explicit IANA `timeZone` option and extracts exact calendar fields in that zone regardless of the Node.js server or browser OS timezone:

- **Validation**: `new Intl.DateTimeFormat('en-US', { timeZone })` throws `RangeError` synchronously if `timeZone` is invalid, giving zero-cost validation against the runtime ICU/IANA database (or combine with an explicit allowlist of Indonesian zones).
- **Formatting and part extraction**: Using `'en-CA'` (or `'en-US'` + `formatToParts()`) with `{ timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }` returns structured `{ type, value }` tokens (`year`, `month`, `day`, `hour`, `minute`, `second`). Note one classic `Intl` gotcha: with `hour12: false`, some ICU/V8 versions emit `'24'` for midnight `00` unless `hourCycle: 'h23'` is specified, so `hourCycle: 'h23'` must always be used when extracting numeric hours (`00`..`23`) via `formatToParts()`.
- **Instant construction from zone wall-clock**: Converting a wall-clock date/time in an arbitrary zone (without `Temporal`) via `Intl.DateTimeFormat` uses a 2-pass offset check (`Date.UTC(y, m - 1, d, 0, 0, 0)` minus the zone offset at that instant, refined once if a transition boundary was crossed). For Indonesian zones (`+07:00`, `+08:00`, `+09:00`) with zero modern DST transitions, this converges in one pass and executes in microseconds when the `Intl.DateTimeFormat` instance is cached in a module-level `Map<string, Intl.DateTimeFormat>`.

### `next-intl` (`^4.16.2`) and `use-intl` (`^4.15.1`) behavior

Inspecting the installed `next-intl` and `use-intl` source in `node_modules/` confirms how `timeZone` flows today:

1. **Server `getRequestConfig`** (`src/i18n/request.ts:40`): sets `timeZone: 'Asia/Jakarta'`. In `node_modules/next-intl/dist/esm/production/server/react-server/getConfig.js:1`, if `getRequestConfig` omits `timeZone`, `next-intl` falls back to `Intl.DateTimeFormat().resolvedOptions().timeZone` (which on UTC servers causes SSR/client hydration mismatches!).
2. **`NextIntlClientProvider`** (`node_modules/next-intl/dist/esm/production/react-server/NextIntlClientProviderServer.js:1`): inherits `timeZone` from `getConfig()` when omitted, or accepts an explicit `timeZone` prop. Currently `src/app/(auth)/layout.tsx:29`, `src/app/(dashboard)/layout.tsx:24`, and `src/app/(marketing)/[locale]/layout.tsx:31` all hardcode `timeZone="Asia/Jakarta"`.
3. **`use-intl/core` `createFormatter`** (`node_modules/use-intl/dist/types/core/createFormatter.d.ts:10-25`, `node_modules/use-intl/dist/esm/production/initializeConfig-CHgjheii.js:1`): `createFormatter({ locale, timeZone })` binds a default `timeZone`, caches `Intl.DateTimeFormat` instances via `@formatjs/fast-memoize` (`formatters-CJcico0N.js:1`), **and allows overriding `timeZone` per call** via `formatter.dateTime(value, { ..., timeZone: tenantTimeZone })` (verified in `DateTimeFormatOptions` and `initializeConfig`'s `l(e)` helper: `e?.timeZone || (f ? { ...e, timeZone: f } : ...)`).
4. **Current MeracikWeb bottleneck**: `src/lib/i18n/format.ts:5, 24-28` hardcodes `const JAKARTA_TIME_ZONE = 'Asia/Jakarta' as const` inside `createLocaleFormatter(locale)` with no `timeZone` parameter. Because `activity-chart.tsx:57`, `kpi-cards.tsx:47`, and `overview-csv.ts:35` call `createLocaleFormatter(resolvedLocale)`, they cannot render in `Asia/Makassar` or `Asia/Jayapura` without adding an optional `timeZone` parameter to `createLocaleFormatter`.

### TC39 `Temporal` primary status (verified December 2026)

1. **Specification status**: TC39 `Temporal` is **Stage 4** (`https://raw.githubusercontent.com/tc39/proposal-temporal/main/README.md`, `https://raw.githubusercontent.com/tc39/proposals/main/finished-proposals.md`), queued for ECMA-262 / ECMA-402 publication (expected 2027).
2. **Server / Node.js runtime support**:
   - **Node.js 26.0.0** (released May 5, 2026, V8 14.6): enabled `Temporal` **by default** (`https://nodejs.org/en/blog/release/v26.0.0#temporal-api`, PR `#61806`). Verified on the local Node `v26.13.0` runtime: `typeof globalThis.Temporal === 'object'` and `Temporal.Instant.from('2026-11-30T16:30:00Z').toZonedDateTimeISO('Asia/Makassar').startOfDay().toInstant().toString()` returns `'2026-11-30T16:00:00Z'`.
   - **Node.js 22 and 24**: `Temporal` is **not** enabled by default in Node 22 or Node 24. Because `package.json` does not currently pin `"engines": { "node": ">=26" }`, production serverless environments (such as Vercel Node 22/24 defaults unless configured to Node 26) cannot assume global `Temporal` is present without verifying deployment runtime pins.
   - **Other runtimes**: Shipped in Bun `1.4.0` and Deno `2.7` per MDN Browser Compatibility Data (`https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Temporal.json`).
3. **Browser support and Baseline status**:
   - **MDN**: Marks `Temporal` **"Limited availability: This feature is not Baseline because it does not work in some of the most widely-used browsers"** (`https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal`).
   - **Browser versions** (`https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Temporal.json`):
     - Firefox `139` (shipped `2025-05-27`, `https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/139`)
     - Chrome `144` / Edge `144` (shipped `2026-01-13`, `https://developer.chrome.com/release-notes/144`)
     - Safari `27.3` (**Beta** only as of `2026-11-16` per Apple's `https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes.md`; not yet shipped in Safari/iOS Safari stable, where Indonesian mobile users rely heavily on iOS WebKit).
4. **Polyfill cost**:
   - `temporal-polyfill@1.0.9` (`https://registry.npmjs.org/temporal-polyfill/latest`, `https://raw.githubusercontent.com/fullcalendar/temporal-polyfill/main/polyfill/README.md`): `19.1 kB` min+gzip (`23.1 kB` `/full/`), `1,015,629` bytes unpacked (`chunks/internal.js` `155,442` bytes, `chunks/classApi-basic.js` `42,067` bytes per jsDelivr `https://data.jsdelivr.com/v1/packages/npm/temporal-polyfill@1.0.9`).
   - `@js-temporal/polyfill@0.5.1` (`https://registry.npmjs.org/@js-temporal/polyfill/latest`): `52.1 kB` min+gzip, `2,981,675` bytes unpacked, depends on `jsbi`.
   - Note also Next.js Flight compatibility: `Temporal.Instant` and `Temporal.ZonedDateTime` are custom class instances that **cannot** pass across RSC or Server Action boundaries (`CODING_STANDARDS.md:39` and React Flight's plain-object check).

**Verdict on `Temporal`**: Do not use `Temporal` in client bundles while Safari 27.3 is not shipped/Baseline, to avoid a `19.1 kB` min+gzip polyfill tax. On server-only code (`queries.ts`, `visitor-hash.ts`), `Temporal` is clean **only if** deployment runtime is pinned to Node `>=26`; otherwise `Intl.DateTimeFormat` (`formatToParts`) works identically on Node 22, 24, 26, and all browsers with `0` polyfills.

---

## 4. PostgreSQL `AT TIME ZONE`, `date_trunc`, and B-tree index usability

### Official PostgreSQL semantics and function volatility

Verified against PostgreSQL 17 official documentation (`https://www.postgresql.org/docs/17/functions-datetime.html`, `https://www.postgresql.org/docs/17/functions-srf.html`) and `pg_proc` metadata in PostgreSQL 18.6:

| SQL construct                                             | Return type                      | Minimum PG version                      | `pg_proc.provolatile` | Semantics & pitfalls                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | -------------------------------- | --------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `col AT TIME ZONE $tz` (`timezone(text, timestamptz)`)    | `timestamp without time zone`    | All                                     | `'i'` (`IMMUTABLE`)   | Converts UTC `timestamptz` to local wall clock in `$tz` and **strips the offset**. Passing to `to_char(..., 'YYYY-MM-DD')` or `to_char(..., 'HH24')` works cleanly for bucket labels. Returning raw `timestamp without time zone` to JS drivers risks local-OS-timezone misinterpretation if a driver doesn't force `+0000` (e.g. raw `pg` or PGlite). |
| `date_trunc('day', col)` (2-arg)                          | `timestamp with time zone`       | All                                     | `'s'` (`STABLE`)      | Depends on session `TimeZone` GUC (`UTC` on most cloud DBs, `Asia/Jakarta` only if explicitly `SET`). Never rely on 2-arg `date_trunc` on `timestamptz` in pooled connections (`pg.Pool`).                                                                                                                                                             |
| `date_trunc('day', col, $tz)` (3-arg)                     | `timestamp with time zone`       | PG 12 (`2019-10-03`, `release-12.html`) | `'i'` (`IMMUTABLE`)   | Truncates to midnight (or hour) in `$tz` and returns an unambiguous `timestamptz` (e.g. `'2026-11-30 16:00:00+00'` for midnight `2026-12-01` in `Asia/Makassar`).                                                                                                                                                                                      |
| `generate_series(start, stop, step, $tz)` (4-arg)         | `SETOF timestamp with time zone` | PG 16 (`2023-09-14`, `release-16.html`) | `'i'` (`IMMUTABLE`)   | Generates `timestamptz` series aligned to calendar days/hours in `$tz`, preserving wall-clock time across any future zone transitions.                                                                                                                                                                                                                 |
| `to_char(timestamptz, text)` / `to_char(timestamp, text)` | `text`                           | All                                     | `'s'` (`STABLE`)      | Locale/setting sensitive (`lc_time` / `TimeZone`). When formatting `col AT TIME ZONE $tz` with numeric formats (`'YYYY-MM-DD'`, `'HH24'`), it formats wall-clock fields deterministically regardless of session `TimeZone`.                                                                                                                            |

### B-tree index usability (`EXPLAIN` verification)

`src/db/schema/analytics.ts:55-63` defines two composite B-tree indexes on `analytics_events`:

- `analytics_events_organization_id_created_at_idx` on `(organization_id, created_at)`
- `analytics_events_organization_id_event_created_at_idx` on `(organization_id, event, created_at)`

Testing two equivalent `WHERE` predicates against an identical 5,000-row table with `(organization_id, created_at)` B-tree index in PostgreSQL 18.6 (PGlite) proves the critical sargability rule:

1. **Sargable `timestamptz` bounds (hits B-tree index)**:

   ```sql
   SELECT date_trunc('day', created_at, $2), count(*)
   FROM analytics_events
   WHERE organization_id = $1
     AND created_at >= $3
     AND created_at <= $4
   GROUP BY 1;
   ```

   Plan:

   ```text
   HashAggregate
     Group Key: date_trunc('day'::text, created_at, 'Asia/Jakarta'::text)
     -> Bitmap Heap Scan on analytics_events
          Recheck Cond: ((organization_id = 'org-1'::text) AND (created_at >= ...) AND (created_at <= ...))
          -> Bitmap Index Scan on analytics_events_org_created_idx
   ```

   Applying `date_trunc('day', created_at, $tz)` or `to_char(created_at AT TIME ZONE $tz, 'YYYY-MM-DD')` in `SELECT` / `GROUP BY` runs **only on the index-matched rows** and keeps the `WHERE` predicate fully sargable.

2. **Wrapped `AT TIME ZONE` in `WHERE` (breaks B-tree index)**:
   ```sql
   WHERE organization_id = $1
     AND (created_at AT TIME ZONE 'Asia/Jakarta')::date = date '2026-12-01'
   ```
   Plan:
   ```text
   Aggregate
     -> Seq Scan on analytics_events
          Filter: ((organization_id = 'org-1'::text) AND (((created_at AT TIME ZONE 'Asia/Jakarta'::text))::date = '2026-12-01'::date))
   ```
   Wrapping `created_at` in `AT TIME ZONE` disables index range scans on `(organization_id, created_at)`. An expression index (`https://www.postgresql.org/docs/17/indexes-expressional.html`) cannot solve this for tenant-selectable timezones because PostgreSQL would need a separate expression index per timezone.

### Note on PostgreSQL SQL bounds vs JS `Intl` bounds

You can compute `[previousStart, currentStart, currentEnd]` either:

- **In PostgreSQL** using 3-argument `date_trunc('day', $now::timestamptz, $tz)` and `date_subtract` / `- make_interval(days => $days)`, or
- **In TypeScript** using `Intl.DateTimeFormat` (`formatToParts`), passing concrete `Date` parameters (`$currentStart`, `$currentEnd`) to Drizzle `gte` / `lte`.

Passing concrete `Date` bounds from TypeScript has two advantages for MeracikWeb:

1. It keeps `getTenantWindowBounds(range, timeZone, now)` pure and unit-testable in Vitest (`unit` project, no database needed), directly matching `server.spec.ts:193-240`.
2. It works uniformly with Drizzle's `gte(analyticsEvents.createdAt, bounds.currentStart)` and `lte(analyticsEvents.createdAt, bounds.currentEnd)` without an extra DB round-trip or CTE to compute bounds before running the 5 parallel queries in `queries.ts:161-325`.

### Dynamic parameterized timezone validation

When `$tz` is passed as a SQL parameter (`AT TIME ZONE ${timeZone}` or `date_trunc('day', col, ${timeZone})`), PostgreSQL validates the string at execution time against its timezone table (`pg_timezone_names`, `https://www.postgresql.org/docs/17/view-pg-timezone-names.html`). Passing an invalid string (for example `'Asia/Invalid'`) throws **SQLSTATE `22023`** (`invalid_parameter_value`: `time zone "Asia/Invalid" not recognized`), verified in PGlite.

Because `src/lib/safe-action.ts` only maps SQLSTATE `23505`, `23503`, and `22P02` (`CODING_STANDARDS.md:49`), MeracikWeb must validate timezone values before storing on `organization` or executing SQL:

- **For Indonesian-only expansion**: use a strict Zod enum / allowlist (`INDONESIAN_TIME_ZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] as const`, mapping `WIB`, `WITA`, `WIT`).
- **If arbitrary global IANA zones are ever enabled**: validate at write time with `Intl.supportedValuesOf('timeZone')` (and optionally verify against `pg_timezone_names` in the settings mutation) before persisting to PostgreSQL, and fall back to `'Asia/Jakarta'` if a legacy row is null.

---

## 5. Fixed `UTC+7` offset arithmetic evaluation

Fixed offset arithmetic (`const WIB_OFFSET_MS = 7 * 60 * 60 * 1000`, shifting via `new Date(now.getTime() + WIB_OFFSET_MS)` and calling `.getUTCFullYear()` / `.toISOString().slice(0, 10)`) is currently used in `src/features/analytics/queries.ts:24, 60-95` and `src/lib/csv-download.ts:1-5`.

| Property                                                          | Assessment                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Execution speed                                                   | Fast (~tens of nanoseconds per call, zero `Intl` object allocation).                                                                                                                                                                                                                                                                                 |
| Modern `Asia/Jakarta` correctness (`1964` to present)             | Exact for `Asia/Jakarta` today because Indonesia does not observe DST and `WIB` has stayed `+07:00` since 1964.                                                                                                                                                                                                                                      |
| Expansion to `WITA` (`Asia/Makassar`) and `WIT` (`Asia/Jayapura`) | **Fails.** Hardcoded `7 * 60 * 60 * 1000` produces wrong day boundaries and wrong CSV filename stamps for Sulawesi, Bali, Kalimantan Timur/Selatan, Nusa Tenggara, Maluku, and Papua merchants.                                                                                                                                                      |
| Tenant-selectable arbitrary zones                                 | **Impossible.** Fixed offset math breaks on DST zones, half-hour zones (`Asia/Kolkata` `+05:30`), and historical pre-1988 `Asia/Pontianak` (`+08:00`).                                                                                                                                                                                               |
| Bug and readability risk                                          | **High.** Manual `+ offset` / `- offset` inversions (as seen in `queries.ts:60-70`) and hardcoded `+07:00` suffix strings (`formatters.ts:22`) are easy to mis-sign, and duplicate timezone constants drift (as happened previously between catalog export UTC and overview export WIB in `docs/research/csv-serialization-and-sanitization.md:30`). |

Replacing `WIB_OFFSET_MS` with a single cached `Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })` helper eliminates every hardcoded `+07:00` and `WIB_OFFSET_MS` calculation while supporting `Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`, and any IANA timezone.

---

## MeracikWeb codebase audit and `CODING_STANDARDS.md` evaluation

### Complete codebase inventory

| File & line(s)                                                                                                            | Current timezone mechanism                                                                                                                                                   | Blast radius & issues found                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/analytics/queries.ts:24, 28-34, 55-104, 147, 152-155`                                                       | Hybrid: JS `WIB_OFFSET_MS = 7 * 60 * 60 * 1000` for `getJakartaWindowBounds`; SQL `AT TIME ZONE 'Asia/Jakarta'` in `to_char` for `bucketExpr`                                | Hardcoded to `Asia/Jakarta` (`JakartaWindowBounds`, `getJakartaWindowBounds`). `getTenantAnalyticsMetrics` takes `(tenantId, userId, range, options)` with no `timeZone` parameter. Note that lines `179-180`, `195-196`, `223-224`, `241-242`, `264-265`, `289-290` already filter `createdAt` with UTC `Date` bounds (B-tree indexed).                                                                                                                                                      |
| `src/features/analytics/visitor-hash.ts:7-16`                                                                             | `new Date().toISOString().slice(0, 10)` (**UTC date!**)                                                                                                                      | **Active bug (`ADR-0004` mismatch):** Salt rotates at `00:00 UTC` (`07:00 WIB`, `08:00 WITA`, `09:00 WIT`). A visitor viewing a storefront at `06:45 WIB` and returning at `07:15 WIB` on the same Indonesian day gets two different `visitorHash` values, inflating `Unique Daily Visits` on `Today` and breaking same-day attribution joins (`docs/adr/0004-behavioral-signal-analytics-rebuild.md:18`). Needs tenant timezone date stamp.                                                  |
| `src/features/analytics/track.ts:54-65`                                                                                   | Queries `tenants.id` and calls `computeVisitorHash(rawIp, userAgent, tenant.id)`                                                                                             | Needs to pass `tenant.timeZone` (once stored on `organization`) into `computeVisitorHash` so daily salt rotates at midnight in the tenant's local timezone.                                                                                                                                                                                                                                                                                                                                   |
| `src/features/analytics/types.ts:98-100, 188-196`                                                                         | `TenantAnalyticsMetrics` carries `range`, `activitySeries`, etc., without `timeZone`                                                                                         | Adding `timeZone: IndonesianTimeZone` (or passing tenant `timeZone` in DTO) lets `ActivityChart` and `overview-csv.ts` label and format buckets accurately per tenant.                                                                                                                                                                                                                                                                                                                        |
| `src/features/analytics/server.ts:1-8`                                                                                    | Barrel re-exporting `./queries`, `./visitor-hash`, `./track`, `./types`                                                                                                      | Low maintenance; exposes `getJakartaWindowBounds` (referenced in `server.spec.ts:7, 193`).                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/features/analytics/analytics.spec.ts` & `server.spec.ts:193-240`                                                     | Tests `getJakartaWindowBounds` across `16:59Z`/`17:01Z` (`WIB` midnight)                                                                                                     | Unit tests pin `getJakartaWindowBounds` signature and `Asia/Jakarta` UTC+7 boundaries; `computeVisitorHash` tests (`server.spec.ts:15-33`) do not test midnight rotation.                                                                                                                                                                                                                                                                                                                     |
| `tests/integration/analytics/dashboard-analytics.spec.ts:116-218`                                                         | Seeds events at `16:59Z` and `17:01Z` to test `Asia/Jakarta` midnight bucketing                                                                                              | Integration test asserts exact WIB hourly/daily behavior and JSON serializability.                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/features/dashboard/components/overview/formatters.ts:5-29`                                                           | `new Date(`${bucketKey}T00:00:00+07:00`)`                                                                                                                                    | Hardcodes `+07:00` offset! Under `Asia/Makassar` (`+08:00`) or `Asia/Jayapura` (`+09:00`), parsing `2026-12-01T00:00:00+07:00` and formatting with a `Asia/Makassar` formatter shifts to `01:00`, or if formatted in `Asia/Jakarta` under a `WITA` tenant creates off-by-one confusion when `timeZone` diverges. Parsing `YYYY-MM-DD` with explicit timezone or passing a UTC noon anchor (`T12:00:00Z`) formatted in `timeZone` (or in UTC for calendar-date labels) avoids offset coupling. |
| `src/features/dashboard/components/overview/activity-chart.tsx:57, 254`                                                   | Calls `createLocaleFormatter(resolvedLocale)` (pinned to `Asia/Jakarta`)                                                                                                     | Must accept/pass tenant `timeZone` to `createLocaleFormatter(resolvedLocale, timeZone)` and `formatActivityBucketLabel`.                                                                                                                                                                                                                                                                                                                                                                      |
| `src/features/dashboard/components/overview/overview-csv.ts:35, 41-44, 86`                                                | Calls `createLocaleFormatter(resolvedLocale)` (pinned to `Asia/Jakarta`)                                                                                                     | Formats `generatedAt` and activity bucket dates in `Asia/Jakarta` even if tenant is `WITA`/`WIT`, while CSV headers in `dashboard.json:66, 82` hardcode `(WIB)`.                                                                                                                                                                                                                                                                                                                              |
| `src/features/dashboard/components/overview/export-csv-button.tsx:10, 34`                                                 | Calls `formatWibDateStamp(now)` from `@/lib/csv-download`                                                                                                                    | Hardcodes WIB for filename stamp.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/features/catalog/products/export-catalog-dialog.tsx:22, 49`                                                          | Calls `formatWibDateStamp()` from `@/lib/csv-download`                                                                                                                       | Same hardcoded WIB filename stamp.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/lib/csv-download.ts:1-5`                                                                                             | `const WIB_OFFSET_MS = 7 * 60 * 60 * 1000`; `formatWibDateStamp`                                                                                                             | Duplicates `WIB_OFFSET_MS` from `analytics/queries.ts:24`. Can be replaced with `formatDateStampInTimeZone(date, timeZone)` using `Intl.DateTimeFormat('en-CA', { timeZone })`.                                                                                                                                                                                                                                                                                                               |
| `src/lib/i18n/format.ts:5, 24-28`                                                                                         | `const JAKARTA_TIME_ZONE = 'Asia/Jakarta' as const`; `createLocaleFormatter(locale)`                                                                                         | Blocks multi-timezone formatting because `createLocaleFormatter` does not accept an optional `timeZone` parameter (with `'Asia/Jakarta'` default).                                                                                                                                                                                                                                                                                                                                            |
| `src/i18n/request.ts:40` & `src/app/(dashboard)/layout.tsx:24`                                                            | `timeZone: 'Asia/Jakarta'` in `getRequestConfig` and `<NextIntlClientProvider>`                                                                                              | Platform UI defaults to `Asia/Jakarta` when no tenant zone is bound; `(dashboard)/(workspace)/layout.tsx` or overview leaves can pass tenant's `timeZone` when formatting tenant-scoped dates.                                                                                                                                                                                                                                                                                                |
| `src/lib/config/operating-hours.ts` & `src/features/storefront/blocks/operating-hours.tsx:53, 113`                        | Stores weekly `open`/`close` wall-clock strings (`"08:00"`, `"21:00"`) and boolean `isOpen`; renders static `resolvedLabels.timezoneLabel` (`"Waktu Indonesia Barat (WIB)"`) | `operating-hours.ts` has zero timezone math today, and `operating-hours.tsx:53` reads static `isOpen` boolean rather than comparing current wall-clock time. However, `storefront.json:179` hardcodes `"Western Indonesia Time (WIB)"` / `"Waktu Indonesia Barat (WIB)"` for every storefront regardless of island! If automatic open/closed status is added later, wall-clock comparison must use the tenant's IANA `timeZone`.                                                              |
| `src/features/storefront/i18n.server.ts:19-26`                                                                            | `resolveCurrentJakartaYear()` via `new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric' })`                                                          | Copyright footer year uses `Intl.DateTimeFormat` cleanly; accepts `timeZone` trivially.                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/db/schema/auth.ts:95-124` & `src/db/schema/analytics.ts:46`                                                          | `organization` has `city` (`varchar(100)`), `address`, `defaultLocale`, **no `timeZone` column yet**; `analyticsEvents.createdAt` is `timestamptz`                           | `analyticsEvents.createdAt` is already stored properly as UTC `timestamptz` with composite indexes `(organization_id, created_at)` and `(organization_id, event, created_at)`. `organization` needs `timeZone: text('time_zone').$type<IndonesianTimeZone>().default('Asia/Jakarta').notNull()` (or city-inferred default during onboarding) when multi-timezone tenants launch.                                                                                                              |
| `src/lib/i18n/messages/{en,id}/{dashboard,billing,storefront}.json` & `src/emails/subscription-invoice-email.tsx:151-159` | Hardcodes `(WIB)` / `WIB` / `Western Indonesia Time (WIB)` inside translation strings (`dashboard.json:66, 82`, `billing.json:17, 83`, `storefront.json:179`)                | Billing invoice timestamps (`billing.json`) belong to MeracikWeb platform billing (acceptable as `WIB` if platform billing stays `WIB`, or parameterized `{tzAbbr}`), whereas `dashboard.json` CSV labels and `storefront.json` `timezoneLabel` should parameterize `{tzAbbr}` / resolve by `tenant.timeZone` when expanding to `WITA`/`WIT`.                                                                                                                                                 |

### Concrete code simplification and deletion estimate

1. **Create one shared `src/lib/i18n/timezone.ts` (~45 lines, zero dependencies)** containing:
   - `INDONESIAN_TIME_ZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] as const` and `DEFAULT_TIME_ZONE = 'Asia/Jakarta'`.
   - `TIME_ZONE_LABELS` (`WIB` / `WITA` / `WIT` abbreviations and localized display names).
   - `formatDateStampInTimeZone(date, timeZone)` using a cached `Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })`.
   - `getZonedDateParts(date, timeZone)` using cached `Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date)`.
   - `getZonedWindowBounds(range, timeZone, now)` returning UTC `Date` bounds (`currentStart`, `currentEnd`, `previousStart`, `previousEnd`) and `bucketKeys` for any IANA zone.
2. **Delete duplicated fixed-offset math**:
   - Delete `WIB_OFFSET_MS` and `formatWibDateStamp` body in `src/lib/csv-download.ts:1-5` (keep `formatDateStampInTimeZone` or thin alias if needed, removing manual `+ 7 * 3600_000`).
   - Delete `WIB_OFFSET_MS` and manual UTC-shift math in `src/features/analytics/queries.ts:24, 55-104` (replacing `getJakartaWindowBounds(range, now)` with `getZonedWindowBounds(range, timeZone, now)`).
   - Replace hardcoded `+07:00` in `src/features/dashboard/components/overview/formatters.ts:22` by formatting calendar day buckets via a UTC-anchored `Date` with `timeZone: 'UTC'` (since `bucketKey` `'YYYY-MM-DD'` is already a calendar date in the tenant's zone, formatting `new Date(`${bucketKey}T12:00:00Z`)` with `timeZone: 'UTC'` never shifts across day boundaries regardless of tenant zone!).
   - Fix `src/features/analytics/visitor-hash.ts:8` to rotate the daily HMAC salt on `formatDateStampInTimeZone(new Date(), timeZone)` instead of UTC `toISOString().slice(0, 10)`.
   - Add optional `timeZone: string = JAKARTA_TIME_ZONE` to `createLocaleFormatter(locale, timeZone)` in `src/lib/i18n/format.ts:24-28`.

Net change: deletes ~60 lines of duplicated `WIB_OFFSET_MS` and `+07:00` hacks across 4 files, fixes the `07:00 WIB` `visitorHash` split bug, adds ~45 lines in `src/lib/i18n/timezone.ts`, and unlocks `WIB`/`WITA`/`WIT` support with zero new npm packages.

### Proposed `CODING_STANDARDS.md` updates

`CODING_STANDARDS.md` currently pins `'Asia/Jakarta'` and `UTC+7` in three places (`lines 39, 55, 92`) and leaves database time-bucketing rules undocumented.

**1. Update `CODING_STANDARDS.md:39` (Native `Date` and timezone formatting):**

Current (`CODING_STANDARDS.md:39`):

```markdown
- **Pass native `Date` instances and minimal serialized records across boundaries.** Native `Date` objects pass across React Server Components, `'use cache'`, and Server Actions via React 19 Flight (`$D` encoding), with prices stored as integer IDR. Keep explicit minimal field projections that omit `organizationId` and sensitive columns, never pass custom class instances, `Symbol`s, or non-action functions across boundaries, centralize `timeZone: 'Asia/Jakarta'` in `src/i18n/request.ts` so `NextIntlClientProvider` and `createLocaleFormatter` stay pinned to WIB, and convert `Date` values to ISO-8601 strings at `JSON.stringify` boundaries (API Route Handlers, `localStorage`, and CSV exports).
```

Proposed replacement:

```markdown
- **Pass native `Date` instances and minimal serialized records across boundaries.** Native `Date` objects pass across React Server Components, `'use cache'`, and Server Actions via React 19 Flight (`$D` encoding), with prices stored as integer IDR. Keep explicit minimal field projections that omit `organizationId` and sensitive columns, never pass custom class instances (including `TZDate`, `TZDateMini`, or `Temporal` objects), `Symbol`s, or non-action functions across boundaries. Default platform formatting to `'Asia/Jakarta'` in `src/i18n/request.ts` and `createLocaleFormatter`, accept an explicit IANA `timeZone` (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) for tenant-scoped analytics, reports, and storefront schedules via `Intl.DateTimeFormat` (`formatToParts`) or `use-intl` options rather than fixed millisecond offsets (`7 * 3600_000`), and convert `Date` values to ISO-8601 strings at `JSON.stringify` boundaries (API Route Handlers, `localStorage`, and CSV exports).
```

**2. Update `CODING_STANDARDS.md:55` (`NextIntlClientProvider` timeZone inheritance):**

Current (`CODING_STANDARDS.md:55`):

```markdown
- **Prefer Server Component translated props and scoped `NextIntlClientProvider` leaves.** Keep `messages={null}` on `(dashboard)` and `(marketing)` root layouts, resolve static Server Components directly with `getTranslations` or `createLocaleTranslator`, and pass pre-translated `labels` props (`Option 1`, typed in `labels.ts`) to static dashboard and marketing client controls. Only wrap `NextIntlClientProvider` on interactive form or editor routes (`(auth)` layout, settings, product forms, and `Storefront Editor`), picking only the exact consumed message sub-objects and inheriting `timeZone: 'Asia/Jakarta'` from `src/i18n/request.ts`.
```

Proposed replacement:

```markdown
- **Prefer Server Component translated props and scoped `NextIntlClientProvider` leaves.** Keep `messages={null}` on `(dashboard)` and `(marketing)` root layouts, resolve static Server Components directly with `getTranslations` or `createLocaleTranslator`, and pass pre-translated `labels` props (`Option 1`, typed in `labels.ts`) to static dashboard and marketing client controls. Only wrap `NextIntlClientProvider` on interactive form or editor routes (`(auth)` layout, settings, product forms, and `Storefront Editor`), picking only the exact consumed message sub-objects, inheriting default `timeZone` from `src/i18n/request.ts`, and passing the active `Tenant`'s IANA `timeZone` (`Asia/Jakarta` default) where tenant-local timestamps render.
```

**3. Update `CODING_STANDARDS.md:92` (CSV filename date stamps):**

Current (`CODING_STANDARDS.md:92`):

```markdown
- **Use shared CSV serialization and download utilities.** Serialize CSV exports through `@/lib/csv` (`serializeCsv`, `createCsvStream`, `sanitizeCsvCell`), which provides RFC 4180 quoting, UTF-8 BOM, CRLF line endings, finite `number` and `bigint` negative preservation, and OWASP CWE-1236 formula neutralization. Trigger browser downloads through `@/lib/csv-download` (`triggerCsvDownload`, `formatWibDateStamp`) with `Asia/Jakarta` (`UTC+7`) date-stamped filenames.
```

Proposed replacement:

```markdown
- **Use shared CSV serialization and download utilities.** Serialize CSV exports through `@/lib/csv` (`serializeCsv`, `createCsvStream`, `sanitizeCsvCell`), which provides RFC 4180 quoting, UTF-8 BOM, CRLF line endings, finite `number` and `bigint` negative preservation, and OWASP CWE-1236 formula neutralization. Trigger browser downloads through `@/lib/csv-download` (`triggerCsvDownload`, `formatDateStampInTimeZone`) using the active `Tenant`'s IANA timezone (`'Asia/Jakarta'` default) for date-stamped filenames.
```

**4. Add a PostgreSQL timezone query rule under `## Database and Drizzle` (`CODING_STANDARDS.md:118`):**

```markdown
- **Keep `timestamptz` predicates sargable and validate parameterized SQL time zones.** Store timestamps as `timestamp('...', { mode: 'date', withTimezone: true })`. Filter time windows with UTC `Date` bounds (`col >= start AND col <= end`) so composite B-tree indexes remain usable, and apply `date_trunc('day', col, $tz)` or `AT TIME ZONE $tz` only in `SELECT` / `GROUP BY` projections. Always validate dynamic timezone strings against an explicit IANA allowlist before executing SQL so PostgreSQL never raises SQLSTATE `22023`.
```

---

## Verification and source inventory

### External primary sources

- **IANA Time Zone Database (`tzdb`)**:
  - Indonesian zone declarations (`Asia/Jakarta`, `Asia/Pontianak`, `Asia/Makassar`, `Asia/Jayapura`): `https://raw.githubusercontent.com/eggert/tz/main/asia` (lines 1321-1394)
  - Country-to-zone coordinates and comments (`ID`): `https://raw.githubusercontent.com/eggert/tz/main/zone1970.tab` (lines 174-177)
- **PostgreSQL 12, 16, and 17 Official Documentation**:
  - `date_trunc` (3-arg), `AT TIME ZONE`, `EXTRACT`, `date_add`/`date_subtract`: `https://www.postgresql.org/docs/17/functions-datetime.html`
  - Date/time types, internal UTC storage, and IANA zone resolution: `https://www.postgresql.org/docs/17/datatype-datetime.html`
  - `generate_series` with `timestamptz` and `timezone`: `https://www.postgresql.org/docs/17/functions-srf.html`
  - `pg_timezone_names` system view: `https://www.postgresql.org/docs/17/view-pg-timezone-names.html`
  - Indexes on expressions: `https://www.postgresql.org/docs/17/indexes-expressional.html`
  - Function volatility categories (`IMMUTABLE` vs `STABLE`): `https://www.postgresql.org/docs/17/xfunc-volatility.html`
  - PostgreSQL 12 release notes (3-arg `date_trunc`): `https://www.postgresql.org/docs/12/release-12.html`
  - PostgreSQL 16 release notes (4-arg `generate_series`, `date_add`/`date_subtract`): `https://www.postgresql.org/docs/16/release-16.html`
  - Local PostgreSQL 18.6 execution via `@electric-sql/pglite@0.5.15`: verified `pg_proc.provolatile`, `pg_timezone_names`, `generate_series`, SQLSTATE `22023`, and `EXPLAIN` plans.
- **`@date-fns/tz` and `date-fns`**:
  - npm registry metadata: `https://registry.npmjs.org/@date-fns/tz/latest` (`@date-fns/tz@1.5.0`), `https://registry.npmjs.org/date-fns/latest` (`date-fns@4.4.0`)
  - Package file manifest and sizes: `https://data.jsdelivr.com/v1/packages/npm/@date-fns/tz@1.5.0`
  - Monorepo README & source: `https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/README.md`, `https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/package.json`, `https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/src/tz/index.ts`, `https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/src/tzOffset/index.ts`, `https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/src/tzName/index.ts`, `https://raw.githubusercontent.com/date-fns/date-fns/main/pkgs/tz/src/date/index.d.ts`
  - Published ESM builds inspected for `TZDate.toISOString()` and `TZDateMini`: `https://cdn.jsdelivr.net/npm/@date-fns/tz@1.5.0/date/index.js`, `https://cdn.jsdelivr.net/npm/@date-fns/tz@1.5.0/date/mini.js`
- **Native `Intl` and TC39 `Temporal`**:
  - MDN `Intl.DateTimeFormat.prototype.formatToParts()`: `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/formatToParts`
  - MDN `Temporal` ("Limited availability"): `https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal`
  - MDN Browser Compatibility Data (`Temporal.json`): `https://raw.githubusercontent.com/mdn/browser-compat-data/main/javascript/builtins/Temporal.json`
  - TC39 `proposal-temporal` Stage 4 README & finished proposals: `https://raw.githubusercontent.com/tc39/proposal-temporal/main/README.md`, `https://raw.githubusercontent.com/tc39/proposals/main/finished-proposals.md`
  - Node.js 26.0.0 release notes (`Temporal` enabled by default): `https://nodejs.org/en/blog/release/v26.0.0` (and local `node v26.13.0` execution)
  - Chrome 144 release notes: `https://developer.chrome.com/release-notes/144`
  - Firefox 139 release notes: `https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/139`
  - Safari 27.3 Beta release notes: `https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes.md`
  - Polyfills: `https://registry.npmjs.org/temporal-polyfill/latest` (`1.0.9`), `https://raw.githubusercontent.com/fullcalendar/temporal-polyfill/main/polyfill/README.md`, `https://data.jsdelivr.com/v1/packages/npm/temporal-polyfill@1.0.9`, `https://registry.npmjs.org/@js-temporal/polyfill/latest` (`0.5.1`)

### Local `node_modules/` and repository references

- **React Flight / Next.js 16 / `next-intl` / `use-intl` internals**:
  - `node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-server.node.development.js:2353-2386, 2996, 3038-3040`
  - `node_modules/next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-client.node.development.js:739-741, 3033-3034`
  - `node_modules/next-intl/dist/esm/production/server/react-server/getConfig.js:1`, `getFormatter.js:1`, `getServerFormatter.js:1`, `node_modules/next-intl/dist/esm/production/react-server/NextIntlClientProviderServer.js:1`
  - `node_modules/use-intl/dist/types/core/createFormatter.d.ts:10-25`, `IntlConfig.d.ts:9-16`, `node_modules/use-intl/dist/esm/production/formatters-CJcico0N.js:1`, `initializeConfig-CHgjheii.js:1`
- **MeracikWeb codebase**:
  - `CODING_STANDARDS.md:39, 49, 55, 92, 118`
  - `docs/adr/0004-behavioral-signal-analytics-rebuild.md:3-19`
  - `docs/specs/dashboard-and-analytics.md:14, 157-170`
  - `docs/research/nextjs-react-date-serialization.md:20-45, 75-102`
  - `docs/research/csv-serialization-and-sanitization.md:25, 30`
  - `src/features/analytics/queries.ts:24-104, 147-155, 179-325`
  - `src/features/analytics/types.ts:98-107, 188-233`
  - `src/features/analytics/server.ts:1-8`, `track.ts:54-75`, `visitor-hash.ts:7-17`
  - `src/features/analytics/analytics.spec.ts`, `src/features/analytics/server.spec.ts:15-33, 193-240`, `tests/integration/analytics/dashboard-analytics.spec.ts:66-218`
  - `src/features/dashboard/components/overview/formatters.ts:5-29`, `activity-chart.tsx:53-57, 254`, `kpi-cards.tsx:44-47`, `overview-csv.ts:29-45, 86`, `overview-csv.spec.ts:104-195`, `export-csv-button.tsx:10, 34`
  - `src/features/catalog/products/export-catalog-dialog.tsx:22, 48-50`
  - `src/lib/csv-download.ts:1-17`, `src/lib/i18n/format.ts:5, 24-28`, `src/lib/i18n/format.spec.ts:28-84`, `src/i18n/request.ts:20-42`
  - `src/lib/config/operating-hours.ts:1-107`, `src/features/storefront/blocks/operating-hours.tsx:42-130`, `src/features/storefront/i18n.server.ts:19-38`
  - `src/db/schema/auth.ts:34-57, 95-127`, `src/db/schema/analytics.ts:41-68`
  - `src/lib/i18n/messages/{en,id}/{dashboard,billing,storefront}.json`, `src/emails/subscription-invoice-email.tsx:151-160`
