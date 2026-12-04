'use client'

import type { EditorStore, EditorStoreState, SaveStatus, ViewportMode } from './store'
import type { StorefrontBlock } from '@/features/storefront'

import { createContext, use } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

export type { SaveStatus, ViewportMode }

export const StorefrontEditorStoreContext = createContext<EditorStore | null>(null)

export function useEditorStoreApi(): EditorStore {
  const store = use(StorefrontEditorStoreContext)
  if (!store) {
    throw new Error('useEditorStoreApi must be used within a StorefrontEditor.Root')
  }
  return store
}

export function useEditorStore<T>(selector: (state: EditorStoreState) => T): T {
  const store = useEditorStoreApi()
  return useStore(store, selector)
}

export function useEditorActions() {
  return useEditorStore(
    useShallow(state => ({
      addBlock: state.addBlock,
      deleteBlock: state.deleteBlock,
      discardDraft: state.discardDraft,
      dispatchPreviewSelectBlock: state.dispatchPreviewSelectBlock,
      dispatchPreviewUpdate: state.dispatchPreviewUpdate,
      moveBlock: state.moveBlock,
      publishDraft: state.publishDraft,
      redo: state.redo,
      reorderBlocks: state.reorderBlocks,
      setActiveViewport: state.setActiveViewport,
      setPreviewIframe: state.setPreviewIframe,
      setPublishNotification: state.setPublishNotification,
      setSaveStatus: state.setSaveStatus,
      setSelectedBlockId: state.setSelectedBlockId,
      toggleBlockVisibility: state.toggleBlockVisibility,
      undo: state.undo,
      updateBlockContent: state.updateBlockContent,
      updateTheme: state.updateTheme,
    })),
  )
}

export function useSelectedBlock(): StorefrontBlock | undefined {
  return useEditorStore(state =>
    state.selectedBlockId
      ? state.sections.find(block => block.id === state.selectedBlockId)
      : undefined,
  )
}

export function useEditorViewport() {
  return useEditorStore(
    useShallow(state => ({
      activeViewport: state.activeViewport,
      setActiveViewport: state.setActiveViewport,
    })),
  )
}

export function useEditorSaveStatus() {
  return useEditorStore(
    useShallow(state => ({
      discardError: state.discardError,
      hasDraftChanges: state.tenant.status === 'draft' || state.hasUnpublishedEdits,
      isDiscarding: state.isDiscarding,
      isPublishing: state.isPublishing,
      publishError: state.publishError,
      publishNotification: state.publishNotification,
      saveStatus: state.saveStatus,
    })),
  )
}

export function useEditorHistoryStatus() {
  return useEditorStore(
    useShallow(state => ({
      canRedo: state.history.future.length > 0,
      canUndo: state.history.past.length > 0,
    })),
  )
}
