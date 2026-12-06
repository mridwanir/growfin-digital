# Base UI Toast, Sonner, and UI primitives stability research report

## Executive summary

MeracikWeb already ships `src/components/ui/toast.tsx` (**222 lines**) built on `@base-ui/react@1.9.0` (`@base-ui/react/toast`) with FigCraft Tier 2 tokens, paired with `src/components/ui/toast.spec.tsx` (**70 lines**) and `allowExportNames` entries in `oxlint.config.ts:115-117`. However, codebase search across `src/` and `tests/` shows **zero feature consumers** of `@/components/ui/toast`, `@/components/ui/combobox`, or `@/components/ui/alert-dialog` (933 lines total across those three files and their specs), while `src/features/editor/components/toolbar.tsx:340-350` renders an inline `data-slot="publish-toast"` status pill and `src/features/dashboard/components/settings-client.tsx:106-120` and `src/features/catalog/products/product-form.tsx:1080-1112` render inline `<Alert>` banners.

Primary-source verification across `node_modules/@base-ui/react@1.9.0`, `sonner@2.0.8` ([npm `sonner`](https://registry.npmjs.org/sonner/latest), [`emilkowalski/sonner`](https://github.com/emilkowalski/sonner)), `ui.shadcn.com` (`base-nova` and `radix` registries), and Next.js `16.4.5` (`cacheComponents: true`, `reactCompiler: true`) yields four concrete decisions:

1. **Keep `@base-ui/react/toast` over `sonner@2.0.8` when transient toasts are needed, and reject migrating `src/components/ui/toast.tsx` to `sonner`.** Contrary to Radix UI's `shadcn` docs where `toast` is deprecated in favor of `sonner` ([Radix Toast](https://ui.shadcn.com/docs/components/radix/toast)), `ui.shadcn.com` treats `@base-ui/react/toast` as the primary Base UI toast primitive ([Base Toast](https://ui.shadcn.com/docs/components/base/toast), [`base-nova/toast.json`](https://ui.shadcn.com/r/styles/base-nova/toast.json)) and redirects `/docs/components/base/sonner` to `/docs/components/base/toast`. Measured with `bun build --minify` and `gzip -9`, `@base-ui/react/toast` adds **`7.06 KB` gzipped** (`22.31 KB` minified) incrementally over MeracikWeb's 12 existing `@base-ui/react` primitives with **0 new dependencies**, whereas `sonner@2.0.8` adds **`9.67 KB` gzipped** (`34.91 KB` minified, including inline CSS), injects un-tokenized stylesheet rules via `__insertCSS`, uses a `20px x 20px` close button below WCAG 2.2 target size, and lacks `role="alert"` high-priority announcements.
2. **Fix two accessibility and layout gaps before mounting `<Toaster />` in production.** `@base-ui/react@1.9.0` has open issue [`mui/base-ui#5659`](https://github.com/mui/base-ui/issues/5659) (`ToastRoot.mjs:418,422` sets both `tabIndex: 0` and `aria-hidden: true` on unfocused `priority: 'high'` toasts, triggering `aria-hidden-focus`), and `ToastClose.mjs:44` sets `aria-hidden={!expanded && !hasFocus}` on a focusable `<button>`. Pass `tabIndex={-1}` on `Toast` (or route urgent messages to a separate `role="alert"` region), localize hardcoded English `aria-label` strings (`src/components/ui/toast.tsx:123`, `ToastViewport.mjs:180`) via props, mount `<Toaster />` in persistent route-group layouts (`src/app/(dashboard)/layout.tsx`, `src/app/(auth)/layout.tsx`) outside `<Activity mode="hidden">` page subtrees, and guard against pre-mount calls ([`mui/base-ui#4986`](https://github.com/mui/base-ui/issues/4986)).
3. **Keep `field.tsx`, `radio-group.tsx`, `alert-dialog.tsx`, and `combobox.tsx` on `@base-ui/react@1.9.0` with targeted mitigations for known `1.9.0` bugs.** `src/components/ui/field.tsx` uses plain semantic HTML + `Label` without `@base-ui/react/field`, avoiding state conflicts with `@tanstack/react-form`. `RadioGroup` (`v1.9.0`) works cleanly with `ChoiceCard`, though disabling an entire `<RadioGroup disabled>` still leaves a tab stop until [`mui/base-ui#6022`](https://github.com/mui/base-ui/pull/6022) ships post-`1.9.0`. `AlertDialog` retains focus drop to `<body>` if a focused child unmounts while open ([`mui/base-ui#6169`](https://github.com/mui/base-ui/issues/6169)). `Combobox` works for single and multi-chip selection, but non-modal popups trigger axe `aria-hidden-focus` false positives when open ([`mui/base-ui#5528`](https://github.com/mui/base-ui/issues/5528)) and drop focus to `<body>` on `Escape` when focusable elements sit inside `ComboboxContent` unless `finalFocus` is passed ([`mui/base-ui#6276`](https://github.com/mui/base-ui/issues/6276)).
4. **Update `CODING_STANDARDS.md:25` and `knip.json:2` to stop carrying unconsumed `src/components/ui/` scaffolds indefinitely.** `knip.json:2` marks `"src/**/*.{js,jsx,ts,tsx}"` as entry points, hiding **933 lines** of unused UI wrappers and specs (`toast`, `combobox`, `alert-dialog`). Either wire `toast.tsx` (replacing `toolbar.tsx:340-350`) and `alert-dialog.tsx` into active features, or prune unused wrappers until needed because `shadcn` + FigCraft tokens can regenerate them on demand.

---

## Primary-source comparison matrix

| Dimension                                     | `@shadcn/toast` (`@base-ui/react/toast@1.9.0`)                                                                                                                                                                              | `sonner` (`2.0.8`) + `base-nova/sonner.json`                                                                                                                                                      |
| :-------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Upstream shadcn status (`base-nova`)**      | Active primary component ([Base Toast docs](https://ui.shadcn.com/docs/components/base/toast), [`base-nova/toast.json`](https://ui.shadcn.com/r/styles/base-nova/toast.json)); already in `src/components/ui/toast.tsx`     | Omitted from Base UI docs sidebar (`/docs/components/base/sonner` redirects to `base/toast`); legacy [`base-nova/sonner.json`](https://ui.shadcn.com/r/styles/base-nova/sonner.json) still served |
| **Incremental client bundle size (measured)** | **`7.06 KB` gzip** (`22.31 KB` min) over 12 existing `@base-ui/react` primitives; `29.03 KB` gzip (`81.35 KB` min) standalone; **0 new npm packages**                                                                       | **`9.67 KB` gzip** (`34.91 KB` min, includes inline CSS); raw ESM `68.16 KB` + `17.27 KB` CSS; adds `sonner` (+ `next-themes` in shadcn template)                                                 |
| **CSS & FigCraft token parity**               | 100% Tailwind v4 classes on MeracikWeb Tier 2 tokens (`bg-raised`, `text-body`, `border-subtle`, `shadow-floating`, `outline-focus`)                                                                                        | Injects `<style>` via `__insertCSS` with `13px` font, `hsl()` `--gray*` palette, and `sonner.json` references deleted `--popover`/`--border`/`--radius` tokens + `next-themes`                    |
| **ARIA live regions & priority**              | Viewport `role="region"` (`aria-live="polite"`, `aria-atomic="false"`) plus visually hidden `role="alert"` sibling for `priority: 'high'` (`ToastViewport.mjs:176-222`)                                                     | Always-mounted `<section aria-live="polite" aria-atomic="false" aria-relevant="additions text">` (`src/index.tsx:786-795`); **no `role="alert"` / assertive priority**                            |
| **Known a11y defects**                        | `ToastRoot.mjs:418,422` sets `tabIndex={0}` + `aria-hidden="true"` when `priority="high"` and unfocused ([`#5659`](https://github.com/mui/base-ui/issues/5659)); `ToastClose.mjs:44` sets `aria-hidden` on unfocused button | Close button is `20px x 20px` (`src/styles.css:208-209`), failing WCAG 2.2 SC 2.5.8 (`>= 24px`) and MeracikWeb `44px` rule; `Escape` only collapses, does not dismiss (`src/index.tsx:760-765`)   |
| **Keyboard navigation & focus**               | `F6` focuses viewport (`ToastViewport.mjs:57`); `Escape` closes focused toast (`ToastRoot.mjs:382`); `Shift+Tab` or closing last toast restores `prevFocusElement`                                                          | `Alt+T` (`['altKey', 'KeyT']`) focuses `<ol>` (`src/index.tsx:609,753-758`); `Escape` collapses list only; `onBlur` restores `lastFocusedElementRef`                                              |
| **Touch & swipe dismissal**                   | Pointer capture + non-passive `touchmove` scroll lock (`ToastRoot.mjs:399-401`); default `['down', 'right']`; `40px` threshold; ignores interactive elements                                                                | Pointer capture + `touch-action: none`; auto-picks direction from `position`; `45px` threshold or velocity `> 0.11`; ignores `BUTTON` and text selection                                          |
| **Pre-mount / imperative queue**              | `createToastManager()` drops events emitted before `ToastProvider` subscribes in `useEffect` ([`#4986`](https://github.com/mui/base-ui/issues/4986))                                                                        | `ToastState` replays `getActiveToasts()` when `Toaster` subscribes (`src/state.ts:45`, fixed in `#723`); `MAX_HISTORY_SIZE = 100`                                                                 |
| **Promise & deduplication**                   | `toast.promise()` skips timer while `loading`, transitions to `success`/`error`, re-throws rejection (`store.mjs:240-263`); matching `id` updates in place                                                                  | `toast.promise()` checks `Response.ok` and `Error` instances, exposes `.unwrap()` (`src/state.ts:196-312`); matching `id` updates in place                                                        |
| **Portal & `<Activity>` behavior**            | `ToastPortal` mounts to `document.body` (`FloatingPortalLite`). `<Activity>` hide clears all timers in `disposeEffect` (`ToastProvider.mjs:33`)                                                                             | Renders `<section>` **inline without a React Portal** (`src/index.tsx:786`); trapped behind `isolation: isolate` or dialog layers if misnested                                                    |
| **React Compiler (`1.0.0`) compatibility**    | Safe for app code (`useToastManager` + `toast` singleton); `node_modules/@base-ui/react` is prebuilt outside SWC compiler pass                                                                                              | Safe for app code (`toast` singleton); `node_modules/sonner` internal `Toaster` passes `[listRef.current]` to `useEffect` (`src/index.tsx:782`)                                                   |

Sources: [npm `@base-ui/react`](https://registry.npmjs.org/@base-ui/react/latest), [npm `sonner`](https://registry.npmjs.org/sonner/latest), [`base-nova/toast.json`](https://ui.shadcn.com/r/styles/base-nova/toast.json), [`base-nova/sonner.json`](https://ui.shadcn.com/r/styles/base-nova/sonner.json), [Base UI `ToastRoot.tsx`](https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/toast/root/ToastRoot.tsx), [Sonner `src/index.tsx`](https://raw.githubusercontent.com/emilkowalski/sonner/main/src/index.tsx), [Sonner `src/state.ts`](https://raw.githubusercontent.com/emilkowalski/sonner/main/src/state.ts), [Sonner `src/styles.css`](https://raw.githubusercontent.com/emilkowalski/sonner/main/src/styles.css).

---

## 1. Toast comparison: `@base-ui/react/toast` vs `sonner`

### 1.1 Upstream shadcn registry state (`base-nova` vs `radix`)

Shadcn's documentation draws a sharp boundary between its Radix and Base UI registries:

- Under **Radix UI**, `https://ui.shadcn.com/docs/components/radix/toast` states: _"The toast component has been deprecated. Use the sonner component instead."_ ([Radix Toast](https://ui.shadcn.com/docs/components/radix/toast.md)).
- Under **Base UI** (`components.json:3` sets `"style": "base-nova"`), `https://ui.shadcn.com/docs/components/base/toast` ships a first-party `toast` wrapper built directly over `@base-ui/react/toast` ([Base Toast](https://ui.shadcn.com/docs/components/base/toast.md), [`base-nova/toast.json`](https://ui.shadcn.com/r/styles/base-nova/toast.json)). `Sonner` does not appear in the Base UI navigation sidebar on `ui.shadcn.com`, and requesting `/docs/components/base/sonner` renders the Base UI `Toast` page. Although [`base-nova/sonner.json`](https://ui.shadcn.com/r/styles/base-nova/sonner.json) remains downloadable via CLI, it installs `sonner` and `next-themes` and emits shadcn's default CSS variables (`--popover`, `--popover-foreground`, `--border`, `--radius`).

### 1.2 Accessibility: ARIA live regions, keyboard focus, touch, and motion

**ARIA roles and live announcements:**

- `@base-ui/react/toast@1.9.0` renders `ToastViewport` as `<div role="region" aria-live="polite" aria-atomic="false" aria-relevant="additions text" aria-label="Notifications" tabIndex={-1}>` (`ToastViewport.mjs:174-180`). For `priority: 'high'` toasts when `!focused`, `ToastViewport` renders a visually hidden sibling container with `role="alert" aria-atomic="true"` containing `toast.title` and `toast.description` (`ToastViewport.mjs:211-222`). Each `Toast.Root` renders `role={isHighPriority ? 'alertdialog' : 'dialog'}` with `aria-modal={false}`, `aria-labelledby`, and `aria-describedby` (`ToastRoot.mjs:416-421`).
- Two verified accessibility defects exist in `@base-ui/react@1.9.0` `Toast`:
  1. **`mui/base-ui#5659` (`aria-hidden-focus` on high-priority toasts):** `ToastRoot.mjs:418,422` sets both `tabIndex: 0` and `'aria-hidden': isHighPriority && !focused ? true : undefined`. Axe-core flags this as a serious WCAG 4.1.2 `aria-hidden-focus` violation whenever an unfocused high-priority toast is visible, and clicking the toast with a mouse does not clear `aria-hidden` because `ToastViewport.mjs:160` sets `focused = true` only when `isFocusVisible(...)` matches ([`mui/base-ui#5659`](https://github.com/mui/base-ui/issues/5659)). Passing `tabIndex={-1}` on `<ToastPrimitive.Root>` overrides `defaultProps` (`ToastRoot.mjs:456` merges `[defaultProps, elementProps]`) and resolves the violation on text-only toasts, though `Toast.Action` and `Toast.Close` remain tabbable inside the `aria-hidden` root while unfocused.
  2. **`ToastClose` hidden while collapsed:** `ToastClose.mjs:44` sets `'aria-hidden': !expanded && !hasFocus` on a native `<button>`. Until hovered, expanded, or focused, the close button sits in the sequential tab order while hidden from assistive technology. Removing `aria-hidden` or gating `tabIndex={expanded ? 0 : -1}` in `src/components/ui/toast.tsx` prevents `aria-hidden-focus` scans from failing when a toast first appears.
- `sonner@2.0.8` renders an always-mounted `<section aria-label={...} tabIndex={-1} aria-live="polite" aria-relevant="additions text" aria-atomic="false">` (`src/index.tsx:786-795`), resolving earlier screen-reader announcement failures on Windows Narrator and iOS VoiceOver ([`emilkowalski/sonner#306`](https://github.com/emilkowalski/sonner/issues/306)), and sets `aria-hidden="true"` on built-in SVGs (`src/index.tsx:24-96` in unpkg build, fixed in [`emilkowalski/sonner#713`](https://github.com/emilkowalski/sonner/issues/713)). However, `sonner` has no `priority="high"` / `role="alert"` / `aria-live="assertive"` API because `aria-live="polite"` is fixed on the shared `<section>` (`#306`).

**Keyboard navigation, hotkeys, and WCAG 2.2 timing:**

- Base UI binds `F6` globally on `window` when the viewport is non-empty (`ToastViewport.mjs:56-65`) to move focus to the viewport and pause all timers (`store.pauseTimers()`). Pressing `Shift+Tab` on the viewport (`ToastViewport.mjs:102-109`) or closing the last toast restores focus to `prevFocusElement` (`store.mjs:377-404`). Pressing `Escape` while focus is inside `Toast.Root` closes that toast (`ToastRoot.mjs:377-384`).
- `sonner` binds `Alt+T` (`['altKey', 'KeyT']`) by default (`src/index.tsx:609,752-758`) to expand and focus `<ol>`. Pressing `Escape` inside `sonner` only collapses the expanded stack (`setExpanded(false)` at `src/index.tsx:760-765`) and does not dismiss the focused toast.
- Under WCAG 2.2 SC 2.2.1 (Timing Adjustable), [`mui/base-ui#4253`](https://github.com/mui/base-ui/issues/4253) notes that Undo actions inside auto-dismissing toasts are unreachable by keyboard before the 5-second default timeout expires unless `timeout: 0` or an extended timeout (`>= 10000` ms) is passed per toast.

**Touch targets, swipe dismissal, and `prefers-reduced-motion`:**

- `src/components/ui/toast.tsx:127` gives `ToastClose` a `44px x 44px` hit target (`after:size-11`), verified in `src/components/ui/toast.spec.tsx:60-62` against MeracikWeb's touch-target requirement (`docs/specs/design-system-contract.md:569`). `sonner`'s default `[data-close-button]` (`src/styles.css:202-224`) is `20px x 20px` with no expanded hit area, violating WCAG 2.2 SC 2.5.8 (`24px` minimum) unless replaced with custom CSS.
- Both libraries lock swipe direction via Pointer Events (`SWIPE_THRESHOLD = 40` in `ToastRoot.mjs:30` with a non-passive `touchmove` listener for iOS Safari at `ToastRoot.mjs:399-401`; `SWIPE_THRESHOLD = 45` or velocity `> 0.11` in `sonner` `src/index.tsx:348`).
- `sonner` ships an explicit `@media (prefers-reduced-motion)` rule (`src/styles.css:708-715`) disabling transitions and spinner keyframes. `src/components/ui/toast.tsx` relies on `src/styles/globals.css:324-333` (`transition-duration: 0.01ms !important` under `prefers-reduced-motion: reduce`) and guards its loading spinner with `motion-safe:animate-spin` (`toast.tsx:157`).

### 1.3 Queueing, lifecycle, Next.js 16 `<Activity>`, and Server Actions

- **Stacking and `limit`:** Base UI defaults `limit = 3` (`ToastProvider.mjs:20`). When exceeded, older active toasts are tagged `data-limited` (`store.mjs:38-50`) and set `inert` (`ToastRoot.mjs:428`) so they stay queued and automatically re-appear if a newer toast closes. `sonner` defaults `visibleToasts = 3` (`src/index.tsx:22,619`), hides overflow items with `data-visible="false"` (`src/styles.css:319-322`), and trims dismissed history at `MAX_HISTORY_SIZE = 100` (`src/state.ts:15,58-70`).
- **Imperative calls outside React and pre-mount race:** `createToastManager()` (`createToastManager.mjs:5-64`) holds a bare `Set` of listener callbacks; events dispatched before `ToastProvider`'s `useEffect` (`ToastProvider.mjs:34`) runs are dropped ([`mui/base-ui#4986`](https://github.com/mui/base-ui/issues/4986)). `sonner`'s `ToastState` (`src/state.ts:41-51`) buffers active toasts and replays them when `Toaster` subscribes (`#723`).
- **Deduplication and `promise` lifecycle:** Both libraries update an existing active toast in place when the caller reuses an `id` (`store.mjs:119-134`; `sonner` `src/state.ts:122-139`). Base UI's `promiseToast` (`store.mjs:240-271`) pauses auto-dismiss while `type === 'loading'` and re-throws errors on rejection (`Promise.reject(error)` at `store.mjs:262`), requiring callers to handle returned promises. `sonner`'s `toast.promise` (`src/state.ts:196-312`) treats `Response` objects with `!response.ok` and resolved `Error` instances as errors and exposes `.unwrap()` without forcing an unhandled rejection if ignored.
- **Portal behavior, modal dialogs, and Next.js 16 `<Activity>`:**
  - Base UI's `ToastPortal` renders via `FloatingPortalLite` directly under `document.body` (`ToastPortal.mjs:13-18`). `sonner`'s `<Toaster />` renders `<section>` **inline without a React portal** (`src/index.tsx:786`), which traps toasts beneath `Dialog` / `AlertDialog` overlays if `<Toaster />` sits inside a container with `isolation: isolate` or `transform` ([`mui/base-ui#1935`](https://github.com/mui/base-ui/issues/1935)).
  - Under `cacheComponents: true` (`next.config.ts:15`), Next.js 16 keeps up to three visited routes mounted inside React `<Activity mode="hidden">`, cleaning up `useEffect` and `useLayoutEffect` on navigation away and re-running them on return ([Preserving UI state](https://nextjs.org/docs/app/guides/preserving-ui-state.md)). If `<Toaster />` is ever rendered inside a page rather than a persistent route-group layout (`src/app/(dashboard)/layout.tsx`, `src/app/(auth)/layout.tsx`), `ToastProvider`'s `useOnMount(store.disposeEffect)` (`ToastProvider.mjs:33`, `store.mjs:92-99`) clears all active timers permanently when `<Activity>` hides the page. Mounting `<Toaster />` once at the route-group layout boundary avoids `<Activity>` cleanup.
  - Under `next-safe-action@8.7.4` (`CODING_STANDARDS.md:43-46`), mutations execute client-side from `@tanstack/react-form` `onSubmit` or `useTransition` callbacks, where imperative `toast.add(...)` / `toast.promise(...)` calls run safely in client event handlers.

### 1.4 Client bundle size and CSS footprint (measured)

Measured with `bun build --minify` (with `react` and `react-dom` marked external) and Node `zlib.gzipSync(..., { level: 9 })` against installed `@base-ui/react@1.9.0` and `sonner@2.0.8` artifacts from `unpkg.com`:

| Bundle target                                      | Raw minified                | Gzipped (level 9)         | Notes                                                                                                                              |
| :------------------------------------------------- | :-------------------------- | :------------------------ | :--------------------------------------------------------------------------------------------------------------------------------- |
| `sonner@2.0.8` (`dist/index.mjs` bundled)          | `35,744 B` (`34.91 KB`)     | **`9,898 B` (`9.67 KB`)** | `dist/index.mjs` (`68.16 KB` raw ESM) embeds `__insertCSS` for `styles.css` (`17.27 KB` raw / `3.20 KB` gzip)                      |
| `@base-ui/react/toast@1.9.0` (standalone)          | `83,300 B` (`81.35 KB`)     | `29,723 B` (`29.03 KB`)   | Includes `@base-ui/utils`, `ReactStore`, `FloatingPortalLite`, and shared internals                                                |
| `@base-ui/react` baseline (12 existing primitives) | `292,638 B` (`285.78 KB`)   | `95,750 B` (`93.51 KB`)   | `button`, `dialog`, `popover`, `select`, `tabs`, `checkbox`, `switch`, `radio`, `radio-group`, `field`, `alert-dialog`, `combobox` |
| **`@base-ui/react/toast@1.9.0` incremental delta** | **`22,846 B` (`22.31 KB`)** | **`7,225 B` (`7.06 KB`)** | **Saves `2.61 KB` gzipped vs `sonner@2.0.8`** on dashboard/auth bundles that already include `@base-ui/react`                      |

### 1.5 Styling parity with `base-nova` and `ADR-0010`

`ADR-0010` removed shadcn's generic `--background`, `--foreground`, `--primary`, `--muted`, `--popover`, `--border`, and `--radius` CSS tokens and `.dark` mode (`docs/adr/0010-meracikweb-design-system-and-shadcn-boundary.md:19-21`). `base-nova/sonner.json` imports `next-themes` (`useTheme()`) and passes `--popover` / `--border` / `--radius` inline variables onto `<Sonner>`, which resolves to broken transparent/un-themed surfaces in `src/styles/globals.css`. Conversely, `src/components/ui/toast.tsx` already matches `base-nova/toast.json` structure while mapping directly onto `bg-raised`, `text-body`, `border-subtle`, `shadow-floating`, `text-primary`, `text-secondary`, `outline-focus`, and semantic status icon tokens (`text-success-text`, `text-info-text`, `text-warning-text`, `text-danger-text`).

---

## 2. Stability and known issues for `combobox`, `alert-dialog`, `radio-group`, and `field` (`@base-ui/react@^1.9.0`)

`@base-ui/react@1.9.0` (released October 9, 2026; [`mui/base-ui/releases`](https://github.com/mui/base-ui/releases)) is the latest release on npm as of December 2026 ([npm `@base-ui/react`](https://registry.npmjs.org/@base-ui/react/latest)). Next.js `reactCompiler: true` (`next.config.ts:17`) compiles `src/` modules via SWC + `babel-plugin-react-compiler@1.0.0` ([Next.js `reactCompiler`](https://nextjs.org/docs/app/api-reference/config/next-config-js/reactCompiler.md)) and skips prebuilt `node_modules/@base-ui/react` internals.

### 2.1 `Combobox` (`src/components/ui/combobox.tsx`, `combobox.spec.tsx`)

- **Repo status:** **0 feature consumers.** Even `src/features/auth/components/business-type-combobox.tsx:10-11` builds a custom 395-line combobox over `Popover` + `Input` + manual `activeIndex` state rather than using `@/components/ui/combobox`. `src/components/ui/combobox.tsx` matches `base-nova/combobox.json` except for FigCraft tokens, added English `aria-label`s (`"Clear"`, `"Toggle options"`, `"Remove"` at lines `38`, `66`, `231`), and omitting `tw-animate-css` open/close zoom classes in `ComboboxContent` (lines `105-113`).
- **Known `@base-ui/react@1.9.0` issues and compiler notes:**
  - **Axe `aria-hidden-focus` false positives on open non-modal comboboxes ([`mui/base-ui#5528`](https://github.com/mui/base-ui/issues/5528)):** `FloatingFocusManager` sets `aria-hidden="true"` on outside elements even when `modal={false}` so touch screen readers swipe straight from the input into portaled options, while leaving outside elements tabbable until `Tab` triggers `focusout`. Any automated axe scan while `ComboboxContent` is open will fail `aria-hidden-focus` unless scoped to exclude outside regions or closed before scanning.
  - **Focus drops to `<body>` on `Escape` when focusable buttons sit inside `ComboboxContent` ([`mui/base-ui#6276`](https://github.com/mui/base-ui/issues/6276)):** When `ComboboxInput` is outside `ComboboxContent` (`inputInsidePopup = false`), `ComboboxPopup.tsx:113-115` sets `resolvedFinalFocus = false`. Tabbing into a button inside the popup and pressing `Escape` drops focus to `<body>`. Passing `finalFocus` on `ComboboxContent` avoids this when adding footer actions inside a combobox popup.
  - **Stray focus ring when input is inside the popup ([`mui/base-ui#6348`](https://github.com/mui/base-ui/issues/6348), PR `#6351` in progress):** Typing inside an in-popup `Combobox.Input` and picking an item by mouse returns `:focus-visible` to the trigger.
  - **`useComboboxAnchor()` under React Compiler (`combobox.tsx:256-258`, `combobox.spec.tsx:24,39`):** Passing the `RefObject` returned by `useComboboxAnchor()` into `<ComboboxChips ref={anchor}>` and `<ComboboxContent anchor={anchor}>` is compiler-safe because `ComboboxPositioner` reads `anchor` inside `useAnchorPositioning`'s layout effects rather than during parent render; callers must never read `anchor.current` during render.

### 2.2 `AlertDialog` (`src/components/ui/alert-dialog.tsx`, `alert-dialog.spec.tsx`)

- **Repo status:** **0 feature consumers.** `src/components/ui/alert-dialog.tsx` mirrors `base-nova/alert-dialog.json` using Base UI native `data-starting-style` / `data-ending-style` transitions (`lines 26,48`) instead of `tw-animate-css` `animate-in` / `animate-out`.
- **Known `@base-ui/react@1.9.0` issues:**
  - **Focus loss to `<body>` when a focused child unmounts ([`mui/base-ui#6169`](https://github.com/mui/base-ui/issues/6169)):** `AlertDialogRoot` sets `disablePointerDismissal = true` (`useRenderDialogRoot.tsx:27`), which passes `closeOnFocusOut={false}` to `FloatingFocusManager` (`DialogPopup.tsx:104`). Because `FloatingFocusManager`'s restore-focus effect exits early when `closeOnFocusOut` is false, removing a focused element inside an open `AlertDialog` (for example, conditionally unmounting a button mid-operation) leaves focus on `<body>` across Chromium, Firefox, and WebKit.
  - **`AlertDialogAction` does not auto-close (`alert-dialog.tsx:128-130`):** Matching upstream `base-nova/alert-dialog.json`, `AlertDialogAction` renders a plain `<Button>` rather than `AlertDialogPrimitive.Close`, so callers must control `open`/`onOpenChange` or wrap async confirmation flows explicitly.
  - **Detached trigger fix in `v1.9.0` (`#5641`):** Programmatic opening no longer associates an unrelated trigger for focus return (`CHANGELOG.md:25`).

### 2.3 `RadioGroup` (`src/components/ui/radio-group.tsx`, `radio-group.spec.tsx`, `choice-card.tsx`)

- **Repo status:** Actively used via `ChoiceCard` (`src/components/shared/choice-card.tsx:338-346`) in `src/features/catalog/products/export-catalog-dialog.tsx:170-187`, `src/features/catalog/products/update-stock-dialog.tsx:159-178`, `src/features/dashboard/components/settings/general-settings-tab.tsx:281-333`, and `src/features/auth/components/onboarding-step-two.tsx`.
- **Known `@base-ui/react@1.9.0` issues and contract notes:**
  - **Disabled `RadioGroup` still receives Tab focus in `v1.9.0` ([`mui/base-ui#4174`](https://github.com/mui/base-ui/issues/4174)):** Merged fix [`mui/base-ui#6022`](https://github.com/mui/base-ui/pull/6022) landed on October 19, 2026 (10 days after `v1.9.0`), so under `1.9.0` a disabled `<RadioGroup disabled>` keeps `tabIndex="0"` on its active radio unless `tabIndex={-1}` is passed manually or `@base-ui/react` is bumped once `1.10.0` releases.
  - **Strict equality on `value` (`RadioRoot.tsx:114`):** `checked = checkedValue === value`. Nullable or coerced values (such as `null` from Drizzle fields) never match string option values unless normalized before passing `value` to `RadioGroup`.
  - **ARIA labeling with `ChoiceCard` (`choice-card.tsx:175,338-346`):** Wrapping `<RadioGroupItem id={controlId}>` inside `<FieldLabel htmlFor={controlId}>` while passing `aria-labelledby={titleId}` and `aria-describedby={descId}` works cleanly with `RadioRoot.tsx:125-132` (`useAriaLabelledBy` prefers explicit `ariaLabelledByProp`), and `RadioGroup` `onBlur` (`RadioGroup.tsx:274`) uses `contains(event.currentTarget, event.relatedTarget)` so moving between options does not fire spurious form blur validation.
  - **`<Activity>` duplicate `name` caution:** Under Next.js 16 `cacheComponents: true`, hidden routes remain in the DOM inside `<Activity mode="hidden">`; Next.js's guide explicitly warns to give radio groups unique `name`s across routes or isolated `<form>` elements so hidden radio inputs do not collide ([Preserving UI state](https://nextjs.org/docs/app/guides/preserving-ui-state.md)).

### 2.4 `Field` (`src/components/ui/field.tsx`)

- **Repo status:** Heavily used across auth, catalog, settings, and editor forms (`CODING_STANDARDS.md:102`, `ADR-0019`).
- **Architectural finding:** `src/components/ui/field.tsx` (matching `base-nova/field.json`) does **not** import `@base-ui/react/field`. It renders plain semantic HTML (`<fieldset>`, `<legend>`, `<div role="group">`, `<Label>`, `<p>`, `<div role="alert">`). As a result:
  - It has zero `@base-ui/react/field` validation lifecycle bugs (`mui/base-ui#5284`) and zero `ReactStore` conflicts with `@tanstack/react-form`.
  - ARIA wiring (`aria-invalid`, `aria-describedby`, `data-invalid`) is manual at each call site (`onboarding-step-two.tsx:289-315`, `update-stock-dialog.tsx:181-201`), which matches `ADR-0019` cleanly.
  - `FieldError` (`field.tsx:186,194`) deduplicates errors by `error.message` and keys `<li>` by `error.message` (avoiding upstream `base-nova/field.json`'s `key={index}` antipattern), though duplicate error strings on distinct paths collapse into one item.

---

## MeracikWeb codebase audit and `CODING_STANDARDS.md` evaluation

### Codebase audit (`src/components/ui/` and consumers)

| File(s)                                                        | Lines               | Imports `@base-ui/react`?      | Feature consumers in `src/`                                                   | Current status & maintenance cost                                                                                                                                                         |
| :------------------------------------------------------------- | :------------------ | :----------------------------- | :---------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/ui/toast.tsx` + `toast.spec.tsx`               | 222 + 70 (**292**)  | Yes (`/toast`)                 | **0** (`toolbar.tsx:340-350` uses inline `data-slot="publish-toast"` instead) | Low drift (`base-nova/toast.json` + FigCraft tokens), but unmounted deadweight; requires fixes for `#5659`, `ToastClose` `aria-hidden`, and `id`/`en` ARIA labels before production mount |
| `src/components/ui/combobox.tsx` + `combobox.spec.tsx`         | 277 + 118 (**395**) | Yes (`/combobox`)              | **0** (`business-type-combobox.tsx` uses 395-line custom `Popover` + `Input`) | Unconsumed wrapper with hardcoded English `aria-label`s (`lines 38,66,231`)                                                                                                               |
| `src/components/ui/alert-dialog.tsx` + `alert-dialog.spec.tsx` | 162 + 84 (**246**)  | Yes (`/alert-dialog`)          | **0** (confirmation flows use `Dialog` or inline UI)                          | Unconsumed wrapper; clean FigCraft parity                                                                                                                                                 |
| `src/components/ui/radio-group.tsx` + `radio-group.spec.tsx`   | 37 + 58 (**95**)    | Yes (`/radio`, `/radio-group`) | `ChoiceCard` (`choice-card.tsx`) + 4 feature forms/dialogs                    | Actively consumed; high ROI, minimal wrapper surface                                                                                                                                      |
| `src/components/ui/field.tsx`                                  | **226**             | No (pure HTML + `Label`)       | 10+ auth, catalog, settings, and editor files                                 | Core form layout standard (`ADR-0019`); zero Base UI coupling                                                                                                                             |

Total unconsumed primitive + spec deadweight across `toast`, `combobox`, and `alert-dialog` is **933 lines** across 6 files, plus 3 allowlist entries in `oxlint.config.ts:115-117` (`'toast'`, `'createToastManager'`, `'useToastManager'`) and 1 (`'useComboboxAnchor'` at `line 114`).

### Evaluation of `CODING_STANDARDS.md:25` and `knip.json:2`

`CODING_STANDARDS.md:25` states: _"Keep `src/components/ui/` strictly for pure `shadcn` (`base-nova`) primitives styled with FigCraft Tier 2 tokens, with zero imports from `@/features/*`, `@/db*`, `@/i18n/*`, or `next/*`."_ Meanwhile, `knip.json:2` sets `"entry": ["src/**/*.{js,jsx,ts,tsx}"]`, which treats every file in `src/` as an entry point and suppresses dead-code detection for unconsumed `src/components/ui/` primitives.

- **Retain `CODING_STANDARDS.md:25`'s boundary on `@/i18n/*` and `shadcn` alignment** — keeping `src/components/ui/` pure makes `shadcn --diff` upgrades trivial and explains why `src/components/ui/toast.tsx` stays much easier to maintain than `sonner` with `ADR-0010` tokens.
- **Proposed `CODING_STANDARDS.md` & `knip.json` refinement:**
  1. Add a clause to `CODING_STANDARDS.md:25`: _"Remove unused `src/components/ui/` scaffolds and their `oxlint.config.ts` `allowExportNames` entries when no feature or shared component consumes them, or document them as active platform primitives; pass localized accessible labels (`closeLabel`, `regionLabel`) via props from callers rather than hardcoding English `aria-label` strings inside `src/components/ui/`."_
  2. Scope `knip.json:2` `entry` away from `src/components/ui/**` (keeping `src/app/**/page.tsx`, `layout.tsx`, `route.ts`, `global-not-found.tsx`, `src/emails/**`, and `*.spec.{ts,tsx}`) if the team wants `pnpm run knip` to surface unconsumed UI primitives automatically.
  3. **Concrete adoption or deletion options:**
     - **If MeracikWeb wants transient toasts (for background saves and editor publish feedback in `toolbar.tsx:340-350`):** Keep `src/components/ui/toast.tsx`, remove `aria-hidden` risk via `tabIndex={-1}` on `Toast` and explicit `ToastClose` accessibility attributes, accept localized `viewportLabel` / `closeLabel` props on `Toaster`, and mount `<Toaster />` in `src/app/(dashboard)/layout.tsx` and `src/app/(auth)/layout.tsx`.
     - **If MeracikWeb retains inline `<Alert>` banners (`settings-client.tsx:106-120`, `product-form.tsx:1080-1112`) and `toolbar.tsx:340-350`:** Delete `src/components/ui/toast.tsx` and `src/components/ui/toast.spec.tsx` (**292 lines** + 3 `oxlint.config.ts` allowlist strings), and similarly audit `combobox.tsx` + `combobox.spec.tsx` (**395 lines**) and `alert-dialog.tsx` + `alert-dialog.spec.tsx` (**246 lines**), regenerating via `pnpm dlx shadcn@latest add` only when a feature ships with them.

---

## Verification and source inventory

### Primary external URLs

- `@base-ui/react@1.9.0` npm metadata: `https://registry.npmjs.org/@base-ui/react/latest`
- `@base-ui/react` GitHub releases (`v1.9.0`): `https://github.com/mui/base-ui/releases`
- Base UI component docs: `https://base-ui.com/react/components/toast.md`, `https://base-ui.com/react/components/combobox.md`, `https://base-ui.com/react/components/alert-dialog.md`, `https://base-ui.com/react/components/radio-group.md`, `https://base-ui.com/react/components/field.md`
- Base UI `v1.9.0` source on GitHub:
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/toast/root/ToastRoot.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/toast/useToastManager.ts`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/combobox/popup/ComboboxPopup.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/combobox/root/AriaCombobox.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/alert-dialog/root/AlertDialogRoot.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/dialog/root/useRenderDialogRoot.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/dialog/popup/DialogPopup.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/radio-group/RadioGroup.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/radio/root/RadioRoot.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/field/root/FieldRoot.tsx`
  - `https://raw.githubusercontent.com/mui/base-ui/v1.9.0/packages/react/src/internals/useAnchorPositioning.ts`
- Base UI GitHub issues and PRs:
  - `https://github.com/mui/base-ui/issues/5659` (`Toast.Root` `aria-hidden-focus`)
  - `https://github.com/mui/base-ui/issues/4986` (`Toast` pre-listener queueing)
  - `https://github.com/mui/base-ui/issues/4253` (`Toast` Undo keyboard reachability & WCAG 2.2 SC 2.2.1)
  - `https://github.com/mui/base-ui/issues/1935` (`Toast` stacking over dialogs / `isolation: isolate`)
  - `https://github.com/mui/base-ui/issues/5528` (`Combobox` non-modal `aria-hidden-focus`)
  - `https://github.com/mui/base-ui/issues/6276` (`Combobox` focus loss when input is outside popup)
  - `https://github.com/mui/base-ui/issues/6348` (`Combobox` focus ring on pointer pick)
  - `https://github.com/mui/base-ui/issues/6169` (`AlertDialog` / `Dialog` focus loss on element removal)
  - `https://github.com/mui/base-ui/issues/4174` and `https://github.com/mui/base-ui/pull/6022` (`RadioGroup` disabled tab stop)
- `sonner@2.0.8` primary sources:
  - `https://registry.npmjs.org/sonner/latest`
  - `https://raw.githubusercontent.com/emilkowalski/sonner/main/package.json`
  - `https://raw.githubusercontent.com/emilkowalski/sonner/main/src/index.tsx`
  - `https://raw.githubusercontent.com/emilkowalski/sonner/main/src/state.ts`
  - `https://raw.githubusercontent.com/emilkowalski/sonner/main/src/styles.css`
  - `https://raw.githubusercontent.com/emilkowalski/sonner/main/src/types.ts`
  - `https://raw.githubusercontent.com/emilkowalski/sonner/main/src/hooks.tsx`
  - `https://unpkg.com/sonner@2.0.8/dist/index.mjs` and `https://unpkg.com/sonner@2.0.8/dist/styles.css`
  - `https://sonner.emilkowal.ski/toaster` and `https://sonner.emilkowal.ski/toast`
  - `https://github.com/emilkowalski/sonner/issues/306`, `https://github.com/emilkowalski/sonner/issues/705`, `https://github.com/emilkowalski/sonner/issues/713`, `https://github.com/emilkowalski/sonner/issues/552`
- `shadcn` (`4.24.1` latest / `4.23.0` installed) registry & docs:
  - `https://registry.npmjs.org/shadcn/latest`
  - `https://ui.shadcn.com/docs/components/base/toast.md` (and `https://ui.shadcn.com/docs/components/base/toast`)
  - `https://ui.shadcn.com/docs/components/radix/toast.md` and `https://ui.shadcn.com/docs/components/radix/sonner.md`
  - `https://ui.shadcn.com/r/styles/base-nova/toast.json`
  - `https://ui.shadcn.com/r/styles/base-nova/sonner.json`
  - `https://ui.shadcn.com/r/styles/base-nova/combobox.json`
  - `https://ui.shadcn.com/r/styles/base-nova/alert-dialog.json`
  - `https://ui.shadcn.com/r/styles/base-nova/radio-group.json`
  - `https://ui.shadcn.com/r/styles/base-nova/field.json`
- Next.js 16 documentation:
  - `https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents.md`
  - `https://nextjs.org/docs/app/guides/preserving-ui-state.md`
  - `https://nextjs.org/docs/app/api-reference/config/next-config-js/reactCompiler.md`

### Local repository and `node_modules` files inspected

- `package.json`, `components.json`, `next.config.ts`, `knip.json`, `oxlint.config.ts`, `src/styles/globals.css`
- `CODING_STANDARDS.md`, `docs/adr/0010-meracikweb-design-system-and-shadcn-boundary.md`, `docs/adr/0019-tanstack-form-and-safe-action-boundary.md`, `docs/specs/design-system-contract.md`
- `src/components/ui/toast.tsx`, `src/components/ui/toast.spec.tsx`, `src/components/ui/combobox.tsx`, `src/components/ui/combobox.spec.tsx`, `src/components/ui/alert-dialog.tsx`, `src/components/ui/alert-dialog.spec.tsx`, `src/components/ui/radio-group.tsx`, `src/components/ui/radio-group.spec.tsx`, `src/components/ui/field.tsx`, `src/components/ui/label.tsx`, `src/components/shared/choice-card.tsx`
- `src/app/(dashboard)/layout.tsx`, `src/app/(dashboard)/(workspace)/layout.tsx`, `src/app/(auth)/layout.tsx`, `src/app/(marketing)/[locale]/layout.tsx`, `src/app/(storefront)/site/[slug]/layout.tsx`
- `src/features/auth/components/business-type-combobox.tsx`, `src/features/auth/components/onboarding-step-two.tsx`, `src/features/catalog/categories/category-form-dialog.tsx`, `src/features/catalog/products/export-catalog-dialog.tsx`, `src/features/catalog/products/update-stock-dialog.tsx`, `src/features/catalog/products/product-form.tsx`, `src/features/dashboard/components/settings-client.tsx`, `src/features/dashboard/components/settings/general-settings-tab.tsx`, `src/features/editor/components/toolbar.tsx`
- `node_modules/@base-ui/react/package.json`, `CHANGELOG.md`, `toast/provider/ToastProvider.mjs`, `toast/viewport/ToastViewport.mjs`, `toast/root/ToastRoot.mjs`, `toast/root/ToastRoot.d.ts`, `toast/close/ToastClose.mjs`, `toast/action/ToastAction.mjs`, `toast/content/ToastContent.mjs`, `toast/portal/ToastPortal.mjs`, `toast/createToastManager.mjs`, `toast/createToastManager.d.ts`, `toast/store.mjs`, `toast/useToastManager.d.ts`
- `node_modules/shadcn/package.json`, `node_modules/shadcn/dist/tailwind.css`
