# CSV serialization and sanitization research report

## Executive summary

MeracikWeb duplicates RFC 4180 CSV cell quoting, formula-injection sanitization (CWE-1236), UTF-8 BOM emission, and browser `Blob` download logic across two feature slices (`src/features/catalog/csv.ts` and `src/features/dashboard/components/overview/overview-csv.ts`, plus `export-catalog-dialog.tsx` and `export-csv-button.tsx`). Both implementations leave gaps against OWASP CSV Injection guidance and corrupt negative numbers when numeric values are coerced to strings before prefix inspection.

Primary-source review of six npm CSV libraries (`csv-stringify`, `papaparse`, `@fast-csv/format`, `d3-dsv`, `@json2csv/plainjs` with `@json2csv/whatwg`, and `export-to-csv`) shows that four omit CWE-1236 formula neutralization completely, one (`papaparse`) contains a regex dot-matching bug that skips multi-line formula payloads containing `\n`, and `csv-stringify` pulls Node `Buffer` polyfills into browser ESM bundles (`80,840` bytes for sync, `172,878` bytes for streaming) while lacking a built-in WHATWG `TransformStream` export.

The smallest maintainable architecture for MeracikWeb is a single zero-dependency isomorphic module in `src/lib/csv.ts` (~50 lines for formatting, sanitization, and `ReadableStream<Uint8Array>` chunking) paired with a browser download helper in `src/lib/csv-download.ts` (or a client helper module). Feature slices keep only domain-specific column mapping, while `CODING_STANDARDS.md` is updated to place CSV serialization and CWE-1236 sanitization under `src/lib/` and document streaming CSV headers if server-side Route Handler exports are introduced in version 2.

---

## Current codebase findings and audit

### 1. Duplicated serialization, sanitization, and download helpers

A search across `src/` confirms that CSV export logic exists in two feature slices, with no shared CSV module under `src/lib/`:

| Responsibility                    | Catalog implementation                                                                                           | Dashboard overview implementation                                                                                                                  |
| :-------------------------------- | :--------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formula & RFC 4180 cell sanitizer | `sanitizeCsvCell` in `src/features/catalog/csv.ts:14-32`                                                         | `sanitizeOverviewCsvCell` in `src/features/dashboard/components/overview/overview-csv.ts:14-32`                                                    |
| Row / document serialization      | `serializeProductsToCsv` in `src/features/catalog/csv.ts:59-107`                                                 | `serializeOverviewReportToCsv` in `src/features/dashboard/components/overview/overview-csv.ts:49-165`                                              |
| UTF-8 BOM & line endings          | `` `\uFEFF${rows.join('\r\n')}` `` (`csv.ts:106`)                                                                | `` `\uFEFF${rows.join('\r\n')}` `` (`overview-csv.ts:164`)                                                                                         |
| Browser `Blob` download trigger   | `triggerCsvDownload` in `src/features/catalog/products/export-catalog-dialog.tsx:52-62`                          | `triggerCsvDownload` in `src/features/dashboard/components/overview/export-csv-button.tsx:24-34`                                                   |
| Filename date stamp               | UTC `new Date().toISOString().slice(0, 10)` (`export-catalog-dialog.tsx:48`)                                     | WIB `UTC+7` shifted `new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10)` (`export-csv-button.tsx:22, 44`)                          |
| Unit and component test coverage  | `src/features/catalog/catalog.spec.ts:603-691`, `src/features/catalog/products/catalog-dialogs.spec.tsx:332-427` | `src/features/dashboard/components/overview/overview-csv.spec.ts:103-225`, `src/features/dashboard/components/dashboard-overview.spec.tsx:672-723` |

`src/features/catalog/index.ts:7-12` re-exports `DEFAULT_CSV_COLUMN_GROUPS`, `sanitizeCsvCell`, and `serializeProductsToCsv` for client consumption. Both `export-catalog-dialog.tsx:1` and `export-csv-button.tsx:1` run purely in the browser (`'use client'`), constructing a `Blob` with `{ type: 'text/csv;charset=utf-8;' }` (`export-catalog-dialog.tsx:53`, `export-csv-button.tsx:25`), creating an object URL, clicking a temporary `<a>` element, and revoking the URL. No Next.js Route Handler under `src/app/api/` currently serves CSV exports, though `docs/specs/dashboard-and-analytics.md:77-78` notes planned version 2 CSV exports for Orders and Customers.

Notice the silent drift between the two download helpers: `export-csv-button.tsx:22, 44` computes the filename date stamp in `Asia/Jakarta` (`UTC+7`), whereas `export-catalog-dialog.tsx:48` uses UTC. Between `00:00` and `06:59 WIB`, exporting both reports on the same morning stamps yesterday's date on the catalog file and today's date on the overview file.

### 2. Audit against RFC 4180, OWASP CSV Injection, and CWE-1236

Both `src/features/catalog/csv.ts:14-32` and `src/features/dashboard/components/overview/overview-csv.ts:14-32` implement the identical cell routine:

```ts
const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/
const NEEDS_QUOTING_REGEX = /[",\n\r]/

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }

  let text = String(value)
  if (FORMULA_PREFIX_REGEX.test(text)) {
    text = `'${text}`
  }

  if (NEEDS_QUOTING_REGEX.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }

  return text
}
```

Checking this code against RFC 4180 (`https://www.rfc-editor.org/rfc/rfc4180`), OWASP CSV Injection (`https://owasp.org/www-community/attacks/CSV_Injection`), and CWE-1236 (`https://cwe.mitre.org/data/definitions/1236.html`) reveals five concrete behaviors and edge cases:

1. **RFC 4180 quoting and line endings are compliant, with one MIME detail.** Per RFC 4180 Section 2 (`https://www.rfc-editor.org/rfc/rfc4180`), records end with `CRLF` (`\r\n`), fields containing commas, double quotes, `CR`, or `LF` are enclosed in double quotes, and embedded double quotes are doubled (`""`). Both serializers emit `\r\n` row delimiters and `\uFEFF` UTF-8 BOM (`catalog/csv.ts:106`, `overview-csv.ts:164`), and `dashboard-overview.spec.tsx:716-717` verifies the resulting `0xEF 0xBB 0xBF` byte prefix. In `Blob` creation (`export-catalog-dialog.tsx:53`, `export-csv-button.tsx:25`), the trailing semicolon in `'text/csv;charset=utf-8;'` is unnecessary; RFC 4180 Section 3 and RFC 7111 Section 5.1 (`https://www.rfc-editor.org/rfc/rfc7111`) define optional parameters as `charset=utf-8` and `header=present` separated by semicolons without a trailing semicolon.
2. **Negative finite numbers are corrupted into text strings.** Because `let text = String(value)` executes before `FORMULA_PREFIX_REGEX.test(text)`, passing any negative JavaScript `number` (such as `-5000`) turns `-5000` into `'-5000`. Spreadsheet tools treat `'-5000` as text rather than a numeric cell. By contrast, `csv-stringify` (`https://raw.githubusercontent.com/adaltas/node-csv/master/packages/csv-stringify/lib/api/index.js:245-248`) and `papaparse` (`https://raw.githubusercontent.com/mholt/PapaParse/master/papaparse.js:377-378`) exempt numeric primitives from formula prefixing because finite JavaScript numbers serialize only to numeric literals (such as `-5000` or `-12.5`) and cannot encode formula calls. String values starting with `-` (such as `"-1+1"` or `"-10+CMD()"`) still require escaping.
3. **Leading `\n` (`0x0A`), full-width characters, and leading spaces before triggers are unguarded.** OWASP CSV Injection (`https://owasp.org/www-community/attacks/CSV_Injection`) explicitly lists `=` , `+`, `-`, `@`, `0x09` (tab), `0x0D` (carriage return), `0x0A` (line feed), and full-width characters (`\uFF1D` `＝`, `\uFF0B` `＋`, `\uFF0D` `－`, `\uFF20` `＠`) as formula triggers. MeracikWeb's `FORMULA_PREFIX_REGEX` omits `\n` at index `0` and the four full-width variants. In addition, some spreadsheet parsers ignore leading ASCII spaces before `=` (for example `" =CMD()"`). Checking leading whitespace before formula characters (`/^[\t\r\n ]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/`) neutralizes `" =1+1"` and `"\n=1+1"` without mutating normal text that begins with ASCII space followed by a letter.
4. **Semicolons (`;`), pipes (`|`), and quotes inside formula payloads do not break cell boundaries.** OWASP warns that untrusted field separators (`,`, `;`) or quotes (`"`, `'`) allow an attacker to terminate a cell and inject a formula into the next cell if quoting is absent (`https://owasp.org/www-community/attacks/CSV_Injection`). MeracikWeb uses `,` as the delimiter (`serializeProductsToCsv` line 82, `encodeCsvRow` line 46) and wraps any cell containing `"` or `,` or `\n` or `\r` in double quotes while doubling `"` (`=1+2";=1+2` becomes `"'=1+2"";=1+2"`). Pipe (`|`) and semicolon (`;`) are ordinary text in comma-separated CSV; notably, `formatVariantsSummary` in `src/features/catalog/csv.ts:50` joins variant groups with `"; "`, so changing the delimiter to `;` would conflict with existing product variant summaries.
5. **Prepending `'` vs `\t` inside quotes (Excel save-and-reopen tradeoff).** Both OWASP (`https://owasp.org/www-community/attacks/CSV_Injection`) and CWE-1236 (`https://cwe.mitre.org/data/definitions/1236.html`) state that no single sanitization method is safe for every spreadsheet editor and programmatic consumer. Microsoft Excel can strip a leading `'` or outer quotes if a user saves and re-opens the CSV file, whereas prefixing `\t` inside quotes (`"\t=1+2"`) resists Excel re-saving at the cost of leaving a literal tab character in the cell value. For MeracikWeb's human-viewed catalog and analytics exports, prefixing `'` (the current contract verified in `catalog.spec.ts:610-615` and `overview-csv.spec.ts:220-223`) remains the pragmatic default because it preserves clean display without visible leading tabs in Google Sheets, Apple Numbers, and LibreOffice Calc, while avoiding complex re-encoding.

---

## Primary-source comparison of CSV libraries vs shared internal serializer

Every candidate library below was verified against its npm registry manifest, official documentation, and upstream source code.

### 1. Summary matrix

| Candidate                                | Latest npm version | Runtime deps                                 | TypeScript types                     | Native CWE-1236 formula escaping                                                                                                                | Default EOL & BOM                                                                         | Browser ESM & streaming                                                                                                                            | Unpacked / minified size                                                                                         |
| :--------------------------------------- | :----------------- | :------------------------------------------- | :----------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| `csv-stringify`                          | `6.9.0`            | `0`                                          | Built-in (`index.d.ts`, `sync.d.ts`) | Yes (`escape_formulas: true`), checks `= + - @ \t \r` and full-width; exempts `number`/`bigint` on `-`; misses `\n` and leading spaces          | `\n` default (needs `record_delimiter: 'windows'`), `bom: false` default, trailing EOL on | Browser Rollup ESM (`dist/esm/sync.js` `80,840` B, `dist/esm/index.js` `172,878` B); Node `stream.Transform`, no built-in WHATWG `TransformStream` | `963,217` B unpacked                                                                                             |
| `papaparse`                              | `5.7.1`            | `0`                                          | External (`@types/papaparse@5.5.2`)  | Partial (`escapeFormulae: true`), exempts `number`/`bigint`/`boolean`; **bug: `/^[=+\-@\t\r].*$/` returns `false` on multi-line `\n` payloads** | `\r\n` default, no BOM option in `unparse`                                                | Sync `unparse` in browser & Node; no streaming `unparse` API                                                                                       | `19,012` B `papaparse.min.js`, `273,567` B unpacked                                                              |
| `@fast-csv/format`                       | `5.0.8`            | `0` (Node `stream`)                          | Built-in                             | None (`FieldFormatter.ts` quotes/escapes delimiter, quote, `\r`, `\n` only)                                                                     | `\n` default, `writeBOM: false` default                                                   | Node `stream.Transform` only; no browser ESM build or WHATWG stream                                                                                | `40,107` B unpacked                                                                                              |
| `d3-dsv`                                 | `3.0.2`            | `3` (`rw`, `commander`, `iconv-lite`)        | External (`@types/d3-dsv@3.0.7`)     | None (`src/dsv.js` quotes delimiter, `"`, `\n`, `\r` only)                                                                                      | Hardcoded `\n`, no BOM option                                                             | Sync string formatting in browser & Node; no streaming                                                                                             | `27,988` B unpacked                                                                                              |
| `@json2csv/plainjs` + `@json2csv/whatwg` | `7.0.8`            | `@json2csv/formatters`, `@streamparser/json` | Built-in                             | None (`stringExcel` formats every value as `"=""val"""`, breaking clean columns)                                                                | Platform EOL, `withBOM: false` default                                                    | Native WHATWG `TransformStream` (`@json2csv/whatwg`) + sync `Parser` (`@json2csv/plainjs`)                                                         | `140,672` B (`plainjs`) + `61,679` B (`whatwg`) + `51,564` B (`formatters`) + `490,494` B (`@streamparser/json`) |
| `export-to-csv`                          | `1.5.0`            | `0`                                          | Built-in                             | Optional (`escapeFormulas: false` default; `/^[=+\-@\t\r]/` on strings only)                                                                    | `\r\n` hardcoded, `useBom: true` default                                                  | Sync string / `Blob` / `window` download; no streaming; author notes non-compliance and 7-year maintenance gap                                     | `28,550` B unpacked                                                                                              |
| Shared `src/lib/csv.ts`                  | Internal           | `0`                                          | Native TS                            | Full (`= + - @ \t \r \n`, full-width `\uFF1D \uFF0B \uFF0D \uFF20`, optional leading spaces, exempts finite `number`/`bigint`)                  | `\r\n` default, `\uFEFF` BOM default                                                      | Sync string + Web `ReadableStream<Uint8Array>` (`TextEncoder`), works identically in browser and Next.js 16 Route Handlers                         | ~50 lines (~1 KB source)                                                                                         |

### 2. Detailed library verification

#### `csv-stringify` (`6.9.0`)

- **Primary sources:** npm manifest (`https://registry.npmjs.org/csv-stringify/latest`), docs (`https://csv.js.org/stringify/`, `https://csv.js.org/stringify/options/escape_formulas/`, `https://csv.js.org/stringify/options/bom/`, `https://csv.js.org/stringify/options/record_delimiter/`), and source (`https://raw.githubusercontent.com/adaltas/node-csv/master/packages/csv-stringify/lib/api/index.js`, `lib/index.js`, `lib/sync.js`, `rollup.config.js`).
- **Behavior:** Actively maintained with zero runtime dependencies and built-in TypeScript declarations (`lib/index.d.ts:130-133` types `escape_formulas: boolean`). In `lib/api/index.js:239-260`, `escape_formulas: true` checks `value[0]` against `-` (skipping `typeof field === 'number' || typeof field === 'bigint'`), `=`, `+`, `@`, `\t`, `\r`, and full-width `\uFF1D`, `\uFF0B`, `\uFF0D`, `\uFF20`. It does not check `\n` at index `0` or leading ASCII spaces before `=`.
- **Browser and streaming constraints:** `lib/api/index.js:5` constructs `const bom_utf8 = Buffer.from([239, 187, 191])`. Because of that `Buffer` reference and Node `stream.Transform` inheritance, `rollup.config.js:29-34, 65-69` bundles `rollup-plugin-node-globals` and `rollup-plugin-node-builtins` into both `dist/esm/index.js` (`172,878` bytes) and `dist/esm/sync.js` (`80,840` bytes, per GitHub API `contents/packages/csv-stringify/dist/esm`). It has no native WHATWG `TransformStream` export (`test/api.web_stream.js:1-24` is skipped); Next.js Route Handlers must wrap `Stringifier` with `Readable.toWeb()` or `Duplex.toWeb()` from `node:stream` (`https://nodejs.org/api/stream.html`).

#### `papaparse` (`5.7.1`)

- **Primary sources:** npm manifest (`https://registry.npmjs.org/papaparse/latest`), `@types/papaparse` manifest (`https://registry.npmjs.org/@types/papaparse/latest`), docs (`https://www.papaparse.com/docs`), and source (`https://raw.githubusercontent.com/mholt/PapaParse/master/papaparse.js:173-405`).
- **Behavior and verified bug:** `Papa.unparse(data, { escapeFormulae: true })` sets `_escapeFormulae = /^[=+\-@\t\r].*$/` (`papaparse.js:292`) and exempts `number`, `bigint`, and `boolean` primitives (`papaparse.js:377-378`). Because JavaScript's `.` does not match `\n` without the `/s` flag, `/^[=+\-@\t\r].*$/.test('=1+1\n2')` evaluates to `false`. Any attacker-controlled multi-line product name or description starting with `=1+1\n2` bypasses `escapeFormulae: true` unless the caller overrides `escapeFormulae` with a custom `RegExp`.
- **Additional gaps:** `unparse` has no built-in BOM option, no streaming writer (streaming is implemented only for `parse`), quotes every value with leading or trailing spaces (`papaparse.js:392-393`), and ships no TypeScript declarations in the main package.

#### `@fast-csv/format` (`5.0.8`)

- **Primary sources:** npm manifest (`https://registry.npmjs.org/@fast-csv/format/latest`), docs (`https://c2fo.github.io/fast-csv/docs/formatting/options/`), and source (`https://raw.githubusercontent.com/C2FO/fast-csv/main/packages/format/src/formatter/FieldFormatter.ts`, `RowFormatter.ts`, `CsvFormatterStream.ts`, `FormatterOptions.ts`).
- **Behavior:** Actively maintained Node `stream.Transform` formatter with built-in TypeScript types and `writeBOM: true` support (`FormatterOptions.ts:47, 51`). However, `FieldFormatter.ts:43-59` performs zero CWE-1236 formula escaping, `CsvFormatterStream.ts:1` imports Node `stream.Transform` directly (no browser ESM build or Web Stream export), and `rowDelimiter` defaults to `'\n'`.

#### `d3-dsv` (`3.0.2`)

- **Primary sources:** npm manifest (`https://registry.npmjs.org/d3-dsv/latest`), `@types/d3-dsv` manifest (`https://registry.npmjs.org/@types/d3-dsv/latest`), docs (`https://d3js.org/d3-dsv`), and source (`https://raw.githubusercontent.com/d3/d3-dsv/main/src/dsv.js`).
- **Behavior:** Although `src/dsv.js` is small, the npm package declares three runtime `dependencies` (`rw`, `commander`, `iconv-lite`) for its CLI binaries, requires external `@types/d3-dsv` for TypeScript, hardcodes `"\n"` instead of RFC 4180 `"\r\n"` (`dsv.js:110-124`), has no BOM or streaming support, performs zero CWE-1236 formula sanitization (`dsv.js:126-131`), and uses `new Function` in `parse` (`dsv.js:8`, requiring `unsafe-eval` CSP per `https://d3js.org/d3-dsv#dsv_parse`).

#### `@json2csv/plainjs` (`7.0.8`) and `@json2csv/whatwg` (`7.0.8`)

- **Primary sources:** npm manifests (`https://registry.npmjs.org/@json2csv/plainjs/latest`, `https://registry.npmjs.org/@json2csv/whatwg/latest`, `https://registry.npmjs.org/@json2csv/formatters/latest`, `https://registry.npmjs.org/@streamparser/json/latest`), docs (`https://juanjodiaz.github.io/json2csv/`), and source (`https://raw.githubusercontent.com/juanjoDiaz/json2csv/main/packages/whatwg/src/TransformStream.ts`, `packages/plainjs/src/Parser.ts`, `packages/formatters/src/stringExcel.ts`, `packages/formatters/src/stringQuoteOnlyIfNecessary.ts`).
- **Behavior:** `@json2csv/whatwg` provides a clean WHATWG `TransformStream` and `withBOM: true`. However, it brings `@json2csv/plainjs`, `@json2csv/formatters`, and `@streamparser/json` (`490,494` bytes unpacked) even when converting flat arrays, and `@json2csv/formatters` includes no formula-injection sanitizer. Its `stringExcel` formatter (`packages/formatters/src/stringExcel.ts:4-6`) wraps every string as `"=""value"""` (an Excel text-preservation trick that breaks plain values and fails RFC 4180 numeric inference), rather than neutralizing CWE-1236 triggers.

#### `export-to-csv` (`1.5.0`)

- **Primary sources:** npm manifest (`https://registry.npmjs.org/export-to-csv/latest`), README (`https://raw.githubusercontent.com/alexcaza/export-to-csv/main/README.md`), and source (`https://raw.githubusercontent.com/alexcaza/export-to-csv/main/lib/config.ts`, `lib/generator.ts`, `lib/helpers.ts`).
- **Behavior:** Includes `useBom: true`, `endOfLine = '\r\n'`, and `escapeFormulas` (default `false`, checking `/^[=+\-@\t\r]/` on strings in `lib/helpers.ts:127-137`). However, the author explicitly states in `README.md` that it _"was not originally designed to be fully CSV compliant"_ and had a ~7-year gap between updates, `quoteStrings` defaults to `true` (wrapping all strings in quotes), `addHeaders`/`addBody` strip trailing delimiters via `.slice(0, -1)` (`lib/helpers.ts:82, 102`), `formatData` throws on non-primitive values (`lib/helpers.ts:199-205`), and it offers no streaming API.

---

## Minimal shared internal serializer design

Writing a shared utility in `src/lib/csv.ts` avoids external bundle bloat, fixes every CWE-1236 edge case we audited, and supports both client-side `Blob` downloads and Next.js 16 streaming Route Handlers using standard Web APIs (`ReadableStream`, `TextEncoder`) with zero Node-only polyfills.

### 1. Core cell sanitizer and row/document serializer (`src/lib/csv.ts`)

```ts
const FORMULA_PREFIX_REGEX = /^[\t\r\n ]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/
const NEEDS_QUOTING_REGEX = /[",\n\r]/
const UTF8_BOM = '\uFEFF'

export interface SerializeCsvOptions {
  bom?: boolean
  escapeFormulas?: boolean
  lineEnding?: '\r\n' | '\n'
}

export function sanitizeCsvCell(
  value: unknown,
  options: { escapeFormulas?: boolean } = {},
): string {
  if (value === null || value === undefined) {
    return ''
  }

  const escapeFormulas = options.escapeFormulas ?? true
  const isNumericPrimitive =
    (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'bigint'

  let text = String(value)
  if (escapeFormulas && !isNumericPrimitive && FORMULA_PREFIX_REGEX.test(text)) {
    text = `'${text}`
  }

  if (NEEDS_QUOTING_REGEX.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }

  return text
}

export function encodeCsvRow(
  cells: readonly unknown[],
  options?: { escapeFormulas?: boolean },
): string {
  return cells.map(cell => sanitizeCsvCell(cell, options)).join(',')
}

export function serializeCsv(
  rows: Iterable<readonly unknown[]>,
  options: SerializeCsvOptions = {},
): string {
  const { bom = true, escapeFormulas = true, lineEnding = '\r\n' } = options
  const encodedRows: string[] = []

  for (const row of rows) {
    encodedRows.push(encodeCsvRow(row, { escapeFormulas }))
  }

  const body = encodedRows.join(lineEnding)
  return bom ? `${UTF8_BOM}${body}` : body
}
```

Key design properties:

- **Zero-allocation streaming path:** For Next.js 16 Route Handlers (`node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md:403-441`, `https://nextjs.org/docs/app/getting-started/route-handlers`), a 20-line helper converts any synchronous or asynchronous `Iterable<readonly unknown[]>` (such as a batched Drizzle cursor or generator) into a `ReadableStream<Uint8Array>`:

```ts
export function createCsvStream(
  rows: Iterable<readonly unknown[]> | AsyncIterable<readonly unknown[]>,
  options: SerializeCsvOptions = {},
): ReadableStream<Uint8Array> {
  const { bom = true, escapeFormulas = true, lineEnding = '\r\n' } = options
  const encoder = new TextEncoder()
  const iterator =
    Symbol.asyncIterator in rows ? rows[Symbol.asyncIterator]() : rows[Symbol.iterator]()

  let sentBom = !bom
  let isFirstRow = true

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await iterator.next()
      if (done) {
        if (!sentBom) {
          controller.enqueue(encoder.encode(UTF8_BOM))
        }
        controller.close()
        return
      }

      const prefix = `${sentBom ? '' : UTF8_BOM}${isFirstRow ? '' : lineEnding}`
      sentBom = true
      isFirstRow = false
      controller.enqueue(encoder.encode(`${prefix}${encodeCsvRow(value, { escapeFormulas })}`))
    },
    async cancel() {
      await iterator.return?.()
    },
  })
}
```

- **Why this beats external dependencies here:**
  - `src/lib/csv.ts` is ~65 lines of pure TypeScript with zero runtime dependencies, zero `Buffer` polyfills in client bundles, and full TypeScript strictness without `@types/*` drift.
  - It handles multi-line `\n` payloads, leading `\n`, leading spaces before formula triggers, full-width formula characters (`＝`, `＋`, `－`, `＠`), and negative numeric primitives (`-5000` stays `-5000`, while `"-1+1"` becomes `'-1+1`).
  - `overview-csv.ts` emits blank separator lines (`''`, `overview-csv.ts:74, 112, 126, 144`) between report sections; passing `[]` to `encodeCsvRow([])` yields `''`, matching the current output byte-for-byte for non-negative inputs.
  - Note on `overview-csv.ts:45-162`: `formatSignedDelta` returns strings (`"+25%"`, `"-25%"`), so string values starting with `+` or `-` remain prefixed (`'+25%`, `'-25%`), matching existing tests (`overview-csv.spec.ts:124-128`).

### 2. Shared browser download helper and filename consistency

Both `src/features/catalog/products/export-catalog-dialog.tsx:52-62` and `src/features/dashboard/components/overview/export-csv-button.tsx:24-34` duplicate `triggerCsvDownload`. Moving it to `src/lib/csv-download.ts` (or a `'use client'` / DOM-safe helper under `src/lib/`) eliminates both copies and standardizes the MIME header (`'text/csv;charset=utf-8'`, without the stray trailing semicolon) and WIB date stamp (`export-csv-button.tsx:22, 44`).

### 3. Next.js 16 Route Handler pattern for future server exports

MeracikWeb currently exports catalogs and overview reports client-side because `products` and `metrics` are already loaded on the page (`export-catalog-dialog.tsx:64-121`, `export-csv-button.tsx:59-83`). When version 2 adds large server-side exports (such as Orders and Customers from `docs/specs/dashboard-and-analytics.md:77-78` or catalogs exceeding a few thousand rows), Route Handlers under `src/app/api/` should follow Next.js 16 Route Handler conventions (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md:403-441`, `https://nextjs.org/docs/app/getting-started/route-handlers`), RFC 4180 (`https://www.rfc-editor.org/rfc/rfc4180`), and RFC 6266 (`https://www.rfc-editor.org/rfc/rfc6266`, `https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition`):

1. Authenticate and resolve tenant ownership inside the Route Handler before opening the database stream.
2. Return `new Response(createCsvStream(rowBatches), { headers })` instead of `NextResponse.json`.
3. Set response headers:
   - `Content-Type: text/csv; charset=utf-8; header=present` (or `text/csv; charset=utf-8`)
   - `Content-Disposition: attachment; filename="orders-2026-12-02.csv"; filename*=UTF-8''orders-2026-12-02.csv` (RFC 6266 Section 4.3 / MDN compatibility recommendation when filenames may contain non-ASCII tenant slugs)
   - `X-Content-Type-Options: nosniff` (prevents browsers from MIME-sniffing CSV content)
   - `Cache-Control: private, no-store` (prevents shared proxies from caching tenant-private exports; note Next.js 16 Cache Components keeps Route Handlers that access cookies/headers/DB dynamic at request time)

---

## Maintenance cost, blast radius, and `CODING_STANDARDS.md` evaluation

### 1. Blast radius and maintenance cost of keeping the current code

Existing unit tests in `catalog.spec.ts:603-620` and `overview-csv.spec.ts:167-224` verify the current regex, not whether it is maintainable. Keeping two copies of `FORMULA_PREFIX_REGEX`, `NEEDS_QUOTING_REGEX`, cell sanitization, and `triggerCsvDownload` creates concrete ongoing risk:

- **Security patch drift:** Any fix to CWE-1236 rules (such as adding `\n`, full-width triggers, leading-space guards, or exempting negative finite numbers) requires editing two unrelated feature slices today, and any new export (Orders, Customers) will copy-paste a third copy.
- **Silent behavioral divergence:** `export-catalog-dialog.tsx:48` already drifted from `export-csv-button.tsx:44` on UTC vs WIB filename dating, and `overview-csv.ts:45` wraps `sanitizeOverviewCsvCell` in `encodeCsvRow` while `catalog/csv.ts:82, 103` repeats `.map(sanitizeCsvCell).join(',')` inline.
- **Test duplication cost:** Consolidating sanitization and RFC 4180 quoting into `src/lib/csv.ts` moves edge-case security assertions to `src/lib/csv.spec.ts`, letting `catalog.spec.ts` and `overview-csv.spec.ts` test only domain column mapping, localization, and metric exclusion invariants.

### 2. Proposed updates to `CODING_STANDARDS.md`

1. **Add `csv.ts` (and `csv-download.ts`) to shared utilities in `CODING_STANDARDS.md:26`:**
   - Current text (`CODING_STANDARDS.md:26`): `Keep src/lib/ for infrastructure adapters and shared utilities only. (auth/, email/, storage/, env.ts, utils.ts). Feature-specific logic belongs in src/features/<name>/.`
   - Proposed addition: List `csv.ts` (and `csv-download.ts`) explicitly under `src/lib/`, and state that feature slices must never define local RFC 4180 quoting, BOM emission, CWE-1236 formula escaping, or `Blob` download triggers. Feature modules own only domain row mapping and localized column headers.
2. **Add a short `CSV export and CWE-1236 sanitization` standard rule:**
   - Require all CSV exports to use `serializeCsv` / `createCsvStream` from `@/lib/csv` with UTF-8 BOM (`\uFEFF`), `CRLF` (`\r\n`) row endings, RFC 4180 quoting, and CWE-1236 formula neutralization on non-numeric values starting with `=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, their full-width equivalents (`\uFF1D`, `\uFF0B`, `\uFF0D`, `\uFF20`), or leading ASCII spaces followed by those formula triggers. Exempt finite `number` and `bigint` primitives so negative numbers remain numeric.
3. **Clarify `Route handlers serve external consumers only` (`CODING_STANDARDS.md:56-68`) for binary/file download endpoints:**
   - Current text (`CODING_STANDARDS.md:67`): `Validate request bodies with Zod, verify cryptographic signatures on webhooks, and return typed responses using NextResponse.json.`
   - Proposed relaxation/addition: Permit streaming file-export Route Handlers (when dataset size or memory budget outgrows client-side `Blob` export) to return `new Response(stream, { headers })` using Web `ReadableStream<Uint8Array>`, requiring authentication, tenant scoping, `Content-Type: text/csv; charset=utf-8`, RFC 6266 `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`.

---

## References

- RFC 4180 (CSV Format and `text/csv` MIME Type): `https://www.rfc-editor.org/rfc/rfc4180`
- RFC 7111 (URI Fragment Identifiers for `text/csv`, updating RFC 4180): `https://www.rfc-editor.org/rfc/rfc7111`
- RFC 6266 (`Content-Disposition` Header Field): `https://www.rfc-editor.org/rfc/rfc6266`
- MDN `Content-Disposition` Reference: `https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Disposition`
- OWASP CSV Injection: `https://owasp.org/www-community/attacks/CSV_Injection`
- MITRE CWE-1236 (Improper Neutralization of Formula Elements in a CSV File): `https://cwe.mitre.org/data/definitions/1236.html`
- Next.js 16 Route Handlers documentation: `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` and `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` (`https://nextjs.org/docs/app/getting-started/route-handlers`)
- Node.js Stream API (`Readable.toWeb` / `Duplex.toWeb`): `https://nodejs.org/api/stream.html`
- `csv-stringify` (`6.9.0`): `https://registry.npmjs.org/csv-stringify/latest`, `https://csv.js.org/stringify/`, `https://csv.js.org/stringify/options/escape_formulas/`, `https://raw.githubusercontent.com/adaltas/node-csv/master/packages/csv-stringify/lib/api/index.js`, `https://raw.githubusercontent.com/adaltas/node-csv/master/packages/csv-stringify/rollup.config.js`
- `papaparse` (`5.7.1`) and `@types/papaparse` (`5.5.2`): `https://registry.npmjs.org/papaparse/latest`, `https://registry.npmjs.org/@types/papaparse/latest`, `https://www.papaparse.com/docs`, `https://raw.githubusercontent.com/mholt/PapaParse/master/papaparse.js`
- `@fast-csv/format` (`5.0.8`): `https://registry.npmjs.org/@fast-csv/format/latest`, `https://c2fo.github.io/fast-csv/docs/formatting/options/`, `https://raw.githubusercontent.com/C2FO/fast-csv/main/packages/format/src/formatter/FieldFormatter.ts`, `https://raw.githubusercontent.com/C2FO/fast-csv/main/packages/format/src/CsvFormatterStream.ts`
- `d3-dsv` (`3.0.2`) and `@types/d3-dsv` (`3.0.7`): `https://registry.npmjs.org/d3-dsv/latest`, `https://registry.npmjs.org/@types/d3-dsv/latest`, `https://d3js.org/d3-dsv`, `https://raw.githubusercontent.com/d3/d3-dsv/main/src/dsv.js`
- `@json2csv/plainjs` (`7.0.8`), `@json2csv/whatwg` (`7.0.8`), `@json2csv/formatters` (`7.0.8`), `@streamparser/json` (`0.0.26`): `https://registry.npmjs.org/@json2csv/plainjs/latest`, `https://registry.npmjs.org/@json2csv/whatwg/latest`, `https://juanjodiaz.github.io/json2csv/`, `https://raw.githubusercontent.com/juanjoDiaz/json2csv/main/packages/whatwg/src/TransformStream.ts`, `https://raw.githubusercontent.com/juanjoDiaz/json2csv/main/packages/formatters/src/stringExcel.ts`
- `export-to-csv` (`1.5.0`): `https://registry.npmjs.org/export-to-csv/latest`, `https://raw.githubusercontent.com/alexcaza/export-to-csv/main/README.md`, `https://raw.githubusercontent.com/alexcaza/export-to-csv/main/lib/helpers.ts`, `https://raw.githubusercontent.com/alexcaza/export-to-csv/main/lib/generator.ts`
