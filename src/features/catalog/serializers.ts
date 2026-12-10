import type { CatalogCategory, CatalogProduct } from './types'
import type { Category, Product, ProductVariant, VariantOption } from '@/db/schema/catalog'

export interface CatalogProductInput extends Product {
  category?: { name: string } | null
  categoryName?: string | null
  variants?: Array<
    ProductVariant & {
      options?: VariantOption[]
    }
  >
}

export interface CatalogCategoryInput extends Category {
  productCount?: number
}

export function toCatalogProduct(product: CatalogProductInput): CatalogProduct {
  return {
    id: product.id,
    name: product.name,
    basePrice: product.basePrice,
    categoryId: product.categoryId ?? null,
    createdAt: product.createdAt,
    description: product.description ?? null,
    duration: product.duration ?? null,
    imageGallery: Array.isArray(product.imageGallery) ? [...product.imageGallery] : [],
    imageStorageKey: product.imageStorageKey ?? null,
    imageUrl: product.imageUrl ?? null,
    lowStockThreshold: product.lowStockThreshold ?? null,
    originalPrice: product.originalPrice ?? null,
    sku: product.sku ?? null,
    sortOrder: product.sortOrder,
    status: product.status,
    stock: product.stock ?? null,
    updatedAt: product.updatedAt,
    categoryName:
      product.categoryName !== undefined ? product.categoryName : (product.category?.name ?? null),
    specifications: Array.isArray(product.specifications)
      ? product.specifications.map(item => ({ label: item.label, value: item.value }))
      : [],
    variants: (product.variants ?? []).map(variant => ({
      id: variant.id,
      name: variant.name,
      productId: variant.productId,
      required: variant.required,
      options: (variant.options ?? []).map(option => ({
        id: option.id,
        label: option.label,
        priceModifier: option.priceModifier,
        sortOrder: option.sortOrder,
        variantId: option.variantId,
      })),
    })),
  }
}

export function toCatalogCategory(
  category: CatalogCategoryInput,
  productCount?: number,
): CatalogCategory {
  return {
    id: category.id,
    name: category.name,
    archivedAt: category.archivedAt ?? null,
    productCount: productCount ?? category.productCount ?? 0,
    slug: category.slug,
    sortOrder: category.sortOrder,
  }
}
