'use client'

import type { ProductFeatureAccess } from './feature-access'

import { createContext, use } from 'react'

import { DEFAULT_PRODUCT_FEATURE_ACCESS } from './feature-access'

const ProductFeatureAccessContext = createContext<ProductFeatureAccess>(
  DEFAULT_PRODUCT_FEATURE_ACCESS,
)

export const ProductFeatureAccessProvider = ProductFeatureAccessContext.Provider

export function useProductFeatureAccess(): ProductFeatureAccess {
  return use(ProductFeatureAccessContext)
}

export function useIsFeatureLocked(feature: 'marketplaceCatalog' | 'promo'): boolean {
  return useProductFeatureAccess()[feature] === 'locked'
}
