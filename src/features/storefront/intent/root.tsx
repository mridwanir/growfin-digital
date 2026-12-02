'use client'

import type { ReactNode } from 'react'

import type { CartStore } from '../cart'
import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type { SerializedProduct } from '../types'
import type { StorefrontIntentContextValue, StorefrontIntentTenant } from './context'
import type { ThemeConfig } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { useMemo, useState } from 'react'

import { StorefrontCartProvider } from '../cart'
import { resolveStorefrontChromeLabels } from '../i18n'
import { resolveFulfillmentModes } from '../utils/fulfillment'
import { resolveTenantWhatsAppNumber } from '../utils/whatsapp-client'
import { getTransactionIntentAdapter } from './adapter'
import { StorefrontIntentContext } from './context'

export interface StorefrontIntentRootProps {
  children?: ReactNode
  chrome?: Partial<StorefrontChromeLabels>
  hasVisibleHeaderNav?: boolean
  initialStore?: CartStore
  locale?: AppLocale
  tenant: StorefrontIntentTenant
}

export function StorefrontIntentRoot({
  children,
  chrome,
  hasVisibleHeaderNav = true,
  initialStore,
  locale,
  tenant,
}: StorefrontIntentRootProps) {
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [customizingProduct, setCustomizingProduct] = useState<
    SerializedProduct | ProductWithVariants | null
  >(null)

  const tenantId = tenant.id || 'default'
  const waNumber = resolveTenantWhatsAppNumber(tenant)
  const whatsappValid = Boolean(waNumber)
  const resolvedLocale: AppLocale | undefined =
    locale ??
    (tenant.defaultLocale === 'en' ? 'en' : tenant.defaultLocale === 'id' ? 'id' : undefined)
  const resolvedChrome = useMemo(
    () => resolveStorefrontChromeLabels(resolvedLocale, chrome),
    [chrome, resolvedLocale],
  )
  const themeConfig =
    tenant && typeof tenant === 'object' && 'themeConfig' in tenant
      ? (tenant.themeConfig as ThemeConfig | Record<string, unknown> | null | undefined)
      : undefined
  const fulfillmentModes = useMemo(
    () =>
      resolveFulfillmentModes(
        { businessType: tenant.businessType, category: tenant.category },
        themeConfig,
      ),
    [tenant.businessType, tenant.category, themeConfig],
  )
  const transactionIntent = tenant.transactionIntent ?? 'direct_order'
  const adapter = useMemo(() => getTransactionIntentAdapter(transactionIntent), [transactionIntent])

  const value = useMemo<StorefrontIntentContextValue>(
    () => ({
      adapter,
      chrome: resolvedChrome,
      customizingProduct,
      fulfillmentModes,
      hasVisibleHeaderNav,
      isSheetOpen,
      locale: resolvedLocale,
      setCustomizingProduct,
      setSheetOpen: setIsSheetOpen,
      tenant,
      transactionIntent,
      waNumber,
      whatsappValid,
    }),
    [
      adapter,
      customizingProduct,
      fulfillmentModes,
      hasVisibleHeaderNav,
      isSheetOpen,
      resolvedChrome,
      resolvedLocale,
      tenant,
      transactionIntent,
      waNumber,
      whatsappValid,
    ],
  )

  return (
    <StorefrontCartProvider initialStore={initialStore} tenantId={tenantId}>
      <StorefrontIntentContext.Provider value={value}>{children}</StorefrontIntentContext.Provider>
    </StorefrontCartProvider>
  )
}
