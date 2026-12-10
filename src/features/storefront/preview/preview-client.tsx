'use client'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type { StorefrontBlockType } from '../types'
import type {
  MeracikPreviewSelectBlockMessage,
  MeracikPreviewUpdateMessage,
} from './preview-protocol'
import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { useEffect, useState } from 'react'

import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'

import { hasVisibleHeaderNav, RoastCraftRenderer } from '../engine'
import { StorefrontIntent } from '../intent'
import { MeracikWatermark } from '../sections/watermark'
import {
  getTrustedPreviewOrigin,
  isTrustedPreviewMessage,
  MERACIK_PREVIEW_SELECT_BLOCK,
  MERACIK_PREVIEW_UPDATE,
} from './preview-protocol'

export interface StorefrontPreviewClientProps {
  categories?: Category[]
  config: StorefrontConfig
  products?: ProductWithVariants[]
  tenant: Tenant
  chrome: StorefrontChromeLabels
  locale?: AppLocale
  blockLabels?: Partial<Record<StorefrontBlockType, string>>
}

export function StorefrontPreviewClient({
  blockLabels,
  categories = [],
  chrome,
  config: initialConfig,
  locale,
  products = [],
  tenant,
}: StorefrontPreviewClientProps) {
  const [config, setConfig] = useState<StorefrontConfig>(() => initialConfig)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const isInIframe =
    typeof window === 'undefined'
      ? true
      : (() => {
          try {
            return window.self !== window.top
          } catch {
            return true
          }
        })()

  useEffect(() => {
    function handleMessage(event: MessageEvent<unknown>) {
      const expectedSource = isInIframe && typeof window !== 'undefined' ? window.parent : null
      if (!isTrustedPreviewMessage(event, expectedSource)) {
        return
      }

      if (!event.data || typeof event.data !== 'object') return
      const rawMessage = event.data as { type?: unknown; payload?: unknown }

      if (rawMessage.type === MERACIK_PREVIEW_SELECT_BLOCK) {
        const payload = rawMessage.payload as
          | Partial<MeracikPreviewSelectBlockMessage['payload']>
          | undefined
        if (payload && typeof payload === 'object' && 'blockId' in payload) {
          setSelectedBlockId(typeof payload.blockId === 'string' ? payload.blockId : null)
        }
        return
      }

      if (rawMessage.type !== MERACIK_PREVIEW_UPDATE) return

      const payload = (rawMessage as Partial<MeracikPreviewUpdateMessage>).payload
      if (!payload || typeof payload !== 'object') return

      setConfig(prev => ({
        ...prev,
        ...(payload.theme !== undefined
          ? {
              theme:
                typeof payload.theme === 'object' && payload.theme !== null
                  ? { ...prev.theme, ...payload.theme }
                  : payload.theme,
            }
          : {}),
        ...(payload.blocks !== undefined ? { blocks: payload.blocks } : {}),
      }))
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [isInIframe])

  function handleSelectBlock(blockId: string) {
    setSelectedBlockId(blockId)
    if (!isInIframe || typeof window === 'undefined' || !window.parent) return
    const selectMessage: MeracikPreviewSelectBlockMessage = {
      type: MERACIK_PREVIEW_SELECT_BLOCK,
      payload: { blockId },
    }
    const targetOrigin = getTrustedPreviewOrigin()
    if (!targetOrigin) return

    try {
      window.parent.postMessage(selectMessage, targetOrigin)
    } catch {
      // Fallback for unexpected iframe messaging errors
    }
  }

  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
  const headerNavVisible = hasVisibleHeaderNav(config)

  return (
    <StorefrontIntent.Root
      chrome={chrome}
      hasVisibleHeaderNav={headerNavVisible}
      locale={locale}
      tenant={tenant}
      theme={config.theme}
    >
      {!isInIframe && (
        <aside
          aria-label="Editor canvas preview notice"
          className="border-separator bg-sunken text-secondary border-b px-4 py-2 text-center text-xs font-medium"
          data-slot="preview-frame-isolation-notice"
        >
          Storefront preview is intended to be viewed within the editor canvas.
        </aside>
      )}
      <RoastCraftRenderer
        blockLabels={blockLabels}
        categories={categories}
        chrome={chrome}
        config={config}
        locale={locale}
        products={products}
        selectedBlockId={selectedBlockId}
        tenant={tenant}
        onSelectBlock={handleSelectBlock}
      >
        <StorefrontIntent.FloatingSafetyTrigger />
        <StorefrontIntent.CustomizationModal />
        <StorefrontIntent.Sheet />
        {!entitlements.capabilities.features.removeWatermark && (
          <MeracikWatermark labels={chrome.watermark} />
        )}
      </RoastCraftRenderer>
    </StorefrontIntent.Root>
  )
}
