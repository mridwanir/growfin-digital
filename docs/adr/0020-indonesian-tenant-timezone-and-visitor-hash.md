# 0020. Indonesian Tenant Timezone support and local-midnight Visitor Hash

> Status: Accepted (extends `ADR-0004` and `ADR-0007`)

MeracikWeb persists an allowlisted Indonesian `Tenant Timezone` (`Asia/Jakarta`, `Asia/Makassar`, or `Asia/Jayapura`, defaulting to `Asia/Jakarta`) on `organization`, computes reporting bounds and display strings through native `Intl.DateTimeFormat` and parameterized `use-intl` formatters, keeps PostgreSQL `WHERE` clauses sargable on `timestamptz` while applying 3-argument `date_trunc` or `AT TIME ZONE` only in `SELECT` and `GROUP BY`, and rotates `Visitor Hash` daily salts at midnight in the `Tenant Timezone` instead of UTC midnight.

## Context

`ADR-0004` established daily-rotating `Visitor Hash` analytics (`src/features/analytics/visitor-hash.ts`) and behavioral reporting in `Asia/Jakarta` (`UTC+7`), while `ADR-0007` consolidated tenant records into Better Auth's `organization` table (`src/db/schema/auth.ts`). Four defects prevent clean expansion across Indonesia's three statutory timezones (`WIB`, `WITA`, `WIT`) and degrade accuracy even under `WIB`:

1. **UTC midnight `Visitor Hash` split bug.** `computeVisitorHash` (`src/features/analytics/visitor-hash.ts:8`) derives its daily HMAC salt from `new Date().toISOString().slice(0, 10)`, rotating at `00:00 UTC` (`07:00 WIB`, `08:00 WITA`, `09:00 WIT`). A visitor returning before and after `07:00 WIB` on the same local day receives two distinct hashes, inflating `Unique Daily Visits` and breaking same-day `Acquisition` joins (`ADR-0004`).
2. **Duplicated fixed `UTC+7` arithmetic.** `src/features/analytics/queries.ts:24` and `src/lib/csv-download.ts:1` duplicate `WIB_OFFSET_MS = 7 * 3600_000`, `src/features/dashboard/components/overview/formatters.ts:22` hardcodes `+07:00`, and `src/lib/i18n/format.ts:5` pins `JAKARTA_TIME_ZONE`. Fixed millisecond math fails for `Asia/Makassar` (`+08:00`), `Asia/Jayapura` (`+09:00`), pre-1988 `Asia/Pontianak`, and any future statutory timezone changes.
3. **Hardcoded `WIB` labels.** `Storefront` operating-hours chrome (`src/lib/i18n/messages/*/storefront.json`) and overview CSV headers hardcode `WIB` regardless of merchant location.
4. **SQL index sargability and error mapping.** Wrapping `created_at` in `AT TIME ZONE` inside `WHERE` disables `(organization_id, created_at)` B-tree range scans (`Seq Scan` verified on PostgreSQL 18.6), and passing unvalidated zone strings to PostgreSQL throws `SQLSTATE 22023`, which `src/lib/safe-action.ts` does not map.

## Decision

1. **Persist an allowlisted Indonesian `Tenant Timezone` on `organization`.** Add `timeZone` (`text('time_zone')`) to `organization` in `src/db/schema/auth.ts` constrained by a canonical Zod v4 allowlist (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`, defaulting to `Asia/Jakarta`), exposing `Tenant Timezone` in `GLOSSARY.md` and onboarding/settings flows.
2. **Rotate `Visitor Hash` on the local midnight of the `Tenant Timezone`.** Compute the daily HMAC salt suffix using `formatDateStampInTimeZone(now, tenant.timeZone)` (`YYYY-MM-DD`) so `Unique Daily Visits` and same-day `Acquisition` attribution align with the merchant's local reporting day.
3. **Standardize on native `Intl.DateTimeFormat`, parameterized `use-intl`, and sargable PostgreSQL queries.**
   - Delete all `WIB_OFFSET_MS` and `+07:00` offset arithmetic in favor of one cached `Intl.DateTimeFormat` (`formatToParts` with `hourCycle: 'h23'`) helper in `src/lib/i18n/timezone.ts` (`0 B` added dependencies).
   - Compute UTC `Date` bounds (`currentStart`, `currentEnd`, `previousStart`, `previousEnd`) in TypeScript and filter PostgreSQL with `created_at >= $start AND created_at <= $end` so composite B-tree indexes yield `Bitmap Index Scan` / `Index Scan` plans.
   - Apply PostgreSQL 3-argument `date_trunc('day', created_at, $tz)` (`IMMUTABLE`) or `to_char(created_at AT TIME ZONE $tz, ...)` strictly in `SELECT` and `GROUP BY`, after validating `$tz` against the Indonesian Zod allowlist.
   - Parameterize `createLocaleFormatter(locale, timeZone)` (default `'Asia/Jakarta'`) and derive `Storefront` operating-hours timezone labels (`WIB`, `WITA`, `WIT`) and CSV filename date stamps from `tenant.timeZone`.

## Considered options

- **Fixed millisecond offset constants (`+7/+8/+9 * 3600_000`).** Rejected because manual offset shifts break across regional zones, historical IANA tzdb transitions, and statutory changes, and encourage duplicated sign-inversion bugs.
- **`@date-fns/tz` (`TZDate` / `TZDateMini`).** Rejected because `TZDate.toISOString()` emits `±HH:MM` instead of `'Z'`, causing React 19 Flight (`resolveModel` / `encodeReply`) to skip `$D` Date tagging inside props and degrade `TZDate` to a plain string, while `TZDateMini` strips `.timeZone` back to a plain `Date` on deserialization and violates `CODING_STANDARDS.md` custom-class boundary rules.
- **TC39 `Temporal` (native or polyfill).** Rejected for shared server/client code because Safari `27.3` remains Beta (MDN marks `Temporal` Limited availability, not Baseline), Node deployment runtimes are not pinned to `>= 26`, and client polyfills add `19.1 kB` to `52.1 kB` min+gzip for calculations `Intl.DateTimeFormat` performs natively.
- **Keep `Asia/Jakarta` (`WIB`) hardcoded and keep UTC salt rotation.** Rejected because it shuts out central and eastern Indonesian merchants and preserves the `07:00 WIB` daily visitor split defect.

## Consequences

- Requires a forward Drizzle migration adding `time_zone` (`'Asia/Jakarta'` default) to `organization`, passing `tenant.timeZone` into `computeVisitorHash`, `getTenantAnalyticsMetrics`, CSV download stamps, and `Storefront` operating-hours labels, and parameterizing `WIB` translation strings.
- Retires custom `WIB_OFFSET_MS` helpers and `+07:00` concatenation without adding npm runtime dependencies.
- Preserves composite `(organization_id, created_at)` B-tree index performance on `analytics_events` as data grows across all three Indonesian timezones.
