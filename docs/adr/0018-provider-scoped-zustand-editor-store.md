# 0018. Provider-scoped Zustand v5 and custom coalescing history for Storefront Editor

> Status: Accepted (Track 4 Storefront Editor architecture; extends `ADR-0002` and updates `CODING_STANDARDS.md`)

MeracikWeb moves `Storefront Editor` (`src/features/editor/`) from `useReducer` plus a 36-field React Context to a provider-scoped Zustand v5 store (`zustand/vanilla` `createStore` initialized in `useState`) with the existing pure `history.ts` module extended for 500ms typing-burst coalescing, imperative autosave flushing on `<Activity>` hide or unmount, strict `postMessage` origin and source checks, and `Block`-standardized store symbols.

## Context

Inspection of `src/features/editor/` and `src/features/storefront/preview/preview-client.tsx` against Next.js `16.4.5` (`reactCompiler: true`, `cacheComponents: true`) and React `19.3.0` surfaced five concrete defects:

1. **Full-workspace re-render fan-out.** `StorefrontEditorRoot` (`src/features/editor/components/root.tsx:695-769`) packs 36 fields into one `StorefrontEditorContextValue` (`src/features/editor/components/context.tsx:21-63`), re-rendering `Toolbar`, `Sidebar`, `Canvas`, and `Inspector` on every typed character.
2. **Per-keystroke undo exhaustion and deep equality.** `UPDATE_SECTION_CONTENT` triggers `pushHistory` and recursive `isDeepEqual` on every character (`root.tsx:229-246`, `history.ts:38-70`), filling the 50-step buffer (`MAX_EDITOR_HISTORY_STEPS = 50`) while typing a single headline.
3. **Render-phase ref mutations and redundant wrappers.** `root.tsx:359-369` mutates `draftRef.current`, `selectedSectionIdRef.current`, and `currentSectionsRef.current` unconditionally during render (violating `react-hooks/refs`), while maintaining duplicate `selectedBlockId` / `setSelectedBlockId` context aliases, six thin `dispatch` `useCallback` wrappers, `useEditorTranslator` (`editor-i18n.ts`), per-panel `locale` props, an extra outer layout `div`, and test-only `onDraftChange` wiring.
4. **Effect-coupled autosave under `<Activity>`.** Autosave and preview dispatch live inside `useEffect` guarded by `isInitialMount` and `skipNextAutosaveRef` (`root.tsx:356-358, 460-500`). Under `cacheComponents: true`, Next.js `<Activity>` cleans up effects on hide (canceling pending 800ms saves) and re-runs them on reveal.
5. **Broken `postMessage` origin guards.** Both `root.tsx:429-438` and `preview-client.tsx:57-66` check `event.origin !== '*'` and skip verification when `event.origin === ''`, while outbound `postMessage` falls back to `targetOrigin = '*'`.

## Decision

1. **Provider-scoped Zustand v5 (`zustand/vanilla`) in `src/features/editor/store.ts`.**
   Initialize `createStore` inside `useState(() => createEditorStore(...))`, key `<StorefrontEditor.Root key={tenant.id} ... />` in `src/app/(dashboard)/dashboard/editor/page.tsx`, and distribute `StoreApi` via React Context with `useStore` + `useShallow` slice hooks (`useEditorStore`, `useEditorActions`, `useSelectedBlock`, `useEditorViewport`, `useEditorSaveStatus`, `useEditorHistoryStatus`). Update `CODING_STANDARDS.md` to permit provider-scoped `zustand/vanilla` stores (never module-level `create()` singletons) for complex multi-panel client workspaces alongside the visitor cart (`ADR-0002`).
2. **Extend pure `history.ts` with 500ms typing-burst coalescing.**
   Retain `history.ts` (`MAX_EDITOR_HISTORY_STEPS = 50`) inside `store.ts`. `updateBlockContent` and `updateTheme` accept an optional `coalesceKey` and `coalesceWindowMs = 500`: the first keystroke pushes the pre-edit snapshot to `past`, and subsequent edits with the same `coalesceKey` within 500ms amend `present` in place without recursive `isDeepEqual`. Structural edits, `undo`/`redo`, `discardDraft`, and selection changes clear the active coalescing boundary.
3. **Imperative autosave with `<Activity>` hide/unmount flush.**
   Mutating actions call `scheduleAutosave()` (800ms debounce) directly, removing `isInitialMount` and `skipNextAutosaveRef`. `useLayoutEffect` cleanup on `<Activity>` hide or unmount flushes any pending save timer immediately; `discardDraft` and `publishDraft` cancel pending timers before executing, and `discardDraft` calls `store.getState().resetFromDiscard(...)` directly.
4. **Clean cutover, wrapper removal, and `Block` standardization.**
   Delete `useStorefrontEditor`, `StorefrontEditorContextValue`, `onDraftChange`, `editor-i18n.ts` (use `next-intl`'s `useTranslations('editor')`), per-panel `locale` props, duplicate `selectedBlockId` aliases, and the double flex wrapper `div`. Standardize refactored store state and actions on `Block` (`selectedBlockId`, `moveBlock`, `reorderBlocks`, `toggleBlockVisibility`, `updateBlockContent`) per `GLOSSARY.md`, keeping persisted JSONB `sections` unchanged.
5. **Strict same-origin and `event.source` `postMessage` checks.**
   In both `root.tsx` and `preview-client.tsx`, require a non-empty, non-`'null'` `window.location.origin`, reject any message where `event.origin !== window.location.origin`, omit outbound `postMessage` when origin is missing or `'null'` (no `'*'` fallback), and require `event.source === iframeRef.current?.contentWindow` in `root.tsx` (`event.source === window.parent` when `isInIframe` in `preview-client.tsx`).

## Considered options

- **`zundo@2.3.0` on Zustand**: Rejected because npm `2.3.0` (published Nov 2024, last commit Apr 2025) leaves `undo(event)` setting store state to `undefined` (`charkour/zundo#220`), mutates `pastStates` in-place via `.splice()` breaking reference selectors, and evaluates `equality` before `handleSet` (`charkour/zundo#209`).
- **Jotai (`3.1.0`) + `jotai-history` (`0.6.0`)**: Rejected because `jotai-history` tracks only a single atom without keystroke coalescing, and `useHydrateAtoms` requires `dangerouslyForceHydrate` for server resets.
- **Valtio (`2.3.2`) + `valtio-history` (`1.1.3`)**: Rejected due to React Compiler friction (`useProxy()` fails Rules of React per `facebook/react#31311`, `useRef(proxy(...)).current` triggers `react-hooks/refs`), controlled `<input>` caret loss without `{ sync: true }`, and `valtio-history` enabling `unstable_enableOp(true)` globally without a step cap.
- **Split `useReducer` + multiple React Contexts**: Rejected because Context lacks selectors; every `Inspector` text edit changes `sections` reference and still re-renders `Sidebar`, `Inspector`, and `Toolbar`.

## Consequences

- Reuses installed `zustand@^5.1.0` with zero new runtime dependencies (`vitest.config.ts` `optimizeDeps.include` should list `'zustand'` and `'zustand/vanilla'` if Vite Chromium pre-bundling warns).
- Collapses `root.tsx` from 778 lines into thin lifecycle and `StoreApi` provider wiring while making store mutations unit-testable in Node (`pnpm test:unit`).
- Existing `StorefrontCartProvider` (`src/features/storefront/cart/provider.tsx:24-39`) retains its render-phase `storeRef.current` check outside Track 4 scope; new stores follow `useState(() => create...Store(init))`.
