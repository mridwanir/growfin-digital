import type { ProductStatus, SpecificationItem } from '@/db/schema/catalog'

export type ActionResult<T> =
  | { data: T; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }

export type CatalogProductSort =
  | 'default'
  | 'newest'
  | 'name_asc'
  | 'price_asc'
  | 'price_desc'
  | 'stock_asc'

export type CatalogStockFilter = 'low' | 'out' | 'untracked'

export interface CatalogFilterState {
  category?: string[]
  page?: number
  q?: string
  sort?: CatalogProductSort
  status?: ProductStatus[]
  stock?: CatalogStockFilter[]
}

export type StockAdjustmentMode = 'set' | 'add' | 'subtract'

export interface VariantOptionInput {
  label: string
  priceModifier?: number
  sortOrder?: number
}

export interface ProductVariantInput {
  name: string
  options: VariantOptionInput[]
  required?: boolean
}

export type SpecificationInput = SpecificationItem

export interface CreateProductInput {
  basePrice: number
  categoryId?: string | null
  description?: string | null
  duration?: number | null
  imageGallery?: string[]
  imageStorageKey?: string | null
  imageUrl?: string | null
  lowStockThreshold?: number | null
  name: string
  originalPrice?: number | null
  sku?: string | null
  sortOrder?: number
  specifications?: SpecificationInput[]
  status?: ProductStatus
  stock?: number | null
  variants?: ProductVariantInput[]
}

export interface UpdateProductInput {
  basePrice?: number
  categoryId?: string | null
  description?: string | null
  duration?: number | null
  imageGallery?: string[]
  imageStorageKey?: string | null
  imageUrl?: string | null
  lowStockThreshold?: number | null
  name?: string
  originalPrice?: number | null
  sku?: string | null
  sortOrder?: number
  specifications?: SpecificationInput[]
  status?: ProductStatus
  stock?: number | null
  variants?: ProductVariantInput[]
}

export interface CreateCategoryInput {
  name: string
  slug?: string
  sortOrder?: number
}

export interface UpdateCategoryInput {
  name?: string
  slug?: string
  sortOrder?: number
}

export type BulkUpdateProductsOperation =
  | { type: 'status'; status: ProductStatus }
  | { type: 'category'; categoryId: string | null }
  | { type: 'stock'; mode: StockAdjustmentMode; quantity: number }

export interface BulkUpdateProductsInput {
  operation: BulkUpdateProductsOperation
  productIds: string[]
}

export interface UpdateStockInput {
  mode: StockAdjustmentMode
  productIds: string[]
  quantity: number
}

export interface CatalogCounts {
  categoryCount: number
  productCount: number
}

export interface SerializedVariantOption {
  id: string
  label: string
  priceModifier: number
  sortOrder: number
  variantId: string
}

export interface SerializedProductVariant {
  id: string
  name: string
  productId: string
  required: boolean
  options: SerializedVariantOption[]
}

export interface SerializedProduct {
  id: string
  name: string
  sku: string | null
  description: string | null
  status: ProductStatus
  basePrice: number
  originalPrice: number | null
  stock: number | null
  lowStockThreshold: number | null
  duration: number | null
  categoryId: string | null
  categoryName: string | null
  imageUrl: string | null
  imageStorageKey: string | null
  imageGallery: string[]
  specifications: SpecificationItem[]
  sortOrder: number
  createdAt: string // ISO 8601
  updatedAt: string // ISO 8601
  variants: SerializedProductVariant[]
}

export interface SerializedCategory {
  id: string
  name: string
  slug: string
  sortOrder: number
  productCount: number
}
