# Design system and Tailwind v4 token contract

> Status: Accepted specification (Wayfinder ticket #55; companions ADR-0010, ADR-0014 / #66, and docs/specs/i18n-and-localization.md)

This specification defines the Tailwind CSS v4 token contract, font configuration, UI component specifications, accessibility rules, and migration inventory for MeracikWeb. Every value aligns with `docs/design/meracikweb-design-system.figcraft` and `docs/research/design-system-tokens.md`.

## Overview and scope

This contract governs `Platform UI` across `Marketing`, `Auth`, `Dashboard`, and `Storefront Editor`, shared components in `src/components/ui/`, `src/components/shared/`, and `src/components/brand/`, and `Storefront Chrome` controls in `src/features/storefront/cart/`, `src/features/storefront/catalog/`, `src/features/storefront/preview/`, and `src/features/storefront/sections/`.

Legacy storefront themes in `src/features/storefront/layouts/` are excluded because ticket #57 replaces them with a new storefront engine.

Version 1 ships Light mode only. All `Dark Mode` CSS variables, `.dark` overrides, `@custom-variant dark` declarations, and `dark:` utility classes are removed from application code until `Dark Mode` is finalized in design.

---

## Token contract for `src/styles/globals.css`

### Imports and theme gating

`src/styles/globals.css` imports three stylesheets in order:

```css
@import 'tailwindcss';
@import 'tw-animate-css';
@import 'shadcn/tailwind.css';
```

Remove `@custom-variant dark (&:is(.dark *));` and the entire `.dark { ... }` block. Do not reintroduce `.dark` overrides in version 1.

### Tier 1 raw palette variables in `:root`

Declare all 84 FigCraft raw palette tokens inside `:root` using OKLCH values. Keep these 84 tokens out of `@theme` and `@theme inline` so Tailwind does not generate utility classes such as `bg-azure-600` or `text-neutral-900`. Components must consume semantic Tier 2 tokens only.

```css
:root {
  /* Neutral ramp (18 steps) */
  --neutral-0: oklch(1 0 0);
  --neutral-50: oklch(0.979 0.004 271.4);
  --neutral-100: oklch(0.96 0.006 255.5);
  --neutral-150: oklch(0.939 0.007 260.7);
  --neutral-200: oklch(0.905 0.009 258.3);
  --neutral-250: oklch(0.88 0.01 252.8);
  --neutral-300: oklch(0.84 0.01 252.8);
  --neutral-400: oklch(0.681 0.011 252.8);
  --neutral-500: oklch(0.611 0.012 256.7);
  --neutral-550: oklch(0.52 0.012 261.8);
  --neutral-600: oklch(0.451 0.013 256.7);
  --neutral-650: oklch(0.386 0.013 261.7);
  --neutral-700: oklch(0.331 0.012 258.4);
  --neutral-800: oklch(0.271 0.011 254);
  --neutral-850: oklch(0.221 0.009 255.6);
  --neutral-900: oklch(0.19 0.009 255.6);
  --neutral-925: oklch(0.159 0.009 264.3);
  --neutral-950: oklch(0.133 0.008 254.4);

  /* Azure ramp (brand accent, 11 steps) */
  --azure-50: oklch(0.966 0.014 264.5);
  --azure-100: oklch(0.928 0.03 260.7);
  --azure-200: oklch(0.859 0.062 260.6);
  --azure-300: oklch(0.785 0.098 260);
  --azure-400: oklch(0.704 0.14 260.2);
  --azure-500: oklch(0.625 0.182 260.1);
  --azure-600: oklch(0.544 0.214 260.1);
  --azure-700: oklch(0.467 0.184 260);
  --azure-800: oklch(0.389 0.144 260.1);
  --azure-900: oklch(0.306 0.105 259.9);
  --azure-950: oklch(0.23 0.074 260.1);

  /* Iris ramp (spark AI, 11 steps) */
  --iris-50: oklch(0.966 0.015 294.5);
  --iris-100: oklch(0.926 0.031 293.8);
  --iris-200: oklch(0.858 0.065 293.8);
  --iris-300: oklch(0.779 0.112 294.1);
  --iris-400: oklch(0.7 0.158 294.1);
  --iris-500: oklch(0.615 0.209 294.2);
  --iris-600: oklch(0.53 0.265 294.1);
  --iris-700: oklch(0.45 0.225 293.9);
  --iris-800: oklch(0.375 0.185 294.2);
  --iris-900: oklch(0.299 0.143 293.7);
  --iris-950: oklch(0.224 0.099 293.6);

  /* Danger ramp (11 steps) */
  --danger-50: oklch(0.965 0.014 22.8);
  --danger-100: oklch(0.926 0.031 25);
  --danger-200: oklch(0.854 0.065 23.2);
  --danger-300: oklch(0.774 0.11 24);
  --danger-400: oklch(0.689 0.16 24);
  --danger-500: oklch(0.61 0.195 24.1);
  --danger-600: oklch(0.535 0.2 24);
  --danger-700: oklch(0.455 0.168 24.1);
  --danger-800: oklch(0.381 0.138 24.1);
  --danger-900: oklch(0.306 0.106 24.3);
  --danger-950: oklch(0.23 0.073 23.8);

  /* Warning ramp (11 steps) */
  --warning-50: oklch(0.968 0.02 77.3);
  --warning-100: oklch(0.93 0.043 78.5);
  --warning-200: oklch(0.865 0.089 78.3);
  --warning-300: oklch(0.825 0.118 77.9);
  --warning-400: oklch(0.805 0.132 78);
  --warning-500: oklch(0.785 0.145 78.2);
  --warning-600: oklch(0.639 0.125 78.1);
  --warning-700: oklch(0.46 0.09 78.5);
  --warning-800: oklch(0.381 0.074 78.4);
  --warning-900: oklch(0.306 0.058 78.2);
  --warning-950: oklch(0.23 0.042 76.5);

  /* Success ramp (11 steps) */
  --success-50: oklch(0.967 0.019 152.8);
  --success-100: oklch(0.928 0.042 152.8);
  --success-200: oklch(0.858 0.075 151.8);
  --success-300: oklch(0.779 0.119 152);
  --success-400: oklch(0.7 0.155 151.9);
  --success-500: oklch(0.614 0.15 152.1);
  --success-600: oklch(0.534 0.135 151.9);
  --success-700: oklch(0.456 0.112 152.2);
  --success-800: oklch(0.381 0.093 151.7);
  --success-900: oklch(0.305 0.072 152.1);
  --success-950: oklch(0.231 0.053 151.9);

  /* Info ramp (11 steps) */
  --info-50: oklch(0.967 0.015 212);
  --info-100: oklch(0.926 0.03 215.1);
  --info-200: oklch(0.858 0.058 214.2);
  --info-300: oklch(0.779 0.09 215);
  --info-400: oklch(0.701 0.105 214.7);
  --info-500: oklch(0.62 0.098 214.8);
  --info-600: oklch(0.534 0.085 215.5);
  --info-700: oklch(0.456 0.073 214.7);
  --info-800: oklch(0.379 0.06 215);
  --info-900: oklch(0.304 0.049 214.5);
  --info-950: oklch(0.229 0.037 216.2);
}
```

### Tier 2 scoped `@theme inline` namespaces

Use Tailwind v4 scoped namespaces inside `@theme inline` so background, text, and border tokens generate utilities only for their intended CSS property. Because `@theme inline` substitutes `var(--neutral-*)` references directly into utility rules, the Tier 1 variables stay resolved through `:root` without generating raw palette classes.

#### Background tokens (`--background-color-*`)

| CSS variable                       | Tier 1 source                     | Light hex              | Light OKLCH                       | Tailwind class     |
| ---------------------------------- | --------------------------------- | ---------------------- | --------------------------------- | ------------------ |
| `--background-color-page`          | `var(--neutral-50)`               | `#F7F8FB`              | `oklch(0.979 0.004 271.4)`        | `bg-page`          |
| `--background-color-card`          | `var(--neutral-0)`                | `#FFFFFF`              | `oklch(1.000 0 0)`                | `bg-card`          |
| `--background-color-card-hover`    | `var(--neutral-50)`               | `#F7F8FB`              | `oklch(0.979 0.004 271.4)`        | `bg-card-hover`    |
| `--background-color-raised`        | `var(--neutral-0)`                | `#FFFFFF`              | `oklch(1.000 0 0)`                | `bg-raised`        |
| `--background-color-sunken`        | `var(--neutral-150)`              | `#E8EBF0`              | `oklch(0.939 0.007 260.7)`        | `bg-sunken`        |
| `--background-color-sidebar`       | `var(--neutral-100)`              | `#EFF2F6`              | `oklch(0.960 0.006 255.5)`        | `bg-sidebar`       |
| `--background-color-inverse`       | `var(--neutral-950)`              | `#06080B`              | `oklch(0.133 0.008 254.4)`        | `bg-inverse`       |
| `--background-color-inverse-hover` | `var(--neutral-800)`              | `#23272C`              | `oklch(0.271 0.011 254.0)`        | `bg-inverse-hover` |
| `--background-color-scrim`         | `oklch(0.133 0.008 254.4 / 0.48)` | `rgba(6, 8, 11, 0.48)` | `oklch(0.133 0.008 254.4 / 0.48)` | `bg-scrim`         |

#### Text tokens (`--text-color-*`)

| CSS variable                 | Tier 1 source        | Light hex | Light OKLCH                | Tailwind class       |
| ---------------------------- | -------------------- | --------- | -------------------------- | -------------------- |
| `--text-color-primary`       | `var(--neutral-900)` | `#111418` | `oklch(0.190 0.009 255.6)` | `text-primary`       |
| `--text-color-body`          | `var(--neutral-700)` | `#32363C` | `oklch(0.331 0.012 258.4)` | `text-body`          |
| `--text-color-secondary`     | `var(--neutral-600)` | `#51565D` | `oklch(0.451 0.013 256.7)` | `text-secondary`     |
| `--text-color-disabled`      | `var(--neutral-400)` | `#94999F` | `oklch(0.681 0.011 252.8)` | `text-disabled`      |
| `--text-color-inverse`       | `var(--neutral-0)`   | `#FFFFFF` | `oklch(1.000 0 0)`         | `text-inverse`       |
| `--text-color-inverse-muted` | `var(--neutral-300)` | `#C6CBD1` | `oklch(0.840 0.010 252.8)` | `text-inverse-muted` |
| `--text-color-on-accent`     | `var(--neutral-0)`   | `#FFFFFF` | `oklch(1.000 0 0)`         | `text-on-accent`     |
| `--text-color-on-spark`      | `var(--neutral-0)`   | `#FFFFFF` | `oklch(1.000 0 0)`         | `text-on-spark`      |
| `--text-color-on-danger`     | `var(--neutral-0)`   | `#FFFFFF` | `oklch(1.000 0 0)`         | `text-on-danger`     |
| `--text-color-on-warning`    | `var(--neutral-900)` | `#111418` | `oklch(0.190 0.009 255.6)` | `text-on-warning`    |
| `--text-color-on-success`    | `var(--neutral-0)`   | `#FFFFFF` | `oklch(1.000 0 0)`         | `text-on-success`    |
| `--text-color-on-info`       | `var(--neutral-0)`   | `#FFFFFF` | `oklch(1.000 0 0)`         | `text-on-info`       |

#### Border, outline, and ring tokens

| CSS variable                    | Tier 1 source        | Light hex | Light OKLCH                | Tailwind class          |
| ------------------------------- | -------------------- | --------- | -------------------------- | ----------------------- |
| `--border-color-subtle`         | `var(--neutral-250)` | `#D3D8DE` | `oklch(0.880 0.010 252.8)` | `border-subtle`         |
| `--border-color-default`        | `var(--neutral-300)` | `#C6CBD1` | `oklch(0.840 0.010 252.8)` | `border-default`        |
| `--border-color-control`        | `var(--neutral-500)` | `#7F848B` | `oklch(0.611 0.012 256.7)` | `border-control`        |
| `--border-color-control-hover`  | `var(--neutral-600)` | `#51565D` | `oklch(0.451 0.013 256.7)` | `border-control-hover`  |
| `--border-color-control-active` | `var(--neutral-700)` | `#32363C` | `oklch(0.331 0.012 258.4)` | `border-control-active` |
| `--border-color-focus`          | `var(--azure-600)`   | `#0D65E9` | `oklch(0.544 0.214 260.1)` | `border-focus`          |
| `--outline-color-focus`         | `var(--azure-600)`   | `#0D65E9` | `oklch(0.544 0.214 260.1)` | `outline-focus`         |
| `--ring-color-focus`            | `var(--azure-600)`   | `#0D65E9` | `oklch(0.544 0.214 260.1)` | `ring-focus`            |

#### Cross-property `--color-*` tokens

Use `--color-*` for tokens that apply across backgrounds, text, borders, strokes, and charts.

| CSS variable                  | Tier 1 / explicit source           | Light hex / RGBA            | Light OKLCH                        | Usage                                                              |
| ----------------------------- | ---------------------------------- | --------------------------- | ---------------------------------- | ------------------------------------------------------------------ |
| `--color-separator`           | `var(--neutral-200)`               | `#DCE0E6`                   | `oklch(0.905 0.009 258.3)`         | Horizontal and panel dividers                                      |
| `--color-accent-subtle`       | `var(--azure-50)`                  | `#EFF4FE`                   | `oklch(0.966 0.014 264.5)`         | Tinted accent fills                                                |
| `--color-accent-subtle-hover` | `var(--azure-100)`                 | `#DCE8FC`                   | `oklch(0.928 0.030 260.7)`         | Hovered tinted accent fills                                        |
| `--color-accent-border`       | `var(--azure-200)`                 | `#BAD2FA`                   | `oklch(0.859 0.062 260.6)`         | Accent badge and callout borders                                   |
| `--color-accent-solid`        | `var(--azure-600)`                 | `#0D65E9`                   | `oklch(0.544 0.214 260.1)`         | Primary button fill and active toggles                             |
| `--color-accent-solid-hover`  | `var(--azure-700)`                 | `#0851BE`                   | `oklch(0.467 0.184 260.0)`         | Hovered primary button fill                                        |
| `--color-accent-text`         | `var(--azure-700)`                 | `#0851BE`                   | `oklch(0.467 0.184 260.0)`         | Accessible accent links and badge labels                           |
| `--color-accent-text-active`  | `var(--azure-800)`                 | `#0C3F90`                   | `oklch(0.389 0.144 260.1)`         | Active accent text                                                 |
| `--color-spark-subtle`        | `var(--iris-50)`                   | `#F4F2FD`                   | `oklch(0.966 0.015 294.5)`         | Tinted AI fills                                                    |
| `--color-spark-border`        | `var(--iris-200)`                  | `#D2C9F8`                   | `oklch(0.858 0.065 293.8)`         | AI badge and callout borders                                       |
| `--color-spark-solid`         | `var(--iris-600)`                  | `#7D28F1`                   | `oklch(0.530 0.265 294.1)`         | Solid AI CTA fills                                                 |
| `--color-spark-solid-hover`   | `var(--iris-700)`                  | `#631EC2`                   | `oklch(0.450 0.225 293.9)`         | Hovered solid AI CTA fills                                         |
| `--color-spark-text`          | `var(--iris-700)`                  | `#631EC2`                   | `oklch(0.450 0.225 293.9)`         | Accessible AI labels                                               |
| `--color-danger-subtle`       | `var(--danger-50)`                 | `#FDF0EF`                   | `oklch(0.965 0.014 22.8)`          | Tinted error fills                                                 |
| `--color-danger-border`       | `var(--danger-200)`                | `#F7BFBB`                   | `oklch(0.854 0.065 23.2)`          | Error badge and alert borders                                      |
| `--color-danger-solid`        | `var(--danger-600)`                | `#C71F2D`                   | `oklch(0.535 0.200 24.0)`          | Solid danger CTA fills and invalid input border                    |
| `--color-danger-solid-hover`  | `var(--danger-700)`                | `#9F1923`                   | `oklch(0.455 0.168 24.1)`          | Hovered solid danger CTA fills                                     |
| `--color-danger-text`         | `var(--danger-700)`                | `#9F1923`                   | `oklch(0.455 0.168 24.1)`          | Accessible error and validation text                               |
| `--color-warning-subtle`      | `var(--warning-50)`                | `#FCF3E6`                   | `oklch(0.968 0.020 77.3)`          | Tinted warning fills                                               |
| `--color-warning-border`      | `var(--warning-200)`               | `#F3CC8F`                   | `oklch(0.865 0.089 78.3)`          | Warning badge and alert borders                                    |
| `--color-warning-solid`       | `var(--warning-500)`               | `#EBAC39`                   | `oklch(0.785 0.145 78.2)`          | Solid warning indicators                                           |
| `--color-warning-text`        | `var(--warning-700)`               | `#73510E`                   | `oklch(0.460 0.090 78.5)`          | Accessible warning labels                                          |
| `--color-success-subtle`      | `var(--success-50)`                | `#EBF8EE`                   | `oklch(0.967 0.019 152.8)`         | Tinted success fills                                               |
| `--color-success-border`      | `var(--success-200)`               | `#ACDFB8`                   | `oklch(0.858 0.075 151.8)`         | Success badge and alert borders                                    |
| `--color-success-solid`       | `var(--success-600)`               | `#128243`                   | `oklch(0.534 0.135 151.9)`         | Solid success indicators                                           |
| `--color-success-text`        | `var(--success-700)`               | `#116836`                   | `oklch(0.456 0.112 152.2)`         | Accessible success labels                                          |
| `--color-info-subtle`         | `var(--info-50)`                   | `#E9F7FA`                   | `oklch(0.967 0.015 212.0)`         | Tinted info fills                                                  |
| `--color-info-border`         | `var(--info-200)`                  | `#A5DBE8`                   | `oklch(0.858 0.058 214.2)`         | Info badge and alert borders                                       |
| `--color-info-solid`          | `var(--info-600)`                  | `#1F798C`                   | `oklch(0.534 0.085 215.5)`         | Solid info indicators                                              |
| `--color-info-text`           | `var(--info-700)`                  | `#176170`                   | `oklch(0.456 0.073 214.7)`         | Accessible info labels                                             |
| `--color-chart-1`             | `oklch(0.559 0.183 260.1)`         | `#2B6EDD`                   | `oklch(0.559 0.183 260.1)`         | Chart series 1                                                     |
| `--color-chart-2`             | `oklch(0.560 0.227 298.2)`         | `#8945E4`                   | `oklch(0.560 0.227 298.2)`         | Chart series 2                                                     |
| `--color-chart-3`             | `oklch(0.560 0.106 157.8)`         | `#33875C`                   | `oklch(0.560 0.106 157.8)`         | Chart series 3                                                     |
| `--color-chart-4`             | `oklch(0.560 0.122 47.7)`          | `#AD5B2D`                   | `oklch(0.560 0.122 47.7)`          | Chart series 4                                                     |
| `--color-chart-5`             | `oklch(0.560 0.076 198.7)`         | `#338285`                   | `oklch(0.560 0.076 198.7)`         | Chart series 5                                                     |
| `--color-chart-6`             | `oklch(0.560 0.191 345.2)`         | `#BC368D`                   | `oklch(0.560 0.191 345.2)`         | Chart series 6                                                     |
| `--color-chart-area-top`      | `oklch(0.559 0.183 260.1 / 0.157)` | `rgba(43, 110, 221, 0.157)` | `oklch(0.559 0.183 260.1 / 0.157)` | Area gradient top stop                                             |
| `--color-chart-area-bottom`   | `oklch(0.559 0.183 260.1 / 0.012)` | `rgba(43, 110, 221, 0.012)` | `oklch(0.559 0.183 260.1 / 0.012)` | Area gradient bottom stop                                          |
| `--color-chart-funnel-1`      | `var(--azure-500)`                 | `#4083F3`                   | `oklch(0.625 0.182 260.1)`         | Funnel step 1                                                      |
| `--color-chart-funnel-2`      | `var(--azure-600)`                 | `#0D65E9`                   | `oklch(0.544 0.214 260.1)`         | Funnel step 2                                                      |
| `--color-chart-funnel-3`      | `var(--azure-700)`                 | `#0851BE`                   | `oklch(0.467 0.184 260.0)`         | Funnel step 3                                                      |
| `--color-chart-funnel-4`      | `var(--azure-800)`                 | `#0C3F90`                   | `oklch(0.389 0.144 260.1)`         | Funnel step 4                                                      |
| `--color-chart-funnel-5`      | `var(--azure-900)`                 | `#0A2C63`                   | `oklch(0.306 0.105 259.9)`         | Funnel step 5                                                      |
| `--color-image-outline`       | `oklch(0 0 0 / 0.1)`               | `rgba(0, 0, 0, 0.1)`        | `oklch(0 0 0 / 0.1)`               | 1px inset image border (`outline-image-outline -outline-offset-1`) |
| `--color-scrollbar-thumb`     | `var(--neutral-300)`               | `#C6CBD1`                   | `oklch(0.840 0.010 252.8)`         | Scrollbar thumb fill                                               |

### Radius scale, shadows, opacity, breakpoints, and animations

Declare these scale tokens inside `@theme inline` (and container/layout tokens inside `:root` where responsive media queries apply):

```css
@theme inline {
  /* Radius scale */
  --radius-xs: 0.375rem; /* 6px */
  --radius-sm: 0.5rem; /* 8px */
  --radius-md: 0.75rem; /* 12px */
  --radius-focus-md: 0.875rem; /* 14px */
  --radius-lg: 1.25rem; /* 20px */
  --radius-focus-lg: 1.375rem; /* 22px */
  --radius-xl: 1.75rem; /* 28px */
  --radius-full: 9999px;

  /* Light-only elevation shadows */
  --shadow-raised:
    0 1px 2px 0 oklch(0.19 0.009 255.6 / 0.059), 0 0 1px 0 oklch(0.19 0.009 255.6 / 0.039);
  --shadow-floating:
    0 4px 12px 0 oklch(0.19 0.009 255.6 / 0.078), 0 1px 3px 0 oklch(0.19 0.009 255.6 / 0.059),
    0 0 0 1px oklch(0 0 0 / 0.071);
  --inset-shadow-md: inset 0 2px 4px 0 oklch(0.133 0.008 254.4 / 0.333);
  --inset-shadow-subtle: inset 0 2px 4px 0 oklch(0.133 0.008 254.4 / 0.102);

  /* Opacity scale */
  --opacity-disabled: 0.45;
  --opacity-scrim: 0.48;

  /* Breakpoints and container widths */
  --breakpoint-desktop: 90rem; /* 1440px */
  --container-content: 78rem; /* 1248px */
  --container-prose: 40rem; /* 640px */

  /* Animations */
  --animate-caret-blink: caret-blink 1.25s ease-out infinite;

  @keyframes caret-blink {
    0%,
    70%,
    100% {
      opacity: 1;
    }
    20%,
    50% {
      opacity: 0;
    }
  }
}
```

Define responsive layout CSS custom properties in `:root` and base document rules in `@layer base`:

```css
:root {
  --page-margin: 1rem;
  --grid-gutter: 1rem;
}

@media (min-width: 48rem) {
  :root {
    --page-margin: 2rem;
  }
}

@media (min-width: 90rem) {
  :root {
    --page-margin: 6rem;
    --grid-gutter: 1.5rem;
  }
}

@layer base {
  *,
  ::after,
  ::before {
    border-color: var(--color-separator);
  }

  html {
    @apply bg-page text-body font-sans antialiased;
  }

  body {
    @apply bg-page text-body font-sans antialiased;
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    ::before,
    ::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      scroll-behavior: auto !important;
      transition-duration: 0.01ms !important;
    }
  }
}
```

Keep `-webkit-font-smoothing: antialiased` and `-moz-osx-font-smoothing: grayscale` (via Tailwind `antialiased`) on `html` and `body` only, never inside individual components.

---

## Typography and brand wordmark

### Shared font loading and multiple root layouts

Delete the single `src/app/layout.tsx`, enable `experimental.globalNotFound: true` in `next.config.ts`, and extract font loading into a shared module (`src/lib/fonts.ts`) per `ADR-0014` (`#66`). Load `DM_Sans` and `Bricolage_Grotesque` from `next/font/google`, and remove `Geist` and `Plus_Jakarta_Sans`.

```tsx
import { Bricolage_Grotesque, DM_Sans } from 'next/font/google'

export const dmSans = DM_Sans({
  axes: ['opsz'],
  subsets: ['latin'],
  variable: '--font-sans',
})

export const bricolageGrotesque = Bricolage_Grotesque({
  axes: ['opsz'],
  subsets: ['latin'],
  variable: '--font-heading',
})
```

Import `dmSans`, `bricolageGrotesque`, and `src/styles/globals.css` in every route-group root layout and in `src/app/global-not-found.tsx`, applying `className={cn('font-sans antialiased', dmSans.variable, bricolageGrotesque.variable)}` and dynamic `<html lang={locale}>` with `'id'` as the default locale. Do not hardcode `font-variation-settings: "opsz"` in CSS so `font-optical-sizing: auto` remains active.

- `src/app/(marketing)/[locale]/layout.tsx`: sets `<html lang={locale}>` from `next/root-params` with `generateStaticParams()` returning `[{ locale: 'id' }, { locale: 'en' }]`.
- `src/app/(auth)/layout.tsx`: sets `<html lang={platformLocale}>` from the `NEXT_LOCALE` cookie with `'id'` fallback.
- `src/app/(dashboard)/layout.tsx`: sets `<html lang={platformLocale}>` from the `NEXT_LOCALE` cookie with `'id'` fallback.
- `src/app/(storefront)/site/[slug]/layout.tsx`: sets `<html lang={tenantLocale}>` deterministically from `organization.defaultLocale` (`'id' | 'en'`) with zero `cookies()` or `headers()` reads.
- `src/app/(storefront)/preview/[tenantSlug]/layout.tsx`: sets `<html lang={tenantLocale}>` deterministically from `organization.defaultLocale`.
- `src/app/global-not-found.tsx`: renders fallback root HTML with `lang="id"`, shared font variables, and `globals.css`.

### Type scale in `@theme inline`

Declare all font families, size tokens, unitless line-heights, and `em` tracking values in `@theme inline`:

```css
@theme inline {
  --font-sans: var(--font-sans), ui-sans-serif, system-ui, sans-serif;
  --font-heading: var(--font-heading), ui-sans-serif, system-ui, sans-serif;

  --text-specimen: 6rem;
  --text-specimen--line-height: 1.0417;
  --text-specimen--letter-spacing: -0.03em;

  --text-display: 4rem;
  --text-display--line-height: 1.0625;
  --text-display--letter-spacing: -0.03em;

  --text-h1: 3rem;
  --text-h1--line-height: 1.125;
  --text-h1--letter-spacing: -0.025em;

  --text-h2: 2rem;
  --text-h2--line-height: 1.1875;
  --text-h2--letter-spacing: -0.02em;

  --text-h3: 1.375rem;
  --text-h3--line-height: 1.2727;
  --text-h3--letter-spacing: -0.01em;

  --text-lead: 1.25rem;
  --text-lead--line-height: 1.5;
  --text-lead--letter-spacing: -0.005em;

  --text-body-l: 1.125rem;
  --text-body-l--line-height: 1.5556;

  --text-body: 1rem;
  --text-body--line-height: 1.5;

  --text-ui: 0.875rem;
  --text-ui--line-height: 1.4286;

  --text-caption: 0.75rem;
  --text-caption--line-height: 1.3333;

  --tracking-caps: 0.05em;
}
```

### FigCraft text style role mapping

| FigCraft text style | Tailwind size utility               | Font family    | Weight                | Tracking                   | `tabular-nums` |
| ------------------- | ----------------------------------- | -------------- | --------------------- | -------------------------- | -------------- |
| `Specimen`          | `text-specimen` (`6rem` / `96px`)   | `font-heading` | `font-bold` (700)     | `-0.03em`                  | No             |
| `Display`           | `text-display` (`4rem` / `64px`)    | `font-heading` | `font-bold` (700)     | `-0.03em`                  | No             |
| `Heading/H1`        | `text-h1` (`3rem` / `48px`)         | `font-heading` | `font-bold` (700)     | `-0.025em`                 | No             |
| `Heading/H2`        | `text-h2` (`2rem` / `32px`)         | `font-heading` | `font-semibold` (600) | `-0.02em`                  | No             |
| `Heading/H3`        | `text-h3` (`1.375rem` / `22px`)     | `font-heading` | `font-semibold` (600) | `-0.01em`                  | No             |
| `Heading/Customer`  | `text-body-l` (`1.125rem` / `18px`) | `font-heading` | `font-semibold` (600) | `0em`                      | No             |
| `Heading/Card`      | `text-body` (`1rem` / `16px`)       | `font-heading` | `font-semibold` (600) | `0em`                      | No             |
| `Body/Lead`         | `text-lead` (`1.25rem` / `20px`)    | `font-sans`    | `font-normal` (400)   | `-0.005em`                 | No             |
| `Body/Large`        | `text-body-l` (`1.125rem` / `18px`) | `font-sans`    | `font-normal` (400)   | `0em`                      | No             |
| `Body/Default`      | `text-body` (`1rem` / `16px`)       | `font-sans`    | `font-normal` (400)   | `0em`                      | No             |
| `Body/Medium`       | `text-body` (`1rem` / `16px`)       | `font-sans`    | `font-medium` (500)   | `0em`                      | Yes            |
| `UI/Control`        | `text-ui` (`0.875rem` / `14px`)     | `font-sans`    | `font-medium` (500)   | `0em`                      | Yes            |
| `UI/Control Strong` | `text-ui` (`0.875rem` / `14px`)     | `font-sans`    | `font-semibold` (600) | `0em`                      | Yes            |
| `UI/Body`           | `text-ui` (`0.875rem` / `14px`)     | `font-sans`    | `font-normal` (400)   | `0em`                      | No             |
| `Caption/Default`   | `text-caption` (`0.75rem` / `12px`) | `font-sans`    | `font-normal` (400)   | `0em`                      | Yes            |
| `Caption/Medium`    | `text-caption` (`0.75rem` / `12px`) | `font-sans`    | `font-medium` (500)   | `0em`                      | Yes            |
| `Caption/Strong`    | `text-caption` (`0.75rem` / `12px`) | `font-sans`    | `font-semibold` (600) | `0em`                      | Yes            |
| `Caption/Overline`  | `text-caption` (`0.75rem` / `12px`) | `font-sans`    | `font-semibold` (600) | `tracking-caps` (`0.05em`) | No             |

Behavioral typography rules:

1. Apply `tabular-nums` (`font-variant-numeric: tabular-nums`) to every currency figure, counter, quantity selector, timer, and numeric table column. Leave numbers inside prose proportional.
2. Never use font weights below `400` on text smaller than `18px`.
3. Cap long-form prose containers at `max-w-prose` (`40rem`, 60 to 75 characters).
4. Apply `text-balance` to headings and short descriptions, and `text-pretty` to multi-line paragraphs.
5. Keep UI copy aligned to `text-start` (`text-align: start`).
6. Store text in natural case and apply `uppercase` in CSS for `Caption/Overline` kickers.

### `MeracikWordmark` (`src/components/brand/meracik-wordmark.tsx`)

Update `MeracikWordmark` and `src/components/brand/meracik-wordmark.spec.tsx` to match `Brand/Wordmark` in FigCraft:

- Replace `font-plus-jakarta` and `font-extrabold` on `wordmarkVariants` with `font-heading font-semibold text-primary tracking-[-0.01em]`.
- Keep `role="img"` and `aria-label="MeracikWeb"`.
- Render `Meracik` in `text-primary` (`#111418`) and `Web` in `text-accent-text` (`#0851BE`, `7.16:1` on `bg-card`, `6.75:1` on `bg-page`) with NO `italic` class, matching the upright `Bricolage Grotesque` SemiBold two-tone wordmark in `Marketing` (`id: 18258`).
- Update `src/components/brand/meracik-wordmark.spec.tsx` to assert `font-heading`, `font-semibold`, `text-primary`, `text-accent-text`, and no `italic` or `font-plus-jakarta` classes.

---

## UI component parity and behavioral rules

### Component generation and linting policy

- Use `@base-ui/react` (`^1.9.0`), `shadcn` CLI (`^4.23.0`, `components.json` `base-nova` style), and `shadcn/tailwind.css` state variants (`data-open`, `data-closed`, `data-checked`, `data-unchecked`, `data-selected`, `data-disabled`, `data-active`, `data-horizontal`, `data-vertical`) when seeding new components into `src/components/ui/`.
- Restyle generated files immediately to MeracikWeb Tier 2 tokens before committing. Do not keep shadcn default classes (`bg-primary/80`, `bg-destructive/10`, `dark:*`, `border-input`, `ring-ring/50`).
- Remove `'src/components/ui/**/*.tsx'` from `ignorePatterns` in `oxlint.config.ts` so Tailwind and React lint rules enforce token discipline across all UI components.

### Iconography rules

- Use standard `lucide-react` scaling strokes (`strokeWidth` default `2` on the `24x24` `viewBox`, scaling proportionally with `size-*`) without `nonScalingStroke` overrides or `--icon-stroke-*` CSS variables.
- Use `currentColor` across all icon states rather than hardcoded hex literals.

### `Button` (`src/components/ui/button.tsx`)

`Button` wraps `@base-ui/react/button` and replaces shadcn's `default` and `destructive` opacity modifiers with solid FigCraft tokens.

Base behavior across all variants:

- **Layout.** `inline-flex shrink-0 items-center justify-center border border-transparent font-sans font-medium whitespace-nowrap select-none transition-colors [-webkit-tap-highlight-color:transparent]`
- **Focus indicator.** `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus` (never bare `:focus`, never `outline-none` without replacement)
- **Disabled state.** `disabled:pointer-events-none disabled:opacity-45` (`--opacity-disabled`)
- **Active press feedback.** `not-aria-[haspopup]:active:translate-y-px`

8 variants:

| Variant       | Classes                                                                              |
| ------------- | ------------------------------------------------------------------------------------ |
| `default`     | `bg-accent-solid text-on-accent hover:bg-accent-solid-hover`                         |
| `destructive` | `bg-danger-solid text-on-danger hover:bg-danger-solid-hover`                         |
| `outline`     | `border-control bg-card text-primary hover:bg-card-hover hover:border-control-hover` |
| `secondary`   | `bg-sunken text-primary hover:bg-separator`                                          |
| `ghost`       | `bg-transparent text-primary hover:bg-sunken`                                        |
| `link`        | `bg-transparent text-accent-text underline-offset-4 hover:underline`                 |
| `spark`       | `bg-spark-solid text-on-spark hover:bg-spark-solid-hover`                            |
| `inverse`     | `bg-inverse text-inverse hover:bg-inverse-hover`                                     |

9 canonical sizes (desktop default is `default`, `40px`; `sm` `32px` and `xs` `24px` are reserved for dense toolbars, inline input actions, and table rows; `icon*` variants require explicit `aria-label` props and expand to `44px` by `44px` on mobile via pseudo-elements):

| Size                | Height and radius                             | Typography and gap                            | Optical icon padding or mobile hit area                                                                             |
| ------------------- | --------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `xs`                | `h-6 rounded-xs` (`24px`, `6px` radius)       | `gap-1 px-2 text-caption` (`12px`)            | `has-data-[icon=inline-start]:pl-1.5 has-data-[icon=inline-end]:pr-1.5 [&_svg]:size-3`                              |
| `sm`                | `h-8 rounded-sm` (`32px`, `8px` radius)       | `gap-1.5 px-3 text-ui` (`14px`)               | `has-data-[icon=inline-start]:pl-2.5 has-data-[icon=inline-end]:pr-2.5 [&_svg]:size-3.5`                            |
| `default` (default) | `h-10 rounded-md` (`40px`, `12px` radius)     | `gap-2 px-4 text-ui` (`14px`)                 | `has-data-[icon=inline-start]:pl-3.5 has-data-[icon=inline-end]:pr-3.5 [&_svg]:size-4`                              |
| `lg`                | `h-11 rounded-md` (`44px`, `12px` radius)     | `gap-2 px-5 text-ui font-semibold` (`14px`)   | `has-data-[icon=inline-start]:pl-4.5 has-data-[icon=inline-end]:pr-4.5 [&_svg]:size-4`                              |
| `xl`                | `h-[52px] rounded-md` (`52px`, `12px` radius) | `gap-2.5 px-6 text-body font-medium` (`16px`) | `has-data-[icon=inline-start]:pl-5.5 has-data-[icon=inline-end]:pr-5.5 [&_svg]:size-5`                              |
| `icon-xs`           | `size-6 rounded-xs` (`24px`)                  | `[&_svg]:size-3`                              | `max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-11 max-md:after:-translate-1/2` |
| `icon-sm`           | `size-8 rounded-sm` (`32px`)                  | `[&_svg]:size-4`                              | `max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-11 max-md:after:-translate-1/2` |
| `icon`              | `size-10 rounded-md` (`40px`)                 | `[&_svg]:size-4.5`                            | `max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-11 max-md:after:-translate-1/2` |
| `icon-lg`           | `size-11 rounded-md` (`44px`)                 | `[&_svg]:size-5`                              | Native `44px` target                                                                                                |

`IconButton` is retired. Use `Button` with `size="icon"`, `size="icon-xs"`, `size="icon-sm"`, or `size="icon-lg"` and an explicit `aria-label`. When two `icon-sm` or `icon-xs` buttons sit side by side in a mobile row, maintain at least `gap-3` (`12px`) or promote to `icon-lg` (`44px`) with `gap-2` (`8px`) so pseudo-element hit targets do not overlap.

### `Badge` (`src/components/ui/badge.tsx`)

`Badge` renders a status or category pill using solid tinted FigCraft fills and high-contrast text.

- **Shape and base rules.** `inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full border font-sans font-medium whitespace-nowrap tabular-nums`.
- 2 sizes:
  - `sm` (`22px`): `h-[22px] px-2 text-caption [&>svg]:size-3`
  - `md` (`26px`, default): `h-[26px] px-2.5 text-caption [&>svg]:size-3.5`
- 7 tones:

| Tone      | Classes                                                     | Verified Light contrast           |
| --------- | ----------------------------------------------------------- | --------------------------------- |
| `spark`   | `bg-spark-subtle text-spark-text border-spark-border`       | `7.60:1` (`#631EC2` on `#F4F2FD`) |
| `accent`  | `bg-accent-subtle text-accent-text border-accent-border`    | `6.50:1` (`#0851BE` on `#EFF4FE`) |
| `success` | `bg-success-subtle text-success-text border-success-border` | `6.28:1` (`#116836` on `#EBF8EE`) |
| `warning` | `bg-warning-subtle text-warning-text border-warning-border` | `6.56:1` (`#73510E` on `#FCF3E6`) |
| `danger`  | `bg-danger-subtle text-danger-text border-danger-border`    | `7.16:1` (`#9F1923` on `#FDF0EF`) |
| `info`    | `bg-info-subtle text-info-text border-info-border`          | `6.43:1` (`#176170` on `#E9F7FA`) |
| `neutral` | `bg-sunken text-secondary border-subtle`                    | `6.19:1` (`#51565D` on `#E8EBF0`) |

- **WCAG 1.4.1 rule.** Every status badge must include visible descriptive text, an icon, or both. Color alone never communicates status.

### `Input`, `InputGroup`, `Field`, `Select`, `Textarea`, and `InputOTP`

Update `src/components/ui/input.tsx`, `src/components/ui/input-group.tsx`, `src/components/ui/field.tsx`, `src/components/ui/select.tsx`, `src/components/ui/textarea.tsx`, and `src/components/ui/input-otp.tsx`:

- **Box height and radius.** Use `h-11` (`44px`) and `rounded-md` (`12px`) on `Input`, `InputGroup`, `SelectTrigger`, and `InputOTPSlot` (`size-11`). `Textarea` uses `min-h-24 rounded-md px-3.5 py-2.5`.
- **Typography.** Apply `text-base` (`1rem`, `16px`) across all viewports on `Input`, `InputGroupInput`, `SelectTrigger`, and `Textarea` to prevent iOS Safari auto-zoom. Never apply `md:text-sm` to `<input>` or `<textarea>`.
- **Borders and interaction states.** Apply `bg-card text-primary placeholder:text-secondary border border-control hover:border-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:bg-sunken disabled:opacity-45`. `border-control` (`#7F848B`) measures `3.77:1` on `bg-card` and `3.55:1` on `bg-page`, satisfying WCAG 1.4.11.
- **Validation and announcements.** Set `border-danger-solid` (`#C71F2D`) when `aria-invalid` is true. Connect `FieldError` (`text-danger-text`, `7.96:1` on `bg-card`) to its control through `aria-describedby` and give it `role="alert"` or place it inside an announced validation summary. Keep submit buttons enabled and validate on submit.
- **Input groups and addons.** Compose `InputGroup`, `InputGroupAddon` (`align="inline-start" | "inline-end" | "block-start" | "block-end"`), `InputGroupText`, `InputGroupInput`, `InputGroupButton`, and `InputGroupTextarea` from `src/components/ui/input-group.tsx` for currency prefixes (`Rp`), phone prefixes (`+62`), and URL suffixes using `bg-sunken border-control text-secondary px-3 text-sm tabular-nums`.
- **Labels and attributes.** Bind every form control to a visible `<Label htmlFor>` or wrapping `<label>` without dead zones, and provide `name`, `type`, `inputMode`, and `autoComplete` where user fields appear. Never block paste on password or OTP inputs.

### `Card` (`src/components/ui/card.tsx`) and `ChoiceCard` (`src/components/shared/choice-card.tsx`)

- **`Card`.** Keep `src/components/ui/card.tsx` aligned to pure `shadcn` (`base-nova`) composition (`Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`). Use `rounded-lg` (`20px`), `bg-card`, `text-body`, `border border-subtle`, and `shadow-raised`. `CardTitle` uses `font-heading text-base font-semibold text-primary` (`Heading/Card`), `CardDescription` uses `text-sm text-secondary`, and `CardFooter` uses `bg-sunken border-t border-separator`.
- **`ChoiceCard`.** Export `ChoiceCard` and `ChoiceCardWell` from `src/components/shared/choice-card.tsx`, composed over `shadcn` `RadioGroupItem`, `Checkbox`, `Toggle`, and `Field`/`FieldLabel` (`variant="radio" | "checkbox" | "toggle"`):
  - **Outer shell.** `rounded-lg` (`20px`) with `p-2` (`8px`) padding so `ChoiceCardWell` keeps concentric geometry (`12px` inner radius plus `8px` padding equals `20px` outer radius).
  - **Unselected state.** `border border-subtle bg-card hover:border-control-hover`.
  - **Inner preview well.** `ChoiceCardWell` uses `rounded-md` (`12px`) with `bg-sunken`.
  - **Selected state.** `border-accent-solid bg-accent-subtle` with focus indicator via `FieldLabel` or `Toggle`.
  - **Semantics.** Use `variant="radio"` inside `RadioGroup`, `variant="checkbox"` for multi-select options, and `variant="toggle"` for action-toggle cards. Never render a clickable `<div>`.

### `Dialog` and `Sheet`

Create `src/components/ui/dialog.tsx` wrapping `@base-ui/react/dialog` and update `src/components/ui/sheet.tsx`:

- **Modal and drawer geometry.** `DialogContent` uses `rounded-lg` (`20px`), `bg-raised`, `text-body`, `border border-subtle`, and `shadow-floating`. `SheetContent` uses `bg-raised`, `text-body`, `border-subtle`, and `shadow-floating`.
- **Backdrop.** Use `bg-scrim` (`oklch(0.133 0.008 254.4 / 0.48)`) with a reduced-motion-safe fade transition.
- **Header and footer dividers.** Use `border-b border-separator` on `DialogHeader` and `SheetHeader`, and `border-t border-separator` on `DialogFooter` and `SheetFooter`.
- **Scroll containment.** Apply `overscroll-contain` (`overscroll-behavior: contain`) on scrollable modal and drawer bodies so scrolling to the end does not scroll the underlying page.
- **Keyboard and focus management.** Rely on `@base-ui/react/dialog` built-in focus trap, `Escape` dismissal, background `inert` behavior, and focus restoration to the trigger on close.
- **Close button touch target.** Use a `36px` (`size-9`) `Button` (`variant="ghost"`, `size="icon-sm"`, `rounded-full`) with an expanded `44px` by `44px` hit target via `after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2` and an explicit localized `aria-label`.

### Active codebase and Issue `#26` remediation inventory

1. **Custom overlay migration**: replace the three handwritten fixed-position overlays with `Dialog` and `Sheet`:
   - `src/features/dashboard/components/products-client.tsx:838` (migrate to `Dialog`)
   - `src/features/storefront/cart/customization-dialog.tsx:107` (migrate to `Dialog`)
   - `src/features/storefront/cart/cart-drawer.tsx:154` (migrate to `Sheet`)
2. **Sticky mobile clearance.** Add `pb-[calc(1rem+env(safe-area-inset-bottom))]` on `src/features/storefront/cart/mobile-cart-bar.tsx` so the cart trigger clears home-indicator insets and never obscures focused footer controls behind sticky chrome (WCAG 2.4.11).
3. **Reduced-motion guards**: replace bare `animate-ping` with `motion-safe:animate-ping` on:
   - `src/features/storefront/sections/hero.tsx:65`
   - `src/features/storefront/sections/hero.tsx:85`
   - `src/features/storefront/sections/operating-hours.tsx:97`
4. **Content image outlines.** Apply `outline-1 outline-image-outline -outline-offset-1` on content photos in catalog cards, product previews, and storefront gallery cards while skipping transparent logos and icons.
5. **Active file migration off shadcn color names, `dark:` modifiers, and `space-y-*`**: migrate `space-y-*` to `flex flex-col gap-*` or `grid gap-*`, remove all `dark:` modifiers, and replace legacy `bg-background`, `text-foreground`, `bg-muted`, `text-muted-foreground`, `bg-primary`, `text-primary-foreground`, `bg-destructive`, `border-input`, and `border-border` utilities across all active files:
   - `src/styles/globals.css`
   - `src/lib/fonts.ts`
   - `src/app/global-not-found.tsx`
   - `src/app/(marketing)/[locale]/layout.tsx`
   - `src/app/(marketing)/[locale]/page.tsx`
   - `src/app/(auth)/layout.tsx`
   - `src/app/(dashboard)/layout.tsx`
   - `src/app/(storefront)/site/[slug]/layout.tsx`
   - `src/app/(storefront)/preview/[tenantSlug]/layout.tsx`
   - `src/app/(dashboard)/dashboard/products/page.tsx`
   - `src/app/(dashboard)/dashboard/settings/page.tsx`
   - `src/components/brand/meracik-wordmark.tsx`
   - `src/components/brand/meracik-wordmark.spec.tsx`
   - `src/components/brand/brand-contrast.spec.tsx`
   - `src/components/ui/*` (`accordion.tsx`, `alert-dialog.tsx`, `alert.tsx`, `badge.tsx`, `breadcrumb.tsx`, `button.tsx`, `card.tsx`, `checkbox.tsx`, `combobox.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `empty.tsx`, `field.tsx`, `input-group.tsx`, `input-otp.tsx`, `input.tsx`, `label.tsx`, `pagination.tsx`, `popover.tsx`, `radio-group.tsx`, `select.tsx`, `separator.tsx`, `sheet.tsx`, `sidebar.tsx`, `skeleton.tsx`, `spinner.tsx`, `switch.tsx`, `table.tsx`, `tabs.tsx`, `textarea.tsx`, `toast.tsx`, `toggle-group.tsx`, `toggle.tsx`, `tooltip.tsx`) and `src/components/shared/*` (`choice-card.tsx`, `locale-switcher.tsx`)
   - `src/features/auth/components/login-form.tsx`
   - `src/features/auth/components/onboarding-wizard.tsx`
   - `src/features/dashboard/components/dashboard-overview.tsx`
   - `src/features/dashboard/components/dashboard-shell.tsx`
   - `src/features/dashboard/components/media-uploader.tsx`
   - `src/features/dashboard/components/products-client.tsx`
   - `src/features/dashboard/components/settings-client.tsx`
   - `src/features/dashboard/components/tenant-badges.tsx`
   - `src/features/dashboard/components/sidebar/nav-user.tsx`
   - `src/features/dashboard/components/sidebar/tenant-switcher.tsx`
   - `src/features/editor/components/canvas.tsx`
   - `src/features/editor/components/inspector.tsx`
   - `src/features/editor/components/sidebar.tsx`
   - `src/features/editor/components/toolbar.tsx`
   - `src/features/storefront/cart/cart-drawer.tsx`
   - `src/features/storefront/cart/customization-dialog.tsx`
   - `src/features/storefront/cart/mobile-cart-bar.tsx`
   - `src/features/storefront/catalog/card.tsx`
   - `src/features/storefront/catalog/category-bar.tsx`
   - `src/features/storefront/catalog/empty.tsx`
   - `src/features/storefront/catalog/search-input.tsx`
   - `src/features/storefront/preview/preview-client.tsx`
   - `src/features/storefront/sections/expired-screen.tsx`
   - `src/features/storefront/sections/footer.tsx`
   - `src/features/storefront/sections/gallery.tsx`
   - `src/features/storefront/sections/hero.tsx`
   - `src/features/storefront/sections/operating-hours.tsx`
   - `src/features/storefront/sections/reviews.tsx`
   - `src/features/storefront/sections/watermark.tsx`
6. **Contrast test suite update (`src/components/brand/brand-contrast.spec.tsx`)**:
   - Remove the `Brand WCAG 2.2 AA Contrast Compliance (Dark Mode)` describe block.
   - Update Light mode container wrappers from `bg-background text-foreground` to `bg-page text-body`.
   - Expand Light mode assertions to verify:
     - `Button` variants `default` (`>= 4.5:1`), `destructive` (`>= 4.5:1`), `spark` (`>= 4.5:1`), `outline` (`>= 4.5:1` text and `>= 3.0:1` border against `bg-card` and `bg-page`), `secondary` (`>= 4.5:1`), and solid hover fills (`accent-solid-hover`, `danger-solid-hover`, `spark-solid-hover` `>= 4.5:1`).
     - `Badge` across all 7 tones (`spark`, `accent`, `success`, `warning`, `danger`, `info`, `neutral`) checking `color` against `backgroundColor` (`>= 4.5:1`).
     - `Input` `border-control` against `bg-page` and `bg-card` (`>= 3.0:1`).
     - `Card` `border-subtle` (structural border) versus `border-control` (interactive border `>= 3.0:1`) and card body text contrast (`>= 4.5:1`).
     - Focus outline `--outline-color-focus` (`#0D65E9`) against `bg-page` (`4.88:1`) and `bg-card` (`5.18:1`, threshold `>= 3.0:1`).
     - `MeracikWordmark` (`Meracik` `text-primary` and `Web` `text-accent-text` `>= 4.5:1` against `bg-page` and `bg-card`).

---

## Storefront dynamic theme isolation and FigCraft reconciliation

### Dynamic storefront CSS custom property rename

Rename the four tenant-scoped CSS custom properties emitted by `DynamicThemeProvider` in `src/features/storefront/layouts/dynamic-theme-provider.tsx:25-28` so tenant runtime palette variables never collide with `Platform UI` tokens:

| Old variable      | New variable                 | Palette field (`generateThemePalette`) |
| ----------------- | ---------------------------- | -------------------------------------- |
| `--brand-primary` | `--storefront-accent`        | `palette.primary`                      |
| `--brand-hover`   | `--storefront-accent-hover`  | `palette.hover`                        |
| `--brand-light`   | `--storefront-accent-subtle` | `palette.light`                        |
| `--brand-dark`    | `--storefront-accent-dark`   | `palette.dark`                         |

Update `src/features/storefront/preview/preview-client.spec.tsx:150-154` to query `[style*="--storefront-accent"]`, and apply the `--storefront-accent*` names in the rebuilt storefront engine under ticket #57.

### FigCraft reconciliation pass

Before closing the design reconciliation pass in `docs/design/meracikweb-design-system.figcraft`, apply these updates inside FigCraft:

1. Update `codeSyntax.WEB` across `Semantic Colors` (`VariableCollectionId:2`) to match the locked CSS variable names:
   - Backgrounds: `var(--background-color-page)`, `var(--background-color-card)`, `var(--background-color-card-hover)`, `var(--background-color-raised)`, `var(--background-color-sunken)`, `var(--background-color-sidebar)`, `var(--background-color-inverse)`, `var(--background-color-inverse-hover)`, `var(--background-color-scrim)`.
   - Text: `var(--text-color-primary)`, `var(--text-color-body)`, `var(--text-color-secondary)`, `var(--text-color-disabled)`, `var(--text-color-inverse)`, `var(--text-color-inverse-muted)`, `var(--text-color-on-accent)`, `var(--text-color-on-spark)`, `var(--text-color-on-danger)`, `var(--text-color-on-warning)`, `var(--text-color-on-success)`, `var(--text-color-on-info)`.
   - Borders and focus: `var(--border-color-subtle)`, `var(--border-color-default)`, `var(--border-color-control)`, `var(--border-color-control-hover)`, `var(--border-color-control-active)`, `var(--border-color-focus)`, `var(--outline-color-focus)`, `var(--ring-color-focus)`.
   - Cross-property tokens: `var(--color-separator)`, `var(--color-accent-*)`, `var(--color-spark-*)`, `var(--color-danger-*)`, `var(--color-warning-*)`, `var(--color-success-*)`, `var(--color-info-*)`, `var(--color-chart-*)`, `var(--color-image-outline)`, `var(--color-scrollbar-thumb)`.
2. Reconcile `Brand/Wordmark` (`id: 22` in `meracikweb-design-system.figcraft`, currently monochrome `#111418`) and `Sidebar Brand` (`id: 2047`) with the two-tone upright `Bricolage Grotesque` SemiBold wordmark in `Marketing` (`id: 18258`: `Meracik` in `text/primary` and `Web` in `accent/solid` or `accent/text`) so every platform wordmark lockup matches `src/components/brand/meracik-wordmark.tsx`.
3. Update `codeSyntax.WEB` on `Typography` tracking variables (`VariableID:201` through `208`) and `Spacing & Radius` opacity variables (`VariableID:177` and `178`) so raw exports emit valid CSS tokens (`-0.03em` through `0.05em`, `0.45`, and `0.48`) instead of `--0-03em`, `45`, and `48`.
