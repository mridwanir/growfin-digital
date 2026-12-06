import type {
  CatalogFilterState,
  CatalogProduct,
  CatalogProductSort,
  CatalogStockFilter,
} from './types'
import type { ProductStatus } from '@/db/schema/catalog'

import {
  createParser,
  parseAsArrayOf,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from 'nuqs/server'

import { PRODUCT_STATUSES } from '@/db/schema/catalog'

import { isProductLowStock } from './kpis'
import { CATALOG_PAGE_SIZE, CATALOG_SORT_OPTIONS, CATALOG_STOCK_FILTERS } from './schemas'

export interface NormalizedCatalogFilterState {
  category: string[]
  page: number
  q: string
  sort: CatalogProductSort
  status: ProductStatus[]
  stock: CatalogStockFilter[]
}

export interface FilteredCatalogResult {
  currentPage: number
  filteredProducts: CatalogProduct[]
  pagedProducts: CatalogProduct[]
  totalFiltered: number
  totalPages: number
}

export const catalogPageParser = createParser({
  parse(value) {
    const parsed = parseAsInteger.parse(value)
    return parsed !== null && parsed >= 1 ? parsed : null
  },
  serialize(value) {
    return String(Math.max(1, Math.floor(value)))
  },
}).withDefault(1)

export const catalogSearchParams = {
  category: parseAsArrayOf(parseAsString, ',').withDefault([]),
  page: catalogPageParser,
  q: parseAsString.withDefault(''),
  sort: parseAsStringLiteral(CATALOG_SORT_OPTIONS).withDefault('default'),
  status: parseAsArrayOf(parseAsStringLiteral(PRODUCT_STATUSES), ',').withDefault([]),
  stock: parseAsArrayOf(parseAsStringLiteral(CATALOG_STOCK_FILTERS), ',').withDefault([]),
}

function matchesSearchQuery(product: CatalogProduct, query: string): boolean {
  if (query.length === 0) {
    return true
  }
  const needle = query.toLowerCase()
  if (product.name.toLowerCase().includes(needle)) {
    return true
  }
  if (product.sku && product.sku.toLowerCase().includes(needle)) {
    return true
  }
  if (product.categoryName && product.categoryName.toLowerCase().includes(needle)) {
    return true
  }
  return false
}

function matchesCategoryFilter(product: CatalogProduct, selectedCategories: string[]): boolean {
  if (selectedCategories.length === 0) {
    return true
  }
  if (product.categoryId === null) {
    return selectedCategories.includes('uncategorized')
  }
  return selectedCategories.includes(product.categoryId)
}

function matchesStockFilter(product: CatalogProduct, selectedStock: CatalogStockFilter[]): boolean {
  if (selectedStock.length === 0) {
    return true
  }
  for (const filter of selectedStock) {
    if (filter === 'low' && isProductLowStock(product)) {
      return true
    }
    if (filter === 'out' && product.stock === 0) {
      return true
    }
    if (filter === 'untracked' && product.stock === null) {
      return true
    }
  }
  return false
}

function compareProducts(a: CatalogProduct, b: CatalogProduct, sort: CatalogProductSort): number {
  switch (sort) {
    case 'newest': {
      return b.createdAt.getTime() - a.createdAt.getTime()
    }
    case 'name_asc': {
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    }
    case 'price_asc': {
      return a.basePrice - b.basePrice
    }
    case 'price_desc': {
      return b.basePrice - a.basePrice
    }
    case 'stock_asc': {
      const aStock = a.stock ?? Number.POSITIVE_INFINITY
      const bStock = b.stock ?? Number.POSITIVE_INFINITY
      if (aStock !== bStock) {
        return aStock - bStock
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    }
    case 'default':
    default: {
      if (a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder
      }
      return b.createdAt.getTime() - a.createdAt.getTime()
    }
  }
}

export function filterAndSortCatalogProducts(
  products: ReadonlyArray<CatalogProduct>,
  state: CatalogFilterState,
): FilteredCatalogResult {
  const query = state.q?.trim() ?? ''
  const statusFilters = state.status ?? []
  const categoryFilters = state.category ?? []
  const stockFilters = state.stock ?? []
  const sort = state.sort ?? 'default'

  const filteredProducts = products
    .filter(product => {
      if (!matchesSearchQuery(product, query)) {
        return false
      }
      if (statusFilters.length > 0 && !statusFilters.includes(product.status)) {
        return false
      }
      if (!matchesCategoryFilter(product, categoryFilters)) {
        return false
      }
      if (!matchesStockFilter(product, stockFilters)) {
        return false
      }
      return true
    })
    .toSorted((a, b) => compareProducts(a, b, sort))

  const totalFiltered = filteredProducts.length
  const totalPages = Math.max(1, Math.ceil(totalFiltered / CATALOG_PAGE_SIZE))
  const requestedPage = state.page ?? 1
  const currentPage = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages)
  const startIndex = (currentPage - 1) * CATALOG_PAGE_SIZE
  const pagedProducts = filteredProducts.slice(startIndex, startIndex + CATALOG_PAGE_SIZE)

  return {
    currentPage,
    filteredProducts,
    pagedProducts,
    totalFiltered,
    totalPages,
  }
}
