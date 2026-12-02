import type { StorefrontBlock, StorefrontSection, StorefrontTheme } from '@/db/schema/storefront'

export const MERACIK_PREVIEW_UPDATE = 'MERACIK_PREVIEW_UPDATE' as const

export interface MeracikPreviewUpdatePayload {
  sections?: Array<StorefrontBlock | StorefrontSection>
  theme?: StorefrontTheme
}

export interface MeracikPreviewUpdateMessage {
  payload?: MeracikPreviewUpdatePayload
  type: typeof MERACIK_PREVIEW_UPDATE
}

export const MERACIK_PREVIEW_SELECT_BLOCK = 'MERACIK_PREVIEW_SELECT_BLOCK' as const

export interface MeracikPreviewSelectBlockPayload {
  blockId: string | null
}

export interface MeracikPreviewSelectBlockMessage {
  payload: MeracikPreviewSelectBlockPayload
  type: typeof MERACIK_PREVIEW_SELECT_BLOCK
}
