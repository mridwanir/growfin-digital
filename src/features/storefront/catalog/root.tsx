'use client'

import type {
  ProductCatalogContextValue,
  ProductCatalogRootProps,
  ProductWithVariants,
} from './types'
import type { Category } from '@/db/schema/catalog'

import { useCallback, useMemo, useState } from 'react'

import { trackEvent } from '@/features/analytics'

import { useOptionalCartActions } from '../cart'
import { ProductCatalogContext } from './context'

function matchesCategoryFilter(
  product: ProductWithVariants,
  activeCategory: string,
  categories: Category[],
  allCategoryLabel: string,
): boolean {
  const isAllCategory =
    !activeCategory ||
    activeCategory === 'all' ||
    activeCategory.toLowerCase() === allCategoryLabel.toLowerCase()

  if (isAllCategory) return true

  if (product.categoryId === activeCategory) return true

  const normalizedActive = activeCategory.toLowerCase()
  const matchedCategory = categories.find(
    c =>
      c.id === activeCategory ||
      c.slug === activeCategory ||
      c.name.toLowerCase() === normalizedActive,
  )
  if (matchedCategory && product.categoryId === matchedCategory.id) return true

  const nested = product.category
  if (!nested) return false

  return (
    nested.id === activeCategory ||
    nested.slug === activeCategory ||
    nested.name.toLowerCase() === normalizedActive
  )
}
export function ProductCatalogRoot({
  products,
  categories = [],
  activeCategory: controlledCategory,
  defaultCategory = 'all',
  onCategoryChange,
  searchQuery: controlledSearch,
  defaultSearchQuery = '',
  onSearchQueryChange,
  onAddToCart: explicitOnAddToCart,
  onSelect: explicitOnSelect,
  allCategoryLabel = 'Semua',
  className,
  tenantSlug,
  children,
}: ProductCatalogRootProps) {
  const [internalCategory, setInternalCategory] = useState<string>(defaultCategory)
  const [internalSearch, setInternalSearch] = useState<string>(defaultSearchQuery)

  const activeCategory = controlledCategory !== undefined ? controlledCategory : internalCategory
  const searchQuery = controlledSearch !== undefined ? controlledSearch : internalSearch
  const cartActions = useOptionalCartActions()

  const defaultOnAddToCart = useCallback(
    (product: ProductWithVariants) => {
      trackEvent(
        'product_click',
        {
          categoryId: product.categoryId ?? null,
          productId: product.id,
        },
        tenantSlug,
      )
      trackEvent(
        'cart_add',
        {
          categoryId: product.categoryId ?? null,
          productId: product.id,
          quantity: 1,
        },
        tenantSlug,
      )
      if (cartActions) {
        cartActions.addItem({
          name: product.name,
          basePrice: product.basePrice,
          productId: product.id,
          quantity: 1,
        })
      } else if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('growfin:add-to-cart', { detail: product }))
      }
    },
    [cartActions, tenantSlug],
  )

  const defaultOnSelect = useCallback(
    (product: ProductWithVariants) => {
      trackEvent(
        'product_click',
        {
          categoryId: product.categoryId ?? null,
          productId: product.id,
        },
        tenantSlug,
      )
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('growfin:select-product', { detail: product }))
      }
    },
    [tenantSlug],
  )

  const onAddToCart = explicitOnAddToCart ?? defaultOnAddToCart
  const onSelect = explicitOnSelect ?? defaultOnSelect

  const setActiveCategory = useCallback(
    (cat: string) => {
      if (controlledCategory === undefined) {
        setInternalCategory(cat)
      }
      onCategoryChange?.(cat)
    },
    [controlledCategory, onCategoryChange],
  )

  const setSearchQuery = useCallback(
    (query: string) => {
      if (controlledSearch === undefined) {
        setInternalSearch(query)
      }
      onSearchQueryChange?.(query)
    },
    [controlledSearch, onSearchQueryChange],
  )

  const resetFilters = useCallback(() => {
    setActiveCategory('all')
    setSearchQuery('')
  }, [setActiveCategory, setSearchQuery])

  const filteredProducts = useMemo<ProductWithVariants[]>(() => {
    return products.filter(product => {
      // 1. Non-active product exclusion
      if (product.status !== undefined && product.status !== 'active') {
        return false
      }

      // 2. Category filtering
      if (!matchesCategoryFilter(product, activeCategory, categories, allCategoryLabel)) {
        return false
      }

      // 3. Search query filtering
      const trimmedQuery = searchQuery.trim().toLowerCase()
      if (trimmedQuery) {
        const nameMatches = product.name.toLowerCase().includes(trimmedQuery)
        const descMatches = product.description
          ? product.description.toLowerCase().includes(trimmedQuery)
          : false

        if (!nameMatches && !descMatches) {
          return false
        }
      }

      return true
    })
  }, [products, categories, activeCategory, searchQuery, allCategoryLabel])

  const contextValue: ProductCatalogContextValue = useMemo(
    () => ({
      activeCategory,
      allCategoryLabel,
      categories,
      filteredProducts,
      hasItems: filteredProducts.length > 0,
      isEmpty: filteredProducts.length === 0,
      products,
      resetFilters,
      searchQuery,
      setActiveCategory,
      setSearchQuery,
      onAddToCart,
      onSelect,
    }),
    [
      activeCategory,
      allCategoryLabel,
      categories,
      filteredProducts,
      onAddToCart,
      onSelect,
      products,
      resetFilters,
      searchQuery,
      setActiveCategory,
      setSearchQuery,
    ],
  )

  const content = typeof children === 'function' ? children(contextValue) : children

  return (
    <ProductCatalogContext.Provider value={contextValue}>
      <div className={className} data-slot="catalog-root">
        {content}
      </div>
    </ProductCatalogContext.Provider>
  )
}
