# 0002. Tenant-scoped cart store with Zustand and Zod

> Status: Accepted

## Context

Storefront shopping carts require optimistic local responsiveness, cross-page state retention during accidental browser refreshes on mobile networks, and strict data isolation between multiple merchant subdomains. In the legacy implementation, cart state was tied to monolithic React contexts, triggering unnecessary full-page re-renders on every quantity increment and wiping items on page reload.

## Decision

1. Implement the storefront cart engine using Zustand with `persist` middleware.
2. Scope storage keys strictly by tenant ID as `meracik_cart_${tenantId}`.
3. Validate persisted state at hydration boundaries using a Zod schema with schema versioning set to `v: 1`. Corrupted or incompatible payloads reset to an empty cart without crashing the UI.
4. Expose fine-grained selector hooks, including `useCartItemCount`, `useCartTotal`, and `useCartItems`, so UI components only re-render when the exact state slices they consume change.

## Consequences

- Prevents cross-tenant cart pollution when a user visits multiple MeracikWeb storefronts.
- Eliminates context-induced re-renders across the page.
- Requires adding `zustand` to project dependencies.
- Guarantees runtime type safety on `localStorage` reads through Zod validation.
