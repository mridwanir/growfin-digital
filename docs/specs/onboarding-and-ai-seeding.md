# Google Maps onboarding flow and AI storefront seeding specification

> Status: Accepted specification (Wayfinder ticket #56, reconciled under #66, updated by `ADR-0021`; companions `ADR-0001`, `ADR-0007`, `ADR-0008`, `ADR-0011`, `ADR-0013`, `ADR-0014`, `ADR-0020`, `ADR-0021`, `docs/specs/i18n-and-localization.md`, and `docs/research/google-maps-import.md`)

This specification defines the business-first onboarding flow, Google Maps URL resolution and Places API (New) lookup pipeline, `Business Details` fields, `Business Type` and `Transaction Intent` data model, OpenAI starter seeding contract, post-auth `Draft Preview`, and `Choose Plan & Pay` launch gate connecting FigCraft `Auth & Onboarding` with `src/features/auth/`, `src/features/generator/`, `src/features/billing/`, `src/app/(auth)/`, `src/app/api/`, and `src/db/schema/`.

## Overview and scope

Version 1 places `Business Setup` ahead of account registration, followed by owner-authenticated `Draft Preview` and `Choose Plan & Pay` activation into one owned `Published Storefront` pipeline.

- **Auth and onboarding screens**: `MeracikWeb - Onboarding` business setup, `Register · Create Account`, `Log In`, `Draft Preview`, `Choose Plan & Pay`, and `Published Storefront` confirmation frames in `MeracikWeb Platform`, implemented in `src/app/(auth)/` (with its dedicated root layout `src/app/(auth)/layout.tsx`) and `src/features/auth/`. Auth and business setup steps use FigCraft's 50/50 split layout on `>= lg` (right `#0D65E9` blue side panel hidden on `< lg` mobile behind a compact brand header), while `Draft Preview`, `Choose Plan & Pay`, and launch confirmation render full width. All `Platform UI` text renders in Indonesian (`id`, default) and English (`en`) from `src/lib/i18n/messages/{id,en}/{auth,billing,common}.json` via `next-intl`.
- **Maps lookup and slug APIs**: Public IP-rate-limited endpoints under `src/app/api/onboarding/` (`maxDuration = 30` on `resolve-maps-link`) backed by server-only URL parsing, first-party `resolveMapsUrls` resolution, Upstash Redis caching/sliding-window IP rate limiting, and Google Places API (New) helpers in `src/features/generator/`.
- **AI starter seeding**: OpenAI's Responses API (`src/features/generator/openai.ts`, `OPENAI_API_KEY`, and `OPENAI_MODEL`), invoked strictly post-auth during `createStoreOnboardingAction` with graceful failure fallback and an authenticated retry seam at `POST /api/generate`.
- **Storefront compatibility**: Persists `Roast Craft` default `Theme` configuration and omits `Storefront Chrome` default section headings from `storefront_configs` per `ADR-0014`, so public `Storefront` blocks resolve headings dynamically from `organization.defaultLocale` (`'id' | 'en'`).

---

## Auth and onboarding user flow

### Route entry and step boundaries

| Route or state | Condition                                                             | Behavior                                                                                                                                       |
| :------------- | :-------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| `/onboarding`  | Unauthenticated visitor                                               | Starts at `Business Setup` (`Step 1` Maps/Manual -> `Step 2` Business Details), saves draft in `sessionStorage`, then advances to `Auth`.      |
| `/onboarding`  | Authenticated user (email or Google OAuth) with zero `Tenant` records | Starts at `Business Setup` (`Step 1` -> `Step 2`), skips `Auth` on submit, runs OpenAI seeding + creates `Tenant`, and enters `Draft Preview`. |
| `/onboarding`  | Authenticated user with at least one `Tenant`                         | Redirects immediately to `/dashboard`.                                                                                                         |
| `/onboarding`  | Auth step `Log in` into an account that already owns a `Tenant`       | Blocks creating a second `Tenant` (`ADR-0007` single-tenant rule) and prompts the user to open `/dashboard` or register with a new email.      |
| `/onboarding`  | Post-auth after `createStoreOnboardingAction` succeeds                | Enters full-width `Draft Preview` (`/preview/[tenantSlug]`) -> `Choose Plan & Pay` (Midtrans Snap) -> `Published Storefront` confirmation.     |
| `/register`    | Unauthenticated visitor (direct visit or `/login` link)               | Renders account registration (`Register · Create Account`); post-signup redirects to `/onboarding` (`Business Setup`).                         |
| `/register`    | Authenticated user with zero `Tenant` records                         | Redirects to `/onboarding`.                                                                                                                    |
| `/register`    | Authenticated user with at least one `Tenant`                         | Redirects to `/dashboard`.                                                                                                                     |

### Localization, split shell, and Zod validation in `(auth)`

1. **Dedicated root layout**: `src/app/(auth)/layout.tsx` sets `export const instant = false`, reads the `NEXT_LOCALE` cookie (defaulting to `'id'`), sets `<html lang={platformLocale}>`, and wraps `/register`, `/login`, and `/onboarding` in a scoped `<NextIntlClientProvider>` using `src/lib/i18n/messages/{id,en}/{auth,billing,common}.json`.
2. **Split layout and `ID | EN` switcher**: Auth and business setup views render FigCraft's 50/50 split on `>= lg` (left borderless form column with top `Back`, step badge, `ID | EN` switcher, and `Support · Terms · Privacy` footer; right `#0D65E9` blue side panel with updated version 1 copy). On `< lg` mobile screens, the blue panel is hidden and a compact MeracikWeb mark sits beside `ID | EN` in the top bar. Updating `NEXT_LOCALE` (`path=/; max-age=31536000; SameSite=Lax`) calls `router.refresh()`. `Draft Preview`, `Choose Plan & Pay`, and `Published Storefront` confirmation render full width outside the split shell.
3. **Contextual Zod v4 errors**: `createStoreOnboardingAction` validates via localized `buildCreateStoreOnboardingSchema(tAuth, tCommon)` inside `next-safe-action`'s async `.inputSchema()` factory using the active `NEXT_LOCALE` cookie, while client-side forms pass `useTranslations('auth')` and `useTranslations('common')` into the same shared schema factory.

### `Business Setup` (pre-auth steps 1 and 2 inside `/onboarding`)

1. **`Step 1` (`Import Business (Google Maps)`)**:
   - Presents the `Google Maps link` input and `Import from Google Maps` primary button alongside an `or` divider and `Enter business details manually`.
   - Calls `POST /api/onboarding/resolve-maps-link` (IP-rate-limited) with inline loading state; renders up to 3 candidate cards on multi-match or coordinate URLs, or advances to `Step 2` with `Google Places Verified Card`.
2. **`Step 2` (`Business Details` or `Confirm Google Maps Details`)**:
   - Collects `Business name`, `Storefront web address` (`.meracikweb.id`), `Business type` (`BusinessTypeCombobox`), `Transaction Intent`, `Phone number` (`+62`), and compact optional `Address` and `City`.
   - Infers `Tenant Timezone` silently from `Address` and `City` (`Asia/Jakarta` fallback) and imports `Operating hours` silently from Google Maps when available without showing a `Time zone` selector or inline 7-day schedule editor.
   - When unauthenticated, clicking `Continue to preview` validates the payload, saves the draft (plus any `?plan=` hint) into `sessionStorage`, and transitions to the `Auth` step. When already authenticated with zero `Tenant` records, submitting skips `Auth` and runs `createStoreOnboardingAction` directly.

### Account registration and auth gate (`Register · Create Account` / `Log In`)

1. **Email registration fields**: Collect `Email address` and `Password` (minimum 8 characters), plus a required `Terms` (`/terms`) and `Privacy Policy` (`/privacy`) consent checkbox (`docs/specs/marketing-and-public-pages.md`).
2. **No `Full name` input**: Drop the `Full name` input from email registration. Derive the initial `user.name` column from the email local-part until the user edits their profile, while Google OAuth sign-ups populate `user.name` from the Google profile.
3. **Google SSO and draft continuity**: `Continue with Google` authenticates via Better Auth (`callbackURL: '/onboarding'`). Both email signup and Google OAuth return to `/onboarding`, read the saved `Business Setup` payload from `sessionStorage`, and immediately invoke `createStoreOnboardingAction` (re-validating slug uniqueness; if another merchant claimed the slug mid-signup, keep the user authenticated, restore `Step 2`, and focus the `slug` field with an inline error).
4. **Post-auth launch (`Draft Preview` -> `Choose Plan & Pay` -> `Published Storefront`)**:
   - **`Draft Preview`**: Full-width wrapper around owner-authenticated `/preview/[tenantSlug]` with desktop/mobile viewport toggles, `"Customize in Editor"` (`/dashboard/editor`), `"Skip to Dashboard"` (`/dashboard`), and primary `"Choose plan & publish"`.
   - **`Choose Plan & Pay`**: Full-width 4-tier grid (`Starter`, `Growth`, `Scale`, `Enterprise`) pre-highlighting any `?plan=` hint from landing pricing, running Midtrans Snap checkout (`POST /api/checkout` + `POST /api/checkout/verify`), and displaying the `Published Storefront` confirmation (`https://<slug>.meracikweb.id` + `"Open Dashboard"`) upon settlement.

---

## Google Maps URL resolution and Places API (New) pipeline

### Endpoint and client contract

Expose a public pre-auth route handler at `POST /api/onboarding/resolve-maps-link` (covered by Upstash IP sliding-window rate limiting and response caching keyed by normalized input URL and resolved `googlePlaceId` so repeated clicks do not trigger duplicate Google API billing). Keep `GET /api/onboarding/slug-availability` similarly IP-rate-limited for pre-auth `Business Setup`.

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
| Missing `regularOpeningHours`                                            | Persist `operatingHours: {}` without inventing hours; merchants configure weekly schedules later in `Dashboard -> Settings -> Operating Hours`.                                                               |
| Google API `429`, `403`, `5xx`, or timeout                               | Log structured server error and show a non-fatal notice inviting manual setup so merchant registration is never blocked.                                                                                      |

---

## Step 2 form contract and validation

Both `Business Details (Manual)` and `Confirm Google Maps Details` render the same unified form layout (plus `Google Places Verified Card` at the top when imported from Google Maps).

### Verified card (`Confirm Google Maps Details` only)

Display the verified business name, formatted street address, operational badge when relevant, and a `Change` link returning to `Step 1` (plus a compact notice if `Operating hours` were imported). Remove `· 4.9 (412 reviews)` from FigCraft so no Atmosphere-tier rating or review count is implied.

### Step 2 fields

| Field                                  | Required      | Pre-filled from Maps                                                              | Persistence target                                                                          | Rules and UI details                                                                                                                                                                                                                                                                                                                |
| :------------------------------------- | :------------ | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Business name`                        | Yes           | `displayName.text`                                                                | `organization.name`                                                                         | Trimmed, `1` to `100` chars. Updates slug automatically until merchant edits slug manually.                                                                                                                                                                                                                                         |
| `Storefront web address`               | Yes           | `generateSlug(name)`                                                              | `organization.slug`                                                                         | Suffix `.meracikweb.id`. Regex `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, max `50` chars. Checked live via IP-rate-limited `GET /api/onboarding/slug-availability?slug=...`, rejecting `RESERVED_SLUGS` (`src/lib/config/routing.ts`) and taken slugs both pre-auth and post-auth inside `createStoreOnboardingAction`.                        |
| `Business Type` combobox               | Yes           | Deterministic Place type match (`null` if `unclassified_non_merchant`)            | `organization.businessType` + `organization.category`                                       | Searchable grouped popover (`BusinessTypeCombobox`) across 5 `Business Type` sections plus a separator and ungrouped `Other` at the bottom (no horizontal filter pills). Runtime labels localize via `messages/{id,en}/auth.json` while persisted slugs stay canonical.                                                             |
| `Transaction Intent` selector          | Yes           | Auto-selected by preset sub-category (`direct_order` for `Other`)                 | `organization.transactionIntent`                                                            | 2x2 `SelectableCard` radio group on desktop and single-column stack on mobile (`Direct order`, `Appointment & booking`, `Inquiry & custom quote`, `Room or table reservations`). Selection updates automatically when picking a preset sub-category while staying freely switchable without rendering extra helper copy underneath. |
| `Phone number`                         | Yes           | Mobile `nationalPhoneNumber` stripped of `0`/`+62` (blank if landline or missing) | `organization.phone`                                                                        | Canonical UI label is **`Phone number`**. Static `+62` prefix; accepts Indonesian mobile numbers (`8...`, stripping pasted leading `0`, `+62`, or `62`) and persists normalized `628...` (`9` to `15` total digits starting with `628`).                                                                                            |
| `Address`                              | No            | `formattedAddress`                                                                | `organization.address`                                                                      | Compact optional input in Step 2 (paired beside `City`) so merchants review and confirm imported Google Maps addresses under Google ToS (§3.2.3).                                                                                                                                                                                   |
| `City`                                 | No            | Extracted from `addressComponents`                                                | `organization.city`                                                                         | Compact optional input (`varchar(100)`) paired beside `Address`; feeds AI neighborhood copy and silent `Tenant Timezone` detection.                                                                                                                                                                                                 |
| Silent `Time zone` & `Operating hours` | No            | Auto-inferred timezone (`ADR-0020`); parsed `regularOpeningHours`                 | `organization.timeZone`, `organization.operatingHours`                                      | Omitted from onboarding form inputs to keep Step 2 compact; `timeZone` infers silently from `Address` and `City` (`Asia/Jakarta` default), imported Google Maps hours persist silently (with a non-blocking imported-hours notice), and both remain editable in `Dashboard -> Settings`.                                            |
| Hidden verified references             | When imported | `id`, `googleMapsUri`, `{ primaryType, types }`                                   | `organization.googlePlaceId`, `organization.googleMapsUrl`, `organization.googlePlaceTypes` | Passed through validated Step 2 payload only when imported from verified lookup; cleared if merchant switches to manual entry.                                                                                                                                                                                                      |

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

Match Google Table A and the five `Business Type` groups 1:1 (superseding `docs/research/google-place-types.md` on splitting `Services` and `Hospitality`):

| `businessType` slug | Group heading           | Curated sub-category presets               | Default `transactionIntent` | Schema.org `@type`            |
| :------------------ | :---------------------- | :----------------------------------------- | :-------------------------- | :---------------------------- |
| `'fnb'`             | `Food & Beverage`       | `Coffee Shop & Roastery`                   | `'direct_order'`            | `CafeOrCoffeeShop`            |
| `'fnb'`             | `Food & Beverage`       | `Bakery, Pastry & Dessert`                 | `'direct_order'`            | `Bakery`                      |
| `'fnb'`             | `Food & Beverage`       | `Fast Food & Takeaway`                     | `'direct_order'`            | `FastFoodRestaurant`          |
| `'fnb'`             | `Food & Beverage`       | `Full-Service Restaurant`                  | `'direct_order'`            | `Restaurant`                  |
| `'fnb'`             | `Food & Beverage`       | `Fine Dining & Buffet`                     | `'reservation'`             | `Restaurant`                  |
| `'fnb'`             | `Food & Beverage`       | `Bar, Lounge & Winery`                     | `'direct_order'`            | `BarOrPub`                    |
| `'fnb'`             | `Food & Beverage`       | `Catering & Meal Prep`                     | `'inquiry_quote'`           | `FoodEstablishment`           |
| `'beauty_wellness'` | `Beauty & Wellness`     | `Hair Salon & Barbershop`                  | `'appointment_booking'`     | `HairSalon`                   |
| `'beauty_wellness'` | `Beauty & Wellness`     | `Beauty Salon & Skincare`                  | `'appointment_booking'`     | `BeautySalon`                 |
| `'beauty_wellness'` | `Beauty & Wellness`     | `Spa, Massage & Wellness`                  | `'appointment_booking'`     | `DaySpa`                      |
| `'beauty_wellness'` | `Beauty & Wellness`     | `Clinic & Healthcare`                      | `'appointment_booking'`     | `MedicalClinic`               |
| `'beauty_wellness'` | `Beauty & Wellness`     | `Fitness, Gym & Yoga Studio`               | `'appointment_booking'`     | `ExerciseGym`                 |
| `'services'`        | `Services`              | `Custom Interior & Renovation`             | `'inquiry_quote'`           | `HomeAndConstructionBusiness` |
| `'services'`        | `Services`              | `Professional, B2B & Agency`               | `'inquiry_quote'`           | `ProfessionalService`         |
| `'services'`        | `Services`              | `Automotive & Equipment Services`          | `'appointment_booking'`     | `AutoRepair`                  |
| `'services'`        | `Services`              | `Laundry, Pet & Childcare`                 | `'direct_order'`            | `LocalBusiness`               |
| `'hospitality'`     | `Hospitality`           | `Boutique Hotel & Villa`                   | `'reservation'`             | `LodgingBusiness`             |
| `'hospitality'`     | `Hospitality`           | `Event, Wedding & Entertainment Venue`     | `'reservation'`             | `EventVenue`                  |
| `'retail'`          | `Retail`                | `Fashion, Beauty & Lifestyle Retail`       | `'direct_order'`            | `Store`                       |
| `'retail'`          | `Retail`                | `Grocery, Pharmacy & Daily Needs`          | `'direct_order'`            | `Store`                       |
| `'retail'`          | `Retail`                | `Electronics, Home & Hobby Retail`         | `'direct_order'`            | `Store`                       |
| `'retail'`          | `Retail`                | `Wholesale, Vehicles & Building Materials` | `'inquiry_quote'`           | `Store`                       |
| `null`              | _(ungrouped at bottom)_ | `Other`                                    | `'direct_order'`            | `LocalBusiness`               |

Note: Ungrouped `Other` sits below a divider at the bottom of the grouped list and stays searchable by typing `"other"`.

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
4. **Activate session and launch `Draft Preview`**: Update `session.activeOrganizationId`, set the `better-auth.active_organization_id` HTTP-only cookie, revalidate `/dashboard` and `/preview/${createdOrg.slug}`, and transition to the full-width **`Draft Preview`** step inside `/onboarding` (`redirectUrl: '/onboarding/preview'` or client step state), where the merchant inspects their draft storefront, optionally edits in `Storefront Editor`, or completes **`Choose Plan & Pay`** via Midtrans to publish `<slug>.meracikweb.id`.

### Authenticated `POST /api/generate` and `src/proxy.ts` contract

Retire the unauthenticated orphan-creating behavior of `POST /api/generate`:

- **Proxy boundary (`src/proxy.ts`)**: Under the `#63` and `ADR-0013` clean-slate routing specification in `docs/specs/proxy-and-auth-boundary.md`, `auth.middleware()` is retired, and `src/proxy.ts` excludes `/api/*` from both `config.matcher` and tenant host rewrites without issuing HTML `307` redirects to `/login`. Update `tests/integration/generator/generate.spec.ts` and `tests/integration/storefront/proxy.spec.ts` so `src/proxy.ts` passes `/api/generate` through unchanged while `POST /api/generate` returns JSON `401` when unauthenticated.
- **Route handler (`src/app/api/generate/route.ts`)**: Require `resolveActiveTenantContext()` returning JSON `401` when unauthenticated and JSON `403` when no active `Tenant` exists.
- **Safety guard**: Scope generation strictly to the caller's `activeTenant.id`. Reject requests if the `Tenant` already has existing `products` (returning `409 Conflict`) unless `{ replaceEmptyOnly: false }` or an explicit confirmation flag is provided for onboarding retry flows, and never insert a new `organization` or `member` inside `/api/generate`.

---

## FigCraft and implementation reconciliation checklist

### FigCraft updates (`MeracikWeb Platform`, Page 3 `Auth & Onboarding`)

FigCraft canvases stay in English for version 1 (`#64`), while runtime `Platform UI` renders bilingual Indonesian (`id`, default) and English (`en`) copy.

1. **Flow ordering and split shell (`50/50` on desktop, blue panel hidden on `< lg` mobile)**:
   - Order frames along the 5-step launch flow (`Step 1 of 5 · Business setup` for Maps/candidates -> `Step 2 of 5 · Business details` for Details/Combobox/Intent/Maps Confirm -> `Step 3 of 5 · Save & preview` for `Register` / `Log In` -> `Step 4 of 5` on `Draft Preview` -> `Step 5 of 5 · Choose plan & pay` -> `Published`), plus mobile (`390px`) responsive frames (`2/5` on `Mobile · Business Details` and `Mobile · Draft Preview`) showing the hidden blue panel (`Platform/AuthShowcase`) with a compact MeracikWeb mark and `ID | EN` switcher.
   - Add the `ID | EN` locale switcher inside the left top bar alongside `Back` and the step indicator across `Register`, `Log In`, and `Business Setup` frames, as well as the `Draft Preview` and `Choose Plan & Pay` launch bars.
   - Remove `"daily payouts"` and `"manage orders"` claims from `Platform/AuthShowcase` (`2024`).
2. **Copy, token, and field alignment (`GLOSSARY.md` + `ADR-0021`)**:
   - Replace `.meracikweb.com` with `.meracikweb.id`, `Store web address` with `Storefront web address`, `Business category` with `Business type`, `WhatsApp number` with `Phone number` (`+62`), and `"store"` copy with `"storefront"`.
   - Remove `"· 4.9 (412 reviews)"` from `Google Places Verified Card` (`4804`) on `Onboarding · 5`, and omit `"Auto Select Helper"` text below `Transaction Intent`.
   - Update `BusinessTypeCombobox` (`Onboarding · 3`) to match the codebase searchable grouped list across 5 separate groups (`Food & Beverage`, `Beauty & Wellness`, `Services`, `Hospitality`, `Retail`) plus ungrouped `Other` at the bottom, removing the outdated horizontal filter pills.
   - Add a compact optional two-column **`Address`** and **`City`** row in `Business Details` (`Onboarding · 2` and `Onboarding · 5`) while omitting `Time zone` and the inline 7-day `Operating hours` table.
3. **Post-auth launch frames**:
   - Add full-width `Draft Preview` using the flagship `Roast Craft` palette (`#110D0A`, `#C6936B`, `#FBF8F3`) on desktop and mobile (`390px`), `Choose Plan & Pay` (4-tier Midtrans Snap checkout), and `Published Storefront` confirmation frames.

### Implementation scope boundaries

- **New / updated modules**: `src/app/(auth)/layout.tsx` (passing `auth`, `billing`, `common` slices and 50/50 split shell), `src/app/(auth)/onboarding/page.tsx`, `src/app/(auth)/register/page.tsx`, `src/features/auth/components/{onboarding-wizard.tsx,onboarding-step-one.tsx,onboarding-step-two.tsx,register-form.tsx,login-form.tsx}`, `src/features/auth/actions.ts` (single-tenant check + post-auth Draft Preview target), `src/app/api/onboarding/{resolve-maps-link,slug-availability}/route.ts` (IP rate-limiting via `src/lib/rate-limit.ts`), `src/features/billing/` (shared 4-tier checkout grid), `src/features/editor/components/toolbar.tsx` (unpaid `Publish` -> `Choose Plan & Pay` gate), and `src/features/marketing/components/` (routing CTAs to `/onboarding` and `/onboarding?plan=...`).
- **Tests to update**: `src/features/auth/components/{onboarding-wizard.spec.tsx,register-form.spec.tsx,login-form.spec.tsx}`, `src/features/editor/components/canvas-toolbar.spec.tsx`, `src/features/marketing/components/marketing.spec.tsx`, `tests/integration/onboarding/slug-availability.spec.ts`, `tests/integration/generator/onboarding-lookup.spec.ts`, and `tests/integration/auth/{route-protection,onboarding-e2e}.spec.ts`.
