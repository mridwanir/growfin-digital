'use client'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type { StorefrontBlockType } from '../types'
import type { Serializable } from '../utils/serialization'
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
import { serializeRecord } from '../utils/serialization'
import { MERACIK_PREVIEW_SELECT_BLOCK, MERACIK_PREVIEW_UPDATE } from './preview-protocol'

export interface StorefrontPreviewClientProps {
  categories?: (Category | Serializable<Category>)[]
  config: StorefrontConfig | Serializable<StorefrontConfig>
  products?: (ProductWithVariants | Serializable<ProductWithVariants>)[]
  tenant: Tenant | Serializable<Tenant>
  chrome?: StorefrontChromeLabels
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
  const [config, setConfig] = useState<StorefrontConfig>(() => ({
    ...initialConfig,
    updatedAt:
      initialConfig.updatedAt instanceof Date
        ? initialConfig.updatedAt
        : new Date(initialConfig.updatedAt ?? 0),
  }))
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
        ...(payload.sections !== undefined ? { sections: payload.sections } : {}),
      }))
    }

    window.addEventListener('message', handleMessage)
    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [])

  function handleSelectBlock(blockId: string) {
    setSelectedBlockId(blockId)
    if (typeof window === 'undefined' || !window.parent) return

    const selectMessage: MeracikPreviewSelectBlockMessage = {
      type: MERACIK_PREVIEW_SELECT_BLOCK,
      payload: { blockId },
    }
    const targetOrigin =
      window.location?.origin && window.location.origin !== 'null' ? window.location.origin : '*'
    try {
      window.parent.postMessage(selectMessage, targetOrigin)
    } catch {
      // Fallback for unexpected iframe messaging errors
    }
  }

  const serializedTenant = serializeRecord(tenant)
  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
  const headerNavVisible = hasVisibleHeaderNav(config)

  return (
    <StorefrontIntent.Root
      chrome={chrome}
      hasVisibleHeaderNav={headerNavVisible}
      locale={locale}
      tenant={serializedTenant}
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
        categories={categories as Category[]}
        chrome={chrome}
        config={config}
        locale={locale}
        products={products as ProductWithVariants[]}
        selectedBlockId={selectedBlockId}
        tenant={serializedTenant}
        onSelectBlock={handleSelectBlock}
      >
        <StorefrontIntent.FloatingSafetyTrigger />
        <StorefrontIntent.CustomizationModal />
        <StorefrontIntent.Sheet />
        {!entitlements.capabilities.removeBranding && (
          <MeracikWatermark labels={chrome?.watermark} />
        )}
      </RoastCraftRenderer>
    </StorefrontIntent.Root>
  )
}
