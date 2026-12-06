import type { StoreApi } from 'zustand/vanilla'

import type { EditorHistoryState, EditorSnapshot, PushHistoryOptions } from './history'
import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig, StorefrontTheme } from '@/db/schema/storefront'
import type {
  CatalogGridContent,
  MeracikPreviewSelectBlockMessage,
  MeracikPreviewUpdateMessage,
  MeracikPreviewUpdatePayload,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontRegion,
} from '@/features/storefront'

import { createStore } from 'zustand/vanilla'

import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import {
  getThemeManifest,
  getTrustedPreviewOrigin,
  MERACIK_PREVIEW_SELECT_BLOCK,
  MERACIK_PREVIEW_UPDATE,
  normalizeStorefrontBlocks,
  STOREFRONT_REGIONS,
} from '@/features/storefront'
import { getActionErrorMessage } from '@/lib/safe-action-client'

import {
  discardStorefrontDraftAction,
  publishStorefrontDraftAction,
  saveStorefrontDraftAction,
} from '../actions'
import {
  breakHistoryCoalescing,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './history'

export const EDITOR_AUTOSAVE_DELAY_MS = 800

export type ViewportMode = 'desktop' | 'mobile'
export type SaveStatus = 'idle' | 'saved' | 'saving' | 'error'
export type PublishDraftResult = 'published' | 'requires_plan' | 'failed'

export interface DiscardDraftMessages {
  discardDraftFailed?: string
}

export interface PublishDraftMessages {
  publishDraftFailed?: string
  saveBeforePublishFailed?: string
}
export interface UpdateMutationOptions {
  coalesceKey?: string
}

export interface CreateEditorStoreInput {
  categories?: Category[]
  initialConfig: StorefrontConfig
  initialHasDraftChanges?: boolean
  tenant: Tenant
}

export interface SidebarBlockItem {
  categoryId: string | null
  id: string
  isVisible: boolean
  region: StorefrontRegion
  sortOrder: number
  type: StorefrontBlockType
}

export interface EditorStoreState {
  activeViewport: ViewportMode
  categories: Category[]
  discardError: string | null
  hasUnpublishedEdits: boolean
  history: EditorHistoryState
  isDiscarding: boolean
  isPublishing: boolean
  publishError: string | null
  saveStatus: SaveStatus
  blocks: StorefrontBlock[]
  selectedBlockId: string | null
  sidebarBlocks: SidebarBlockItem[]
  tenant: Tenant
  theme: StorefrontTheme
  updatedAt: Date

  addBlock: (region: StorefrontRegion, blockType: StorefrontBlockType) => void
  deleteBlock: (blockId: string) => void
  discardDraft: (messages?: DiscardDraftMessages) => Promise<void>
  dispatchPreviewSelectBlock: (blockId?: string | null) => void
  dispatchPreviewUpdate: (payload?: MeracikPreviewUpdatePayload) => void
  flushPendingAutosave: () => void
  getPreviewWindow: () => Window | null
  moveBlock: (blockId: string, direction: 'up' | 'down') => void
  publishDraft: (messages?: PublishDraftMessages) => Promise<PublishDraftResult>
  redo: () => void
  reorderBlocks: (blocks: StorefrontBlock[]) => void
  resetFromDiscard: (snapshot: EditorSnapshot, updatedAt: Date) => void
  setActiveViewport: (viewport: ViewportMode) => void
  setPreviewIframe: (iframe: HTMLIFrameElement | null) => void
  setSaveStatus: (status: SaveStatus) => void
  setSelectedBlockId: (id: string | null) => void
  syncExternalProps: (next: { categories?: Category[]; tenant: Tenant }) => void
  toggleBlockVisibility: (blockId: string, isVisible?: boolean) => void
  undo: () => void
  updateBlockContent: <T extends Record<string, unknown> = Record<string, unknown>>(
    blockId: string,
    contentUpdate: Partial<T> | ((prev: T) => T),
    options?: UpdateMutationOptions,
  ) => void
  updateTheme: (themeUpdate: Partial<StorefrontTheme>, options?: UpdateMutationOptions) => void
}

export type EditorStore = StoreApi<EditorStoreState>

const DEFAULT_MESSAGES = {
  discardDraftFailed: 'Failed to discard storefront draft',
  publishDraftFailed: 'Failed to publish storefront draft',
  saveBeforePublishFailed: 'Failed to save draft before publishing',
} as const

function toSidebarBlockItem(block: StorefrontBlock): SidebarBlockItem {
  const rawCategoryId =
    block.type === 'catalog_grid'
      ? (block.content as CatalogGridContent | undefined)?.categoryId?.trim()
      : undefined
  return {
    id: block.id,
    type: block.type,
    categoryId: rawCategoryId && rawCategoryId.length > 0 ? rawCategoryId : null,
    isVisible: block.isVisible,
    region: block.region,
    sortOrder: block.sortOrder,
  }
}

function syncSidebarBlocks(
  prev: SidebarBlockItem[] | null,
  nextSections: StorefrontBlock[],
): SidebarBlockItem[] {
  if (prev && prev.length === nextSections.length) {
    let unchanged = true
    for (let i = 0; i < nextSections.length; i += 1) {
      const prevItem = prev[i]
      const nextBlock = nextSections[i]
      if (!prevItem || !nextBlock) {
        unchanged = false
        break
      }
      const nextCategoryId =
        nextBlock.type === 'catalog_grid'
          ? (nextBlock.content as CatalogGridContent | undefined)?.categoryId?.trim() || null
          : null
      if (
        prevItem.id !== nextBlock.id ||
        prevItem.type !== nextBlock.type ||
        prevItem.region !== nextBlock.region ||
        prevItem.sortOrder !== nextBlock.sortOrder ||
        prevItem.isVisible !== nextBlock.isVisible ||
        prevItem.categoryId !== nextCategoryId
      ) {
        unchanged = false
        break
      }
    }
    if (unchanged) {
      return prev
    }
  }
  return nextSections.map(toSidebarBlockItem)
}

function pickDefaultSelectedBlockId(blocks: StorefrontBlock[]): string | null {
  return (blocks.find(b => b.region === 'sections') ?? blocks[0])?.id ?? null
}

function reindexBlocksByRegion(blocks: StorefrontBlock[]): StorefrontBlock[] {
  const byRegion: Record<StorefrontRegion, StorefrontBlock[]> = {
    footer: [],
    header: [],
    sections: [],
  }

  for (const block of blocks) {
    byRegion[block.region].push(block)
  }

  const result: StorefrontBlock[] = []
  for (const region of STOREFRONT_REGIONS) {
    byRegion[region].forEach((block, index) => {
      result.push({
        ...block,
        sortOrder: index + 1,
      })
    })
  }
  return result
}

function moveBlockInRegion(
  sections: StorefrontBlock[],
  blockId: string,
  direction: 'up' | 'down',
): StorefrontBlock[] | null {
  const targetBlock = sections.find(b => b.id === blockId)
  if (!targetBlock) return null

  const regionBlocks = sections
    .filter(b => b.region === targetBlock.region)
    .toSorted((a, b) => a.sortOrder - b.sortOrder)
  const currentRegionIdx = regionBlocks.findIndex(b => b.id === blockId)
  if (currentRegionIdx === -1) return null

  const targetRegionIdx = direction === 'up' ? currentRegionIdx - 1 : currentRegionIdx + 1
  const movingItem = regionBlocks[currentRegionIdx]
  const displacedItem = regionBlocks[targetRegionIdx]
  if (!movingItem || !displacedItem) return null

  const swapped = [...regionBlocks]
  swapped[currentRegionIdx] = displacedItem
  swapped[targetRegionIdx] = movingItem

  const updatedSections: StorefrontBlock[] = []
  for (const region of STOREFRONT_REGIONS) {
    const items =
      region === targetBlock.region ? swapped : sections.filter(b => b.region === region)
    items.forEach((item, index) => {
      updatedSections.push({
        ...item,
        sortOrder: index + 1,
      })
    })
  }
  return updatedSections
}

export function createEditorStore({
  categories = [],
  initialConfig,
  initialHasDraftChanges = false,
  tenant,
}: CreateEditorStoreInput): EditorStore {
  const normalizedInitialBlocks = normalizeStorefrontBlocks(initialConfig.blocks)
  const initialTheme = initialConfig.theme ?? {}
  const initialHistory = createHistory({
    blocks: normalizedInitialBlocks,
    theme: initialTheme,
  })

  let autosaveTimer: ReturnType<typeof setTimeout> | null = null
  let hasPendingAutosave = false
  let saveGeneration = 0
  let previewIframe: HTMLIFrameElement | null = null

  function clearAutosaveTimer() {
    clearTimeout(autosaveTimer ?? undefined)
    autosaveTimer = null
    hasPendingAutosave = false
  }

  return createStore<EditorStoreState>()((set, get) => {
    async function performSave() {
      const generation = saveGeneration
      const { blocks, theme } = get()
      set({ saveStatus: 'saving' })

      try {
        const res = await saveStorefrontDraftAction({
          blocks,
          theme,
        })
        if (generation !== saveGeneration) return
        set({ saveStatus: res.data !== undefined ? 'saved' : 'error' })
      } catch {
        if (generation !== saveGeneration) return
        set({ saveStatus: 'error' })
      }
    }

    function scheduleAutosave() {
      clearTimeout(autosaveTimer ?? undefined)
      hasPendingAutosave = true
      autosaveTimer = setTimeout(() => {
        autosaveTimer = null
        hasPendingAutosave = false
        void performSave()
      }, EDITOR_AUTOSAVE_DELAY_MS)
    }

    function commitSnapshot(
      nextSnapshot: EditorSnapshot,
      historyOptions?: PushHistoryOptions,
      extraState?: Partial<Pick<EditorStoreState, 'selectedBlockId'>>,
    ) {
      const state = get()
      const nextHistory = pushHistory(state.history, nextSnapshot, historyOptions)
      if (nextHistory === state.history) {
        return
      }

      set({
        ...extraState,
        blocks: nextHistory.present.blocks,
        hasUnpublishedEdits: true,
        history: nextHistory,
        sidebarBlocks: syncSidebarBlocks(state.sidebarBlocks, nextHistory.present.blocks),
        theme: nextHistory.present.theme,
        updatedAt: new Date(),
      })
      scheduleAutosave()
    }

    function applyHistoryTransition(
      transition: (history: EditorHistoryState) => EditorHistoryState,
    ) {
      const state = get()
      const nextHistory = transition(state.history)
      if (nextHistory === state.history) return

      const restoredBlocks = nextHistory.present.blocks
      const nextSelectedBlockId =
        state.selectedBlockId === null || restoredBlocks.some(b => b.id === state.selectedBlockId)
          ? state.selectedBlockId
          : pickDefaultSelectedBlockId(restoredBlocks)

      set({
        blocks: restoredBlocks,
        hasUnpublishedEdits: true,
        history: nextHistory,
        selectedBlockId: nextSelectedBlockId,
        sidebarBlocks: syncSidebarBlocks(state.sidebarBlocks, restoredBlocks),
        theme: nextHistory.present.theme,
        updatedAt: new Date(),
      })
      scheduleAutosave()
    }

    return {
      activeViewport: 'desktop',
      blocks: initialHistory.present.blocks,
      categories,
      discardError: null,
      hasUnpublishedEdits: Boolean(initialHasDraftChanges),
      history: initialHistory,
      isDiscarding: false,
      isPublishing: false,
      publishError: null,
      saveStatus: 'saved',
      selectedBlockId: pickDefaultSelectedBlockId(normalizedInitialBlocks),
      sidebarBlocks: syncSidebarBlocks(null, initialHistory.present.blocks),
      tenant,
      theme: initialHistory.present.theme,
      updatedAt: initialConfig.updatedAt,

      addBlock: (region, blockType) => {
        const { blocks, theme } = get()
        const manifest = getThemeManifest(theme.layoutId)
        if (!manifest.allowedBlocks[region].includes(blockType)) {
          return
        }

        const blockId = `blk-${blockType.replace(/_/g, '-')}-${crypto.randomUUID().slice(0, 8)}`
        const templateBlock = manifest.defaultBlocks.find(b => b.type === blockType)
        const clonedContent = templateBlock?.content
          ? (structuredClone(templateBlock.content) as Record<string, unknown>)
          : {}
        const regionLength = blocks.filter(b => b.region === region).length
        const newBlock: StorefrontBlock = {
          id: blockId,
          type: blockType,
          content: clonedContent,
          isVisible: true,
          region,
          sortOrder: regionLength + 1,
        }
        const updatedBlocks = reindexBlocksByRegion([...blocks, newBlock])
        commitSnapshot(
          {
            blocks: updatedBlocks,
            theme,
          },
          undefined,
          { selectedBlockId: blockId },
        )
      },

      deleteBlock: blockId => {
        const { blocks, selectedBlockId, theme } = get()
        const target = blocks.find(b => b.id === blockId)
        if (!target) return

        const remaining = blocks.filter(b => b.id !== blockId)
        let nextSelectedId = selectedBlockId
        if (selectedBlockId === blockId) {
          const sameRegionRemaining = remaining.filter(b => b.region === target.region)
          const targetRegionList = blocks.filter(b => b.region === target.region)
          const oldIdx = targetRegionList.findIndex(b => b.id === blockId)
          const nextInRegion =
            sameRegionRemaining[oldIdx] ?? sameRegionRemaining[oldIdx - 1] ?? sameRegionRemaining[0]
          const nextFallback =
            nextInRegion ?? remaining.find(b => b.region === 'sections') ?? remaining[0] ?? null
          nextSelectedId = nextFallback ? nextFallback.id : null
        }

        const updatedBlocks = reindexBlocksByRegion(remaining)
        commitSnapshot(
          {
            blocks: updatedBlocks,
            theme,
          },
          undefined,
          { selectedBlockId: nextSelectedId },
        )
      },

      discardDraft: async messages => {
        const failedFallback = messages?.discardDraftFailed ?? DEFAULT_MESSAGES.discardDraftFailed
        saveGeneration += 1
        clearAutosaveTimer()
        set({
          discardError: null,
          isDiscarding: true,
          publishError: null,
        })
        try {
          const res = await discardStorefrontDraftAction()
          if (res.data === undefined) {
            set({
              discardError: getActionErrorMessage(res, failedFallback),
              isDiscarding: false,
            })
            return
          }

          const restoredBlocks = normalizeStorefrontBlocks(res.data.blocks)
          const restoredTheme = res.data.theme ?? {}
          get().resetFromDiscard(
            {
              blocks: restoredBlocks,
              theme: restoredTheme,
            },
            res.data.updatedAt,
          )
          set({ isDiscarding: false })
        } catch (err) {
          set({
            discardError: err instanceof Error ? err.message : failedFallback,
            isDiscarding: false,
          })
        }
      },

      dispatchPreviewSelectBlock: blockId => {
        const targetWindow = previewIframe?.contentWindow
        const targetOrigin = getTrustedPreviewOrigin()
        if (!targetWindow || !targetOrigin) return

        const message: MeracikPreviewSelectBlockMessage = {
          type: MERACIK_PREVIEW_SELECT_BLOCK,
          payload: {
            blockId: blockId !== undefined ? blockId : get().selectedBlockId,
          },
        }

        try {
          targetWindow.postMessage(message, targetOrigin)
        } catch {
          // Ignore unexpected cross-frame messaging errors
        }
      },

      dispatchPreviewUpdate: payload => {
        const targetWindow = previewIframe?.contentWindow
        const targetOrigin = getTrustedPreviewOrigin()
        if (!targetWindow || !targetOrigin) return

        const { blocks, theme } = get()
        const message: MeracikPreviewUpdateMessage = {
          type: MERACIK_PREVIEW_UPDATE,
          payload: payload ?? {
            blocks,
            theme,
          },
        }

        try {
          targetWindow.postMessage(message, targetOrigin)
        } catch {
          // Ignore unexpected cross-frame messaging errors
        }
      },

      flushPendingAutosave: () => {
        if (!hasPendingAutosave && autosaveTimer === null) {
          return
        }
        clearAutosaveTimer()
        void performSave()
      },

      getPreviewWindow: () => previewIframe?.contentWindow ?? null,

      moveBlock: (blockId, direction) => {
        const { blocks, theme } = get()
        const updatedBlocks = moveBlockInRegion(blocks, blockId, direction)
        if (!updatedBlocks) return

        commitSnapshot({
          blocks: updatedBlocks,
          theme,
        })
      },

      publishDraft: async messages => {
        const saveBeforePublishFailed =
          messages?.saveBeforePublishFailed ?? DEFAULT_MESSAGES.saveBeforePublishFailed
        const publishDraftFailed =
          messages?.publishDraftFailed ?? DEFAULT_MESSAGES.publishDraftFailed

        saveGeneration += 1
        clearAutosaveTimer()
        set({
          discardError: null,
          isPublishing: true,
          publishError: null,
        })

        try {
          const { blocks, tenant: currentTenant, theme } = get()
          const saveRes = await saveStorefrontDraftAction({
            blocks,
            theme,
          })
          if (saveRes.data === undefined) {
            set({
              isPublishing: false,
              publishError: getActionErrorMessage(saveRes, saveBeforePublishFailed),
              saveStatus: 'error',
            })
            return 'failed'
          }

          set({ saveStatus: 'saved' })
          if (resolveTenantEntitlements(toTenantEntitlementInput(currentTenant)).isDraftPreview) {
            set({ isPublishing: false })
            return 'requires_plan'
          }

          const res = await publishStorefrontDraftAction()
          if (res.data !== undefined) {
            set({
              hasUnpublishedEdits: false,
              isPublishing: false,
            })
            return 'published'
          }
          set({
            isPublishing: false,
            publishError: getActionErrorMessage(res, publishDraftFailed),
          })
          return 'failed'
        } catch (err) {
          set({
            isPublishing: false,
            publishError: err instanceof Error ? err.message : publishDraftFailed,
          })
          return 'failed'
        }
      },

      redo: () => {
        applyHistoryTransition(redoHistory)
      },

      reorderBlocks: blocks => {
        const { selectedBlockId, theme } = get()
        const normalizedInput = normalizeStorefrontBlocks(blocks)
        const reindexed = reindexBlocksByRegion(normalizedInput)
        const nextSelectedBlockId =
          selectedBlockId === null || reindexed.some(b => b.id === selectedBlockId)
            ? selectedBlockId
            : pickDefaultSelectedBlockId(reindexed)

        commitSnapshot(
          {
            blocks: reindexed,
            theme,
          },
          undefined,
          { selectedBlockId: nextSelectedBlockId },
        )
      },

      resetFromDiscard: (snapshot, updatedAt) => {
        saveGeneration += 1
        clearAutosaveTimer()
        const state = get()
        const nextHistory = createHistory(snapshot)
        const currentSelected = state.selectedBlockId
        const restoredBlocks = nextHistory.present.blocks
        const nextSelectedBlockId =
          currentSelected && restoredBlocks.some(b => b.id === currentSelected)
            ? currentSelected
            : pickDefaultSelectedBlockId(restoredBlocks)

        set({
          blocks: restoredBlocks,
          hasUnpublishedEdits: false,
          history: nextHistory,
          saveStatus: 'saved',
          selectedBlockId: nextSelectedBlockId,
          sidebarBlocks: syncSidebarBlocks(state.sidebarBlocks, restoredBlocks),
          theme: nextHistory.present.theme,
          updatedAt,
        })
      },

      setActiveViewport: viewport => {
        if (get().activeViewport === viewport) return
        set({ activeViewport: viewport })
      },

      setPreviewIframe: iframe => {
        previewIframe = iframe
      },

      setSaveStatus: status => {
        set({ saveStatus: status })
      },

      setSelectedBlockId: id => {
        const state = get()
        if (id !== null && !state.blocks.some(b => b.id === id)) {
          return
        }
        if (id === state.selectedBlockId) {
          return
        }
        set({
          history: breakHistoryCoalescing(state.history),
          selectedBlockId: id,
        })
      },

      syncExternalProps: next => {
        const state = get()
        const nextCategories = next.categories ?? state.categories
        if (state.tenant === next.tenant && state.categories === nextCategories) {
          return
        }
        set({
          categories: nextCategories,
          tenant: next.tenant,
        })
      },

      toggleBlockVisibility: (blockId, isVisible) => {
        const { blocks, theme } = get()
        const target = blocks.find(b => b.id === blockId)
        if (!target) return

        const updatedBlocks = blocks.map(block => {
          if (block.id !== blockId) return block
          return {
            ...block,
            isVisible: isVisible !== undefined ? isVisible : !block.isVisible,
          }
        })
        commitSnapshot({
          blocks: updatedBlocks,
          theme,
        })
      },

      undo: () => {
        applyHistoryTransition(undoHistory)
      },

      updateBlockContent: (blockId, contentUpdate, options) => {
        const { blocks, theme } = get()
        if (!blocks.some(b => b.id === blockId)) return

        const updatedBlocks = blocks.map(block => {
          if (block.id !== blockId) return block
          const prevContent = (block.content ?? {}) as Record<string, unknown>
          const nextContent =
            typeof contentUpdate === 'function'
              ? (contentUpdate as (prev: Record<string, unknown>) => Record<string, unknown>)(
                  prevContent,
                )
              : { ...prevContent, ...contentUpdate }
          return {
            ...block,
            content: nextContent,
          }
        })

        commitSnapshot(
          {
            blocks: updatedBlocks,
            theme,
          },
          options?.coalesceKey ? { coalesceKey: options.coalesceKey } : undefined,
        )
      },

      updateTheme: (themeUpdate, options) => {
        const { blocks, theme } = get()
        commitSnapshot(
          {
            blocks,
            theme: {
              ...theme,
              ...themeUpdate,
            },
          },
          options?.coalesceKey ? { coalesceKey: options.coalesceKey } : undefined,
        )
      },
    }
  })
}
