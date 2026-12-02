# 0015. React Email rendering and Next.js 16 runtime isolation

> Status: Accepted (Track 1 security and foundation plan)

MeracikWeb authors and renders transactional emails (`Better Auth` verification and password reset emails plus Midtrans subscription invoice emails) with `react-email` (`6.x`), passing pre-rendered HTML via `await render(<Email />)` into `resend.emails.send({ html })` inside Node-only modules under `src/lib/email/` and `src/emails/`, isolated from Next.js 16 `react-server` modules.

## Context

`src/lib/email/resend.ts` previously interpolated raw strings into HTML template literals without escaping or URL validation, `src/lib/auth/server.ts` ignored `{ data, error }` responses from `resend.emails.send()`, and `src/features/billing/invoice.ts` maintained a private `escapeHtml` helper without DNS-label validation on `Tenant` slugs or Resend `idempotencyKey` headers.

React `19.3.0` (`react-dom/server`) escapes JSX text and attributes and blocks `javascript:` URIs, while Next.js `16.4.5` blocks `react-dom/server` inside `react-server` modules (`Server Components` and `'use server'` Server Actions) and externalizes `prettier` in `server-external-packages.jsonc`. In addition, `resend@^6.37.0` invokes `await import('@react-email/render')` dynamically when passed the `react` option, which fails under strict `pnpm` isolation if only the unified `react-email` package is installed.

## Decision

1. **Adopt `react-email` (`6.x`) with explicit `render()` and `html:` delivery**. Install `react-email` (and `@react-email/ui` in `devDependencies` for `email dev` previewing), render templates explicitly with `await render(<Template />)` from `react-email`, and send through a shared `sendTransactionalEmail()` wrapper in `src/lib/email/resend.ts` that passes `html:`, inspects `{ data, error }`, and accepts `idempotencyKey` (set to `invoice/${orderId}` for subscription invoices).
2. **Isolate email templates and rendering from `react-server` modules**. Store templates in `src/emails/` and rendering logic in `src/lib/email/`, configure `serverExternalPackages` in `next.config.ts` for `react-email` and `@react-email/render`, and enforce via `oxlint.config.ts` that `resend`, `react-email`, `@react-email/*`, and `react-dom/server` are never imported in Client Components, Server Components, or `'use server'` Server Actions.
3. **Retain explicit URL and slug security guards**. Keep `sanitizeEmailHref()` restricting dynamic links to `http:`, `https:`, and `mailto:` (blocking `data:` and `vbscript:` URIs that React 19 allows), validate `Tenant` slugs against DNS-label rules before constructing storefront URLs, and retire unused `sendOtpEmail` and `sendMagicLinkEmail` exports.

## Considered options

- **Zero-dependency escaped `html` tagged template helper**. Rejected because `react-email` provides battle-tested cross-client email layout components, JSX ergonomics, and local email previewing without writing custom HTML table compatibility boilerplate.
- **Passing `react: <Email />` directly to `resend.emails.send()`**. Rejected as the primary call pattern because `resend@6.37.0` dynamically imports `@react-email/render` rather than `react-email`, risking `pnpm` phantom-dependency resolution errors unless `@react-email/render` is installed separately.
- **Other Node email engines (`jsx-email`, `mjml`, `@maizzle/framework`)**. Rejected because `jsx-email` pulls 55 direct dependencies without `javascript:` URL blocking, `mjml` provides no automatic template variable escaping, and `@maizzle/framework` targets Vue 3 and Vite 8.

## Consequences

- Email templates gain React JSX composition, type safety, `use-intl/core` localization, and local `email dev` previewing while preserving React 19 text and attribute escaping.
- `oxlint.config.ts` and `serverExternalPackages` keep `react-dom/server` out of RSC and Server Action bundles during `next build` under Turbopack.
- Explicit URL protocol and DNS-label slug checks remain mandatory alongside JSX rendering because React 19 only blocks `javascript:` URIs.
