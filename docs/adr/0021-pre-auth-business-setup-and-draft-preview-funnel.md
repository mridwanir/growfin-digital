# 0021. Pre-auth business setup, Draft Preview, and checkout gate funnel

> Status: Accepted (updates `ADR-0007`, `ADR-0011`, and `ADR-0013`)

MeracikWeb places `Business Setup` before account registration in `/onboarding`, opens `POST /api/onboarding/resolve-maps-link` and `GET /api/onboarding/slug-availability` to unauthenticated visitors behind Upstash IP rate limits, runs OpenAI seeding and `Tenant` creation only after authentication, and routes new merchants through full-width **`Draft Preview`** and **`Choose Plan & Pay`** screens to reach a **`Published Storefront`**. Unpaid `Publish` actions inside `Storefront Editor` save the `Storefront Draft` and route into **`Choose Plan & Pay`** until a **`Subscription Tier`** activates.

## Context

Three constraints broke the previous auth-first onboarding model documented in `ADR-0007` and `ADR-0011`:

1. **Funnel drop-off before value.** Requiring account creation before entering business details forced visitors to register before seeing how Google Maps import or their storefront setup worked. Product leadership required a business-first flow where visitors configure their business before registering, then inspect a **`Draft Preview`** and pay to publish.
2. **Pre-auth API and preview boundaries.** Opening business setup before registration touches Google Places API (New) Enterprise lookups, slug uniqueness queries, and OpenAI catalog seeding, while `ADR-0013` restricts `/preview/[tenantSlug]` strictly to the authenticated `Tenant` owner.
3. **Onboarding form density and editor publish confusion.** `OnboardingStepTwo` added `Address`, `City`, `Time zone`, and an inline 7-day `Operating hours` table on top of a centered single card without FigCraft's two-column blue side panel, overflowing mobile and split layouts. Inside `Storefront Editor`, unpaid `draft` merchants (`packageTier: null`) could click `Publish` and receive a success toast even though `/site/[slug]` remained `404`.

## Decision

1. **Business-first onboarding sequence with auth check and single-tenant guard.**
   Route marketing CTAs (`Get started`, `Build and preview free`) and pricing plan links (`?plan=starter|growth|scale`) to `/onboarding`:
   - Visitors signed in with at least one `Tenant` redirect immediately to `/dashboard`.
   - Visitors signed in with zero `Tenant` records complete `Business Setup` and skip the `Register` step straight to `Tenant` creation.
   - Signed-out visitors complete `Business Setup` first, persist their draft payload in browser `sessionStorage` across email signup or Google OAuth redirects, and then pass through the `Auth` step (`Register`, `Continue with Google`, or `Log in`). Logging into an existing account that already owns a `Tenant` blocks creating a second `Tenant` and directs the user to `/dashboard` or a new email, keeping version 1 single-tenant per `ADR-0007`.
   - Direct visits to `/register` (for example from `/login`) still create an account and advance into `/onboarding`.

2. **IP-rate-limited pre-auth lookups and strictly post-auth AI seeding.**
   Allow unauthenticated requests to `POST /api/onboarding/resolve-maps-link` and `GET /api/onboarding/slug-availability` guarded by Upstash IP sliding-window rate limits (`src/lib/rate-limit.ts`). Keep OpenAI catalog seeding (`generateStorefrontSeed`) and PostgreSQL `Tenant` creation (`createStoreOnboardingAction`) strictly behind authenticated session verification. Re-validate slug availability after authentication and return the merchant to the slug field with an inline error if another user claimed the slug during signup.

3. **Compact onboarding field set and two-column split shell.**
   Adopt FigCraft's 50/50 split layout on `>= lg` for `/login`, `/register`, and `/onboarding` Steps 1 through 3 (borderless left form column with `Back`, step pill, `ID | EN` locale switcher, and footer; `#0D65E9` blue side panel on the right with updated version 1 copy, hidden on `< lg` mobile screens behind a compact brand header). In `Business Details`:
   - Keep compact optional `Address` and `City` inputs for Google Maps ToS review and AI locality copy.
   - Keep the searchable grouped `BusinessTypeCombobox` (five `Business Type` groups plus ungrouped `Other`, without category filter chips).
   - Remove the `Time zone` selector and inline 7-day `Operating hours` editor from onboarding UI; infer `Tenant Timezone` silently from `Address` and `City` (`Asia/Jakarta` default per `ADR-0020`), import `Operating hours` silently from Google Places when available, and keep manual editing in `Dashboard -> Settings`.

4. **Dedicated full-width `Draft Preview`, `Choose Plan & Pay`, and `Published Storefront` confirmation.**
   After `createStoreOnboardingAction` creates the `Tenant` (`status: 'draft'`, `packageTier: null`), redirect out of the 50/50 split shell into full-width post-auth launch steps:
   - **`Draft Preview`**: Embeds owner-authenticated `/preview/[tenantSlug]` with desktop and mobile toggles, `"Customize in Editor"` (`/dashboard/editor`), `"Skip to Dashboard"` (`/dashboard`), and `"Choose plan & publish"`.
   - **`Choose Plan & Pay`**: Displays the four `Subscription Tier` cards (pre-highlighting any `?plan=` hint) wired to Midtrans Snap checkout (`POST /api/checkout` and `POST /api/checkout/verify`), transitioning on settlement to a **`Published Storefront`** confirmation showing the live `<slug>.meracikweb.id` URL and `"Open Dashboard"`.
   - **Unpaid editor `Publish` gate**: When `packageTier === null` (`entitlements.isDraftPreview`), clicking `Publish` inside `Storefront Editor` saves the `Storefront Draft` and routes to `Choose Plan & Pay` instead of publishing `storefront_configs` silently while `/site/[slug]` returns `404`.

## Considered options

- **Keep registration before business setup (`ADR-0007` section 6).** Rejected because forcing account creation before visitors test Google Maps import or enter business details increases early funnel abandonment.
- **Anonymous unauthenticated live preview before signup.** Rejected because rendering an AI-seeded preview prior to registration either fakes catalog data without OpenAI seeding or exposes unauthenticated OpenAI generation and guest draft storage, overturning `ADR-0013`'s owner-only `/preview/[tenantSlug]` guarantee.
- **Land directly in `/dashboard/editor` right after signup.** Rejected because the 3-pane `Storefront Editor` (`Sidebar`, `Canvas`, `Inspector`) adds desktop editing complexity on mobile phones, lacks tier selection UI, and still requires extracting Midtrans checkout into an editor paywall modal.

## Consequences

- `POST /api/onboarding/resolve-maps-link` and `GET /api/onboarding/slug-availability` require IP rate-limit configuration in `src/lib/rate-limit.ts` alongside existing authenticated protections on `/api/generate` and `/api/checkout`.
- `StorefrontPreviewClient` and `/preview/[tenantSlug]` keep their owner-authenticated `ADR-0013` contract unchanged.
- `Dashboard -> Settings -> General` and `Operating Hours` remain the canonical surfaces for editing `Tenant Timezone` and weekly opening schedules after onboarding.
