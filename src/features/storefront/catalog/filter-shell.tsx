'use client'

import type { ReactNode } from 'react'

import type { StorefrontCatalogLabels, StorefrontChromeLabels } from '../i18n'
import type { ProductCatalogContextValue } from './types'
import type { Category } from '@/db/schema/catalog'

import { cn } from 'cn'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'

import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { ProductCatalogCategoryBar } from './category-bar'
import { ProductCatalogContext } from './context'
import { ProductCatalogEmpty } from './empty'
import { useOptionalStorefrontCatalogFilter } from './filter-context'
import { ProductCatalogSearchInput } from './search-input'

export interface CatalogFilterShellProps {
  categories: Category[]
  labels?: Partial<StorefrontCatalogLabels> | Partial<StorefrontChromeLabels['catalog']>
  showCategoryBar?: boolean
  showSearch?: boolean
  searchPlaceholder?: string
  scopeCategoryId?: string | null
  instanceId?: string
  initialCount?: number
  className?: string
  children: ReactNode
}

function resolveCategoryMatchTarget(
  activeCategory: string,
  categories: Category[],
  allCategoryLabel: string,
  scopeCategoryId?: string | null,
): string | null {
  if (scopeCategoryId) {
    return scopeCategoryId
  }

  if (
    !activeCategory ||
    activeCategory === 'all' ||
    activeCategory.toLowerCase() === allCategoryLabel.toLowerCase()
  ) {
    return null
  }

  const normalized = activeCategory.toLowerCase()
  const matched = categories.find(
    category =>
      category.id === activeCategory ||
      category.slug === activeCategory ||
      category.name.toLowerCase() === normalized,
  )

  return matched ? matched.id : activeCategory
}

export function CatalogFilterShell({
  categories,
  labels,
  showCategoryBar = true,
  showSearch = true,
  searchPlaceholder,
  scopeCategoryId,
  instanceId,
  initialCount = 1,
  className,
  children,
}: CatalogFilterShellProps) {
  const generatedId = useId()
  const sharedFilterContext = useOptionalStorefrontCatalogFilter()
  const resolvedLabels = useMemo(() => ({ ...DEFAULT_CATALOG_LABELS, ...labels }), [labels])
  const resolvedScopeId = scopeCategoryId?.trim() || null
  const useSharedFilter = !resolvedScopeId && sharedFilterContext !== null

  const [localActiveCategory, setLocalActiveCategory] = useState<string>(resolvedScopeId ?? 'all')
  const [localSearchQuery, setLocalSearchQuery] = useState<string>('')
  const [visibleCount, setVisibleCount] = useState<number>(initialCount)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const activeCategory = resolvedScopeId
    ? resolvedScopeId
    : useSharedFilter
      ? sharedFilterContext.activeCategory
      : localActiveCategory

  const searchQuery = useSharedFilter ? sharedFilterContext.searchQuery : localSearchQuery

  const setActiveCategory = useCallback(
    (category: string) => {
      if (resolvedScopeId) {
        return
      }
      if (useSharedFilter) {
        sharedFilterContext.setActiveCategory(category || 'all')
        return
      }
      setLocalActiveCategory(category || 'all')
    },
    [resolvedScopeId, sharedFilterContext, useSharedFilter],
  )

  const setSearchQuery = useCallback(
    (query: string) => {
      if (useSharedFilter) {
        sharedFilterContext.setSearchQuery(query)
        return
      }
      setLocalSearchQuery(query)
    },
    [sharedFilterContext, useSharedFilter],
  )

  const resetFilters = useCallback(() => {
    if (useSharedFilter) {
      sharedFilterContext.resetFilters()
      return
    }
    setLocalActiveCategory(resolvedScopeId ?? 'all')
    setLocalSearchQuery('')
  }, [resolvedScopeId, sharedFilterContext, useSharedFilter])

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }

    const cards = container.querySelectorAll<HTMLElement>('[data-catalog-card]')
    const trimmedQuery = searchQuery.trim().toLowerCase()
    const targetCategoryId = resolveCategoryMatchTarget(
      activeCategory,
      categories,
      resolvedLabels.allCategory,
      resolvedScopeId,
    )

    let nextVisibleCount = 0

    for (const card of cards) {
      const cardCategoryId = card.dataset.categoryId ?? ''
      const cardSearchText = (card.dataset.searchText ?? '').toLowerCase()

      const matchesCategory = targetCategoryId === null || cardCategoryId === targetCategoryId
      const matchesSearch = !trimmedQuery || cardSearchText.includes(trimmedQuery)
      const isVisible = matchesCategory && matchesSearch

      card.hidden = !isVisible
      card.classList.toggle('hidden', !isVisible)
      card.style.display = isVisible ? '' : 'none'
      if (isVisible) {
        card.removeAttribute('aria-hidden')
        nextVisibleCount += 1
      } else {
        card.setAttribute('aria-hidden', 'true')
      }
    }

    setVisibleCount(nextVisibleCount)
  }, [activeCategory, categories, resolvedLabels.allCategory, resolvedScopeId, searchQuery])

  const contextValue = useMemo<ProductCatalogContextValue>(
    () => ({
      activeCategory: resolvedScopeId ?? activeCategory,
      allCategoryLabel: resolvedLabels.allCategory,
      categories: categories as Category[],
      filteredProducts: [],
      hasItems: visibleCount > 0,
      isEmpty: visibleCount === 0,
      products: [],
      resetFilters,
      searchQuery,
      setActiveCategory,
      setSearchQuery,
    }),
    [
      activeCategory,
      categories,
      resetFilters,
      resolvedLabels.allCategory,
      resolvedScopeId,
      searchQuery,
      setActiveCategory,
      setSearchQuery,
      visibleCount,
    ],
  )

  const shouldShowCategoryBar = showCategoryBar !== false && !resolvedScopeId
  const searchInputId = `catalog-search-${instanceId ?? generatedId}`
  const resolvedPlaceholder = searchPlaceholder?.trim() || resolvedLabels.searchPlaceholder

  return (
    <ProductCatalogContext.Provider value={contextValue}>
      <div
        className={cn('w-full', className)}
        data-category-scope={resolvedScopeId ?? undefined}
        data-slot="catalog-filter-shell"
      >
        {(showSearch !== false || shouldShowCategoryBar) && (
          <div className="mb-6 flex flex-col gap-4">
            {showSearch !== false && (
              <ProductCatalogSearchInput
                className="max-w-sm"
                clearSearchLabel={resolvedLabels.clearSearch}
                id={searchInputId}
                placeholder={resolvedPlaceholder}
              />
            )}
            {shouldShowCategoryBar && (
              <ProductCatalogCategoryBar
                allLabel={resolvedLabels.allCategory}
                ariaLabel={resolvedLabels.categoryFilterAriaLabel}
                variant="pills"
              />
            )}
          </div>
        )}

        <div ref={containerRef} data-slot="catalog-filter-slots">
          {children}
        </div>

        <ProductCatalogEmpty
          actionLabel={resolvedLabels.emptyAction}
          className="mt-6"
          description={resolvedLabels.emptyDescription}
          title={resolvedLabels.emptyTitle}
        />
      </div>
    </ProductCatalogContext.Provider>
  )
}
