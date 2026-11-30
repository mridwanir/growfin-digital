import type {
  CatalogFilterState,
  CatalogProductSort,
  CatalogStockFilter,
  SerializedProduct,
} from './types'
import type { ProductStatus } from '@/db/schema/catalog'

import { PRODUCT_STATUSES } from '@/db/schema/catalog'

import {
  CATALOG_PAGE_SIZE,
  CATALOG_SORT_OPTIONS,
  CATALOG_STOCK_FILTERS,
  DEFAULT_LOW_STOCK_THRESHOLD,
} from './schemas'

export type ProductStockState = 'unlimited' | 'out' | 'low' | 'in_stock'

export interface CatalogKpis {
  activeCount: number
  activePercentage: number
  archivedCount: number
  categoryCount: number
  draftCount: number
  inventoryValueIdr: number
  lowStockCount: number
  outOfStockCount: number
  totalProducts: number
  trackedProductCount: number
  trackedUnits: number
}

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
  filteredProducts: SerializedProduct[]
  pagedProducts: SerializedProduct[]
  totalFiltered: number
  totalPages: number
}

const VALID_STATUS_SET = new Set<string>(PRODUCT_STATUSES)
const VALID_STOCK_FILTER_SET = new Set<string>(CATALOG_STOCK_FILTERS)
const VALID_SORT_SET = new Set<string>(CATALOG_SORT_OPTIONS)

export function isProductLowStock(
  product: Pick<SerializedProduct, 'lowStockThreshold' | 'stock'>,
): boolean {
  if (product.stock === null) {
    return false
  }
  const threshold = product.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD
  return product.stock <= threshold
}

export function getProductStockState(
  product: Pick<SerializedProduct, 'lowStockThreshold' | 'stock'>,
): ProductStockState {
  if (product.stock === null) {
    return 'unlimited'
  }
  if (product.stock === 0) {
    return 'out'
  }
  if (isProductLowStock(product)) {
    return 'low'
  }
  return 'in_stock'
}

export function computeCatalogKpis(
  products: ReadonlyArray<
    Pick<SerializedProduct, 'basePrice' | 'lowStockThreshold' | 'status' | 'stock'>
  >,
  categories: ReadonlyArray<unknown>,
): CatalogKpis {
  let activeCount = 0
  let draftCount = 0
  let archivedCount = 0
  let lowStockCount = 0
  let outOfStockCount = 0
  let inventoryValueIdr = 0
  let trackedUnits = 0
  let trackedProductCount = 0

  for (const product of products) {
    if (product.status === 'active') {
      activeCount += 1
    } else if (product.status === 'draft') {
      draftCount += 1
    } else if (product.status === 'archived') {
      archivedCount += 1
    }

    if (product.stock !== null) {
      trackedProductCount += 1
      trackedUnits += product.stock
      inventoryValueIdr += product.basePrice * product.stock
      if (product.stock === 0) {
        outOfStockCount += 1
      }
      if (isProductLowStock(product)) {
        lowStockCount += 1
      }
    }
  }

  const totalProducts = products.length
  const activePercentage = totalProducts === 0 ? 0 : (activeCount / totalProducts) * 100

  return {
    activeCount,
    activePercentage,
    archivedCount,
    categoryCount: categories.length,
    draftCount,
    inventoryValueIdr,
    lowStockCount,
    outOfStockCount,
    totalProducts,
    trackedProductCount,
    trackedUnits,
  }
}

function readParamValues(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string,
): string[] {
  if (params instanceof URLSearchParams) {
    return params.getAll(key)
  }
  const raw = params[key]
  if (raw === undefined) {
    return []
  }
  return Array.isArray(raw) ? raw : [raw]
}

function splitAndDedupeCsv(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const entry of values) {
    for (const part of entry.split(',')) {
      const trimmed = part.trim()
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed)
        result.push(trimmed)
      }
    }
  }
  return result
}

export function parseCatalogSearchParams(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
): NormalizedCatalogFilterState {
  const qValues = readParamValues(params, 'q')
  const q = (qValues[0] ?? '').trim()

  const status = splitAndDedupeCsv(readParamValues(params, 'status')).filter(
    (value): value is ProductStatus => VALID_STATUS_SET.has(value),
  )

  const category = splitAndDedupeCsv(readParamValues(params, 'category'))

  const stock = splitAndDedupeCsv(readParamValues(params, 'stock')).filter(
    (value): value is CatalogStockFilter => VALID_STOCK_FILTER_SET.has(value),
  )

  const rawSort = (readParamValues(params, 'sort')[0] ?? '').trim()
  const sort: CatalogProductSort = VALID_SORT_SET.has(rawSort)
    ? (rawSort as CatalogProductSort)
    : 'default'

  const rawPage = Number.parseInt(readParamValues(params, 'page')[0] ?? '', 10)
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1

  return {
    category,
    page,
    q,
    sort,
    status,
    stock,
  }
}

export function buildCatalogSearchParams(state: CatalogFilterState): URLSearchParams {
  const params = new URLSearchParams()

  const trimmedQuery = state.q?.trim() ?? ''
  if (trimmedQuery.length > 0) {
    params.set('q', trimmedQuery)
  }

  if (state.status && state.status.length > 0) {
    params.set('status', state.status.join(','))
  }

  if (state.category && state.category.length > 0) {
    params.set('category', state.category.join(','))
  }

  if (state.stock && state.stock.length > 0) {
    params.set('stock', state.stock.join(','))
  }

  if (state.sort && state.sort !== 'default') {
    params.set('sort', state.sort)
  }

  if (state.page !== undefined && state.page > 1) {
    params.set('page', String(Math.floor(state.page)))
  }

  return params
}

function matchesSearchQuery(product: SerializedProduct, query: string): boolean {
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

function matchesCategoryFilter(product: SerializedProduct, selectedCategories: string[]): boolean {
  if (selectedCategories.length === 0) {
    return true
  }
  if (product.categoryId === null) {
    return selectedCategories.includes('uncategorized')
  }
  return selectedCategories.includes(product.categoryId)
}

function matchesStockFilter(
  product: SerializedProduct,
  selectedStock: CatalogStockFilter[],
): boolean {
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

function compareProducts(
  a: SerializedProduct,
  b: SerializedProduct,
  sort: CatalogProductSort,
): number {
  switch (sort) {
    case 'newest': {
      return b.createdAt.localeCompare(a.createdAt)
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
      return b.createdAt.localeCompare(a.createdAt)
    }
  }
}

export function filterAndSortCatalogProducts(
  products: ReadonlyArray<SerializedProduct>,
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
