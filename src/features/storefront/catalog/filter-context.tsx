'use client'

import { createContext, useContext } from 'react'

export interface StorefrontCatalogFilterContextValue {
  activeCategory: string
  setActiveCategory: (category: string) => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  resetFilters: () => void
}

export const StorefrontCatalogFilterContext =
  createContext<StorefrontCatalogFilterContextValue | null>(null)

export function useStorefrontCatalogFilter(): StorefrontCatalogFilterContextValue {
  const context = useContext(StorefrontCatalogFilterContext)
  if (!context) {
    throw new Error(
      'useStorefrontCatalogFilter must be used within a StorefrontCatalogFilterProvider component',
    )
  }
  return context
}

export function useOptionalStorefrontCatalogFilter(): StorefrontCatalogFilterContextValue | null {
  return useContext(StorefrontCatalogFilterContext)
}
