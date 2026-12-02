import { z } from 'zod'

import { PRODUCT_STATUSES } from '@/db/schema/catalog'

export const CATALOG_PAGE_SIZE = 20
export const DEFAULT_LOW_STOCK_THRESHOLD = 15
export const MAX_PRODUCT_PHOTOS = 6
export const MAX_PRODUCT_GALLERY_IMAGES = 5
export const SKU_MAX_LENGTH = 64
export const CATEGORY_SLUG_REGEX = /^[a-z0-9-]+$/

export const CATALOG_SORT_OPTIONS = [
  'default',
  'newest',
  'name_asc',
  'price_asc',
  'price_desc',
  'stock_asc',
] as const

export const CATALOG_STOCK_FILTERS = ['low', 'out', 'untracked'] as const

export const STOCK_ADJUSTMENT_MODES = ['set', 'add', 'subtract'] as const

export function slugifyCategoryName(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export const skuSchema = z
  .string()
  .trim()
  .max(SKU_MAX_LENGTH)
  .transform(value => (value.length === 0 ? null : value))
  .nullable()
  .optional()

export const specificationItemSchema = z.object({
  label: z.string().trim().min(1),
  value: z.string().trim().min(1),
})

export const variantOptionSchema = z.object({
  label: z.string().trim().min(1),
  priceModifier: z.number().int().default(0),
  sortOrder: z.number().int().optional(),
})

export const variantSchema = z.object({
  name: z.string().trim().min(1),
  options: z.array(variantOptionSchema).min(1),
  required: z.boolean().default(false),
})

function validateProductPricingAndInventory<
  T extends {
    basePrice?: number
    lowStockThreshold?: number | null
    originalPrice?: number | null
    stock?: number | null
  },
>(data: T, ctx: z.RefinementCtx) {
  if (
    data.originalPrice !== undefined &&
    data.originalPrice !== null &&
    data.basePrice !== undefined &&
    data.originalPrice <= data.basePrice
  ) {
    ctx.addIssue({
      code: 'custom',
      params: { i18nKey: 'catalog.validation.originalPriceMustExceedBase' },
      path: ['originalPrice'],
    })
  }
}

function normalizePairedInventory<
  T extends {
    lowStockThreshold?: number | null
    stock?: number | null
  },
>(data: T): T {
  if (data.stock === null) {
    return {
      ...data,
      lowStockThreshold: null,
    }
  }
  return data
}

export const createProductSchema = z
  .object({
    name: z.string().trim().min(1),
    basePrice: z.number().int().min(1),
    categoryId: z.string().uuid().nullable().optional(),
    description: z.string().nullable().optional(),
    duration: z.number().int().min(1).nullable().optional(),
    imageGallery: z.array(z.string()).max(MAX_PRODUCT_GALLERY_IMAGES).optional(),
    imageStorageKey: z.string().nullable().optional(),
    imageUrl: z.string().nullable().optional(),
    lowStockThreshold: z.number().int().min(0).nullable().optional(),
    originalPrice: z.number().int().min(1).nullable().optional(),
    sku: skuSchema,
    sortOrder: z.number().int().optional(),
    specifications: z.array(specificationItemSchema).optional(),
    status: z.enum(PRODUCT_STATUSES).optional(),
    stock: z.number().int().min(0).nullable().optional(),
    variants: z.array(variantSchema).optional(),
  })
  .superRefine(validateProductPricingAndInventory)
  .transform(normalizePairedInventory)

const updateProductFieldsObjectSchema = z.object({
  name: z.string().trim().min(1).optional(),
  basePrice: z.number().int().min(1).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().nullable().optional(),
  duration: z.number().int().min(1).nullable().optional(),
  imageGallery: z.array(z.string()).max(MAX_PRODUCT_GALLERY_IMAGES).optional(),
  imageStorageKey: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  lowStockThreshold: z.number().int().min(0).nullable().optional(),
  originalPrice: z.number().int().min(1).nullable().optional(),
  sku: skuSchema,
  sortOrder: z.number().int().optional(),
  specifications: z.array(specificationItemSchema).optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
  stock: z.number().int().min(0).nullable().optional(),
  variants: z.array(variantSchema).optional(),
})

export const updateProductFieldsSchema = updateProductFieldsObjectSchema
  .superRefine(validateProductPricingAndInventory)
  .transform(normalizePairedInventory)

export const updateProductSchema = updateProductFieldsObjectSchema
  .extend({
    productId: z.string().uuid(),
  })
  .superRefine(validateProductPricingAndInventory)
  .transform(normalizePairedInventory)

export const deleteProductSchema = z.object({
  productId: z.string().uuid(),
})

const optionalSlugSchema = z
  .string()
  .trim()
  .transform(value => (value.length === 0 ? undefined : value))
  .optional()
  .refine(value => value === undefined || CATEGORY_SLUG_REGEX.test(value), {
    params: { i18nKey: 'catalog.validation.invalidSlug' },
  })

export const createProductCategorySchema = z.object({
  name: z.string().trim().min(1),
  slug: optionalSlugSchema,
  sortOrder: z.number().int().optional(),
})

export const updateProductCategorySchema = z.object({
  name: z.string().trim().min(1).optional(),
  categoryId: z.string().uuid(),
  slug: optionalSlugSchema,
  sortOrder: z.number().int().optional(),
})

export const deleteProductCategorySchema = z.object({
  categoryId: z.string().uuid(),
})

export const reorderProductCategoriesSchema = z.object({
  orderedIds: z
    .array(z.string().uuid())
    .min(1)
    .superRefine((ids, ctx) => {
      if (new Set(ids).size !== ids.length) {
        ctx.addIssue({
          code: 'custom',
          params: { i18nKey: 'catalog.validation.duplicateCategoryOrder' },
        })
      }
    }),
})

export const bulkUpdateOperationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    status: z.enum(PRODUCT_STATUSES),
  }),
  z.object({
    type: z.literal('category'),
    categoryId: z.string().uuid().nullable(),
  }),
  z.object({
    type: z.literal('stock'),
    mode: z.enum(STOCK_ADJUSTMENT_MODES),
    quantity: z.number().int().min(0),
  }),
])

export const bulkUpdateProductsSchema = z.object({
  operation: bulkUpdateOperationSchema,
  productIds: z.array(z.string().uuid()).min(1),
})

export const bulkDeleteProductsSchema = z.object({
  productIds: z.array(z.string().uuid()).min(1),
})

export const updateStockSchema = z.object({
  mode: z.enum(STOCK_ADJUSTMENT_MODES),
  productIds: z.array(z.string().uuid()).min(1),
  quantity: z.number().int().min(0),
})

export const CATEGORY_FIELD_MESSAGES: Record<string, string> = {
  name: 'catalog.validation.categoryNameRequired',
  'name.too_small': 'catalog.validation.categoryNameRequired',
  'orderedIds.too_small': 'catalog.validation.bulkIdsRequired',
  slug: 'catalog.validation.invalidSlug',
}

export const PRODUCT_FIELD_MESSAGES: Record<string, string> = {
  name: 'catalog.validation.productNameRequired',
  basePrice: 'catalog.validation.basePricePositive',
  'basePrice.too_small': 'catalog.validation.basePricePositive',
  'duration.too_small': 'catalog.validation.durationPositive',
  'imageGallery.too_big': 'catalog.validation.imageGalleryMax',
  'lowStockThreshold.too_small': 'catalog.validation.thresholdNonNegative',
  'name.too_small': 'catalog.validation.productNameRequired',
  'productIds.too_small': 'catalog.validation.bulkIdsRequired',
  'quantity.too_small': 'catalog.validation.stockNonNegative',
  'sku.too_big': 'catalog.validation.skuMaxLength',
  'stock.too_small': 'catalog.validation.stockNonNegative',
}
