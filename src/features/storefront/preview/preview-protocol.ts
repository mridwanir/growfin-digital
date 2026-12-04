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

export function resolveTrustedPreviewOrigin(origin: string | null | undefined): string | null {
  if (typeof origin !== 'string' || origin.length === 0 || origin === 'null') {
    return null
  }
  return origin
}

export function getTrustedPreviewOrigin(): string | null {
  if (typeof window === 'undefined') return null
  return resolveTrustedPreviewOrigin(window.location?.origin)
}

export function isTrustedPreviewMessage(
  event: Pick<MessageEvent<unknown>, 'origin' | 'source'>,
  expectedSource: MessageEventSource | null | undefined,
): boolean {
  const expectedOrigin = getTrustedPreviewOrigin()
  if (!expectedOrigin || event.origin !== expectedOrigin) {
    return false
  }
  if (!expectedSource || event.source !== expectedSource) {
    return false
  }
  return true
}
