# SSRF fetch defense and IP validation research report

## Executive summary

MeracikWeb's only server-side fetcher that touches user-supplied URLs lives in `src/features/generator/maps-url.ts` (787 lines), backed by 314 lines of unit tests in `src/features/generator/maps-url.spec.ts` and 387 lines of integration tests in `tests/integration/generator/maps-url.spec.ts`. Although `expandMapsUrlSafely()` already combines `redirect: 'manual'`, hostname allowlisting, and `undici` `Agent({ connect: { lookup } })` DNS pinning, auditing the implementation against primary Node.js, `undici`, IANA, WHATWG, and npm sources reveals four actionable findings:

1. **Legacy `http.Agent` SSRF packages (`ssrf-req-filter`, `request-filtering-agent`) and string-only validators (`ssrfcheck`) do not work safely with `undici` v8 or global `fetch()`.** Both `ssrf-req-filter` (`1.1.1`) and `request-filtering-agent` (`3.3.1`) subclass Node's `http.Agent` and `https.Agent`, which `undici` (`^8.14.0`) and Node's built-in `fetch` ignore (`dispatcher` is required instead). `ssrfcheck` (`1.4.0`) has zero DNS-rebinding protection and shipped an IPv4-mapped IPv6 regex bypass (`CVE-2026-43929`) caused by WHATWG `URL` hex normalization. `cacheable-lookup` (`7.0.0`) caches DNS via `dns.resolve4`/`resolve6` rather than filtering IPs.
2. **All current `ipaddr.js`-based filters require manual guards for IPv4-compatible IPv6 (`::/96`) and non-`2000::/3` space.** In `ipaddr.js` (`2.5.0` on npm, `3.0.0` on GitHub `main`), `IPv6.SpecialRanges` omits `::/96`, causing hex-normalized addresses such as `::7f00:1` to return `.range() === 'unicast'` (`GHSA-rgm6-h343-49v3`, disclosed November 2026). Pairing `ipaddr.js` with `undici` remains viable only with an explicit `2000::/3` check.
3. **`node:net` `BlockList` eliminates all 166 lines of hand-rolled IP/CIDR bit-math in `maps-url.ts:236-401` with zero new dependencies.** `net.BlockList` natively translates IPv4-mapped IPv6 (`::ffff:127.0.0.1` and `::ffff:7f00:1`) against IPv4 subnet rules and runs in native C++/V8. Relying solely on `BlockList.PRIVATE_RANGES` (added in Node `26.8.0`) is insufficient because it omits CGNAT (`100.64.0.0/10`), `0.0.0.0/8`, `::/96`, NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`), Teredo (`2001::/32`), 6to4 (`2002::/16`), multicast, and documentation prefixes. Populating `new net.BlockList()` with explicit `addSubnet()` calls works across Node `15+` through `26.13.0`, fixes four IPv6 range omissions in `maps-url.ts` (including Teredo `2001::/32` and RFC 6145 `::ffff:0:0:0/96`), and cuts ~125 lines of custom bit-math.
4. **Reordering `places-client.ts` to call `mapstools.googleapis.com/v1:resolveMapsUrls` before `expandMapsUrlSafely()` removes most outbound SSRF exposure.** Today `lookupParsedUrlBusiness()` (`src/features/generator/places-client.ts:521-546`) expands `maps.app.goo.gl` and `?cid=` links locally before calling `ResolveMapsUrls`. Calling the $0 Google `ResolveMapsUrls` endpoint first eliminates outbound redirect chasing for `maps.app.goo.gl` and `maps.google.com` links whenever the Maps Tools API is enabled, keeping `expandMapsUrlSafely()` only as a fallback for `goo.gl/maps`, `g.page`, `maps.google.co.id`, or disabled Maps Tools quotas.

---

## Current codebase SSRF surface and standards baseline

### Inventory of outbound HTTP callers

A repository-wide search across `src/` for `fetch(`, `undici`, `node:http`, and `node:https` shows five outbound HTTP clients, only one of which connects to hostnames derived from user input:

| Module                                                    | Target hosts                                                            | Client mechanism                                   | User-controlled URL?                           |
| :-------------------------------------------------------- | :---------------------------------------------------------------------- | :------------------------------------------------- | :--------------------------------------------- |
| `src/features/generator/maps-url.ts:605,728-732`          | Allowlisted Google Maps & shortener hosts (`GOOGLE_MAPS_ALLOWED_HOSTS`) | `undici.fetch` + `undici.Agent` (`connect.lookup`) | Yes (short links and redirect `Location` hops) |
| `src/features/generator/places-client.ts:174,300,360,410` | Fixed `places.googleapis.com`, `mapstools.googleapis.com`               | Global `fetch` (accepts `fetchFn` override)        | No (only path/body parameters)                 |
| `src/features/generator/openai.ts:185`                    | Fixed `OPENAI_RESPONSES_API_URL`                                        | Global `fetch`                                     | No                                             |
| `src/features/billing/midtrans-client.ts:53,87`           | Fixed Midtrans API base URL                                             | Global `fetch`                                     | No                                             |
| `src/lib/email/resend.ts` and `src/lib/storage/s3.ts`     | Resend API and S3 endpoint from `env`                                   | Vendor SDKs                                        | No                                             |

Additional callers in `src/features/analytics/client.ts:43`, `src/features/auth/components/onboarding-wizard.tsx:355`, `src/features/auth/components/onboarding-step-two.tsx:454`, `src/features/dashboard/components/catalog-retry-banner.tsx:30`, `src/features/dashboard/components/settings/plan-billing-tab.tsx:189,363`, and `src/lib/storage/client.ts:17,37` issue browser `fetch()` requests to relative app routes.

### Runtime and standards constraints

- **Node.js and Undici versions**: `package.json:55` declares `"undici": "^8.14.0"` (`node_modules/undici/package.json:3` is `8.14.0`, `engines.node >= 22.19.0`), `package.json:69` targets `"@types/node": "^26"`, and the workspace Node runtime is `v26.13.0` (bundling `undici` `8.12.2`).
- **Next.js 16 runtime**: `next.config.ts:15` enables `cacheComponents: true`. Per `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/runtime.md:19-24`, Next.js 16 deprecates the Edge Runtime and disallows `export const runtime` route segment overrides when `cacheComponents` is enabled. All server-only handlers (`src/app/api/onboarding/resolve-maps-link/route.ts`, `src/features/generator/server.ts`) run exclusively on the Node.js runtime, so `node:net`, `node:dns`, and `undici` APIs are always available.
- **Client/server isolation**: `src/features/generator/generator.spec.ts:393-398` asserts that the client barrel `src/features/generator/index.ts` does not expose `expandMapsUrlSafely`. `maps-url.ts:721-725` dynamically imports `undici` and `node:dns` inside `expandMapsUrlSafely()` so pure URL parsers remain runtime-agnostic.
- **Missing rules in `CODING_STANDARDS.md`**: `CODING_STANDARDS.md` covers CSV injection (`line 67`), email URL sanitization (`line 69`), and route handlers (`lines 52-63`), but has zero rules covering outbound HTTP SSRF defense, `undici` dispatchers vs `http.Agent`, or banning hand-rolled IP/CIDR bit-math.

---

## IP representation, special ranges, and parser differentials

### IANA special-purpose ranges and tunneling prefixes

Per the IANA IPv4 Special-Purpose Address Registry (`https://www.iana.org/assignments/iana-ipv4-special-registry/iana-ipv4-special-registry-1.csv`), IANA IPv6 Special-Purpose Address Registry (`https://www.iana.org/assignments/iana-ipv6-special-registry/iana-ipv6-special-registry-1.csv`), and OWASP SSRF Prevention Cheat Sheet, an outbound SSRF filter must block all non-globally-reachable addresses plus IPv4/IPv6 translation and tunneling blocks that can smuggle internal IPv4 endpoints:

| Address block                                                                                          | Purpose / RFC                                                  | `maps-url.ts` (`lines 258-375`)                 | `net.BlockList.PRIVATE_RANGES` (Node `26.8+`)               | `ipaddr.js` (`2.5.0`) `.range()`                                          | Notes                                                                          |
| :----------------------------------------------------------------------------------------------------- | :------------------------------------------------------------- | :---------------------------------------------- | :---------------------------------------------------------- | :------------------------------------------------------------------------ | :----------------------------------------------------------------------------- |
| `0.0.0.0/8`                                                                                            | "This network" (RFC 791, RFC 1122)                             | Blocked (`line 260`)                            | **Allowed** (`false`)                                       | `'unspecified'`                                                           | Reaches localhost on Linux; must block.                                        |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`                                                        | RFC 1918 Private-Use                                           | Blocked (`lines 260,269,278`)                   | Blocked                                                     | `'private'`                                                               | Standard internal LANs.                                                        |
| `100.64.0.0/10`                                                                                        | Shared Address Space / CGNAT (RFC 6598)                        | Blocked (`line 263`)                            | **Allowed** (`false`)                                       | `'carrierGradeNat'`                                                       | Used by Tailscale and internal VPCs.                                           |
| `127.0.0.0/8`                                                                                          | Loopback (RFC 1122)                                            | Blocked (`line 260`)                            | Blocked                                                     | `'loopback'`                                                              | Host loopback.                                                                 |
| `169.254.0.0/16`                                                                                       | Link-Local & Cloud IMDS (RFC 3927)                             | Blocked (`line 266`)                            | Blocked                                                     | `'linkLocal'`                                                             | AWS, GCP, Azure `169.254.169.254`.                                             |
| `192.0.0.0/24`, `192.0.2.0/24`, `192.88.99.0/24`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24` | Protocol assignments, TEST-NET-1/2/3, 6to4 relay, benchmarking | Blocked (`lines 272-286`)                       | **Allowed** (`false`)                                       | `'reserved'`                                                              | Non-routable public internet ranges (`192.0.0.170-171` NAT64 discovery, etc.). |
| `224.0.0.0/4`, `240.0.0.0/4`, `255.255.255.255/32`                                                     | Multicast, Reserved, Broadcast                                 | Blocked (`line 287`)                            | **Allowed** (`false`)                                       | `'multicast'` / `'reserved'` / `'broadcast'`                              | Non-unicast destinations.                                                      |
| `::/128`, `::1/128`                                                                                    | Unspecified and Loopback (RFC 4291)                            | Blocked (`lines 345-348`)                       | `::1` blocked, `::` **allowed**                             | `'unspecified'` / `'loopback'`                                            | Host loopback and wildcard bind.                                               |
| `::/96` (non-`::`/`::1`, e.g. `::7f00:1`)                                                              | Deprecated IPv4-compatible IPv6 (RFC 4291)                     | Blocked (`lines 345-348`)                       | **Allowed** (`false`)                                       | **Bug: `'unicast'`** (`GHSA-rgm6-h343-49v3`)                              | `ipaddr.js` `2.5.0` and `3.0.0` omit `::/96` from `IPv6.SpecialRanges`.        |
| `::ffff:0:0/96`                                                                                        | IPv4-mapped IPv6 (RFC 4291)                                    | Unwrapped to IPv4 (`lines 349-351`)             | Checked against IPv4 rules automatically                    | `'ipv4Mapped'` (`.toIPv4Address()`)                                       | Must unwrap to IPv4 so `::ffff:127.0.0.1` blocks and `::ffff:8.8.8.8` passes.  |
| `::ffff:0:0:0/96` (`0:0:0:0:ffff::/96`)                                                                | IPv4-translated (RFC 6145)                                     | **Missed** (falls through)                      | **Allowed** unless added                                    | `'rfc6145'`                                                               | Stateless SIIT translation prefix.                                             |
| `64:ff9b::/96`, `64:ff9b:1::/48`                                                                       | NAT64 Well-Known (RFC 6052) & Local-Use (RFC 8215)             | Blocked (`lines 353-358`)                       | **Allowed** unless added                                    | `'rfc6052'`                                                               | Can reach IPv4 RFC 1918/IMDS behind NAT64 gateways.                            |
| `100::/64`, `100:0:0:1::/64`                                                                           | Discard-Only (RFC 6666) & Dummy IPv6 (RFC 9780)                | `100::/64` blocked; `100:0:0:1::/64` **missed** | **Allowed** unless added                                    | `'discard'` / `'reserved'`                                                | Non-globally-reachable.                                                        |
| `2001::/32`                                                                                            | Teredo tunneling (RFC 4380)                                    | **Missed** (`lines 360-367`)                    | **Allowed** unless added                                    | `'teredo'`                                                                | Encodes XORed IPv4 client/server addresses.                                    |
| `2001:2::/48`, `2001:db8::/32`, `3fff::/20`                                                            | Benchmarking (RFC 5180) & Documentation (RFC 3849, RFC 9637)   | `3fff::/20` **missed**                          | **Allowed** unless added                                    | `'benchmarking'` / `'reserved'`                                           | RFC 9637 added `3fff::/20` in 2024.                                            |
| `2002::/16`                                                                                            | 6to4 (RFC 3056, historic)                                      | Blocked (`line 364`)                            | **Allowed** unless added                                    | `'6to4'`                                                                  | Encodes IPv4 address in bits 16..47 (`2002:7f00:0001::`).                      |
| `5f00::/16`                                                                                            | Segment Routing SRv6 SIDs (RFC 9602)                           | **Missed**                                      | **Allowed** unless added                                    | `'segmentRouting'`                                                        | `Globally Reachable: False` in IANA CSV (2024).                                |
| `fc00::/7`, `fe80::/10`, `fec0::/10`, `ff00::/8`                                                       | ULA, Link-Local, Deprecated Site-Local, Multicast              | Blocked (`lines 369-374`)                       | `fc00::/7`, `fe80::/10` blocked; `fec0`, `ff00` **allowed** | `'uniqueLocal'` / `'linkLocal'` / `'deprecatedSiteLocal'` / `'multicast'` | Internal IPv6 networks.                                                        |
| Non-`2000::/3` IPv6 (outside `::ffff:0:0/96`)                                                          | Unallocated / IETF-reserved                                    | **Missed** (allows `4000::1`, `8000::1`, etc.)  | **Allowed** unless added                                    | **Returns `'unicast'`** unless checked                                    | IANA allocates Global Unicast only inside `2000::/3`.                          |

### Non-canonical IP representations across WHATWG `URL`, DNS, and parsers

Live execution on Node.js `v26.13.0` confirms how WHATWG `new URL()` (used by Node `fetch`, `undici`, and `parseGoogleMapsInput()`) transforms non-canonical host literals before any DNS or IP check runs:

| Input string                         | WHATWG `new URL(s).hostname`    | `node:net` `isIP()` / `BlockList.check()`      | `ipaddr.js` (`2.5.0`)                               | `maps-url.ts` `isBlockedIpAddress()`            |
| :----------------------------------- | :------------------------------ | :--------------------------------------------- | :-------------------------------------------------- | :---------------------------------------------- |
| `http://0177.0.0.1/` (octal)         | `'127.0.0.1'`                   | `0` / `false` if raw; `4` / `true` after `URL` | Parses octal -> `127.0.0.1` (`'loopback'`)          | `true` (fail-closed if raw; `true` after `URL`) |
| `http://0x7f.0.0.1/` (hex octet)     | `'127.0.0.1'`                   | `0` / `false` if raw; `4` / `true` after `URL` | Parses hex -> `127.0.0.1` (`'loopback'`)            | `true`                                          |
| `http://2130706433/` (dword)         | `'127.0.0.1'`                   | `0` / `false` if raw; `4` / `true` after `URL` | Parses dword -> `127.0.0.1` (`'loopback'`)          | `true`                                          |
| `http://127.1/` (2-part shorthand)   | `'127.0.0.1'`                   | `0` / `false` if raw; `4` / `true` after `URL` | Parses 2-part -> `127.0.0.1` (`'loopback'`)         | `true`                                          |
| `http://127.0.0.1./` (trailing dot)  | `'127.0.0.1'`                   | `0` / `false` if raw; `4` / `true` after `URL` | Rejects raw `'127.0.0.1.'`                          | `true`                                          |
| `http://[::ffff:127.0.0.1]/`         | `'[::ffff:7f00:1]'`             | `6` / `true` (after stripping `[` `]`)         | `'ipv4Mapped'` -> `.toIPv4Address()` = `'loopback'` | `true`                                          |
| `http://[::ffff:0177.0.0.1]/`        | Throws `TypeError: Invalid URL` | Rejected before request                        | Throws                                              | Rejected before request                         |
| `http://[::127.0.0.1]/`              | `'[::7f00:1]'`                  | `6` / **`false`** unless `::/96` added         | **Returns `'unicast'` (`GHSA-rgm6-h343-49v3`)**     | `true` (`::/96` check at `line 346`)            |
| `http://[fe80::1%25eth0]/` (zone ID) | Throws `TypeError: Invalid URL` | `6` / `true` for `fe80::1%eth0`                | Parses `zoneId: 'eth0'`                             | `true` (`line 391`: rejects `%`)                |

Two architectural consequences follow from these parser behaviors:

1. **Regex-based IPv6 checks break under WHATWG `URL` normalization.** `ssrfcheck` (`<= 1.3.0`, `CVE-2026-43929` / `GHSA-j4rj-2jr5-m439`) matched `/^::f{4}:(\d+)\.(\d+)\.(\d+)\.(\d+)$/` against `url.hostname`, which WHATWG `URL` (`§5.3` IPv6 serializer) had already converted to `[::ffff:7f00:1]`. Every IPv4-mapped IPv6 bypass succeeded.
2. **Checking `net.isIP(ip) === 0` is mandatory before `net.BlockList.check()`.** Testing in Node `v26.13.0` shows `bl.check('not-an-ip', 'ipv6')` and `bl.check('0177.0.0.1', 'ipv4')` return `false` rather than throwing. Wrapping `BlockList` must fail closed whenever `net.isIP(normalized) === 0` or `normalized.includes('%')` (to block zone IDs unconditionally). When `url.hostname` comes from `new URL()` and DNS results come from OS `getaddrinfo` (`dns.lookup()`), both sources emit canonical dotted-decimal IPv4 or RFC 4291/5952 IPv6 strings where `net.isIP()` is non-zero.

---

## DNS rebinding, multi-record lookup, and redirect protection

### Why preflight DNS checks fail (TOCTOU)

Calling `dns.lookup(hostname)` before `fetch(url)` creates a classic Time-of-Check to Time-of-Use (TOCTOU) race, documented in the OWASP SSRF Prevention Cheat Sheet and `nodejs/undici#2019`. An attacker-controlled authoritative nameserver with `TTL = 0` can return a public IP during the preflight check and return `169.254.169.254` or `127.0.0.1` milliseconds later when the HTTP client opens its TCP socket. Round-robin DNS answers that mix one public A record with one internal A/AAAA record also defeat single-record preflight checks.

### How `undici` v8 pins DNS at socket connect time

Inspecting `node_modules/undici/lib/dispatcher/agent.js`, `lib/dispatcher/client.js`, and `lib/core/connect.js` verifies how `new Agent({ connect: { lookup } })` eliminates the TOCTOU window:

1. `Agent` (`agent.js:25,48,95`) passes `connect` options down to `Pool` / `Client`.
2. `Client` (`client.js:286-296`) invokes `buildConnector({ ...tls, ..., ...connect })`, forwarding `connect.lookup` into `opts`.
3. When opening a TLS socket (`connect.js:79-102`), `buildConnector` derives `servername = servername || options.servername || util.getServerName(host) || null` (`line 83`, where `util.getServerName` strips the port from `Host`) and calls `tls.connect({ ..., servername, port, host: hostname })` (`lines 92-102`), which inherits `lookup` from `...options`.
4. Node's `tls.connect` delegates TCP dialing to `net.connect` with `{ host: hostname, lookup }`. `net.connect` calls `lookup` **once** (with `{ all: true, autoSelectFamily: true }` on Node 20+), validates every address in `createPinnedLookup`, and connects the socket directly to the returned IP address without a second DNS resolution.
5. `tls.connect` still performs TLS SNI and X.509 hostname verification against `servername` (the original domain name, e.g. `maps.app.goo.gl`), and `Client` sends `Host: maps.app.goo.gl` (`client.js:319`).

### Multi-A/AAAA record handling

Because Node.js 20+ enables Happy Eyeballs (`net.getDefaultAutoSelectFamily() === true`), `net.connect` invokes custom `lookup` functions with `options.all === true` and iterates over the returned `dns.LookupAddress[]` array (`connect.js:173-196`). `createPinnedLookup` in `src/features/generator/maps-url.ts:476-489` checks `addressOrList.find(entry => isBlockedIpAddress(entry.address))` and rejects the entire lookup if **any** returned A or AAAA record is blocked or if the array is empty. This fail-closed rule blocks mixed public+private DNS responses (tested at `tests/integration/generator/maps-url.spec.ts:59-79`).

### Why `undici.interceptors.dns()` is unsafe for SSRF in `8.14.0`

`undici` ships `interceptors.dns()` (`node_modules/undici/lib/interceptor/dns.js`), which rewrites `origin` to a literal IP URL while setting `servername: origin.hostname` and `headers.host: origin.host` (`lines 571-579`). Auditing `dns.js` shows two SSRF bypasses in `undici@8.14.0`:

- **IP literals skip lookup (`dns.js:562-564`)**: `if (isIP(origin.hostname) !== 0) { return dispatch(origDispatchOpts, handler) }` bypasses any custom `lookup` supplied to `interceptors.dns({ lookup })`.
- **Full cache bypasses lookup (`dns.js:161-164`)**: `if (ips == null && this.storage.full()) { cb(null, origin); return }` falls back directly to the unvalidated origin when `maxItems` is reached.

Open upstream PR `nodejs/undici#5660` (`https://github.com/nodejs/undici/pull/5660`) proposes adding a `filter(origin, record)` hook to `interceptors.dns()` specifically to patch these two gaps and expose SSRF hooks on redirects. Until such an upstream API lands and ships in Node's bundled `undici`, `Agent({ connect: { lookup } })` plus pre-request IP literal rejection remains strictly safer.

### Legacy `http.Agent` hooks (`ssrf-req-filter` and `request-filtering-agent`)

- **`ssrf-req-filter` (`1.1.1`)** (`https://raw.githubusercontent.com/y-mehta/ssrf-req-filter/master/lib/index.js`): Overrides `agent.createConnection`, validates literal `options.host` with `ipaddr.js`, attaches `socket.on('lookup', ...)`, and calls `process.nextTick(() => socket.destroy(...))` because synchronous `socket.destroy()` inside `'lookup'` triggers `ERR_INTERNAL_ASSERTION` on newer Node versions (`nodejs/node#50841`). It rejects `socketPath`/`path` IPC attempts, but relies on `ipaddr.js`'s `.range() !== 'unicast'` (vulnerable to `::/96` hex normalization per `GHSA-rgm6-h343-49v3`) and mutates Node `http.Agent`/`https.Agent`, which are incompatible with `fetch` and `undici`.
- **`request-filtering-agent` (`3.3.1`)** (`https://raw.githubusercontent.com/azu/request-filtering-agent/master/src/request-filtering-agent.ts`): Subclasses `http.Agent` and `https.Agent`, wraps `options.lookup` via `makeLookup`, and checks every record in `options.all` mode. After `CVE-2025-57814` (`GHSA-pw25-c82r-75mm`, v1 HTTPS `127.0.0.1` bypass) and `GHSA-rgm6-h343-49v3` (v3.2.1 `::/96` bypass), v3.2.2+ added a `2000::/3` Global Unicast guard (`lines 166-175`) and dotted IPv4-compatible rewriting (`lines 195-198`). Like `ssrf-req-filter`, it cannot attach to `fetch()` or `undici`.

### Redirect hop re-validation: `redirect: 'manual'` vs automatic redirects

In `undici` (`node_modules/undici/lib/web/fetch/index.js:1231-1409`), `fetch()` defaults to `redirect: 'follow'` (up to 20 hops via `httpRedirectFetch`), allowing `https:` to downgrade to `http:`, changing `POST` to `GET`, and accepting any non-bad-port HTTP(S) host without application-level allowlist checks. Similarly, `interceptors.redirect()` (`lib/handler/redirect-handler.js`) dispatches follow-up hops internally with no URL policy hook.

Keeping `redirect: 'manual'` in `expandMapsUrlSafely()` (`maps-url.ts:599,753-768`) provides four controls that `undici` redirect following cannot express:

1. **Per-hop allowlist and error classification**: Distinguishes `UNSUPPORTED_HOST` from `SSRF_BLOCKED` on every `Location` target (`validateRedirectTarget`, `lines 546-576`) before opening the next socket.
2. **Strict hop budget**: Enforces `MAX_REDIRECTS = 5` (`line 403`) rather than Fetch's 20 hops.
3. **Early exit**: Stops immediately when a `302` `Location` header already points to a `/maps/place/...` URL carrying a Place ID, FTID, or coordinates (`isResolvedPlaceUrl`, `lines 667-673, 761-763`), saving a round-trip to Google's heavy web app endpoint.
4. **Legacy `goo.gl` `?si=1` recovery**: Retries once with `?si=1` on `404` or `200` interstitial responses (`buildGooGlSiRetryUrl`, `lines 674-693`), matching Google's post-August 2025 URL Shortener guidance.

---

## Node.js `fetch`, `undici` v8, and Next.js 16 compatibility

### Global `fetch()` vs `undici.fetch()` and Next.js `patch-fetch.js`

Passing `new Agent()` from `undici@8.14.0` as `{ dispatcher }` to Node's global `fetch` works at runtime in Node `v26.13.0` (`fetch` calls `request.dispatcher.dispatch(...)` via a duck-typed method rather than `instanceof`), and `node_modules/next/dist/server/lib/patch-fetch.js:675-691` forwards unknown `init` keys (`...otherInput`) into `originFetch(input, clonedInit)`. However, keeping `(await import('undici')).fetch` inside `expandMapsUrlSafely()` (`maps-url.ts:605`) remains cleaner for three reasons:

1. **TypeScript fidelity**: `@types/node` global `RequestInit` does not type `dispatcher`, whereas `undici`'s `fetch` types `dispatcher?: Dispatcher` natively without unsafe casts.
2. **Version pinning**: `undici` npm (`8.14.0`) matches the `Agent` instance inside the same module graph instead of crossing into Node's bundled `undici` (`8.12.2`), avoiding future internal `Dispatcher` contract drift across Node patches.
3. **Zero Next.js cache-patch interference**: Calling `undici.fetch` directly bypasses Next.js `patch-fetch.js` instrumentation and `workUnitStore` cache tracking for ephemeral `HEAD`/`302` short-link probes.

### Per-call `Agent` lifecycle overhead

Currently `expandMapsUrlSafely()` (`maps-url.ts:728-732, 785`) constructs a fresh `new Agent({ connect: { lookup } })` and calls `await agent.close()` on every single invocation, discarding connection pools and TLS session caches across sequential `maps.app.goo.gl` / `maps.google.com` hops. Reusing a lazily initialized singleton `Agent` (when `options?.lookup` is the default `dns.lookup`) eliminates repeated `Agent` and `WeakSessionCache` allocations while preserving identical per-connect DNS pinning.

---

## Comparison of SSRF fetch and IP-validation options

| Option                                                                     | Runtime / `fetch` support                            | DNS rebinding protection                             | Multi-A/AAAA & IPv4-mapped IPv6              | `::/96` & non-`2000::/3` IPv6                     | Teredo (`2001::/32`) & NAT64             | Extra npm deps / size              | Maintenance & advisory record                                      |
| :------------------------------------------------------------------------- | :--------------------------------------------------- | :--------------------------------------------------- | :------------------------------------------- | :------------------------------------------------ | :--------------------------------------- | :--------------------------------- | :----------------------------------------------------------------- |
| **`node:net` `BlockList` + `undici` `Agent` (explicit `addSubnet` rules)** | Node 22+, `undici.fetch` & global `fetch`            | Yes (`connect.lookup` feeds `net.connect`)           | Yes (`all: true` + native `::ffff:` mapping) | Yes (when `::/96` + non-`2000::/3` subnets added) | Yes (when explicit CIDRs added)          | **0** (built into Node `>=15`)     | Maintained in Node core; ~35 lines of subnet rules                 |
| **`ipaddr.js` (`2.5.0`) + `undici` `Agent` + `2000::/3` guard**            | Node 22+, `undici.fetch` & global `fetch`            | Yes (`connect.lookup` feeds `net.connect`)           | Yes (`all: true` + `process()`)              | **Only with manual `2000::/3` check**             | Yes (`'teredo'`, `'rfc6052'`)            | 1 (`64.4 KB` unpacked, 0 sub-deps) | Active (`2.5.0` Aug 2026); `::/96` omitted (`GHSA-rgm6-h343-49v3`) |
| **Current `maps-url.ts` hand-rolled bit-math + `undici` `Agent`**          | Node 22+, `undici.fetch` & global `fetch`            | Yes (`connect.lookup`)                               | Yes (`all: true` + manual `::ffff:` unwrap)  | Blocks `::/96`; **misses non-`2000::/3`**         | NAT64 yes; **misses Teredo `2001::/32`** | **0**                              | 166 lines of custom bit-math in repo (`maps-url.ts:236-401`)       |
| **`undici` `interceptors.dns()` (`8.14.0`)**                               | `undici` `Dispatcher`                                | **Bypassed on IP literals & full cache**             | `all: true` supported                        | N/A (policy left to caller)                       | N/A                                      | 0 (already in `undici`)            | Wait for `nodejs/undici#5660` before relying on it for SSRF        |
| **`request-filtering-agent` (`3.3.1`)**                                    | Legacy `http`/`https` only (**no `undici`/`fetch`**) | Yes (wraps `lookup` in `createConnection`)           | Yes                                          | Yes (fixed in `3.2.2+`)                           | Yes (via `ipaddr.js`)                    | 2 (`66.3 KB` + `ipaddr.js`)        | Active; `CVE-2025-57814` (v1), `GHSA-rgm6-h343-49v3` (`<=3.2.1`)   |
| **`ssrf-req-filter` (`1.1.1`)**                                            | Legacy `http`/`https` only (**no `undici`/`fetch`**) | Partial (`socket.on('lookup')` + `nextTick` destroy) | Single lookup event (`lookup` listener)      | **Vulnerable** (`ipaddr.js` `::/96` bug)          | Yes (via `ipaddr.js`)                    | 2 (`5.8 KB` + `ipaddr.js`)         | Last published 2024; incompatible with `fetch`                     |
| **`ssrfcheck` (`1.4.0`)**                                                  | String URL check only                                | **None** (no DNS or socket hook)                     | **Broken** in `<=1.3.0` (`CVE-2026-43929`)   | Incomplete regex                                  | Incomplete regex                         | 1 (`32.5 KB` unpacked)             | High-severity `CVE-2026-43929` (`<=1.3.0`)                         |
| **`cacheable-lookup` (`7.0.0`)**                                           | `http.Agent` or `undici` lookup adapter              | **None** (caches `resolve4`/`resolve6`)              | No SSRF blocking                             | No                                                | No                                       | 1 (`25.2 KB` unpacked)             | Unmaintained since 2022 (`7.0.0`); DNS cache only                  |

---

## Audit of `src/features/generator/maps-url.ts` and deletion options

### Breakdown of current code and real defects

`src/features/generator/maps-url.ts` totals **787 lines** across three distinct responsibilities:

| Section                                                 | Lines | Responsibility                                                                                                               | Assessment                                                                                                                                                                                                       |
| :------------------------------------------------------ | ----: | :--------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| URL validation & Place hint parsing (`lines 1-234`)     |   234 | `GOOGLE_MAPS_ALLOWED_HOSTS`, `isAllowedGoogleMapsUrl`, `extractPlaceHints`, `parseGoogleMapsInput`                           | Essential domain logic (9 Google Maps URL formats + Place ID extraction). Keep.                                                                                                                                  |
| Hand-rolled IP parser & CIDR bit-math (`lines 236-401`) |   166 | `parseIpv4Int`, `isBlockedIpv4Int`, `parseIpv6SegmentList`, `parseIpv6Hextets`, `isBlockedIpv6Hextets`, `isBlockedIpAddress` | **Redundant & incomplete.** Misses Teredo (`2001::/32`), RFC 6145 (`::ffff:0:0:0/96`), RFC 9637 (`3fff::/20`), RFC 9602 (`5f00::/16`), RFC 9780 (`100:0:0:1::/64`), and arbitrary non-`2000::/3` IPv6 addresses. |
| Pinned redirect expander (`lines 403-787`)              |   385 | `createPinnedLookup`, `expandMapsUrlSafely`, `HEAD`->`GET` fallback, `goo.gl?si=1` retry, early `/maps/place/` exit          | Sound SSRF transport design, except it allocates a new `undici.Agent` per call and runs _before_ `ResolveMapsUrls` in `places-client.ts`.                                                                        |

### Architectural defect in `places-client.ts` ordering

In `src/features/generator/places-client.ts:521-546`:

1. `shouldExpand` (`lines 521-525`) is `true` for all shortener hosts (`maps.app.goo.gl`, `goo.gl`, `g.page`) and `?cid=` links.
2. `lookupParsedUrlBusiness()` immediately invokes `expandMapsUrlSafely()` (`lines 527-532`) over MeracikWeb's server network.
3. Only _after_ local expansion completes does line `546` call `resolvePlaceIdViaMapsTools(targetUrl.toString())`.

Per Google's official Maps Tools Resolution API documentation (`https://developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api.md.txt`), `POST https://mapstools.googleapis.com/v1:resolveMapsUrls` explicitly supports `https://maps.app.goo.gl/...`, `https://www.google.com/maps/place/...`, and `https://maps.google.com/...` single-place URLs directly at **$0 cost** (600 QPM default quota). Calling `resolvePlaceIdViaMapsTools()` **before** `expandMapsUrlSafely()` on `maps.app.goo.gl` and `maps.google.com/?cid=...` shifts short-link resolution onto Google's infrastructure, eliminating outbound HTTP requests to user-supplied short links for the majority mobile-share path.

### Quantitative comparison of refactor options

| Dimension                       | Option A: Patch custom bit-math                                            | Option B: Replace IP/CIDR engine with `node:net` `BlockList` (or `ipaddr.js`)                                                    | Option C: `ResolveMapsUrls`-first + `BlockList` fallback                                                                                                                             |
| :------------------------------ | :------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lines in `maps-url.ts`**      | ~795 (+8 lines for missing IPv6 ranges)                                    | ~655 (**-132 lines** via `BlockList`) or ~645 (**-142 lines** via `ipaddr.js`)                                                   | ~655 (`BlockList` fallback) or ~240 if `goo.gl`/`g.page` dropped                                                                                                                     |
| **New npm dependencies**        | 0                                                                          | 0 (`node:net` `BlockList`) or 1 (`ipaddr.js`)                                                                                    | 0 (`node:net` `BlockList`)                                                                                                                                                           |
| **Outbound HTTP SSRF surface**  | High (every `maps.app.goo.gl` and `?cid=` link hits `expandMapsUrlSafely`) | High (same trigger order)                                                                                                        | **Minimal** (`maps.app.goo.gl` and `maps.google.com/?cid=` never touch local `fetch` when Maps Tools is enabled)                                                                     |
| **Blast radius on tests**       | Keep all 314 lines of `maps-url.spec.ts` + 387 lines of integration tests  | Keep `isBlockedIpAddress` contract and all `maps-url.spec.ts` cases passing unchanged (add Teredo/RFC 6145/non-`2000::/3` tests) | Update `tests/integration/generator/places-client.spec.ts` for `ResolveMapsUrls`-first call order; keep `maps-url.spec.ts` and `tests/integration/generator/maps-url.spec.ts` intact |
| **Risk if Maps Tools disabled** | Works independently                                                        | Works independently                                                                                                              | Degrades automatically to `expandMapsUrlSafely()` when `resolvePlaceIdViaMapsTools()` returns `null`                                                                                 |

Deleting `expandMapsUrlSafely()` entirely is **not** recommended for v1 because `ResolveMapsUrls` documentation (`resolution-api.md.txt`) guarantees support only for `www.google.com/maps/place/...`, `maps.app.goo.gl/...`, and `maps.google.com/...`, omitting `goo.gl/maps/...` (`?si=1`), `g.page/...`, and `maps.google.co.id`, and returns `403` if `mapstools.googleapis.com` is not enabled on a project's API key (`places-client.spec.ts:310-312`).

---

## Concrete recommendations

### 1. Replace custom IP/CIDR bit-math with `node:net` `BlockList` (~35 lines)

Delete `parseIpv4Int`, `isBlockedIpv4Int`, `parseIpv6SegmentList`, `parseIpv6Hextets`, `isBlockedIpv6Hextets`, and the regex constants in `src/features/generator/maps-url.ts:236-375` (~140 lines). Replace `isBlockedIpAddress(ip)` with a module-level `net.BlockList` populated via `addSubnet()` (compatible with Node 15 through 26+, avoiding `BlockList.PRIVATE_RANGES` which omits CGNAT/NAT64/Teredo and requires Node `>=26.8.0`):

```ts
import net from 'node:net'

const SSRF_IPV4_BLOCK_SUBNETS: ReadonlyArray<readonly [string, number]> = [
  ['0.0.0.0', 8], // RFC 1122 "this network"
  ['10.0.0.0', 8], // RFC 1918
  ['100.64.0.0', 10], // RFC 6598 CGNAT
  ['127.0.0.0', 8], // RFC 1122 loopback
  ['169.254.0.0', 16], // RFC 3927 link-local & cloud IMDS
  ['172.16.0.0', 12], // RFC 1918
  ['192.0.0.0', 24], // RFC 6890 IETF protocol assignments
  ['192.0.2.0', 24], // RFC 5737 TEST-NET-1
  ['192.88.99.0', 24], // RFC 7526 deprecated 6to4 relay
  ['192.168.0.0', 16], // RFC 1918
  ['198.18.0.0', 15], // RFC 2544 benchmarking
  ['198.51.100.0', 24], // RFC 5737 TEST-NET-2
  ['203.0.113.0', 24], // RFC 5737 TEST-NET-3
  ['224.0.0.0', 4], // RFC 5771 multicast
  ['240.0.0.0', 4], // RFC 1112 reserved & broadcast
]

const SSRF_IPV6_BLOCK_SUBNETS: ReadonlyArray<readonly [string, number]> = [
  ['::', 96], // RFC 4291 unspecified, ::1 loopback, IPv4-compatible
  ['0:0:0:0:ffff::', 96], // RFC 6145 IPv4-translated (::ffff:0:0:0/96)
  ['64:ff9b::', 96], // RFC 6052 NAT64 well-known
  ['64:ff9b:1::', 48], // RFC 8215 NAT64 local-use
  ['100::', 64], // RFC 6666 discard-only
  ['100:0:0:1::', 64], // RFC 9780 dummy IPv6
  ['2001::', 32], // RFC 4380 Teredo (blocks embedded IPv4 tunneling)
  ['2001:2::', 48], // RFC 5180 benchmarking
  ['2001:db8::', 32], // RFC 3849 documentation
  ['2002::', 16], // RFC 3056 6to4
  ['3fff::', 20], // RFC 9637 documentation
  ['5f00::', 16], // RFC 9602 SRv6 SIDs
  ['fc00::', 7], // RFC 4193 ULA
  ['fe80::', 10], // RFC 4291 link-local
  ['fec0::', 10], // RFC 3879 deprecated site-local
  ['ff00::', 8], // RFC 4291 multicast
]

const SSRF_BLOCKLIST = new net.BlockList()
for (const [subnet, prefix] of SSRF_IPV4_BLOCK_SUBNETS) {
  SSRF_BLOCKLIST.addSubnet(subnet, prefix, 'ipv4')
}
for (const [subnet, prefix] of SSRF_IPV6_BLOCK_SUBNETS) {
  SSRF_BLOCKLIST.addSubnet(subnet, prefix, 'ipv6')
}
```

Important implementation detail for `isBlockedIpAddress(ip)`:

1. Strip surrounding `[` `]` brackets and fail closed if empty or if `normalized.includes('%')` (blocks zone IDs).
2. Check `const family = net.isIP(normalized)`. If `family === 0`, return `true` (fail closed on unparseable or non-canonical literals that bypassed WHATWG `URL`).
3. Note that `SSRF_BLOCKLIST.check(normalized, 'ipv6')` automatically translates IPv4-mapped IPv6 (`::ffff:127.0.0.1` and `::ffff:7f00:1`) against `SSRF_IPV4_BLOCK_SUBNETS` while still allowing `::ffff:8.8.8.8`.
4. To enforce the IANA `2000::/3` Global Unicast boundary on native IPv6 without blocking `::ffff:8.8.8.8`, reject any IPv6 address where `family === 6` whose first hextet is not `0x2000..0x3fff` _unless_ it is IPv4-mapped `::ffff:0:0/96` (already validated by `SSRF_BLOCKLIST.check()`).
5. **Bundle boundary note**: Keeping `node:net` inside `maps-url.ts` means `isBlockedIpAddress` can only run on Node.js. Check `src/features/generator/generator.spec.ts:393-398`: `index.ts` does not import `maps-url.ts`, and `maps-url.ts` is already re-exported only by `src/features/generator/server.ts:4`. Adding `import 'server-only'` at the top of `src/features/generator/maps-url.ts` (and keeping `new net.BlockList()` top-level) aligns it with `places-client.ts` and `onboarding-lookup.ts`.

_(If a pure browser-compatible IP helper is ever needed outside Node.js, use `ipaddr.js@2.5.0` with the explicit `::/96` and `2000::/3` Global Unicast check from `request-filtering-agent` v3.2.2+.)_

### 2. Try `ResolveMapsUrls` before `expandMapsUrlSafely()` in `places-client.ts`

Update `lookupParsedUrlBusiness()` (`src/features/generator/places-client.ts:513-575`) so `maps.app.goo.gl` and `maps.google.com/?cid=` URLs call `resolvePlaceIdViaMapsTools(parsedUrl.toString())` first. Only invoke `expandMapsUrlSafely()` when `resolvePlaceIdViaMapsTools()` returns `null` (such as `goo.gl/maps`, `g.page`, `maps.google.co.id`, or when `mapstools.googleapis.com` is disabled).

### 3. Reuse a shared default `undici.Agent` inside `maps-url.ts`

Keep a module-scoped `Agent` configured with `createPinnedLookup(dns.lookup)` when `options?.lookup` is omitted instead of constructing and closing a new `Agent` per `expandMapsUrlSafely()` call (`maps-url.ts:728-786`), preserving per-request `new Agent()` creation only when tests inject a custom `options.lookup`.

---

## Proposed `CODING_STANDARDS.md` updates

Add a dedicated `### Outbound HTTP and SSRF defense` subsection under `## Architectural boundaries` (after `CODING_STANDARDS.md:69`):

1. **Require SSRF transport controls for any URL derived from user input.** State explicitly:
   _"Never call `fetch()` with `redirect: 'follow'` or default DNS resolution on user-supplied URLs or URLs whose origin comes from external input. Parse with WHATWG `new URL()`, enforce `https:` and an explicit hostname/path allowlist, set `redirect: 'manual'` with per-hop allowlist re-validation, and bind `undici`'s `fetch` to an `undici.Agent` with a `connect.lookup` hook that fails closed when any resolved `A`/`AAAA` record falls outside globally routable unicast space."_
2. **Ban legacy `http.Agent` SSRF packages and hand-rolled IP/CIDR parsers.** State explicitly:
   _"Do not use `node:http`/`node:https` agent wrappers (`ssrf-req-filter`, `request-filtering-agent`), regex-only URL validators (`ssrfcheck`), or custom IPv4/IPv6 CIDR bit-math. Use `node:net` `BlockList` (`addSubnet` with full IANA special-purpose, loopback, link-local, IMDS, CGNAT, `::/96`, NAT64, Teredo, 6to4, ULA, and non-`2000::/3` rules) in server-only Node modules, or `ipaddr.js` with an explicit `2000::/3` Global Unicast check where cross-runtime parsing is required."_
3. **Prefer vendor resolution endpoints over server-side redirect chasing.** State explicitly:
   _"When a first-party API resolves short links (such as `mapstools.googleapis.com/v1:resolveMapsUrls`), call that endpoint before running local redirect expansion."_

---

## Primary sources cited

- Repository files inspected:
  - `package.json:55,69`
  - `next.config.ts:15`
  - `CODING_STANDARDS.md:52-69`
  - `docs/specs/onboarding-and-ai-seeding.md:66-95`
  - `docs/research/google-maps-import.md:88-127`
  - `src/features/generator/maps-url.ts:1-787`
  - `src/features/generator/maps-url.spec.ts:1-314`
  - `src/features/generator/places-client.ts:162-615`
  - `src/features/generator/onboarding-lookup.ts:125-216`
  - `src/features/generator/server.ts:1-12`
  - `src/features/generator/generator.spec.ts:393-398`
  - `src/app/api/onboarding/resolve-maps-link/route.ts:35-94`
  - `tests/integration/generator/maps-url.spec.ts:1-387`
  - `tests/integration/generator/places-client.spec.ts:173-553`
- Local package sources inspected:
  - `node_modules/undici/package.json:1-154`
  - `node_modules/undici/lib/core/connect.js:68-198`
  - `node_modules/undici/lib/core/util.js:273`
  - `node_modules/undici/lib/dispatcher/agent.js:24-190`
  - `node_modules/undici/lib/dispatcher/client.js:111-404,563-653`
  - `node_modules/undici/lib/interceptor/dns.js:138-593`
  - `node_modules/undici/lib/interceptor/redirect.js:1-24`
  - `node_modules/undici/lib/handler/redirect-handler.js:12-205`
  - `node_modules/undici/lib/web/fetch/index.js:579-763,1165-1453,1836-2203`
  - `node_modules/undici/lib/web/fetch/request.js:154-224`
  - `node_modules/undici/docs/docs/api/Connector.md:1-205`
  - `node_modules/undici/docs/docs/api/Interceptors.md:1-459`
  - `node_modules/undici/docs/docs/best-practices/undici-vs-builtin-fetch.md:1-156`
  - `node_modules/undici/types/client.d.ts:38-124`, `types/connector.d.ts:7-37`, `types/agent.d.ts:21-30`
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/runtime.md:18-25`
  - `node_modules/next/dist/server/lib/patch-fetch.js:249-423,645-763,893-1004`
- Node.js official documentation:
  - `net.BlockList` & `BlockList.PRIVATE_RANGES`: https://nodejs.org/api/net.html#class-netblocklist
  - Global `fetch` & Custom Dispatcher: https://nodejs.org/api/globals.html#custom-dispatcher
  - `dns.lookup`: https://nodejs.org/api/dns.html#dnslookuphostname-options-callback
- Standards, specifications, and registries:
  - IANA IPv4 Special-Purpose Address Space: https://www.iana.org/assignments/iana-ipv4-special-registry/iana-ipv4-special-registry-1.csv
  - IANA IPv6 Special-Purpose Address Space: https://www.iana.org/assignments/iana-ipv6-special-registry/iana-ipv6-special-registry-1.csv
  - OWASP SSRF Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
  - WHATWG URL Standard: https://url.spec.whatwg.org/
  - RFC 6052 (NAT64 Well-Known Prefix `64:ff9b::/96`): https://www.rfc-editor.org/rfc/rfc6052
  - RFC 8215 (NAT64 Local-Use Prefix `64:ff9b:1::/48`): https://datatracker.ietf.org/doc/rfc8215
  - RFC 6890 (Special-Purpose IP Registries): https://www.rfc-editor.org/rfc/rfc6890
- Google Maps Platform documentation:
  - Maps Tools Resolution API (`ResolveMapsUrls`): https://developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api.md.txt
- Upstream repositories, npm manifests, and security advisories:
  - `ipaddr.js` (`2.5.0` npm / `3.0.0` main): https://registry.npmjs.org/ipaddr.js/latest, https://raw.githubusercontent.com/whitequark/ipaddr.js/main/lib/ipaddr.js, https://raw.githubusercontent.com/whitequark/ipaddr.js/main/README.md
  - `ssrf-req-filter` (`1.1.1`): https://registry.npmjs.org/ssrf-req-filter/latest, https://raw.githubusercontent.com/y-mehta/ssrf-req-filter/master/lib/index.js
  - `request-filtering-agent` (`3.3.1`): https://registry.npmjs.org/request-filtering-agent/latest, https://raw.githubusercontent.com/azu/request-filtering-agent/master/src/request-filtering-agent.ts
  - `request-filtering-agent` `::/96` / `ipaddr.js` bypass advisory: https://github.com/azu/request-filtering-agent/security/advisories/GHSA-rgm6-h343-49v3
  - `request-filtering-agent` `CVE-2025-57814` HTTPS `127.0.0.1` bypass: https://github.com/azu/request-filtering-agent/security/advisories/GHSA-pw25-c82r-75mm
  - `ssrfcheck` (`1.4.0`) & `CVE-2026-43929`: https://registry.npmjs.org/ssrfcheck/latest, https://github.com/advisories/GHSA-j4rj-2jr5-m439
  - `cacheable-lookup` (`7.0.0`): https://registry.npmjs.org/cacheable-lookup/latest, https://raw.githubusercontent.com/szmarczak/cacheable-lookup/master/source/index.mjs
  - Undici SSRF issue & PR: https://github.com/nodejs/undici/issues/2019, https://github.com/nodejs/undici/pull/5660
