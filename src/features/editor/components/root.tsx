'use client'

import type { ReactNode } from 'react'

import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig } from '@/db/schema/storefront'
import type { MeracikPreviewSelectBlockMessage } from '@/features/storefront'

import { useEffect, useLayoutEffect, useState } from 'react'

import { isTrustedPreviewMessage, MERACIK_PREVIEW_SELECT_BLOCK } from '@/features/storefront'

import { StorefrontEditorStoreContext } from './context'
import { createEditorStore } from './store'

export interface StorefrontEditorRootProps {
  categories?: Category[]
  children: ReactNode
  className?: string
  initialConfig: StorefrontConfig
  initialHasDraftChanges?: boolean
  tenant: Tenant
}

export function StorefrontEditorRoot({
  categories = [],
  children,
  className,
  initialConfig,
  initialHasDraftChanges = false,
  tenant,
}: StorefrontEditorRootProps) {
  // oxlint-disable-next-line react/hook-use-state -- provider-scoped Zustand StoreApi is created once per mounted boundary
  const [store] = useState(() =>
    createEditorStore({
      categories,
      initialConfig,
      initialHasDraftChanges,
      tenant,
    }),
  )

  useEffect(() => {
    store.getState().syncExternalProps({ categories, tenant })
  }, [categories, store, tenant])

  useEffect(() => {
    const state = store.getState()
    state.dispatchPreviewSelectBlock(state.selectedBlockId)

    const unsubscribe = store.subscribe((nextState, prevState) => {
      if (nextState.sections !== prevState.sections || nextState.theme !== prevState.theme) {
        nextState.dispatchPreviewUpdate({
          sections: nextState.sections,
          theme: nextState.theme,
        })
      }
      if (nextState.selectedBlockId !== prevState.selectedBlockId) {
        nextState.dispatchPreviewSelectBlock(nextState.selectedBlockId)
      }
    })

    return unsubscribe
  }, [store])

  useLayoutEffect(() => {
    return () => {
      store.getState().flushPendingAutosave()
    }
  }, [store])

  useEffect(() => {
    function handleMessage(event: MessageEvent<unknown>) {
      const iframeWindow = store.getState().getPreviewWindow()
      if (!isTrustedPreviewMessage(event, iframeWindow)) {
        return
      }
      if (!event.data || typeof event.data !== 'object') return
      const message = event.data as Partial<MeracikPreviewSelectBlockMessage>
      if (message.type !== MERACIK_PREVIEW_SELECT_BLOCK) return
      const payload = message.payload
      if (!payload || typeof payload !== 'object' || !('blockId' in payload)) return

      const nextId = typeof payload.blockId === 'string' ? payload.blockId : null
      const currentState = store.getState()
      if (nextId && !currentState.sections.some(b => b.id === nextId)) {
        return
      }
      if (nextId !== currentState.selectedBlockId) {
        currentState.setSelectedBlockId(nextId)
      }
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [store])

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
        store.getState().undo()
      } else if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
        event.preventDefault()
        store.getState().redo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [store])

  return (
    <StorefrontEditorStoreContext.Provider value={store}>
      <div className={className} data-slot="storefront-editor-root">
        {children}
      </div>
    </StorefrontEditorStoreContext.Provider>
  )
}
