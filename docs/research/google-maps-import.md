# Google Places API and Maps link resolution research report

## Executive summary

MeracikWeb's storefront generator currently accepts a Google Maps URL in `generateInputSchema` and interpolates that raw string into a Gemini prompt without resolving the link or querying Google Maps Platform (`src/features/generator/gemini.ts:9-87`). Although `GOOGLE_MAPS_API_KEY` is already required by `src/lib/env.ts:23`, no module in `src/` calls any Google Maps or Places endpoint. As a result, Gemini hallucinates the store's address, city, phone number, category, and operating hours from the business name and raw URL text. Meanwhile, the active merchant registration flow (`src/features/auth/components/onboarding-wizard.tsx` and `src/features/auth/actions.ts`) does not accept a Google Maps URL at all.

Primary Google Maps Platform documentation establishes a clear v1 architecture:

1. **Use Google Places API (New), never Legacy.** As of October 2026, Google blocked enabling Places API (Legacy) on new Google Cloud projects (`https://developers.google.com/maps/documentation/places/web-service/legacy/details`). All v1 development must target `places.googleapis.com/v1` and, optionally, `mapstools.googleapis.com/v1`.
2. **Resolve URLs to a Place ID at zero API cost before fetching details.** Extract explicit `ChIJ...` Place IDs directly from URL parameters (`query_place_id`, `place_id:`, `!1sChIJ...`) when present. For shortened `maps.app.goo.gl` links and `0x...:0x...` Feature ID URLs (`/maps/place/.../data=...!1s0x...:0x...`), either call Google's `ResolveMapsUrls` endpoint (`POST https://mapstools.googleapis.com/v1:resolveMapsUrls`, billed at $0 under `Places API Text Search Essentials (IDs Only)`) or expand redirects through an SSRF-hardened server fetcher with `redirect: 'manual'`, strict hostname allowlisting, and DNS-pinned private IP blocking, then run a `Text Search (New)` query masked strictly to `places.id` ($0, unlimited free cap).
3. **Fetch verified business metadata via `Place Details (New)` instead of `Text Search (New)`.** Requesting `nationalPhoneNumber` and `regularOpeningHours` triggers the **Enterprise** SKU tier under Google's "highest SKU in field mask wins" rule. Calling `Place Details (New)` at the Enterprise tier provides 1,000 free requests per month and costs $20.00 per 1,000 requests thereafter, saving $15.00 per 1,000 requests compared to calling `Text Search (New)` with the same Enterprise fields ($35.00 per 1,000). Avoiding `reviews`, `editorialSummary`, and dining attributes keeps requests out of the $25.00 per 1,000 `Enterprise + Atmosphere` tier.
4. **Separate Google Places facts from Gemini generation and comply with caching terms.** Under Google Maps Platform Service Specific Terms (Section 3.2.3 and §B.15), `place_id` values may be stored indefinitely, whereas raw Google Maps business listings may not be scraped or cached indefinitely without user confirmation or attribution. Pre-filling an editable onboarding confirmation step with verified Places metadata lets the merchant review, correct, and confirm their store record (including checking whether a Google Maps phone number is a landline rather than a WhatsApp mobile number), while locking verified facts (`name`, `address`, `city`, `operatingHours`, `category`, `googleMapsUrl`) outside Gemini's output.

---

## Current codebase state and gaps

Investigation of the repository reveals five concrete gaps between the declared environment configuration, the AI generator slice, and the merchant onboarding flow.

### 1. Unused `GOOGLE_MAPS_API_KEY` environment variable

- **Primary citations**:
  - `src/lib/env.ts:23`
  - `.env.example:25`
  - `.env.test:26`
- **Finding**: `src/lib/env.ts:23` declares `GOOGLE_MAPS_API_KEY: z.string().min(1)` on the server schema, and `.env.example:25` documents it. A repository-wide search across `src/` confirms zero runtime references to `env.GOOGLE_MAPS_API_KEY`, `places.googleapis.com`, or `maps.googleapis.com`.

### 2. Unvalidated URL pass-through and prompt-only guessing in `generator`

- **Primary citations**:
  - `src/features/generator/schema.ts:6-12, 65-76`
  - `src/features/generator/gemini.ts:9-87, 92-156`
  - `src/features/generator/generator.ts:29-75`
- **Mechanism**:
  - `generateInputSchema` (`src/features/generator/schema.ts:6-10`) accepts `name`, optional `googleMapsUrl: z.url().optional()`, and optional `mapsUrl: z.url().optional()`. Because `z.url()` validates syntax only, any `http://`, `https://`, or arbitrary non-Maps URL passes schema validation.
  - `buildGeminiPrompt()` (`src/features/generator/gemini.ts:9-87`) appends `- Google Maps URL: ${mapsUrl}` at line 16. Gemini 2.5 Flash has no network fetch or Google Maps grounding enabled in `generateWithGemini()` (`gemini.ts:99-116`: plain `generateContent` JSON request with `responseMimeType: 'application/json'`).
  - Gemini must guess `business.category`, `business.city`, `business.address`, `business.phone`, and `business.operatingHours` (`gemini.ts:21-52`).
  - `generateWithGemini()` (`gemini.ts:150-153`) copies the raw unexpanded `mapsUrl` back onto `validated.business.googleMapsUrl`. If the user pasted a `maps.app.goo.gl` share link, the unexpanded short link is persisted directly to the database (`src/features/generator/persistence.ts:43`).

### 3. Missing Place ID column and rigid `tenants` mapping

- **Primary citations**:
  - `src/db/schema/auth.ts:19-41, 68-89`
  - `src/features/generator/persistence.ts:34-55`
  - `src/features/storefront/sections/operating-hours.tsx:24-53`
- **Mechanism**:
  - The `organization` table (domain-aliased as `Tenant` per `GLOSSARY.md` and `docs/adr/0008-feature-sliced-architecture-and-route-groups.md:37`) stores `address`, `category`, `city`, `googleMapsUrl`, `operatingHours` (JSONB `OperatingHours`), and `phone` (`src/db/schema/auth.ts:73-84`). It has no `googlePlaceId` column, even though Google Place IDs are the only identifier exempt from Google Maps caching restrictions.
  - `OperatingHours` (`src/db/schema/auth.ts:27-41`) supports both `schedules?: DailySchedule[]` and flat `openTime`/`closeTime`/`raw` fields. `src/features/storefront/sections/operating-hours.tsx:35-47` prefers `operatingHours.schedules` and falls back to repeating `openTime`/`closeTime` across `['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']`.

### 4. WhatsApp number collision with landline phone numbers

- **Primary citations**:
  - `src/features/storefront/utils/whatsapp.ts:12-51`
- **Mechanism**:
  - `normalizeWaNumber()` (`whatsapp.ts:12-27`) strips non-digits and replaces a leading `0` with `62` (`line 20-21`), assuming every `0...` Indonesian number is a mobile number (`08...`).
  - `resolveTenantWhatsAppNumber()` (`whatsapp.ts:33-51`) falls back to `tenant.phone` (`line 48`) when no explicit `waNumber` is present in `brandingContent`.
  - Many Indonesian businesses on Google Maps list a fixed-line telephone number such as `(021) 555-1234` or `(022) 420-1234` as `nationalPhoneNumber`. Feeding a landline into `tenant.phone` without checking for mobile prefixes (`08` / `+628`) causes storefront checkout to generate broken `https://wa.me/6221...` links.

### 5. Disconnected onboarding wizard

- **Primary citations**:
  - `src/features/auth/components/onboarding-wizard.tsx:93-105, 170-201, 317-424`
  - `src/features/auth/actions.ts:38-115`
- **Mechanism**:
  - Step 2 of `OnboardingWizard` collects `name`, `slug`, `category` (from `STORE_CATEGORIES` in `src/features/auth/constants.ts:1-9`), and `phone`, then calls `createStoreOnboardingAction()`. Neither the wizard nor the action accepts a Google Maps link or connects to `generateStorefrontDraft()` (`POST /api/generate`).

---

## Google Maps URL formats in the wild

Indonesian merchants copy links from the Google Maps mobile app (Android and iOS), desktop browsers (`google.com/maps` or `google.co.id/maps`), Google Business Profile dashboards, and Google Search cards. Every format behaves differently with respect to Place ID extraction.

| Format                                       | Example                                                                                                                                                                    | Direct Place ID?                                | Notes and primary source                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile/desktop short share link              | `https://maps.app.goo.gl/AbCdEf123456`                                                                                                                                     | No                                              | Standard share sheet output from Google Maps mobile apps. Redirects via HTTP `302` to a full `/maps/place/...` or `maps.google.com/?cid=...` URL. Supported directly by Google's `ResolveMapsUrls` API (`developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api`).                                                                                                                                                                                   |
| Legacy Google Maps short link                | `https://goo.gl/maps/XyZ987654`                                                                                                                                            | No                                              | Legacy Maps sharing format. Per Google's August 1, 2025 URL Shortener update (`developers.googleblog.com/google-url-shortener-links-will-no-longer-be-available`), `goo.gl` links created by Google apps such as Maps sharing continue to work, while inactive third-party `goo.gl` links may return an interstitial or `404`. Adding `?si=1` suppresses the interstitial on `goo.gl` links.                                                                           |
| Google Business Profile short link           | `https://g.page/r/CdE123.../review` or `https://g.page/kopi-nusantara`                                                                                                     | No                                              | Short URLs tied to Google Business Profile. Redirects to a Google Maps listing or review modal.                                                                                                                                                                                                                                                                                                                                                                        |
| Standard browser place URL with FTID         | `https://www.google.com/maps/place/Kopi+Nusantara/@-6.2297,106.8295,17z/data=!3m1!4b1!4m6!3m5!1s0x2e69f3e945e34b4d:0x537894c6f1a2b3c4!8m2!3d-6.229728!4d106.829541!16s...` | No (`0x...:0x...` is a Feature ID)              | Also appears under `google.co.id/maps/place/...`. Note two coordinate pairs: `@lat,lng` is the map camera center, whereas `!3d<lat>!4d<lng>` inside `data=` is the pinned place's exact coordinates. `!1s0x<cellId>:0x<fprint>` is a hex Feature ID (FTID), where the second hex segment equals the unsigned 64-bit decimal CID. Google's `ResolveMapsUrls` accepts this format directly (`developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api`). |
| Standard URL with explicit `ChIJ` in `data=` | `.../data=...!1sChIJj61dQgK6j4AR4GeTYWZsKWw...`                                                                                                                            | Yes                                             | Some share redirects and embedded links place the `ChIJ...` Place ID directly in the `!1s` token.                                                                                                                                                                                                                                                                                                                                                                      |
| Universal Maps URL v1 (Search / Dir)         | `https://www.google.com/maps/search/?api=1&query=Kopi&query_place_id=ChIJ...`                                                                                              | Yes (`query_place_id` / `destination_place_id`) | Cross-platform syntax documented in `developers.google.com/maps/documentation/urls/get-started`. `query_place_id` and `destination_place_id` carry canonical Place IDs.                                                                                                                                                                                                                                                                                                |
| Query `place_id:` URL                        | `https://www.google.com/maps/place/?q=place_id:ChIJ...`                                                                                                                    | Yes (`place_id:` prefix)                        | Directly embeds the Place ID in the `q` query parameter (`developers.google.com/maps/documentation/places/web-service/place-id`).                                                                                                                                                                                                                                                                                                                                      |
| Decimal CID URL                              | `https://maps.google.com/?cid=6014720534821581764` or `google.co.id/maps?cid=...`                                                                                          | No                                              | Common in Google Search knowledge panels and older Maps exports. `Place Details (New)` (`GET /v1/places/{placeId}`) rejects decimal CIDs; must resolve via HTTP redirect expansion (which often redirects to `/maps/place/...`) or `ResolveMapsUrls` / fallback `Text Search (New)`.                                                                                                                                                                                   |
| Text or coordinate query URL                 | `https://www.google.com/maps/search/Kopi+Kenangan/@-6.2,106.8,15z` or `https://maps.google.com/?q=-6.2297,106.8295`                                                        | No                                              | Points to a search query or raw pin drop rather than a unique place. `ResolveMapsUrls` explicitly rejects general query URLs (`developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api`).                                                                                                                                                                                                                                                             |
| Raw Place ID string                          | `ChIJgUbEo8cfqokR5lP9_Wh_DaM` or `GhIJ...`                                                                                                                                 | Yes                                             | Place IDs have no fixed maximum length (`developers.google.com/maps/documentation/places/web-service/place-id`).                                                                                                                                                                                                                                                                                                                                                       |

---

## Safe link resolution and SSRF mitigation

Expanding user-supplied shortened URLs (`maps.app.goo.gl/...`, `goo.gl/maps/...`, `g.page/...`) on a Next.js server exposes the server to Server-Side Request Forgery (SSRF) if implemented with a naive `fetch(userUrl)`. Two approaches exist: delegating resolution to Google's `ResolveMapsUrls` API, or executing a hardened server-side redirect follower.

### Approach 1: Google Maps Tools Resolution API (`ResolveMapsUrls`)

Google provides a dedicated REST endpoint inside Maps Experience agent tools (`https://developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api`):

- **Endpoint**: `POST https://mapstools.googleapis.com/v1:resolveMapsUrls`
- **Authentication**: `X-Goog-Api-Key` header (same API key or OAuth scope `https://www.googleapis.com/auth/maps-platform.mapstools`) after enabling the **Maps Experience agent tools** service (`mapstools.googleapis.com`) in Google Cloud.
- **Request**: `{"urls": ["https://maps.app.goo.gl/..."]}` (up to 20 URLs per batch).
- **Response**: `{"entities": [{"place": "places/ChIJ..."}], "failedRequests": {...}}`.
- **Pricing and quota**: Billed at **$0 (no charge)** under the `Places API Text Search Essentials (IDs Only)` SKU (`635D-A9DD-C520`), with a default quota of 600 queries per minute (`resolution-api.md.txt`).
- **SSRF advantage**: MeracikWeb's server sends requests only to `https://mapstools.googleapis.com`, eliminating all outbound HTTP connections to user-supplied hostnames and short-link redirect chains.
- **Limitation**: `ResolveMapsUrls` explicitly supports `https://www.google.com/maps/place/...`, `https://maps.app.goo.gl/...`, and `https://maps.google.com/...` single-place URLs, and rejects general query URLs such as `https://maps.google.com/?q=restaurant` with per-item status code `3` (`INVALID_ARGUMENT`). Behavior on `goo.gl/maps`, `g.page`, and regional ccTLDs like `maps.google.co.id` is not guaranteed in the spec and requires a fallback path.

### Approach 2: Hardened server-side redirect expansion (when local expansion is required)

If `mapstools.googleapis.com` is not enabled, or as a fallback for `goo.gl/maps`, `g.page`, and `maps.google.co.id` links, server-side redirect expansion must implement the OWASP SSRF Prevention Cheat Sheet controls (`https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html`):

1. **Strict URL grammar, scheme, port, and credential checks (before DNS or socket calls)**:
   - Parse with the standard WHATWG `URL` parser (`new URL(raw)`), which Node.js `fetch` (`undici`) also uses, preventing parser-differential bypasses such as `http://example.com\@evil.com` (OWASP SSRF Cheat Sheet, "Treat parser disagreement as a rejection").
   - Require `url.protocol === 'https:'` (reject `http:`, `file:`, `data:`, `gopher:`, `javascript:`).
   - Require empty `url.username` and `url.password`, and `url.port === ''` (default port 443 only).
2. **Strict hostname and path allowlist on every hop**:
   - Allow initial hostnames only from an explicit set:
     - Shorteners: `maps.app.goo.gl`, `goo.gl` (path must start with `/maps/`), `g.page`
     - Maps hosts: `maps.google.com`, `maps.google.co.id`, `www.google.com` (path must start with `/maps`), `google.com` (path must start with `/maps`), `www.google.co.id` (path must start with `/maps`), `google.co.id` (path must start with `/maps`)
   - Do not use regex substring matching on the URL string; inspect `url.hostname.toLowerCase()` and `url.pathname` after parsing.
3. **Disable automatic redirects (`redirect: 'manual'`)**:
   - Per MDN `RequestInit` (`https://developer.mozilla.org/en-US/docs/Web/API/RequestInit#redirect`) and OWASP SSRF Cheat Sheet ("Disable the support for the following of the redirection"), `fetch` defaults to `redirect: 'follow'`, which would blindly follow a `302` redirect to `http://169.254.169.254/latest/meta-data/` or `http://127.0.0.1`.
   - Always pass `redirect: 'manual'` and loop manually up to `MAX_REDIRECTS = 5`.
   - On `301`, `302`, `303`, `307`, or `308`, read `response.headers.get('location')`, resolve relative locations against the current hop URL, and run the full scheme, port, credential, and hostname/path allowlist check again before issuing the next request.
   - Stop immediately once a redirect lands on a `/maps/place/...` URL containing a Place ID or FTID/coordinates, avoiding extra hops (such as consent or regional redirects).
4. **DNS rebinding and private IP range blocking via custom `undici` dispatcher**:
   - OWASP notes that domain allowlisting alone does not prevent DNS rebinding if an attacker controls or poisons DNS resolution between check time and connect time.
   - Node.js global `fetch` is backed by `undici` and accepts a `dispatcher` option (`https://nodejs.org/api/globals.html#custom-dispatcher`). Configure an `undici` `Agent` with a custom `connect.lookup` function that resolves `A` and `AAAA` records, normalizes IPv4-mapped IPv6 (`::ffff:0:0/96`) and NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`) to native IPv4 before checking, rejects any non-public address (`127.0.0.0/8`, `0.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` including AWS/GCP IMDS `169.254.169.254`, `224.0.0.0/4`, `::1/128`, `fc00::/7`, `fe80::/10`, `ff00::/8`), and passes the validated IP directly to the socket connect callback while preserving TLS SNI and the `Host` header.
5. **Transport hygiene and timeouts**:
   - Pass `credentials: 'omit'`, `signal: AbortSignal.timeout(3000)` per hop (capped at 8000ms total), use `HEAD` (falling back to `GET` only if a host returns `405 Method Not Allowed`), and immediately call `await response.body?.cancel()` without reading HTML bodies.

---

## Places API (New) lookup strategy, field masks, and SKU billing

### Endpoint selection and cost comparison

Google Places API (New) offers two primary endpoints for merchant onboarding lookup:

1. **Place Details (New)**: `GET https://places.googleapis.com/v1/places/{PLACE_ID}` (`https://developers.google.com/maps/documentation/places/web-service/place-details`). Requires a Place ID (`ChIJ...` / `GhIJ...`).
2. **Text Search (New)**: `POST https://places.googleapis.com/v1/places:searchText` (`https://developers.google.com/maps/documentation/places/web-service/text-search`). Accepts `textQuery` plus `locationBias`, `regionCode`, and `languageCode`.

Both methods require an explicit field mask via the `X-Goog-FieldMask` header or `fields` query parameter; omitting it returns an error (`https://developers.google.com/maps/documentation/places/web-service/choose-fields`). Google bills each request once at the **highest SKU** among the fields included in the field mask (`https://developers.google.com/maps/documentation/places/web-service/usage-and-billing`).

### Field-to-SKU matrix (Global Pay-As-You-Go pricing)

Prices and monthly free usage caps below are verified against `https://developers.google.com/maps/documentation/places/web-service/data-fields` and `https://developers.google.com/maps/billing-and-pricing/pricing` (USD per 1,000 events after free cap):

| Desired MeracikWeb Data             | Places API (New) Field                  | Place Details SKU       | Place Details Free/mo & Cap-100k | Text Search Field (`places.*`)                               | Text Search SKU         | Text Search Free/mo & Cap-100k |
| :---------------------------------- | :-------------------------------------- | :---------------------- | :------------------------------- | :----------------------------------------------------------- | :---------------------- | :----------------------------- |
| Canonical Place ID                  | `id`                                    | Essentials (IDs Only)   | Unlimited / **$0.00**            | `places.id`                                                  | Essentials (IDs Only)   | Unlimited / **$0.00**          |
| Formatted street address            | `formattedAddress`                      | Essentials              | 10,000 / **$5.00**               | `places.formattedAddress`                                    | Pro                     | 5,000 / **$32.00**             |
| City / Regency extraction           | `addressComponents`                     | Essentials              | 10,000 / **$5.00**               | `places.addressComponents`                                   | Pro                     | 5,000 / **$32.00**             |
| Secondary place type tags           | `types`                                 | Essentials              | 10,000 / **$5.00**               | `places.types`                                               | Pro                     | 5,000 / **$32.00**             |
| Coordinates (30-day cache max)      | `location`                              | Essentials              | 10,000 / **$5.00**               | `places.location`                                            | Pro                     | 5,000 / **$32.00**             |
| Business display name               | `displayName`                           | Pro                     | 5,000 / **$17.00**               | `places.displayName`                                         | Pro                     | 5,000 / **$32.00**             |
| Primary category                    | `primaryType`                           | Pro                     | 5,000 / **$17.00**               | `places.primaryType`                                         | Pro                     | 5,000 / **$32.00**             |
| Localized category label            | `primaryTypeDisplayName`                | Pro                     | 5,000 / **$17.00**               | `places.primaryTypeDisplayName`                              | Pro                     | 5,000 / **$32.00**             |
| Canonical Maps URL                  | `googleMapsUri`                         | Pro                     | 5,000 / **$17.00**               | `places.googleMapsUri`                                       | Pro                     | 5,000 / **$32.00**             |
| Operational status                  | `businessStatus`                        | Pro                     | 5,000 / **$17.00**               | `places.businessStatus`                                      | Pro                     | 5,000 / **$32.00**             |
| Local phone number                  | `nationalPhoneNumber`                   | **Enterprise**          | 1,000 / **$20.00**               | `places.nationalPhoneNumber`                                 | **Enterprise**          | 1,000 / **$35.00**             |
| International phone number          | `internationalPhoneNumber`              | **Enterprise**          | 1,000 / **$20.00**               | `places.internationalPhoneNumber`                            | **Enterprise**          | 1,000 / **$35.00**             |
| Weekly schedule                     | `regularOpeningHours`                   | **Enterprise**          | 1,000 / **$20.00**               | `places.regularOpeningHours`                                 | **Enterprise**          | 1,000 / **$35.00**             |
| External website link               | `websiteUri`                            | **Enterprise**          | 1,000 / **$20.00**               | `places.websiteUri`                                          | **Enterprise**          | 1,000 / **$35.00**             |
| Reviews / AI summary / Dining flags | `reviews`, `editorialSummary`, `dineIn` | Enterprise + Atmosphere | 1,000 / **$25.00**               | `places.reviews`, `places.editorialSummary`, `places.dineIn` | Enterprise + Atmosphere | 1,000 / **$40.00**             |

### Cost-optimal two-step lookup rule

Note the asymmetry in Google's SKU tables (`data-fields.md.txt`):

- On `Place Details (New)`, `formattedAddress`, `addressComponents`, and `types` are in the **Essentials** tier, whereas `displayName`, `primaryType`, and `googleMapsUri` are in **Pro** ($17/1k), and `nationalPhoneNumber` and `regularOpeningHours` trigger **Enterprise** ($20/1k, 1,000 free/mo).
- On `Text Search (New)`, requesting `places.id` alone is **free forever** (`Text Search Essentials (IDs Only)`, $0, unlimited cap). Requesting any other field immediately jumps to Pro ($32/1k) or Enterprise ($35/1k).

Therefore, when a URL does not already contain a `ChIJ...` Place ID:

1. Resolve the Place ID via `ResolveMapsUrls` ($0) or `Text Search (New)` with `X-Goog-FieldMask: places.id` ($0).
2. Call `Place Details (New)` once using that Place ID with the exact Enterprise FieldMask:
   `id,displayName,formattedAddress,addressComponents,primaryType,primaryTypeDisplayName,types,nationalPhoneNumber,internationalPhoneNumber,regularOpeningHours,googleMapsUri,businessStatus,movedPlaceId`

This two-step flow costs **$0 + $20.00/1k** (with the first 1,000 Place Details calls each month free), compared to **$35.00/1k** for a single `Text Search (New)` call with Enterprise fields. Note that `Place Photos (New)` carries a separate **$7.00/1k** charge per fetched photo (`pricing.md.txt`) and requires strict per-photo author attribution and Google Maps deep links (`policies.md.txt`), so v1 should omit `photos` from onboarding field masks.

### API key security

Per `https://developers.google.com/maps/api-security-best-practices` and `https://developers.google.com/maps/documentation/places/web-service/get-api-key`:

- Keep `GOOGLE_MAPS_API_KEY` server-only (`src/lib/env.ts:15-25`, never `NEXT_PUBLIC_*`).
- Apply **API restrictions** in Google Cloud Console limiting the key strictly to **Places API (New)** (`places.googleapis.com`) and, if used, **Maps Experience agent tools** (`mapstools.googleapis.com`).
- Apply **Application restrictions** (egress IP addresses / CIDR subnets of the server runtime) when hosting on static egress, and set billing quota alerts in Google Cloud.

---

## Schema mapping, Indonesia localization, and compliance

### Request locale settings for Indonesia

- Set `languageCode=id` (Indonesian is officially supported per `https://developers.google.com/maps/faq#languagesupport`) and `regionCode=ID` on both `Text Search (New)` and `Place Details (New)` requests (`place-details.md.txt`, `text-search.md.txt`).
- Effect of `languageCode=id`: `displayName`, `primaryTypeDisplayName`, and `regularOpeningHours.weekdayDescriptions` return localized Indonesian strings (such as `"Senin: 08.00 - 21.00"`), while street addresses remain readable locally.
- Effect of `regionCode=ID`: `formattedAddress` omits the trailing `"Indonesia"` country string when the place is in Indonesia (`place-details.md.txt`), matching standard domestic display expectations.

### Field-by-field mapping into MeracikWeb

| Google Place Field                                 | Target in MeracikWeb                                                                                        | Transformation and Indonesian Edge Cases                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| :------------------------------------------------- | :---------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                               | New `tenants.googlePlaceId` column (`text`, nullable)                                                       | Persist raw Place ID (e.g. `ChIJ...`). Exempt from caching limits indefinitely. Refresh via `GET /v1/places/{id}?fields=id` ($0) if older than 12 months (`place-id.md.txt`).                                                                                                                                                                                                                                                                                                                                                                                |
| `googleMapsUri`                                    | `tenants.googleMapsUrl` (`src/db/schema/auth.ts:79`)                                                        | Replace raw pasted `maps.app.goo.gl` short link with the canonical `googleMapsUri` returned by Places API (New).                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `displayName.text`                                 | `tenants.name` (`auth.ts:72`), `business.name` (`schema.ts:66`)                                             | Authoritative store name; replaces user guessing when user only pastes a URL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `formattedAddress`                                 | `tenants.address` (`auth.ts:73`), `business.address` (`schema.ts:67`)                                       | Full street address without redundant country suffix (`regionCode=ID`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `addressComponents`                                | `tenants.city` (`auth.ts:75`, `varchar(100)`), `business.city` (`schema.ts:70`)                             | In Indonesian addresses, `locality` often maps to a _kecamatan_ (district) or is absent (notably in DKI Jakarta), while `administrative_area_level_2` holds the _Kota_ or _Kabupaten_ (e.g. `Kota Jakarta Selatan`, `Kota Bandung`, `Kabupaten Sleman`) and `administrative_area_level_1` holds the province (`Daerah Khusus Ibukota Jakarta`). Extract in precedence order: `administrative_area_level_2` -> `locality` -> `administrative_area_level_1`, reading `longText`.                                                                               |
| `nationalPhoneNumber` / `internationalPhoneNumber` | `tenants.phone` (`auth.ts:84`, `varchar(32)`), `business.phone` (`schema.ts:73`)                            | Validate before feeding to WhatsApp checkout. Indonesian mobile numbers start with `08...` (`nationalPhoneNumber`) or `+62 8...` (`internationalPhoneNumber`). Landlines start with `(021)`, `(022)`, `(031)`, etc. Display landlines for informational contact, and prompt the merchant to confirm a `628...` mobile WhatsApp number before binding `resolveTenantWhatsAppNumber()` (`whatsapp.ts:33-51`).                                                                                                                                                  |
| `regularOpeningHours`                              | `tenants.operatingHours` (`auth.ts:82`, `OperatingHours` JSONB)                                             | Map `periods[]` (`open: {day, hour, minute}`, `close?: {day, hour, minute}`) onto Indonesian weekdays `['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']` ordered Monday through Sunday to match `DEFAULT_DAYS` (`operating-hours.tsx:15`). Format `HH:MM` zero-padded. Handle 24-hour places (`open.day === 0 && open.hour === 0 && open.minute === 0 && !close` per `places.md.txt`) as `00:00` to `23:59`, and days absent from `periods` as `{ day, open: '', close: '', closed: true }`. Populate `raw` with `weekdayDescriptions.join(' | ')`. |
| `primaryType`, `types`                             | `tenants.category` (`auth.ts:74`), `Archetype` (`archetype.ts:80`), `STORE_CATEGORIES` (`constants.ts:1-9`) | Map Places API Table A types (e.g. `coffee_shop`, `cafe`, `restaurant`, `indonesian_restaurant`, `bakery` -> `fnb`; `clothing_store`, `electronics_store`, `beauty_salon`, `barber_shop`, `laundry` -> `retail`) deterministically before invoking Gemini.                                                                                                                                                                                                                                                                                                   |
| `businessStatus`, `movedPlaceId`                   | Onboarding UI warning                                                                                       | If `businessStatus === 'CLOSED_PERMANENTLY'` and `movedPlaceId` is set, follow `movedPlaceId` or warn the merchant; if `CLOSED_TEMPORARILY`, show a non-blocking alert in the confirmation form.                                                                                                                                                                                                                                                                                                                                                             |

### Google Maps Platform Terms of Service and caching compliance

Google Maps Platform Terms of Service Section 3.2.3(a) and (b) and the Places API Policies (`https://developers.google.com/maps/documentation/places/web-service/policies`, `https://cloud.google.com/maps-platform/terms/maps-service-terms` §A.3 and §B.15) restrict storing Google Maps Content:

- **Prohibited**: Scraping, indexing, or storing Google Maps business names, addresses, opening hours, photos, or user reviews outside Google Maps Platform Services as a cached copy of Google's database.
- **Explicit exceptions**: `place_id` values may be cached **indefinitely** (§A.3), and `latitude`/`longitude` coordinates may be cached for up to **30 consecutive calendar days** (§B.15.3).
- **Attribution**: Displaying unedited Google Maps Platform Content (such as Google user reviews or AI summaries) requires Google Maps logo or `"Google Maps"` text attribution with `translate="no"`, author avatars/names, and direct links via `googleMapsUri` (`policies.md.txt`).
- **Recommended v1 pattern**: Do not silently persist raw Google Maps data into `tenants` or `storefrontConfigs.reviews` on the merchant's behalf. Instead, use `Place Details (New)` to **pre-fill an editable merchant onboarding form** (Step 2 of `OnboardingWizard` or the draft generator UI). Once the merchant reviews, edits, and submits their own business name, address, WhatsApp number, and hours, the saved fields represent merchant-confirmed first-party tenant data, while `tenants.googlePlaceId` and `tenants.googleMapsUrl` serve as the compliant Google Maps reference.

---

## Failure modes and fallback paths

Every step in link resolution and API lookup can fail in production. The table below maps each failure mode to deterministic handling without blocking onboarding.

| Failure Mode                                                                                    | Cause                                                                                | Detection                                                                                                              | Fallback / Recovery Path                                                                                                                                                                                                                                                                                                                                                        |
| :---------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Invalid or unsupported URL host                                                                 | Merchant pastes a non-Maps link, IP literal, `http://`, or malicious redirect target | Fails Zod / `URL` parse or SSRF hostname/IP check                                                                      | Return `400` validation error asking for a valid `maps.app.goo.gl` or `google.com/maps` link; keep manual onboarding fields editable.                                                                                                                                                                                                                                           |
| Short link `404` or interstitial                                                                | Inactive legacy `goo.gl/maps` link hit post-August 2025 deprecation, or typo         | HTTP `404` or `200` without `Location` header on `goo.gl`                                                              | Retry once with `?si=1` appended for `goo.gl` links (`developers.googleblog.com`); if still unresolved, prompt merchant to open the pin in Google Maps and share a fresh link or enter details manually.                                                                                                                                                                        |
| URL has no `ChIJ` Place ID (only FTID `0x...:0x...`, `/maps/place/<name>/@lat,lng`, or `?cid=`) | Standard desktop browser URL or Google Search CID link                               | Parser finds no `ChIJ...` / `GhIJ...` token                                                                            | 1. Try `ResolveMapsUrls` ($0) if enabled. 2. Otherwise extract `<name>` + `!3d<lat>!4d<lng>` (or `@lat,lng`) from the expanded URL and call `Text Search (New)` with `locationBias.circle` (radius `200.0` m), `regionCode: 'ID'`, and `X-Goog-FieldMask: places.id,places.displayName,places.formattedAddress` (or `places.id` only if returning top 1 high-confidence match). |
| Generic search or coordinate-only URL                                                           | Merchant pastes `?q=coffee+shop` or a raw pin drop `37.42,-122.08`                   | `ResolveMapsUrls` returns `INVALID_ARGUMENT`; parser sees `/maps/search/` or coordinate-only `?q=`                     | Do not auto-pick a random business. If text + coordinates exist, run `Text Search (New)` (`places.id,places.displayName,places.formattedAddress`, Pro SKU) and present up to 3 candidate matches for the merchant to click, or fall back to manual input.                                                                                                                       |
| Place Details returns `404` / `NOT_FOUND`                                                       | Obsolete or merged Place ID                                                          | `NOT_FOUND` error from `/v1/places/{id}`                                                                               | Fall back to `Text Search (New)` using the place name + coordinates extracted from the expanded URL; if still empty, open manual fields.                                                                                                                                                                                                                                        |
| Place is `CLOSED_PERMANENTLY` or `movedPlaceId` present                                         | Merchant pasted an outdated listing                                                  | `businessStatus` check                                                                                                 | If `movedPlaceId` is returned, re-query `Place Details (New)` for `movedPlaceId`; otherwise warn the merchant that Google Maps marks the place closed and let them confirm before saving.                                                                                                                                                                                       |
| Missing phone or opening hours                                                                  | Unclaimed or incomplete Indonesian UMKM listing on Google Maps                       | `nationalPhoneNumber` or `regularOpeningHours` omitted in JSON (proto3 omits unset fields, per `choose-fields.md.txt`) | Leave phone blank or pre-fill only verified fields; show inline prompt for WhatsApp number (`08...`) and default `OperatingHours` editor rather than inventing hours.                                                                                                                                                                                                           |
| Google Places API quota / `403` / `5xx` / timeout                                               | Billing cap hit, key restriction mismatch, or transient network error                | HTTP `429` / `403` / `5xx` or `AbortError`                                                                             | Log structured error server-side, degrade gracefully to manual onboarding (or name-only Gemini draft if requested) with a clear non-fatal notice; never block merchant registration on Places API availability.                                                                                                                                                                 |

---

## Recommended v1 architecture for `src/features/generator/` and onboarding

Per `docs/adr/0008-feature-sliced-architecture-and-route-groups.md`, keep all Google Maps resolution logic inside `src/features/generator/` (server-only modules) and expose a thin Server Action or Route Handler to `OnboardingWizard`.

### 1. New server-only modules in `src/features/generator/`

- `src/features/generator/maps-url.ts`:
  - `parseGoogleMapsInput(rawInput: string)`: accepts raw Place IDs (`ChIJ...` / `GhIJ...`) or `https://` URLs; validates against strict hostname/path allowlists (`maps.app.goo.gl`, `goo.gl/maps`, `g.page`, `google.com/maps`, `google.co.id/maps`, `maps.google.com`, `maps.google.co.id`).
  - `extractPlaceHints(url: URL)`: extracts `placeId` (`query_place_id`, `destination_place_id`, `q=place_id:...`, `!1sChIJ...`), `cid` (`?cid=...`), `ftid` (`!1s0x...:0x...`), `placeName` (`/maps/place/<name>/...`), and `coordinates` (preferring `!3d<lat>!4d<lng>` over `@<lat>,<lng>`).
  - `expandMapsUrlSafely(url: URL)`: SSRF-hardened redirect expander (`redirect: 'manual'`, `MAX_REDIRECTS = 5`, `AbortSignal.timeout(3000)`, `undici` custom `Agent` DNS-pinning IP filter blocking RFC1918/loopback/link-local/IMDS/ULA/mapped-IPv6/NAT64).
- `src/features/generator/places-client.ts` (`'server-only'`):
  - `resolvePlaceIdFromUrl(rawInput: string)`: checks direct `ChIJ...` extraction first ($0, 0 calls); tries `POST https://mapstools.googleapis.com/v1:resolveMapsUrls` ($0, if enabled) or `expandMapsUrlSafely()` + `POST https://places.googleapis.com/v1/places:searchText` with `X-Goog-FieldMask: places.id` ($0).
  - `fetchPlaceDetails(placeId: string)`: calls `GET https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=id&regionCode=ID` with header `X-Goog-FieldMask: id,displayName,formattedAddress,addressComponents,primaryType,primaryTypeDisplayName,types,nationalPhoneNumber,internationalPhoneNumber,regularOpeningHours,googleMapsUri,businessStatus,movedPlaceId`.
- `src/features/generator/places-mapper.ts`:
  - Maps `Place` response into typed `VerifiedBusinessProfile`:
    - `googlePlaceId`, `googleMapsUrl` (`googleMapsUri`), `name` (`displayName.text`), `address` (`formattedAddress`), `city` (Indonesian `administrative_area_level_2` -> `locality` -> `administrative_area_level_1` fallback), `phone` (distinguishing `08`/`+628` WhatsApp-ready numbers from landlines), `operatingHours` (`periods[]` -> `DailySchedule[]` + `weekdayDescriptions` -> `raw`), `primaryType`, `types`, `suggestedCategory` (`STORE_CATEGORIES`), and `suggestedArchetype` (`'fnb' | 'retail'`).

### 2. Feeding verified data into Gemini (`src/features/generator/gemini.ts` and `generator.ts`)

1. **Pre-generation lookup**: In `generateStorefrontDraft()` (`src/features/generator/generator.ts:29-75`), if `mapsUrl` or `googleMapsUrl` is provided (or `placeId` is passed), resolve `VerifiedBusinessProfile` _before_ calling `generateWithGemini()`.
2. **Ground the Gemini prompt**: Update `buildGeminiPrompt()` (`src/features/generator/gemini.ts:9-87`) to accept optional `verifiedPlace?: VerifiedBusinessProfile`. Pass the verified `displayName`, `formattedAddress`, `city`, `primaryType`, and `types` as read-only context so Gemini generates Indonesian `tagline`, `brandingContent` (`heroTitle`, `heroSubtitle`, `usps`, `faqs`), `categories`, `products`, and `variants` tailored to the actual business type.
3. **Lock verified fields post-generation**: Inside `generateStorefrontDraft()`, overwrite `generatedData.business` factual fields (`name`, `address`, `city`, `phone` if mobile-verified, `operatingHours`, `category`, `googleMapsUrl`) with the verified Google Places values (or merchant-confirmed overrides) rather than trusting Gemini's JSON output for factual store details.

### 3. Onboarding UX flow (`src/features/auth/components/onboarding-wizard.tsx`)

- Add an optional `"Import dari Link Google Maps"` input at the top of Step 2 in `OnboardingWizard` (`onboarding-wizard.tsx:317`) backed by a lightweight authenticated lookup endpoint (`POST /api/onboarding/resolve-maps-link` or a Server Action in `src/features/auth/actions.ts`).
- When the merchant pastes a link and clicks import:
  1. The server resolves the Place ID and fetches `Place Details (New)` with the Enterprise field mask.
  2. The form pre-fills `storeName`, `slug` (via `generateSlug`), `category` (mapped to `STORE_CATEGORIES`), `phone` (with an inline hint if Google Maps returned a landline instead of a `08...` WhatsApp number), plus hidden/editable confirmation fields for `address`, `city`, `operatingHours`, `googlePlaceId`, and canonical `googleMapsUrl`.
  3. The merchant reviews and submits Step 2, ensuring persisted `tenants` attributes are explicitly confirmed by the merchant in compliance with Google Maps Platform Terms of Service.
