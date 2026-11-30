import type { SerializedProduct } from './types'

import { DEFAULT_LOW_STOCK_THRESHOLD } from './schemas'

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
