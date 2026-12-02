import type { SerializedProduct, SerializedProductVariant } from './types'
import type { ProductStatus } from '@/db/schema/catalog'

import { serializeCsv } from '@/lib/csv'

export type CatalogCsvColumnGroup = 'sku_pricing' | 'inventory_variants' | 'category_status'

export type ExportCatalogScope = 'all' | 'low_stock' | 'filtered'

export const DEFAULT_CSV_COLUMN_GROUPS: readonly CatalogCsvColumnGroup[] = [
  'sku_pricing',
  'inventory_variants',
  'category_status',
]

function formatPriceModifier(priceModifier: number): string {
  return priceModifier >= 0 ? `+Rp ${priceModifier}` : `-Rp ${Math.abs(priceModifier)}`
}

function formatVariantsSummary(variants: ReadonlyArray<SerializedProductVariant>): string {
  if (variants.length === 0) {
    return ''
  }

  return variants
    .map(variant => {
      const optionsText = variant.options
        .map(option => `${option.label} (${formatPriceModifier(option.priceModifier)})`)
        .join(', ')
      return optionsText.length > 0 ? `${variant.name}: ${optionsText}` : variant.name
    })
    .join('; ')
}

export interface SerializeProductsToCsvOptions {
  columnGroups?: readonly CatalogCsvColumnGroup[]
  statusLabels?: Record<ProductStatus, string>
  uncategorizedLabel?: string
}

export function serializeProductsToCsv(
  products: ReadonlyArray<SerializedProduct>,
  options: SerializeProductsToCsvOptions = {},
): string {
  const activeGroups = new Set<CatalogCsvColumnGroup>(
    options.columnGroups ?? DEFAULT_CSV_COLUMN_GROUPS,
  )
  const includeSkuPricing = activeGroups.has('sku_pricing')
  const includeInventoryVariants = activeGroups.has('inventory_variants')
  const includeCategoryStatus = activeGroups.has('category_status')
  const uncategorizedLabel = options.uncategorizedLabel ?? 'Uncategorized'

  const headers: string[] = ['Name']
  if (includeSkuPricing) {
    headers.push('SKU', 'Base Price (IDR)', 'Compare-at Price (IDR)')
  }
  if (includeInventoryVariants) {
    headers.push('Stock', 'Low Stock Threshold', 'Variants')
  }
  if (includeCategoryStatus) {
    headers.push('Category', 'Status', 'Duration (min)')
  }

  const rows: unknown[][] = [headers]

  for (const product of products) {
    const cells: unknown[] = [product.name]

    if (includeSkuPricing) {
      cells.push(product.sku, product.basePrice, product.originalPrice)
    }

    if (includeInventoryVariants) {
      cells.push(product.stock, product.lowStockThreshold, formatVariantsSummary(product.variants))
    }

    if (includeCategoryStatus) {
      cells.push(
        product.categoryName ?? uncategorizedLabel,
        options.statusLabels?.[product.status] ?? product.status,
        product.duration,
      )
    }

    rows.push(cells)
  }

  return serializeCsv(rows)
}
