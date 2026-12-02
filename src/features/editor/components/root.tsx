'use client'

import type { ReactNode } from 'react'

import type { SaveStatus, StorefrontEditorContextValue, ViewportMode } from './context'
import type { EditorHistoryState, EditorSnapshot } from './history'
import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig, StorefrontSection, StorefrontTheme } from '@/db/schema/storefront'
import type {
  MeracikPreviewSelectBlockMessage,
  MeracikPreviewUpdateMessage,
  MeracikPreviewUpdatePayload,
  Serializable,
  SerializedCategory,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontRegion,
} from '@/features/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useTransition } from 'react'

import {
  getThemeManifest,
  MERACIK_PREVIEW_SELECT_BLOCK,
  MERACIK_PREVIEW_UPDATE,
  normalizeStorefrontBlocks,
  serializeRecord,
  STOREFRONT_REGIONS,
} from '@/features/storefront'

import {
  discardStorefrontDraftAction,
  publishStorefrontDraftAction,
  saveStorefrontDraftAction,
} from '../actions'
import { StorefrontEditorContext } from './context'
import { createHistory, pushHistory, redoHistory, undoHistory } from './history'

export interface StorefrontEditorRootProps {
  categories?: (Category | SerializedCategory)[]
  children: ReactNode
  className?: string
  initialConfig: StorefrontConfig | Serializable<StorefrontConfig>
  initialHasDraftChanges?: boolean
  locale?: AppLocale
  onDraftChange?: (draft: StorefrontConfig) => void
  tenant: Tenant | Serializable<Tenant>
}

interface EditorDraftState {
  hasUnpublishedEdits: boolean
  history: EditorHistoryState
  updatedAt: Date
}

type EditorDraftAction =
  | { type: 'ADD_BLOCK'; blockId: string; blockType: StorefrontBlockType; region: StorefrontRegion }
  | { type: 'DELETE_BLOCK'; blockId: string }
  | { type: 'MARK_PUBLISHED' }
  | { type: 'MOVE_SECTION'; direction: 'up' | 'down'; sectionId: string }
  | { type: 'RESET_FROM_DISCARD'; snapshot: EditorSnapshot; updatedAt: Date }
  | { type: 'REORDER_SECTIONS'; sections: Array<StorefrontBlock | StorefrontSection> }
  | { type: 'REDO' }
  | { type: 'TOGGLE_VISIBILITY'; isVisible?: boolean; sectionId: string }
  | { type: 'UNDO' }
  | {
      type: 'UPDATE_SECTION_CONTENT'
      sectionId: string
      contentUpdate:
        | Partial<Record<string, unknown>>
        | ((prev: Record<string, unknown>) => Record<string, unknown>)
    }
  | { type: 'UPDATE_THEME'; themeUpdate: Partial<StorefrontTheme> }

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

function applySnapshotMutation(
  state: EditorDraftState,
  nextSnapshot: EditorSnapshot,
): EditorDraftState {
  const nextHistory = pushHistory(state.history, nextSnapshot)
  if (nextHistory === state.history) {
    return state
  }
  return {
    hasUnpublishedEdits: true,
    history: nextHistory,
    updatedAt: new Date(),
  }
}

function moveBlockInRegion(
  sections: StorefrontBlock[],
  sectionId: string,
  direction: 'up' | 'down',
): StorefrontBlock[] | null {
  const targetBlock = sections.find(s => s.id === sectionId)
  if (!targetBlock) return null

  const regionBlocks = sections
    .filter(s => s.region === targetBlock.region)
    .toSorted((a, b) => a.sortOrder - b.sortOrder)
  const currentRegionIdx = regionBlocks.findIndex(s => s.id === sectionId)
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
      region === targetBlock.region ? swapped : sections.filter(s => s.region === region)
    items.forEach((item, index) => {
      updatedSections.push({
        ...item,
        sortOrder: index + 1,
      })
    })
  }
  return updatedSections
}

function editorDraftReducer(state: EditorDraftState, action: EditorDraftAction): EditorDraftState {
  const current = state.history.present

  switch (action.type) {
    case 'ADD_BLOCK': {
      const manifest = getThemeManifest(current.theme.layoutId)
      if (!manifest.allowedBlocks[action.region].includes(action.blockType)) {
        return state
      }
      const templateBlock = manifest.defaultBlocks.find(b => b.type === action.blockType)
      const clonedContent = templateBlock?.content
        ? (structuredClone(templateBlock.content) as Record<string, unknown>)
        : {}
      const regionLength = current.sections.filter(s => s.region === action.region).length
      const newBlock: StorefrontBlock = {
        id: action.blockId,
        type: action.blockType,
        content: clonedContent,
        isVisible: true,
        region: action.region,
        sortOrder: regionLength + 1,
      }
      const updatedSections = reindexBlocksByRegion([...current.sections, newBlock])
      return applySnapshotMutation(state, {
        sections: updatedSections,
        theme: current.theme,
      })
    }

    case 'DELETE_BLOCK': {
      const remaining = current.sections.filter(s => s.id !== action.blockId)
      if (remaining.length === current.sections.length) {
        return state
      }
      const updatedSections = reindexBlocksByRegion(remaining)
      return applySnapshotMutation(state, {
        sections: updatedSections,
        theme: current.theme,
      })
    }

    case 'MOVE_SECTION': {
      const updatedSections = moveBlockInRegion(
        current.sections,
        action.sectionId,
        action.direction,
      )
      if (!updatedSections) return state

      return applySnapshotMutation(state, {
        sections: updatedSections,
        theme: current.theme,
      })
    }

    case 'REORDER_SECTIONS': {
      const normalizedInput = normalizeStorefrontBlocks(action.sections)
      const reindexed = reindexBlocksByRegion(normalizedInput)
      return applySnapshotMutation(state, {
        sections: reindexed,
        theme: current.theme,
      })
    }

    case 'TOGGLE_VISIBILITY': {
      const updatedSections = current.sections.map(section => {
        if (section.id !== action.sectionId) return section
        return {
          ...section,
          isVisible: action.isVisible !== undefined ? action.isVisible : !section.isVisible,
        }
      })
      return applySnapshotMutation(state, {
        sections: updatedSections,
        theme: current.theme,
      })
    }

    case 'UPDATE_SECTION_CONTENT': {
      const updatedSections = current.sections.map(section => {
        if (section.id !== action.sectionId) return section
        const prevContent = (section.content ?? {}) as Record<string, unknown>
        const nextContent =
          typeof action.contentUpdate === 'function'
            ? action.contentUpdate(prevContent)
            : { ...prevContent, ...action.contentUpdate }
        return {
          ...section,
          content: nextContent,
        }
      })
      return applySnapshotMutation(state, {
        sections: updatedSections,
        theme: current.theme,
      })
    }

    case 'UPDATE_THEME': {
      return applySnapshotMutation(state, {
        sections: current.sections,
        theme: {
          ...current.theme,
          ...action.themeUpdate,
        },
      })
    }

    case 'UNDO': {
      const nextHistory = undoHistory(state.history)
      if (nextHistory === state.history) return state
      return {
        hasUnpublishedEdits: true,
        history: nextHistory,
        updatedAt: new Date(),
      }
    }

    case 'REDO': {
      const nextHistory = redoHistory(state.history)
      if (nextHistory === state.history) return state
      return {
        hasUnpublishedEdits: true,
        history: nextHistory,
        updatedAt: new Date(),
      }
    }

    case 'RESET_FROM_DISCARD': {
      return {
        hasUnpublishedEdits: false,
        history: createHistory(action.snapshot),
        updatedAt: action.updatedAt,
      }
    }

    case 'MARK_PUBLISHED': {
      if (!state.hasUnpublishedEdits) return state
      return {
        ...state,
        hasUnpublishedEdits: false,
      }
    }
  }
}

export function StorefrontEditorRoot({
  categories = [],
  children,
  className,
  initialConfig,
  initialHasDraftChanges = false,
  locale = 'en',
  onDraftChange,
  tenant,
}: StorefrontEditorRootProps) {
  const normalizedInitialSections = useMemo(
    () => normalizeStorefrontBlocks(initialConfig.sections),
    [initialConfig.sections],
  )

  const [draftState, dispatch] = useReducer(editorDraftReducer, undefined, () => ({
    hasUnpublishedEdits: Boolean(initialHasDraftChanges),
    history: createHistory({
      sections: normalizedInitialSections,
      theme: initialConfig.theme ?? {},
    }),
    updatedAt:
      initialConfig.updatedAt instanceof Date
        ? initialConfig.updatedAt
        : new Date(initialConfig.updatedAt ?? 0),
  }))

  const draft: StorefrontConfig = useMemo(
    () => ({
      id: initialConfig.id,
      organizationId: initialConfig.organizationId,
      sections: draftState.history.present.sections,
      status: initialConfig.status,
      theme: draftState.history.present.theme,
      updatedAt: draftState.updatedAt,
    }),
    [
      draftState.history.present.sections,
      draftState.history.present.theme,
      draftState.updatedAt,
      initialConfig.id,
      initialConfig.organizationId,
      initialConfig.status,
    ],
  )

  const normalizedTenant = useMemo(
    () =>
      ({
        ...tenant,
        createdAt:
          tenant.createdAt instanceof Date ? tenant.createdAt : new Date(tenant.createdAt ?? 0),
        domainActiveUntil:
          tenant.domainActiveUntil instanceof Date
            ? tenant.domainActiveUntil
            : tenant.domainActiveUntil
              ? new Date(tenant.domainActiveUntil)
              : null,
        siteActiveUntil:
          tenant.siteActiveUntil instanceof Date
            ? tenant.siteActiveUntil
            : tenant.siteActiveUntil
              ? new Date(tenant.siteActiveUntil)
              : null,
        updatedAt:
          tenant.updatedAt instanceof Date ? tenant.updatedAt : new Date(tenant.updatedAt ?? 0),
      }) as Tenant,
    [tenant],
  )
  const serializedCategories = useMemo(
    () => serializeRecord(categories) as SerializedCategory[],
    [categories],
  )

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(() => {
    return (
      (normalizedInitialSections.find(s => s.region === 'sections') ?? normalizedInitialSections[0])
        ?.id ?? null
    )
  })

  const [activeViewport, setActiveViewport] = useState<ViewportMode>('desktop')
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [isPending, startTransition] = useTransition()
  const [isPublishing, startPublishTransition] = useTransition()
  const [isDiscarding, startDiscardTransition] = useTransition()
  const [publishNotification, setPublishNotification] = useState<string | null>(null)
  const [publishError, setPublishError] = useState<string | null>(null)
  const [discardError, setDiscardError] = useState<string | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const isInitialMount = useRef(true)
  const skipNextAutosaveRef = useRef(false)
  const saveTimeoutRef = useRef<number | null>(null)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const currentSections = draftState.history.present.sections
  const effectiveSelectedSectionId =
    selectedSectionId === null || currentSections.some(section => section.id === selectedSectionId)
      ? selectedSectionId
      : ((currentSections.find(s => s.region === 'sections') ?? currentSections[0])?.id ?? null)
  const selectedSectionIdRef = useRef(effectiveSelectedSectionId)
  selectedSectionIdRef.current = effectiveSelectedSectionId
  const currentSectionsRef = useRef(currentSections)
  currentSectionsRef.current = currentSections
  const dispatchPreviewUpdate = useCallback(
    (payload?: MeracikPreviewUpdatePayload) => {
      const targetWindow = iframeRef.current?.contentWindow
      if (!targetWindow) return

      const updatePayload: MeracikPreviewUpdatePayload = payload ?? {
        sections: draft.sections,
        theme: draft.theme,
      }

      const message: MeracikPreviewUpdateMessage = {
        type: MERACIK_PREVIEW_UPDATE,
        payload: updatePayload,
      }

      const targetOrigin =
        typeof window !== 'undefined' &&
        window.location?.origin &&
        window.location.origin !== 'null'
          ? window.location.origin
          : '*'

      try {
        targetWindow.postMessage(message, targetOrigin)
      } catch {
        // Fallback for unexpected iframe messaging errors
      }
    },
    [draft.sections, draft.theme],
  )

  const dispatchPreviewSelectBlock = useCallback((blockId?: string | null) => {
    const targetWindow = iframeRef.current?.contentWindow
    if (!targetWindow) return

    const message: MeracikPreviewSelectBlockMessage = {
      type: MERACIK_PREVIEW_SELECT_BLOCK,
      payload: {
        blockId: blockId !== undefined ? blockId : selectedSectionIdRef.current,
      },
    }

    const targetOrigin =
      typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
        ? window.location.origin
        : '*'

    try {
      targetWindow.postMessage(message, targetOrigin)
    } catch {
      // Fallback for unexpected iframe messaging errors
    }
  }, [])

  useEffect(() => {
    dispatchPreviewSelectBlock(effectiveSelectedSectionId)
  }, [dispatchPreviewSelectBlock, effectiveSelectedSectionId])

  useEffect(() => {
    function handleMessage(event: MessageEvent<unknown>) {
      if (
        event.origin &&
        typeof window !== 'undefined' &&
        window.location?.origin &&
        event.origin !== window.location.origin &&
        event.origin !== '*'
      ) {
        return
      }
      if (!event.data || typeof event.data !== 'object') return
      const message = event.data as Partial<MeracikPreviewSelectBlockMessage>
      if (message.type !== MERACIK_PREVIEW_SELECT_BLOCK) return
      const payload = message.payload
      if (!payload || typeof payload !== 'object' || !('blockId' in payload)) return

      const nextId = typeof payload.blockId === 'string' ? payload.blockId : null
      if (nextId && !draftRef.current.sections.some(s => s.id === nextId)) {
        return
      }
      if (nextId !== selectedSectionIdRef.current) {
        setSelectedSectionId(nextId)
      }
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [])

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false
      return
    }

    dispatchPreviewUpdate()
    onDraftChange?.(draft)

    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false
      return
    }

    clearTimeout(saveTimeoutRef.current ?? undefined)

    saveTimeoutRef.current = window.setTimeout(() => {
      saveTimeoutRef.current = null
      setSaveStatus('saving')
      startTransition(async () => {
        try {
          const res = await saveStorefrontDraftAction({
            sections: draft.sections,
            theme: draft.theme,
          })
          if (res.success) {
            setSaveStatus('saved')
          } else {
            setSaveStatus('error')
          }
        } catch {
          setSaveStatus('error')
        }
      })
    }, 800)

    return () => {
      clearTimeout(saveTimeoutRef.current ?? undefined)
      saveTimeoutRef.current = null
    }
  }, [draft, dispatchPreviewUpdate, onDraftChange, tenant.id])

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' })
  }, [])

  const redo = useCallback(() => {
    dispatch({ type: 'REDO' })
  }, [])

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      const target = event.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return
      }

      if (!(event.metaKey || event.ctrlKey) || event.altKey) {
        return
      }

      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        undo()
      } else if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
        event.preventDefault()
        redo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [redo, undo])

  const addBlock = useCallback((region: StorefrontRegion, blockType: StorefrontBlockType) => {
    const manifest = getThemeManifest(draftRef.current.theme.layoutId)
    if (!manifest.allowedBlocks[region].includes(blockType)) {
      return
    }
    const blockId = `blk-${blockType.replace(/_/g, '-')}-${crypto.randomUUID().slice(0, 8)}`
    dispatch({ type: 'ADD_BLOCK', blockId, blockType, region })
    setSelectedSectionId(blockId)
  }, [])

  const deleteBlock = useCallback((blockId: string) => {
    const sectionsList = currentSectionsRef.current
    const target = sectionsList.find(s => s.id === blockId)
    if (!target) return

    if (selectedSectionIdRef.current === blockId) {
      const remaining = sectionsList.filter(s => s.id !== blockId)
      const sameRegionRemaining = remaining.filter(s => s.region === target.region)
      const targetRegionList = sectionsList.filter(s => s.region === target.region)
      const oldIdx = targetRegionList.findIndex(s => s.id === blockId)
      const nextInRegion =
        sameRegionRemaining[oldIdx] ?? sameRegionRemaining[oldIdx - 1] ?? sameRegionRemaining[0]
      const nextFallback =
        nextInRegion ?? remaining.find(s => s.region === 'sections') ?? remaining[0] ?? null
      setSelectedSectionId(nextFallback ? nextFallback.id : null)
    }

    dispatch({ type: 'DELETE_BLOCK', blockId })
  }, [])

  const moveSection = useCallback((sectionId: string, direction: 'up' | 'down') => {
    dispatch({ type: 'MOVE_SECTION', direction, sectionId })
  }, [])

  const reorderSections = useCallback((newSections: Array<StorefrontBlock | StorefrontSection>) => {
    dispatch({ type: 'REORDER_SECTIONS', sections: newSections })
  }, [])

  const toggleSectionVisibility = useCallback((sectionId: string, isVisible?: boolean) => {
    dispatch({ type: 'TOGGLE_VISIBILITY', isVisible, sectionId })
  }, [])

  const updateSectionContent = useCallback(
    <T extends Record<string, unknown> = Record<string, unknown>>(
      sectionId: string,
      contentUpdate: Partial<T> | ((prev: T) => T),
    ) => {
      dispatch({
        type: 'UPDATE_SECTION_CONTENT',
        sectionId,
        contentUpdate: contentUpdate as
          | Partial<Record<string, unknown>>
          | ((prev: Record<string, unknown>) => Record<string, unknown>),
      })
    },
    [],
  )

  const updateTheme = useCallback((themeUpdate: Partial<StorefrontTheme>) => {
    dispatch({ type: 'UPDATE_THEME', themeUpdate })
  }, [])

  const discardDraft = useCallback(async () => {
    setDiscardError(null)
    setPublishError(null)
    setPublishNotification(null)

    if (saveTimeoutRef.current !== null) {
      clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = null
    }

    startDiscardTransition(async () => {
      try {
        const res = await discardStorefrontDraftAction()
        if (!res.success) {
          setDiscardError(res.error || 'Failed to discard draft changes')
          return
        }

        const restoredSections = normalizeStorefrontBlocks(res.data.sections)
        const restoredTheme = res.data.theme ?? {}
        const restoredUpdatedAt =
          res.data.updatedAt instanceof Date
            ? res.data.updatedAt
            : new Date(res.data.updatedAt ?? Date.now())

        skipNextAutosaveRef.current = true
        dispatch({
          type: 'RESET_FROM_DISCARD',
          updatedAt: restoredUpdatedAt,
          snapshot: {
            sections: restoredSections,
            theme: restoredTheme,
          },
        })
        setSaveStatus('saved')
        dispatchPreviewUpdate({
          sections: restoredSections,
          theme: restoredTheme,
        })

        const currentSelected = selectedSectionIdRef.current
        if (!currentSelected || !restoredSections.some(s => s.id === currentSelected)) {
          setSelectedSectionId(
            (restoredSections.find(s => s.region === 'sections') ?? restoredSections[0])?.id ??
              null,
          )
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to discard draft changes'
        setDiscardError(msg)
      }
    })
  }, [dispatchPreviewUpdate])

  const publishDraft = useCallback(async () => {
    setPublishNotification(null)
    setPublishError(null)
    setDiscardError(null)

    startPublishTransition(async () => {
      try {
        if (saveTimeoutRef.current !== null) {
          clearTimeout(saveTimeoutRef.current)
          saveTimeoutRef.current = null
        }

        const saveRes = await saveStorefrontDraftAction({
          sections: draftRef.current.sections,
          theme: draftRef.current.theme,
        })
        if (!saveRes.success) {
          setSaveStatus('error')
          setPublishError(saveRes.error || 'Failed to save draft before publishing')
          return
        }
        setSaveStatus('saved')
        const res = await publishStorefrontDraftAction()
        if (res.success) {
          dispatch({ type: 'MARK_PUBLISHED' })
          setPublishNotification('Storefront published successfully')
        } else {
          setPublishError(res.error || 'Failed to publish storefront')
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to publish storefront'
        setPublishError(msg)
      }
    })
  }, [])

  const canUndo = draftState.history.past.length > 0
  const canRedo = draftState.history.future.length > 0
  const hasDraftChanges = normalizedTenant.status === 'draft' || draftState.hasUnpublishedEdits

  const contextValue: StorefrontEditorContextValue = useMemo(
    () => ({
      activeViewport,
      addBlock,
      canRedo,
      canUndo,
      categories: serializedCategories,
      deleteBlock,
      discardDraft,
      discardError,
      dispatchPreviewSelectBlock,
      dispatchPreviewUpdate,
      draft,
      hasDraftChanges,
      iframeRef,
      isDiscarding,
      isPending,
      isPublishing,
      locale,
      moveSection,
      publishDraft,
      publishError,
      publishNotification,
      redo,
      reorderSections,
      saveStatus,
      sections: draftState.history.present.sections,
      selectedBlockId: effectiveSelectedSectionId,
      selectedSectionId: effectiveSelectedSectionId,
      setActiveViewport,
      setPublishNotification,
      setSaveStatus,
      setSelectedBlockId: setSelectedSectionId,
      setSelectedSectionId,
      tenant: normalizedTenant,
      theme: draftState.history.present.theme,
      toggleSectionVisibility,
      undo,
      updateSectionContent,
      updateTheme,
    }),
    [
      activeViewport,
      addBlock,
      canRedo,
      canUndo,
      deleteBlock,
      discardDraft,
      discardError,
      dispatchPreviewSelectBlock,
      dispatchPreviewUpdate,
      draft,
      draftState.history.present.sections,
      draftState.history.present.theme,
      hasDraftChanges,
      isDiscarding,
      isPending,
      isPublishing,
      locale,
      moveSection,
      normalizedTenant,
      publishDraft,
      publishError,
      publishNotification,
      redo,
      reorderSections,
      saveStatus,
      effectiveSelectedSectionId,
      serializedCategories,
      toggleSectionVisibility,
      undo,
      updateSectionContent,
      updateTheme,
    ],
  )

  return (
    <StorefrontEditorContext.Provider value={contextValue}>
      <div className={className} data-slot="storefront-editor-root">
        {children}
      </div>
    </StorefrontEditorContext.Provider>
  )
}
