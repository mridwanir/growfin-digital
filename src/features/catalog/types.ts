import type { ProductStatus, SpecificationItem } from '@/db/schema/catalog'

export type ActionResult<T> =
  | { data: T; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }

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
