# Google Maps onboarding flow and AI storefront seeding specification

> Status: Accepted specification (Wayfinder ticket #56, reconciled under #66; companions `ADR-0001`, `ADR-0007`, `ADR-0008`, `ADR-0014`, `docs/specs/i18n-and-localization.md`, and `docs/research/google-maps-import.md`)

This specification defines the merchant registration flow, Google Maps URL resolution and Places API (New) lookup pipeline, Step 2 onboarding fields, `Business Type` and `Transaction Intent` data model, and OpenAI starter seeding contract connecting FigCraft `Auth & Onboarding` with `src/features/auth/`, `src/features/generator/`, `src/app/(auth)/`, `src/app/api/`, and `src/db/schema/`.

## Overview and scope

Version 1 unifies account sign-up, Google Maps import, manual business setup, and OpenAI storefront seeding into one owned `Tenant` launch pipeline.

- **Auth and onboarding screens**: `MeracikWeb - Register · Create Account` and `MeracikWeb - Onboarding` screens 1 through 5 in `docs/design/meracikweb-platform.figcraft`, implemented in `src/app/(auth)/` (with its dedicated root layout `src/app/(auth)/layout.tsx`) and `src/features/auth/`. All `Platform UI` text renders in Indonesian (`id`, default) and English (`en`) from `src/lib/i18n/messages/{id,en}/auth.json` and `common.json` via `next-intl`.
- **Maps lookup and slug APIs**: Authenticated endpoints under `src/app/api/onboarding/` (`maxDuration = 30` on `resolve-maps-link`) backed by server-only URL parsing, first-party `resolveMapsUrls` resolution, Upstash Redis caching/rate limiting, and Google Places API (New) helpers in `src/features/generator/`.
- **AI starter seeding**: Clean replacement of Google Gemini (`src/features/generator/gemini.ts` and `GEMINI_API_KEY`) with OpenAI's Responses API (`src/features/generator/openai.ts`, `OPENAI_API_KEY`, and `OPENAI_MODEL`), invoked inline during `createStoreOnboardingAction` with graceful failure fallback and an authenticated retry seam at `POST /api/generate`.
- **Storefront compatibility**: Persists `Roast Craft` default `Theme` configuration and omits `Storefront Chrome` default section headings from `storefront_configs` per `ADR-0014`, so public `Storefront` blocks resolve headings dynamically from `organization.defaultLocale` (`'id' | 'en'`). Rebuilt block schemas stay owned by ticket #57.

---

## Auth and onboarding user flow

### Route entry and step boundaries

| Route or state | Condition                                                             | Behavior                                                                                                                        |
| :------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| `/register`    | Unauthenticated visitor                                               | Renders account registration (`Register · Create Account`).                                                                     |
| `/register`    | Authenticated user with zero `Tenant` records                         | Redirects to `/onboarding`.                                                                                                     |
| `/register`    | Authenticated user with at least one `Tenant`                         | Redirects to `/dashboard`.                                                                                                      |
| `/onboarding`  | Unauthenticated visitor                                               | Renders the shared account registration screen, then advances directly into post-auth `Tenant` setup without losing flow state. |
| `/onboarding`  | Authenticated user (email or Google OAuth) with zero `Tenant` records | Enters `Step 1 of 2` (`Import Business (Google Maps)`).                                                                         |
| `/onboarding`  | Authenticated user with at least one `Tenant`                         | Redirects to `/dashboard`.                                                                                                      |

### Localization and Zod validation in `(auth)`

1. **Dedicated root layout**: `src/app/(auth)/layout.tsx` sets `export const instant = false`, reads the `NEXT_LOCALE` cookie (defaulting to `'id'`), sets `<html lang={platformLocale}>`, and wraps `/register`, `/login`, and `/onboarding` in a scoped `<NextIntlClientProvider>` using `src/lib/i18n/messages/{id,en}/auth.json` and `common.json`.
2. **Language switcher**: The `(auth)` header includes the `ID | EN` switcher that updates `NEXT_LOCALE` (`path=/; max-age=31536000; SameSite=Lax`) and calls `router.refresh()`.
3. **Contextual Zod v4 errors**: `createStoreOnboardingAction` validates via localized `buildCreateStoreOnboardingSchema(tAuth, tCommon)` inside `next-safe-action`'s async `.inputSchema()` factory using the active `NEXT_LOCALE` cookie, while client-side forms pass `useTranslations('auth')` and `useTranslations('common')` into the same shared schema factory.

### Account registration screen (`Register · Create Account`)

Align `Platform UI` registration fields directly with FigCraft:

1. **Email registration fields**: Collect `Email address` and `Password` (minimum 8 characters), plus a required `Terms` (`/terms`) and `Privacy Policy` (`/privacy`) consent checkbox (`docs/specs/marketing-and-public-pages.md`).
2. **No `Full name` input**: Drop the `Full name` input from email registration. Derive the initial `user.name` column from the email local-part until the user edits their profile, while Google OAuth sign-ups populate `user.name` from the Google profile.
3. **Google SSO**: `Continue with Google` authenticates via Better Auth (`callbackURL: '/onboarding'`). First-time Google OAuth merchants without a `Tenant` land directly on post-auth `Step 1 of 2`.

### Two-step `Tenant` setup inside `/onboarding`

Scope the `Step 1 of 2` and `Step 2 of 2` header badges exclusively to the two post-auth `Tenant` setup screens:

1. **`Step 1 of 2` (`Set up your business`)**:
   - Presents the `Google Maps link` input and `Import from Google Maps` primary button.
   - Presents an `or` divider and the `Enter business details manually` secondary button.
   - Clicking `Import from Google Maps` sends `POST /api/onboarding/resolve-maps-link` synchronously with an inline loading state on the button.
   - On single exact place resolution, transitions to `Step 2 of 2` in `Confirm Google Maps Details` mode with pre-filled fields and the `Google Places Verified Card`.
   - On multi-candidate search or coordinate URLs, displays up to 3 candidate cards inline for selection before advancing to `Step 2 of 2`.
   - Clicking `Enter business details manually` advances to `Step 2 of 2` in `Business Details (Manual)` mode with blank fields.
2. **`Step 2 of 2` (`Tell us about your business` or `Confirm your business details`)**:
   - `Back` in the top bar and `Change` inside `Google Places Verified Card` return the merchant to `Step 1 of 2` without discarding edits unnecessarily (clearing imported Google Place metadata if they choose manual entry instead).
   - Submitting `Create storefront` or `Confirm & launch storefront` displays a `"Creating your storefront and starter catalog..."` loading state while `createStoreOnboardingAction` executes and then redirects to `/dashboard`.

---

## Google Maps URL resolution and Places API (New) pipeline

### Endpoint and client contract

Expose an authenticated route handler at `POST /api/onboarding/resolve-maps-link` (covered by an authenticated session check returning `401` JSON when unauthenticated, per-user rate limiting, and per-session response caching keyed by normalized input URL and resolved `googlePlaceId` so repeated clicks do not trigger duplicate Google API billing).

```
User URL / Place ID
  │
  ├─► parseGoogleMapsInput() ──► explicit ChIJ/GhIJ Place ID? ──(yes)──► Place Details (New) Enterprise
  │
  ├─► generic /maps/search/ or coordinate URL ──► Text Search (Pro: up to 3 candidates) ──► user picks 1 ──► Place Details (New) Enterprise
  │
  └─(no)──► resolvePlaceIdViaMapsTools() (POST mapstools.googleapis.com/v1:resolveMapsUrls, $0)
              │
              ├─► resolved placeId ──► Place Details (New) Enterprise
              │
              └─► 403/5xx with placeName/searchQuery ──► Text Search (places.id only, $0) ──► Place Details (New) Enterprise
                                                        (otherwise HTTP 502 / 404 manual entry fallback)
```

### Server-only modules in `src/features/generator/`

1. **`src/features/generator/maps-url.ts`**:
   - `parseGoogleMapsInput(rawInput: string)`: Validates `https://` URLs with WHATWG `new URL()` (rejecting credentials, custom ports, and non-HTTPS schemes) or raw `ChIJ`/`GhIJ` Place IDs.
   - Host allowlist: `maps.app.goo.gl`, `goo.gl` (path `/maps/...`), `g.page`, `maps.google.com`, `maps.google.co.id`, and `/maps` paths on `www.google.com`, `google.com`, `www.google.co.id`, and `google.co.id`.
   - `extractPlaceHints(url: URL)`: Extracts explicit Place IDs (`query_place_id`, `destination_place_id`, `q=place_id:...`, `!1sChIJ...`), hex FTIDs (`!1s0x...:0x...` and `&ftid=0x...:0x...` query parameters), decimal CIDs (`?cid=...`), path names (`/maps/place/<name>/...`), and coordinates (`!3d<lat>!4d<lng>` ahead of `@<lat>,<lng>`).
2. **`src/features/generator/places-client.ts`** (`'server-only'`):
   - Uses `env.GOOGLE_MAPS_API_KEY` (server-only, restricted in Google Cloud Console to `places.googleapis.com` and `mapstools.googleapis.com`) through `@/lib/http/client` (`8,000` ms per attempt, `16,000` ms total, `maxRetries: 2`, parsing Google `{ error: { code, message, status } }` before canceling error bodies).
   - Resolves Place IDs via direct extraction ($0), `POST https://mapstools.googleapis.com/v1:resolveMapsUrls` ($0, with single-item retry on gRPC `13` `INTERNAL` errors), or `POST https://places.googleapis.com/v1/places:searchText` with `X-Goog-FieldMask: places.id` ($0) when `resolveMapsUrls` fails with HTTP `403` or `5xx` and a `placeName`/`searchQuery` fallback query exists (returning `502` manual fallback when no fallback query exists).

- Calls `GET https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=${activeLocale}&regionCode=ID` (where `activeLocale` is `'id' | 'en'` matching the merchant's active `Platform UI` locale and defaulting to `'id'`, while `regionCode=ID` stays fixed) with exact **Enterprise** `X-Goog-FieldMask`:
  `id,displayName,formattedAddress,addressComponents,primaryType,primaryTypeDisplayName,types,nationalPhoneNumber,internationalPhoneNumber,regularOpeningHours,googleMapsUri,businessStatus,movedPlaceId`
- **Explicit SKU exclusions**: Never request `rating`, `userRatingCount`, `reviews`, `editorialSummary`, `photos`, or dining atmosphere flags (`dineIn`, etc.). This keeps calls on the **Enterprise** SKU (1,000 free calls per month, then $20.00 per 1,000) rather than `Enterprise + Atmosphere` ($25.00 per 1,000) and avoids Google Maps user-review attribution and storage violations (§3.2.3).
- Never copy or store Google user reviews into `storefront_configs`. Display only a link to `tenant.googleMapsUrl` in the public `Storefront` reviews section (`#57`) alongside merchant-authored testimonials.

3. **`src/features/generator/places-mapper.ts`**:
   - Maps `addressComponents` to `city` in precedence order: `administrative_area_level_2` (Kota/Kabupaten), `locality`, `administrative_area_level_1`.
   - Normalizes `regularOpeningHours.periods` onto structured `OperatingHours` keys (`monday` through `sunday` plus `schedules[]` with `HH:MM` zero-padded times, handling 24-hour places where `open.day === 0 && open.hour === 0 && !close` as `00:00` to `23:59`, and closed days as `{ open: '', close: '', closed: true }`).
   - Runs the deterministic Google Place type normalizer (`primaryType` -> sanitized `types[]` specificity scan -> suffix heuristics -> `tableBFallbacks` -> unclassified) after stripping the 33 unconditional Table B exclusions and 89 non-merchant Table A exclusions from `docs/research/google-place-types.md`.

### Failure modes and non-blocking fallbacks

| Failure or edge condition                                                | Behavior                                                                                                                                                                                                      |
| :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Invalid or unsupported URL host                                          | Return HTTP `400` inline validation error asking for a valid Google Maps link; keep manual setup button active.                                                                                               |
| Short link or legacy `goo.gl/maps` fails or is unsupported               | Return `NOT_FOUND` (`404`) on `INVALID_ARGUMENT` or `UPSTREAM_ERROR` (`502`) when `resolveMapsUrls` fails without a `fallbackQuery`; keep manual setup active (`fallbackToManual: true`).                     |
| Generic `/maps/search/` or coordinate-only URL                           | Run `Text Search (New)` (`places.id,places.displayName,places.formattedAddress`, Pro SKU) with `languageCode: activeLocale` and `regionCode: 'ID'` and return up to 3 candidate cards for merchant selection. |
| `CLOSED_PERMANENTLY` with `movedPlaceId`                                 | Automatically follow `movedPlaceId` once via `Place Details (New)` and notify the merchant that the active listing was loaded.                                                                                |
| `CLOSED_PERMANENTLY` without `movedPlaceId`, or `CLOSED_TEMPORARILY`     | Proceed to Step 2 with a non-blocking warning banner so the merchant can verify status before launching.                                                                                                      |
| Place has only excluded non-merchant types (`unclassified_non_merchant`) | Pre-fill name, address, city, and hours if present, leave `Business Type` unselected, and prompt the merchant to pick a commercial category or `Other`.                                                       |
| Google Maps lists a landline phone or omits phone                        | Leave the `+62` `Phone number` input empty; if a landline (such as `(021) 555-1234`) was returned, display it in an inline notice prompting for a mobile number (`8xx`).                                      |
| Missing `regularOpeningHours`                                            | Leave `Operating hours` empty/editable in Step 2 without inventing hours.                                                                                                                                     |
| Google API `429`, `403`, `5xx`, or timeout                               | Log structured server error and show a non-fatal notice inviting manual setup so merchant registration is never blocked.                                                                                      |

---

## Step 2 form contract and validation

Both `Business Details (Manual)` and `Confirm Google Maps Details` render the same unified form layout (plus `Google Places Verified Card` at the top when imported from Google Maps).

### Verified card (`Confirm Google Maps Details` only)

Display the verified business name, formatted street address, operational badge when relevant, and a `Change` link returning to `Step 1 of 2`. Remove `· 4.9 (412 reviews)` from FigCraft so no Atmosphere-tier rating or review count is implied.

### Step 2 fields

| Field                         | Required      | Pre-filled from Maps                                                              | Persistence target                                                                          | Rules and UI details                                                                                                                                                                                                                                                                                                                                             |
| :---------------------------- | :------------ | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Business name`               | Yes           | `displayName.text`                                                                | `organization.name`                                                                         | Trimmed, `1` to `100` chars. Updates slug automatically until merchant edits slug manually.                                                                                                                                                                                                                                                                      |
| `Storefront web address`      | Yes           | `generateSlug(name)`                                                              | `organization.slug`                                                                         | Suffix `.meracikweb.id`. Regex `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, max `50` chars. Authenticated live check via `GET /api/onboarding/slug-availability?slug=...` returns `{ available: boolean }`, and both that endpoint and `createStoreOnboardingAction` reject `RESERVED_SLUGS` from `src/lib/config/routing.ts` per `#63` alongside database uniqueness checks. |
| `Business Type` combobox      | Yes           | Deterministic Place type match (`null` if `unclassified_non_merchant`)            | `organization.businessType` + `organization.category`                                       | Searchable popover with 6 filter chips (`All`, `Food & Beverage`, `Beauty & Wellness`, `Services`, `Hospitality`, `Retail`), 5 grouped preset sections, plus one ungrouped `Other` option at the bottom. Runtime labels localize via `messages/{id,en}/auth.json` while persisted slugs stay canonical.                                                          |
| `Transaction Intent` selector | Yes           | Auto-selected by preset sub-category (`direct_order` for `Other`)                 | `organization.transactionIntent`                                                            | 2x2 `SelectableCard` radio group (`Direct order`, `Appointment & booking`, `Inquiry & custom quote`, `Room or table reservations`). Localized helper text reads `"Auto-selected for <sub-category> — you can switch anytime."` (or its Indonesian equivalent) until overridden.                                                                                  |
| `Phone number`                | Yes           | Mobile `nationalPhoneNumber` stripped of `0`/`+62` (blank if landline or missing) | `organization.phone`                                                                        | Canonical UI label is **`Phone number`**. Static `+62` prefix; input accepts Indonesian mobile numbers (`8...`, stripping pasted leading `0`, `+62`, or `62`) and persists normalized `628...` (`9` to `15` total digits starting with `628`).                                                                                                                   |
| `Address`                     | No            | `formattedAddress`                                                                | `organization.address`                                                                      | Visible standard optional input directly in Step 2 so merchants review and confirm imported Google Maps addresses under Google ToS (§3.2.3).                                                                                                                                                                                                                     |
| `City`                        | No            | Extracted from `addressComponents`                                                | `organization.city`                                                                         | Visible standard optional input (`varchar(100)`).                                                                                                                                                                                                                                                                                                                |
| `Operating hours`             | No            | Parsed `regularOpeningHours`                                                      | `organization.operatingHours`                                                               | Visible lightweight weekly schedule summary/editor directly in Step 2 (pre-filled when Google Places provides hours, editable here and in Dashboard `Settings`).                                                                                                                                                                                                 |
| Hidden verified references    | When imported | `id`, `googleMapsUri`, `{ primaryType, types }`                                   | `organization.googlePlaceId`, `organization.googleMapsUrl`, `organization.googlePlaceTypes` | Passed through validated Step 2 payload only when imported from verified lookup; cleared if merchant switches to manual entry.                                                                                                                                                                                                                                   |

### Storefront WhatsApp safety guard

Even though onboarding enforces Indonesian mobile numbers (`628...`), legacy `organization.phone` records or future edits may contain landlines. Add `isIndonesianMobileNumber(phone?: string | null): boolean` (checking normalized `^628\d{7,12}$`) in `src/features/storefront/utils/whatsapp.ts` so `resolveTenantWhatsAppNumber()` skips landlines rather than emitting broken `https://wa.me/6221...` links. Rebuilt checkout behavior when no mobile WhatsApp number exists belongs to `#57`.

---

## Domain taxonomy and Drizzle schema contract

### New and updated columns on `organization` (`src/db/schema/auth.ts`)

| Column              | Drizzle definition                                                                       | Nullable | Default          | Notes                                                                                                                                                                                                          |
| :------------------ | :--------------------------------------------------------------------------------------- | :------- | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `businessType`      | `text('business_type').$type<BusinessType \| null>()`                                    | Yes      | `null`           | `'fnb' \| 'beauty_wellness' \| 'services' \| 'hospitality' \| 'retail' \| null`. Nullable for ungrouped `Other`.                                                                                               |
| `category`          | `text('category')`                                                                       | Yes      | `null`           | Curated preset label (for example `'Coffee Shop & Roastery'`) or `'Other'`.                                                                                                                                    |
| `transactionIntent` | `text('transaction_intent').$type<TransactionIntent>()`                                  | No       | `'direct_order'` | `'direct_order' \| 'appointment_booking' \| 'inquiry_quote' \| 'reservation'`.                                                                                                                                 |
| `googlePlaceId`     | `text('google_place_id')`                                                                | Yes      | `null`           | Exempt from Google caching expiry; refresh via `$0` `fields=id` only if stale past 12 months.                                                                                                                  |
| `googlePlaceTypes`  | `jsonb('google_place_types').$type<{ primaryType?: string; types: string[] } \| null>()` | Yes      | `null`           | Preserved verbatim from Google Places API (New); `null` on manual entry.                                                                                                                                       |
| `packageTier`       | `text('package_tier').$type<SubscriptionTier \| null>()`                                 | Yes      | `null`           | `'starter' \| 'growth' \| 'scale' \| 'enterprise' \| null`. `null` until paid activation (`ADR-0011`).                                                                                                         |
| `defaultLocale`     | `text('default_locale').$type<'id' \| 'en'>().default('id').notNull()`                   | No       | `'id'`           | Initialized from the merchant's active onboarding `Platform UI` locale (`'id' \| 'en'`); editable in Dashboard `Settings`. Exposed on Better Auth `organization.additionalFields` in `src/lib/auth/server.ts`. |

Retire `STORE_CATEGORIES` (`src/features/auth/constants.ts`), `Archetype`, and `resolveArchetype()` (`src/features/storefront/utils/archetype.ts`), and update `src/features/storefront/utils/seo.ts` (`getLocalBusinessType()`) to map from `(businessType, category, googlePlaceTypes)` with `'LocalBusiness'` fallback when `businessType` is `null` (`Other`).

### Curated `Category Combobox` taxonomy across five `Business Type` groups

Match Google Table A and the five FigCraft filter tabs 1:1 (superseding `docs/research/google-place-types.md` on splitting `Services` and `Hospitality`):

| `businessType` slug | Filter tab and group heading | Curated sub-category presets               | Default `transactionIntent` | Schema.org `@type`            |
| :------------------ | :--------------------------- | :----------------------------------------- | :-------------------------- | :---------------------------- |
| `'fnb'`             | `Food & Beverage`            | `Coffee Shop & Roastery`                   | `'direct_order'`            | `CafeOrCoffeeShop`            |
| `'fnb'`             | `Food & Beverage`            | `Bakery, Pastry & Dessert`                 | `'direct_order'`            | `Bakery`                      |
| `'fnb'`             | `Food & Beverage`            | `Fast Food & Takeaway`                     | `'direct_order'`            | `FastFoodRestaurant`          |
| `'fnb'`             | `Food & Beverage`            | `Full-Service Restaurant`                  | `'direct_order'`            | `Restaurant`                  |
| `'fnb'`             | `Food & Beverage`            | `Fine Dining & Buffet`                     | `'reservation'`             | `Restaurant`                  |
| `'fnb'`             | `Food & Beverage`            | `Bar, Lounge & Winery`                     | `'direct_order'`            | `BarOrPub`                    |
| `'fnb'`             | `Food & Beverage`            | `Catering & Meal Prep`                     | `'inquiry_quote'`           | `FoodEstablishment`           |
| `'beauty_wellness'` | `Beauty & Wellness`          | `Hair Salon & Barbershop`                  | `'appointment_booking'`     | `HairSalon`                   |
| `'beauty_wellness'` | `Beauty & Wellness`          | `Beauty Salon & Skincare`                  | `'appointment_booking'`     | `BeautySalon`                 |
| `'beauty_wellness'` | `Beauty & Wellness`          | `Spa, Massage & Wellness`                  | `'appointment_booking'`     | `DaySpa`                      |
| `'beauty_wellness'` | `Beauty & Wellness`          | `Clinic & Healthcare`                      | `'appointment_booking'`     | `MedicalClinic`               |
| `'beauty_wellness'` | `Beauty & Wellness`          | `Fitness, Gym & Yoga Studio`               | `'appointment_booking'`     | `ExerciseGym`                 |
| `'services'`        | `Services`                   | `Custom Interior & Renovation`             | `'inquiry_quote'`           | `HomeAndConstructionBusiness` |
| `'services'`        | `Services`                   | `Professional, B2B & Agency`               | `'inquiry_quote'`           | `ProfessionalService`         |
| `'services'`        | `Services`                   | `Automotive & Equipment Services`          | `'appointment_booking'`     | `AutoRepair`                  |
| `'services'`        | `Services`                   | `Laundry, Pet & Childcare`                 | `'direct_order'`            | `LocalBusiness`               |
| `'hospitality'`     | `Hospitality`                | `Boutique Hotel & Villa`                   | `'reservation'`             | `LodgingBusiness`             |
| `'hospitality'`     | `Hospitality`                | `Event, Wedding & Entertainment Venue`     | `'reservation'`             | `EventVenue`                  |
| `'retail'`          | `Retail`                     | `Fashion, Beauty & Lifestyle Retail`       | `'direct_order'`            | `Store`                       |
| `'retail'`          | `Retail`                     | `Grocery, Pharmacy & Daily Needs`          | `'direct_order'`            | `Store`                       |
| `'retail'`          | `Retail`                     | `Electronics, Home & Hobby Retail`         | `'direct_order'`            | `Store`                       |
| `'retail'`          | `Retail`                     | `Wholesale, Vehicles & Building Materials` | `'inquiry_quote'`           | `Store`                       |
| `null`              | _(ungrouped at bottom)_      | `Other`                                    | `'direct_order'`            | `LocalBusiness`               |

Note: Filtering by any of the 5 group pills hides the ungrouped `Other` item; selecting `All` or typing `"other"` in the search bar reveals it at the bottom of the list.

---

## OpenAI storefront and catalog seeding contract

### Provider cutover (`src/features/generator/openai.ts`)

Execute a clean cutover from Google Gemini to OpenAI:

- **Remove**: `src/features/generator/gemini.ts` and `GEMINI_API_KEY` from `src/lib/env.ts`, `.env.example`, and `.env.test`.
- **Add**: `OPENAI_API_KEY` (required server env in `src/lib/env.ts`) and `OPENAI_MODEL` (optional server env defaulting to `'gpt-6.2-sol'`).
- **Transport**: Call `POST https://api.openai.com/v1/responses` through `@/lib/http/client` (`12,000` ms per-attempt timeout, `25,000` ms total budget, `maxRetries: 2`, `retryMethods: ['POST']`), rejecting `result.status === 'incomplete'` before `JSON.parse()`, passing `reasoning: { effort: 'low' }` (omitting unsupported parameters such as `temperature` and `top_p`), and configuring `text.format` as `{ type: 'json_schema', name: 'storefront_seed', strict: true, schema }`.
- **Strict schema generation**: Derive `STOREFRONT_SEED_JSON_SCHEMA` from `generatedSeedSchema` via `z.toJSONSchema(generatedSeedSchema, { target: 'draft-07' })`, which emits `"additionalProperties": false`, full `required` arrays, and `anyOf` unions (`{ anyOf: [{ type: 'integer', ... }, { type: 'null' }] }`) for nullable fields (`originalPrice`, `duration`), followed by post-parse `generatedSeedSchema.parse()` and `validateGeneratedSeedForIntent()` for `.superRefine()` checks.

### Prompt and `Transaction Intent` seeding rules (`contentLanguage: 'id' | 'en'`)

Pass verified and merchant-confirmed context into `generateStorefrontSeed(context)` as read-only prompt inputs:

- `businessName`, `businessType`, `category`, `transactionIntent`, `city`, `address`, `googlePlaceTypes.primaryType`, and `contentLanguage: 'id' | 'en'` matching the merchant's active `Platform UI` locale (default `'id'`).

OpenAI generates single-language **`Merchant Content`** in the requested `contentLanguage` (`id` or `en`) tailored to both the business niche and the selected `Transaction Intent` (`integer` `IDR` pricing):

| Generated entity                       | Requirements                                                                                                                                                                                                                                                                                      |
| :------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hero and tagline copy                  | `contentLanguage`-matched `heroTitle`, `heroSubtitle`, and concise `tagline` matching the business name and neighborhood or city when known.                                                                                                                                                      |
| `Product Category` rows (`categories`) | `2` to `4` `contentLanguage`-matched categories ordered by `sortOrder`.                                                                                                                                                                                                                           |
| `Product` rows (`products`)            | `4` to `6` `contentLanguage`-matched offerings with `basePrice` as integer `IDR` (`> 0`), optional `originalPrice`, informative `contentLanguage`-matched `description`, and `duration` (minutes) populated for `appointment_booking` services.                                                   |
| `Product Variant` & `Variant Option`   | Relevant structured option groups per item in `contentLanguage` (such as `Ukuran` / `Size`, `Level Gula` / `Sugar Level`, `Durasi` / `Duration`, `Paket` / `Package`, `Tipe Kamar` / `Room Type`) with integer `IDR` `priceModifier` deltas (at least one `0`-modifier base option).              |
| Intent shaping                         | `direct_order`: retail or F&B menu items with modifiers; `appointment_booking`: bookable service treatments with `duration` minutes; `inquiry_quote`: service packages or custom units with starting prices; `reservation`: room, villa, or table/package tiers with capacity or session options. |

### Post-generation lock and transactional persistence (`src/features/generator/persistence.ts`)

Inside `createStoreOnboardingAction` (`Flow A`):

1. **Validate inputs, `RESERVED_SLUGS` in `src/lib/config/routing.ts`, and slug uniqueness** on `organization.slug`.
2. **Invoke `generateStorefrontSeed()`** with a `12s` timeout before opening the database transaction (or skip/catch cleanly on timeout/API failure). Do **not** hold a PostgreSQL transaction open across the OpenAI HTTP request.
3. **Commit one atomic `db.transaction`**:
   - Insert `organization` using strictly the merchant-confirmed fields (`name`, `slug`, `businessType`, `category`, `transactionIntent`, `phone` as normalized `628...`, `address`, `city`, `operatingHours`, `googlePlaceId`, `googleMapsUrl`, `googlePlaceTypes`, and `defaultLocale` set to the active `'id' | 'en'` onboarding `Platform UI` locale), with `packageTier: null`, `siteActiveUntil: null`, and `status: 'draft'`. Never let OpenAI overwrite factual `organization` fields.
   - Insert `member` (`role: 'owner'`, `userId: session.user.id`).
   - Insert matching `draft` and `published` rows in `storefront_configs` using `Roast Craft` flagship `Theme` defaults (`#57` block contract) and AI-generated hero copy (`heroTitle`, `heroSubtitle`, `tagline`), while **omitting `Storefront Chrome` default section headings** (`Catalog`, `Reviews`, `Gallery`, `Operating Hours`) per `ADR-0014` and **omitting any reviews**.
   - If `generateStorefrontSeed()` succeeded, insert the generated `categories`, `products`, `productVariants`, and `variantOptions`.
   - If `generateStorefrontSeed()` failed or timed out, commit the `organization`, `member`, and default `storefront_configs` without throwing, set a transient retry flag (or detect zero products in `/dashboard`) so `/dashboard` shows a localized non-blocking `"Generate starter catalog"` retry banner.
4. **Activate session**: Update `session.activeOrganizationId`, set the `better-auth.active_organization_id` HTTP-only cookie, revalidate `/dashboard`, and redirect to `/dashboard`, where the merchant edits products, previews in `Storefront Editor`, and activates a `Subscription Tier` via Midtrans to publish `<slug>.meracikweb.id`.

### Authenticated `POST /api/generate` and `src/proxy.ts` contract

Retire the unauthenticated orphan-creating behavior of `POST /api/generate`:

- **Proxy boundary (`src/proxy.ts`)**: Under the `#63` and `ADR-0013` clean-slate routing specification in `docs/specs/proxy-and-auth-boundary.md`, `auth.middleware()` is retired, and `src/proxy.ts` excludes `/api/*` from both `config.matcher` and tenant host rewrites without issuing HTML `307` redirects to `/login`. Update `tests/integration/generator/generate.spec.ts` and `tests/integration/storefront/proxy.spec.ts` so `src/proxy.ts` passes `/api/generate` through unchanged while `POST /api/generate` returns JSON `401` when unauthenticated.
- **Route handler (`src/app/api/generate/route.ts`)**: Require `resolveActiveTenantContext()` returning JSON `401` when unauthenticated and JSON `403` when no active `Tenant` exists.
- **Safety guard**: Scope generation strictly to the caller's `activeTenant.id`. Reject requests if the `Tenant` already has existing `products` (returning `409 Conflict`) unless `{ replaceEmptyOnly: false }` or an explicit confirmation flag is provided for onboarding retry flows, and never insert a new `organization` or `member` inside `/api/generate`.

---

## FigCraft and implementation reconciliation checklist

### FigCraft updates (`docs/design/meracikweb-platform.figcraft`)

FigCraft canvases stay in English for version 1 (`#64`), while runtime `Platform UI` renders bilingual Indonesian (`id`, default) and English (`en`) copy.

1. **`Auth & Onboarding` copy and token alignment**:
   - Replace `.meracikweb.com` with `.meracikweb.id` and `Store web address` with `Storefront web address` (`Onboarding · 2`, `3`, `4`, `5`).
   - Replace `Business category` with `Business type` and rename CTA `Confirm & launch store` to `Confirm & launch storefront`.
   - Replace `WhatsApp number` with `Phone number` across `Onboarding · 2`, `3`, `4`, `5` while keeping the static `+62` country prefix (`812-3456-7890`).
   - Remove `"· 4.9 (412 reviews)"` from `Google Places Verified Card` (`id: 4804`) on `Onboarding · 5`.
   - Remove `"daily payouts"` from `Platform/AuthShowcase` (`id: 2641`).
2. **`Category Combobox` (`Onboarding · 3`)**:
   - Align the 5 category filter pills to `Food & Beverage`, `Beauty & Wellness`, `Services`, `Hospitality`, and `Retail` alongside `All`.
   - Split the `SERVICES & HOSPITALITY` group heading into separate `SERVICES` and `HOSPITALITY` sections and add one ungrouped `Other` item at the bottom.
3. **Visible location and hours inputs (`Onboarding · 2` and `Onboarding · 5`)**:
   - Add standard optional `Address`, `City`, and `Operating hours` inputs directly inside `Business Form Stack` so Step 2 visually reflects merchant review and editing of Google Maps details.

### Implementation scope boundaries

- **New modules**: `src/app/(auth)/layout.tsx`, `src/lib/i18n/messages/{id,en}/auth.json`, `src/lib/http/client.ts`, `src/features/generator/maps-url.ts`, `src/features/generator/places-client.ts`, `src/features/generator/places-mapper.ts`, `src/features/generator/place-types.ts`, `src/features/generator/openai.ts`, `src/app/api/onboarding/resolve-maps-link/route.ts`, `src/app/api/onboarding/slug-availability/route.ts`.
- **Modified modules**: `src/db/schema/auth.ts`, `src/lib/env.ts`, `.env.example`, `.env.test`, `src/proxy.ts`, `src/app/(auth)/register/page.tsx`, `src/app/(auth)/onboarding/page.tsx`, `src/features/auth/components/onboarding-wizard.tsx`, `src/features/auth/actions.ts`, `src/features/auth/server.ts`, `src/features/generator/generator.ts`, `src/features/generator/persistence.ts`, `src/features/generator/schema.ts`, `src/app/api/generate/route.ts`, `src/features/storefront/utils/whatsapp.ts`, `src/features/storefront/utils/seo.ts`.
- **Deleted modules**: `src/features/generator/gemini.ts`, `src/features/auth/constants.ts`, `src/features/storefront/utils/archetype.ts`.
- **Tests to update**: `src/features/auth/components/onboarding-wizard.spec.tsx`, `src/features/generator/generator.spec.ts`, `src/features/storefront/utils/whatsapp.spec.ts`, `src/features/storefront/utils/seo.spec.ts`, `tests/integration/generator/generate.spec.ts`, `tests/integration/storefront/proxy.spec.ts`.
