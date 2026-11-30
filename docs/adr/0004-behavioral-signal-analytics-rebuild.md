# Server-side visitor hashing with no client-side state for storefront analytics

The rebuilt analytics system uses server-side visitor identification through a SHA-256 hash of the visitor IP, user agent, `Tenant` ID, and a daily rotating HMAC salt instead of client-side cookies or `localStorage`. This trades cross-day visitor tracking and accuracy under NAT or VPN for zero client-side storage dependencies, no cookie consent requirements, and a simpler collection path. The daily salt rotation gives each visitor a new hash each day, which limits analysis to same-day unique counts.

Version 1 analytics captures behavioral `Storefront` signals only. Recorded `event` rows in `src/db/schema/analytics.ts` track `page_view`, `product_click`, `cart_add`, `checkout_start`, and `checkout_complete` for WhatsApp `Order Summary` dispatch, alongside typed `eventData` metadata (`productId`, `categoryId`, `quantity`, `transactionIntent`, `fulfillmentMode`, `itemCount`, `items` with zero unverified monetary totals), `visitorHash` mapped to `visitor_hash` in PostgreSQL, and `acquisition` metadata with UTM parameters and HTTP `Referer` values. Because `Storefront` checkout completes off-platform via a WhatsApp `Order Summary` rather than an on-platform `Order` table, the dashboard overview excludes monetary revenue, average order value, and customer order history widgets (`docs/specs/dashboard-and-analytics.md`).

We drop all third-party analytics tools, including Meta Pixel, Vercel Analytics, TikTok Pixel, and Google Tag. `Tenant` businesses do not run paid ads through MeracikWeb, so there is no conversion attribution to preserve.

## Considered options

- **Client-side UUID in `localStorage`**. Tools such as GA4, Mixpanel, and Amplitude provide accurate multi-session tracking, but require cookie or storage consent under Indonesian PDP law, add client-side state management, and target logged-in identities that `Storefront` visitors do not have.
- **Server-side fingerprint with longer salt rotation**. Weekly or monthly rotation enables cross-day retention analysis, but widens the window in which a hash could correlate back to a visitor and contradicts the privacy rationale.

## Consequences

- Returning visitors cannot be measured across days. If cross-day retention becomes a requirement, we must revisit this decision.
- Visitors behind shared NAT or VPN with the same browser count as one visitor. Visitors switching from Wi-Fi to cellular networks count as two visitors. We accept these inaccuracies.
- The `acquisition` column stores UTM parameters and HTTP `Referer` values only on `page_view` rows in `event`, while `page_view` rows with `null` acquisition group under `Direct & Bookmarks`. Attributing a `checkout_start` or `checkout_complete` event to a traffic source requires joining on `visitorHash`, mapped to `visitor_hash` in PostgreSQL, within the same day.
- Dashboard overview metrics remain purely behavioral in version 1, bucketed in `Asia/Jakarta` (`UTC+7`) across `?range=today|7d|30d` (default `30d`). `Unique Daily Visits` counts daily-rotating `visitorHash` rows (`COUNT(DISTINCT visitor_hash)`), `Category Interest` and `Most Popular Products` count `product_click` and `checkout_complete` item signals, and monetary revenue, average order value, and customer order history widgets stay out of the dashboard until version 2 introduces persistent `Order` tracking.
