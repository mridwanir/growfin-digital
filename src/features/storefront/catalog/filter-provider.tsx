'use client'

import type { ReactNode } from 'react'

import type { StorefrontCatalogFilterContextValue } from './filter-context'

import { useCallback, useMemo, useState } from 'react'

import { StorefrontCatalogFilterContext } from './filter-context'

export interface StorefrontCatalogFilterProviderProps {
  children: ReactNode
}

export function StorefrontCatalogFilterProvider({
  children,
}: StorefrontCatalogFilterProviderProps) {
  const [activeCategory, setActiveCategory] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')

  const handleSetActiveCategory = useCallback((category: string) => {
    setActiveCategory(category || 'all')
  }, [])

  const resetFilters = useCallback(() => {
    setActiveCategory('all')
    setSearchQuery('')
  }, [])

  const value = useMemo<StorefrontCatalogFilterContextValue>(
    () => ({
      activeCategory,
      resetFilters,
      searchQuery,
      setActiveCategory: handleSetActiveCategory,
      setSearchQuery,
    }),
    [activeCategory, handleSetActiveCategory, resetFilters, searchQuery],
  )

  return (
    <StorefrontCatalogFilterContext.Provider value={value}>
      {children}
    </StorefrontCatalogFilterContext.Provider>
  )
}
