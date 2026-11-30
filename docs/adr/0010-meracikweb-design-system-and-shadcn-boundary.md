# 0010. MeracikWeb design system tokens and shadcn scaffolding boundary

> Status: Accepted

MeracikWeb replaces shadcn's generic CSS tokens in `src/styles/globals.css` with its own Light-only FigCraft token system scoped under Tailwind CSS v4 namespaces. `@base-ui/react` `^1.9.0`, the `shadcn` CLI configured in `components.json`, and `shadcn/tailwind.css` state variants remain strictly as accessible component generators and behavioral foundations. Every seeded component in `src/components/ui/` maps directly onto MeracikWeb tokens, FigCraft typography with `DM_Sans` and `Bricolage_Grotesque`, and FigCraft sizes and radii.

## Context

`docs/design/meracikweb-design-system.figcraft` defines MeracikWeb's visual system across semantic background, text, border, accent, spark, and status color ramps, along with `Bricolage_Grotesque` headings, `DM_Sans` body typography, and explicit component radii. Meanwhile, `src/styles/globals.css` still defines shadcn's default `--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--accent`, `--popover`, `--destructive`, `--input`, and `--ring` tokens with a `.dark` override block, while `src/app/layout.tsx` loads `Geist` and `Plus_Jakarta_Sans` under `<html lang="id">`.

Keeping shadcn's token model causes mismatches documented in `docs/research/design-system-tokens.md`:

- **Contrast failures on tinted fills**. Shadcn components combine translucent modifiers such as `bg-destructive/10` or `bg-primary/80` with single-purpose color tokens, which drops text contrast below WCAG 2.2 AA thresholds in `src/components/brand/brand-contrast.spec.tsx`.
- **Unfinished Dark mode styles**. The `.dark` block in `src/styles/globals.css` carries placeholder values and contrast failures before Dark mode designs are finalized for version 1.
- **Namespace collisions with `Tenant` theming**. Public `Storefront` pages inject runtime `Tenant` accent colors via `DynamicThemeProvider`, and those runtime variables must stay separate from `Platform UI` design tokens.

## Decision

1. **Replace shadcn tokens with scoped MeracikWeb FigCraft namespaces**. Remove shadcn's CSS token system from `src/styles/globals.css`, covering `--background`, `--foreground`, `--primary`, `--secondary`, `--muted`, `--accent`, `--popover`, `--destructive`, `--input`, and `--ring`. Define private `:root` palette variables backed by FigCraft Light-mode values and expose only scoped Tailwind CSS v4 namespaces in `@theme inline`: `--background-color-*`, `--text-color-*`, `--border-color-*`, `--outline-color-focus`, `--ring-color-focus`, `--color-separator`, `--color-accent-*`, `--color-spark-*`, `--color-danger-*`, `--color-warning-*`, `--color-success-*`, `--color-info-*`, and `--color-chart-*`.
2. **Restrict `shadcn` and `@base-ui/react` to behavioral foundations**. Keep `@base-ui/react` `^1.9.0`, the `shadcn` CLI via `components.json`, and `shadcn/tailwind.css` state variants strictly to generate accessible component structure and interaction behavior. Restyle every seeded component under `src/components/ui/` directly onto MeracikWeb tokens and FigCraft sizes and radii. Remove `src/components/ui/**/*.tsx` from `ignorePatterns` in `oxlint.config.ts` so UI components are linted as first-party code.
3. **Remove Dark mode code for version 1**. Remove `@custom-variant dark`, the `.dark` CSS block in `src/styles/globals.css`, all `dark:` utility modifiers, and the Dark Mode contrast test suite in `src/components/brand/brand-contrast.spec.tsx`. Keep version 1 strictly Light-only until Dark mode designs finalize, and preserve the Dark mode variable values solely inside `docs/design/meracikweb-design-system.figcraft`.
4. **Migrate root typography and `MeracikWordmark`**. Update `src/app/layout.tsx` to `<html lang="en">` with `DM_Sans` bound to `--font-sans` and `Bricolage_Grotesque` bound to `--font-heading` with `axes: ['opsz']`. Remove `Plus_Jakarta_Sans` and `Geist` from `src/app/layout.tsx`. Migrate `MeracikWordmark` in `src/components/brand/meracik-wordmark.tsx` and `src/components/brand/meracik-wordmark.spec.tsx` to `Bricolage Grotesque` SemiBold non-italic so the rendered wordmark matches FigCraft `Brand/Wordmark`.
5. **Use standard Lucide scaling strokes**. Render Lucide icons with standard scaling strokes without `nonScalingStroke` overrides or `--icon-stroke-*` CSS variables.
6. **Rename `Tenant` runtime theming variables**. Replace `--brand-*` CSS custom properties with `--storefront-accent`, `--storefront-accent-hover`, `--storefront-accent-subtle`, and `--storefront-accent-dark` in `DynamicThemeProvider` at `src/features/storefront/layouts/dynamic-theme-provider.tsx`, in `src/features/storefront/preview/preview-client.spec.tsx`, and in the rebuilt `Storefront` engine planned under issue `#57`. Scope these runtime custom properties strictly to public `Storefront` and preview roots so `Tenant` colors never alter `Platform UI` or `Storefront Chrome` neutral controls.
7. **Exclude the 13 retiring `Storefront` themes**. Leave the 13 legacy `Theme` files under `src/features/storefront/layouts/` out of this token migration because issue `#57` replaces them.

## Considered options

- **Map FigCraft variables into shadcn's existing token names**. Aliasing FigCraft tokens into `--primary`, `--muted`, `--destructive`, `--background`, `--foreground`, and `--accent` avoids updating class names inside seeded components. We rejected this option because shadcn uses one variable for both solid fills and text ink, relies on opacity modifiers that fail WCAG 2.2 AA contrast checks, and obscures FigCraft's separation between background, text, border, and state colors.
- **Keep `.dark`, `Plus_Jakarta_Sans`, and `nonScalingStroke` overrides**. Retaining `.dark` CSS rules, `Plus_Jakarta_Sans` ExtraBold for `MeracikWordmark`, and `nonScalingStroke` icon overrides preserves compatibility with early prototypes. We rejected this option because unverified `.dark` styles add dead CSS that fails contrast checks, `Plus_Jakarta_Sans` and `Geist` diverge from FigCraft's `Bricolage_Grotesque` and `DM_Sans` specification, and `nonScalingStroke` adds custom CSS variables without measurable legibility gains for standard Lucide UI icons.

## Consequences

- Running `shadcn add` in the future generates components with default shadcn token classes and radii, so engineers must restyle every newly added component onto MeracikWeb tokens and FigCraft sizes and radii before committing.
- Removing `src/components/ui/**/*.tsx` from `oxlint.config.ts` `ignorePatterns` enforces project lint and Tailwind CSS class validation rules on all UI component files.
- The detailed token inventory, Tailwind CSS v4 mapping, component restyling rules, and verification contract live in `docs/specs/design-system-contract.md`.
- Restoring Dark mode after version 1 requires pulling the preserved Dark mode values from `docs/design/meracikweb-design-system.figcraft` once Dark mode designs finalize.
- The 13 legacy `Theme` layouts under `src/features/storefront/layouts/` retain their current styling until issue `#57` replaces them, while `DynamicThemeProvider` isolates `--storefront-accent*` variables to public `Storefront` and preview boundaries.
- `ADR-0014` later replaces the single `src/app/layout.tsx` (`<html lang="en">`) in item 4 with four route-group root layouts sharing `src/lib/fonts.ts` (`DM_Sans` and `Bricolage_Grotesque`) and `src/app/global-not-found.tsx`, setting `<html lang={locale}>` dynamically per route group (`'id'` default).
