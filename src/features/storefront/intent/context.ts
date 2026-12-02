'use client'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type { SerializedProduct } from '../types'
import type { FulfillmentMode } from '../utils/fulfillment'
import type { TransactionIntentAdapter } from './adapter'
import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { ThemeConfig } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { createContext, useContext } from 'react'

export interface StorefrontIntentTenant {
  id?: string
  name: string
  brandingContent?: Record<string, unknown> | null
  defaultLocale?: AppLocale | string | null
  businessType?: BusinessType | null
  category?: string | null
  phone?: string | null
  slug?: string
  themeConfig?: ThemeConfig | Record<string, unknown> | null
  transactionIntent?: TransactionIntent | null
  waNumber?: string | null
  [key: string]: unknown
}

export interface StorefrontIntentContextValue {
  adapter: TransactionIntentAdapter
  chrome: StorefrontChromeLabels
  customizingProduct: SerializedProduct | ProductWithVariants | null
  fulfillmentModes: ReadonlyArray<FulfillmentMode>
  hasVisibleHeaderNav: boolean
  isSheetOpen: boolean
  locale?: AppLocale
  setCustomizingProduct: (product: SerializedProduct | ProductWithVariants | null) => void
  setSheetOpen: (open: boolean) => void
  tenant: StorefrontIntentTenant
  transactionIntent: TransactionIntent
  waNumber: string
  whatsappValid: boolean
}

export const StorefrontIntentContext = createContext<StorefrontIntentContextValue | null>(null)

export function useStorefrontIntent(): StorefrontIntentContextValue {
  const context = useContext(StorefrontIntentContext)
  if (!context) {
    throw new Error('useStorefrontIntent must be used within StorefrontIntent.Root')
  }
  return context
}

export function useOptionalStorefrontIntent(): StorefrontIntentContextValue | null {
  return useContext(StorefrontIntentContext)
}
