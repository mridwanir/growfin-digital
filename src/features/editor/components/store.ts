import type { StoreApi } from 'zustand/vanilla'

import type { EditorHistoryState, EditorSnapshot, PushHistoryOptions } from './history'
import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig, StorefrontSection, StorefrontTheme } from '@/db/schema/storefront'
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

export interface DiscardDraftMessages {
  discardDraftFailed?: string
}

export interface PublishDraftMessages {
  publishDraftFailed?: string
  publishSuccess?: string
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
  publishNotification: string | null
  saveStatus: SaveStatus
  sections: StorefrontBlock[]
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
  publishDraft: (messages?: PublishDraftMessages) => Promise<void>
  redo: () => void
  reorderBlocks: (blocks: Array<StorefrontBlock | StorefrontSection>) => void
  resetFromDiscard: (snapshot: EditorSnapshot, updatedAt: Date) => void
  setActiveViewport: (viewport: ViewportMode) => void
  setPreviewIframe: (iframe: HTMLIFrameElement | null) => void
  setPublishNotification: (notification: string | null) => void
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
  publishSuccess: 'Storefront published successfully',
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
  const normalizedInitialSections = normalizeStorefrontBlocks(initialConfig.sections)
  const initialTheme = initialConfig.theme ?? {}
  const initialHistory = createHistory({
    sections: normalizedInitialSections,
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
      const { sections, theme } = get()
      set({ saveStatus: 'saving' })

      try {
        const res = await saveStorefrontDraftAction({
          sections,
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
        hasUnpublishedEdits: true,
        history: nextHistory,
        sections: nextHistory.present.sections,
        sidebarBlocks: syncSidebarBlocks(state.sidebarBlocks, nextHistory.present.sections),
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

      const restoredSections = nextHistory.present.sections
      const nextSelectedBlockId =
        state.selectedBlockId === null || restoredSections.some(b => b.id === state.selectedBlockId)
          ? state.selectedBlockId
          : pickDefaultSelectedBlockId(restoredSections)

      set({
        hasUnpublishedEdits: true,
        history: nextHistory,
        sections: restoredSections,
        selectedBlockId: nextSelectedBlockId,
        sidebarBlocks: syncSidebarBlocks(state.sidebarBlocks, restoredSections),
        theme: nextHistory.present.theme,
        updatedAt: new Date(),
      })
      scheduleAutosave()
    }

    return {
      activeViewport: 'desktop',
      categories,
      discardError: null,
      hasUnpublishedEdits: Boolean(initialHasDraftChanges),
      history: initialHistory,
      isDiscarding: false,
      isPublishing: false,
      publishError: null,
      publishNotification: null,
      saveStatus: 'saved',
      sections: initialHistory.present.sections,
      selectedBlockId: pickDefaultSelectedBlockId(normalizedInitialSections),
      sidebarBlocks: syncSidebarBlocks(null, initialHistory.present.sections),
      tenant,
      theme: initialHistory.present.theme,
      updatedAt: initialConfig.updatedAt,

      addBlock: (region, blockType) => {
        const { sections, theme } = get()
        const manifest = getThemeManifest(theme.layoutId)
        if (!manifest.allowedBlocks[region].includes(blockType)) {
          return
        }

        const blockId = `blk-${blockType.replace(/_/g, '-')}-${crypto.randomUUID().slice(0, 8)}`
        const templateBlock = manifest.defaultBlocks.find(b => b.type === blockType)
        const clonedContent = templateBlock?.content
          ? (structuredClone(templateBlock.content) as Record<string, unknown>)
          : {}
        const regionLength = sections.filter(b => b.region === region).length
        const newBlock: StorefrontBlock = {
          id: blockId,
          type: blockType,
          content: clonedContent,
          isVisible: true,
          region,
          sortOrder: regionLength + 1,
        }
        const updatedSections = reindexBlocksByRegion([...sections, newBlock])
        commitSnapshot(
          {
            sections: updatedSections,
            theme,
          },
          undefined,
          { selectedBlockId: blockId },
        )
      },

      deleteBlock: blockId => {
        const { sections, selectedBlockId, theme } = get()
        const target = sections.find(b => b.id === blockId)
        if (!target) return

        const remaining = sections.filter(b => b.id !== blockId)
        let nextSelectedId = selectedBlockId
        if (selectedBlockId === blockId) {
          const sameRegionRemaining = remaining.filter(b => b.region === target.region)
          const targetRegionList = sections.filter(b => b.region === target.region)
          const oldIdx = targetRegionList.findIndex(b => b.id === blockId)
          const nextInRegion =
            sameRegionRemaining[oldIdx] ?? sameRegionRemaining[oldIdx - 1] ?? sameRegionRemaining[0]
          const nextFallback =
            nextInRegion ?? remaining.find(b => b.region === 'sections') ?? remaining[0] ?? null
          nextSelectedId = nextFallback ? nextFallback.id : null
        }

        const updatedSections = reindexBlocksByRegion(remaining)
        commitSnapshot(
          {
            sections: updatedSections,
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
          publishNotification: null,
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

          const restoredSections = normalizeStorefrontBlocks(res.data.sections)
          const restoredTheme = res.data.theme ?? {}
          get().resetFromDiscard(
            {
              sections: restoredSections,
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

        const { sections, theme } = get()
        const message: MeracikPreviewUpdateMessage = {
          type: MERACIK_PREVIEW_UPDATE,
          payload: payload ?? {
            sections,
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
        const { sections, theme } = get()
        const updatedSections = moveBlockInRegion(sections, blockId, direction)
        if (!updatedSections) return

        commitSnapshot({
          sections: updatedSections,
          theme,
        })
      },

      publishDraft: async messages => {
        const saveBeforePublishFailed =
          messages?.saveBeforePublishFailed ?? DEFAULT_MESSAGES.saveBeforePublishFailed
        const publishDraftFailed =
          messages?.publishDraftFailed ?? DEFAULT_MESSAGES.publishDraftFailed
        const publishSuccess = messages?.publishSuccess ?? DEFAULT_MESSAGES.publishSuccess

        saveGeneration += 1
        clearAutosaveTimer()
        set({
          discardError: null,
          isPublishing: true,
          publishError: null,
          publishNotification: null,
        })

        try {
          const { sections, theme } = get()
          const saveRes = await saveStorefrontDraftAction({
            sections,
            theme,
          })
          if (saveRes.data === undefined) {
            set({
              isPublishing: false,
              publishError: getActionErrorMessage(saveRes, saveBeforePublishFailed),
              saveStatus: 'error',
            })
            return
          }

          set({ saveStatus: 'saved' })
          const res = await publishStorefrontDraftAction()
          if (res.data !== undefined) {
            set({
              hasUnpublishedEdits: false,
              isPublishing: false,
              publishNotification: publishSuccess,
            })
          } else {
            set({
              isPublishing: false,
              publishError: getActionErrorMessage(res, publishDraftFailed),
            })
          }
        } catch (err) {
          set({
            isPublishing: false,
            publishError: err instanceof Error ? err.message : publishDraftFailed,
          })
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
            sections: reindexed,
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
        const restoredSections = nextHistory.present.sections
        const nextSelectedBlockId =
          currentSelected && restoredSections.some(b => b.id === currentSelected)
            ? currentSelected
            : pickDefaultSelectedBlockId(restoredSections)

        set({
          hasUnpublishedEdits: false,
          history: nextHistory,
          saveStatus: 'saved',
          sections: restoredSections,
          selectedBlockId: nextSelectedBlockId,
          sidebarBlocks: syncSidebarBlocks(state.sidebarBlocks, restoredSections),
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

      setPublishNotification: notification => {
        set({ publishNotification: notification })
      },

      setSaveStatus: status => {
        set({ saveStatus: status })
      },

      setSelectedBlockId: id => {
        const state = get()
        if (id !== null && !state.sections.some(b => b.id === id)) {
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
        const { sections, theme } = get()
        const target = sections.find(b => b.id === blockId)
        if (!target) return

        const updatedSections = sections.map(block => {
          if (block.id !== blockId) return block
          return {
            ...block,
            isVisible: isVisible !== undefined ? isVisible : !block.isVisible,
          }
        })
        commitSnapshot({
          sections: updatedSections,
          theme,
        })
      },

      undo: () => {
        applyHistoryTransition(undoHistory)
      },

      updateBlockContent: (blockId, contentUpdate, options) => {
        const { sections, theme } = get()
        if (!sections.some(b => b.id === blockId)) return

        const updatedSections = sections.map(block => {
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
            sections: updatedSections,
            theme,
          },
          options?.coalesceKey ? { coalesceKey: options.coalesceKey } : undefined,
        )
      },

      updateTheme: (themeUpdate, options) => {
        const { sections, theme } = get()
        commitSnapshot(
          {
            sections,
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
