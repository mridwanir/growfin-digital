'use client'

import type { RefObject } from 'react'

import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig, StorefrontSection, StorefrontTheme } from '@/db/schema/storefront'
import type {
  MeracikPreviewUpdatePayload,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontRegion,
} from '@/features/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { createContext, use } from 'react'

export type ViewportMode = 'desktop' | 'mobile'
export type SaveStatus = 'idle' | 'saved' | 'saving' | 'error'

export interface StorefrontEditorContextValue {
  addBlock: (region: StorefrontRegion, type: StorefrontBlockType) => void
  activeViewport: ViewportMode
  canRedo: boolean
  canUndo: boolean
  categories: Category[]
  deleteBlock: (blockId: string) => void
  discardDraft: () => Promise<void>
  discardError: string | null
  dispatchPreviewUpdate: (payload?: MeracikPreviewUpdatePayload) => void
  dispatchPreviewSelectBlock: (blockId?: string | null) => void
  draft: StorefrontConfig
  hasDraftChanges: boolean
  iframeRef: RefObject<HTMLIFrameElement | null>
  isDiscarding: boolean
  isPending: boolean
  isPublishing: boolean
  locale: AppLocale
  moveSection: (sectionId: string, direction: 'up' | 'down') => void
  publishDraft: () => Promise<void>
  publishError: string | null
  publishNotification: string | null
  redo: () => void
  reorderSections: (newSections: Array<StorefrontBlock | StorefrontSection>) => void
  saveStatus: SaveStatus
  selectedBlockId: string | null
  sections: StorefrontBlock[]
  selectedSectionId: string | null
  setActiveViewport: (viewport: ViewportMode) => void
  setPublishNotification: (notification: string | null) => void
  setSelectedBlockId: (id: string | null) => void
  setSaveStatus: (status: SaveStatus) => void
  setSelectedSectionId: (id: string | null) => void
  tenant: Tenant
  theme: StorefrontTheme
  toggleSectionVisibility: (sectionId: string, isVisible?: boolean) => void
  undo: () => void
  updateSectionContent: <T extends Record<string, unknown> = Record<string, unknown>>(
    sectionId: string,
    content: Partial<T> | ((prev: T) => T),
  ) => void
  updateTheme: (theme: Partial<StorefrontTheme>) => void
}

export const StorefrontEditorContext = createContext<StorefrontEditorContextValue | null>(null)

export function useStorefrontEditor(): StorefrontEditorContextValue {
  const context = use(StorefrontEditorContext)
  if (!context) {
    throw new Error('useStorefrontEditor must be used within a StorefrontEditor.Root')
  }
  return context
}
