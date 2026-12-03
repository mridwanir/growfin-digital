import type { LocaleTranslator } from '@/lib/i18n/messages'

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

function typeOrRequiredError(
  expected: string,
  tCommon: LocaleTranslator<'common'>,
): (issue: { input?: unknown }) => string {
  return issue =>
    issue.input === undefined
      ? tCommon('validation.required')
      : tCommon('validation.invalidType', { expected })
}

function requiredTextSchema(requiredMessage: string, tCommon: LocaleTranslator<'common'>) {
  return z
    .string({ error: typeOrRequiredError('string', tCommon) })
    .trim()
    .min(1, requiredMessage)
}

function optionalTextSchema(tCommon: LocaleTranslator<'common'>) {
  return z.string({ error: typeOrRequiredError('string', tCommon) })
}

function uuidSchema(tCommon: LocaleTranslator<'common'>) {
  return z
    .string({ error: typeOrRequiredError('string', tCommon) })
    .uuid({ error: tCommon('validation.invalidUuid') })
}

function intSchema(tCommon: LocaleTranslator<'common'>) {
  return z
    .number({ error: typeOrRequiredError('number', tCommon) })
    .int({ error: tCommon('validation.invalidType', { expected: 'int' }) })
}

function nonNegativeIntSchema(minMessage: string, tCommon: LocaleTranslator<'common'>) {
  return intSchema(tCommon).min(0, minMessage)
}

function positiveIntSchema(minMessage: string, tCommon: LocaleTranslator<'common'>) {
  return intSchema(tCommon).min(1, minMessage)
}

function validateProductPricingAndInventory<
  T extends {
    basePrice?: number
    lowStockThreshold?: number | null
    originalPrice?: number | null
    stock?: number | null
  },
>(tCatalog: LocaleTranslator<'catalog'>) {
  return (data: T, ctx: z.RefinementCtx) => {
    if (
      data.originalPrice !== undefined &&
      data.originalPrice !== null &&
      data.basePrice !== undefined &&
      data.originalPrice <= data.basePrice
    ) {
      ctx.addIssue({
        code: 'custom',
        message: tCatalog('validation.originalPriceMustExceedBase'),
        path: ['originalPrice'],
      })
    }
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

export function buildSkuSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return optionalTextSchema(tCommon)
    .trim()
    .max(SKU_MAX_LENGTH, tCatalog('validation.skuMaxLength'))
    .transform(value => (value.length === 0 ? null : value))
    .nullable()
    .optional()
}

export function buildSpecificationItemSchema(tCommon: LocaleTranslator<'common'>) {
  return z.object({
    label: requiredTextSchema(tCommon('validation.required'), tCommon),
    value: requiredTextSchema(tCommon('validation.required'), tCommon),
  })
}

export function buildVariantOptionSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    label: requiredTextSchema(tCatalog('validation.optionLabelRequired'), tCommon),
    priceModifier: intSchema(tCommon).default(0),
    sortOrder: intSchema(tCommon).optional(),
  })
}

export function buildVariantSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    name: requiredTextSchema(tCatalog('validation.variantNameRequired'), tCommon),
    required: z.boolean({ error: typeOrRequiredError('boolean', tCommon) }).default(false),
    options: z
      .array(buildVariantOptionSchema(tCatalog, tCommon), {
        error: typeOrRequiredError('array', tCommon),
      })
      .min(1, tCatalog('validation.variantOptionsMin')),
  })
}

function buildProductBaseFields(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return {
    categoryId: uuidSchema(tCommon).nullable().optional(),
    description: optionalTextSchema(tCommon).nullable().optional(),
    imageStorageKey: optionalTextSchema(tCommon).nullable().optional(),
    imageUrl: optionalTextSchema(tCommon).nullable().optional(),
    sku: buildSkuSchema(tCatalog, tCommon),
    sortOrder: intSchema(tCommon).optional(),
    status: z.enum(PRODUCT_STATUSES, { error: tCommon('validation.invalidValue') }).optional(),
    duration: positiveIntSchema(tCatalog('validation.durationPositive'), tCommon)
      .nullable()
      .optional(),
    imageGallery: z
      .array(optionalTextSchema(tCommon), { error: typeOrRequiredError('array', tCommon) })
      .max(MAX_PRODUCT_GALLERY_IMAGES, tCatalog('validation.imageGalleryMax'))
      .optional(),
    lowStockThreshold: nonNegativeIntSchema(tCatalog('validation.thresholdNonNegative'), tCommon)
      .nullable()
      .optional(),
    originalPrice: positiveIntSchema(tCommon('validation.minNumber', { minimum: '1' }), tCommon)
      .nullable()
      .optional(),
    specifications: z
      .array(buildSpecificationItemSchema(tCommon), {
        error: typeOrRequiredError('array', tCommon),
      })
      .optional(),
    stock: nonNegativeIntSchema(tCatalog('validation.stockNonNegative'), tCommon)
      .nullable()
      .optional(),
    variants: z
      .array(buildVariantSchema(tCatalog, tCommon), {
        error: typeOrRequiredError('array', tCommon),
      })
      .optional(),
  }
}

export function buildCreateProductSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z
    .object({
      name: requiredTextSchema(tCatalog('validation.productNameRequired'), tCommon),
      basePrice: positiveIntSchema(tCatalog('validation.basePricePositive'), tCommon),
      ...buildProductBaseFields(tCatalog, tCommon),
    })
    .superRefine(validateProductPricingAndInventory(tCatalog))
    .transform(normalizePairedInventory)
}

function buildUpdateProductFieldsObjectSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    name: requiredTextSchema(tCatalog('validation.productNameRequired'), tCommon).optional(),
    basePrice: positiveIntSchema(tCatalog('validation.basePricePositive'), tCommon).optional(),
    ...buildProductBaseFields(tCatalog, tCommon),
  })
}

export function buildUpdateProductFieldsSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return buildUpdateProductFieldsObjectSchema(tCatalog, tCommon)
    .superRefine(validateProductPricingAndInventory(tCatalog))
    .transform(normalizePairedInventory)
}

export function buildUpdateProductSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return buildUpdateProductFieldsObjectSchema(tCatalog, tCommon)
    .extend({
      productId: uuidSchema(tCommon),
    })
    .superRefine(validateProductPricingAndInventory(tCatalog))
    .transform(normalizePairedInventory)
}

export function buildDeleteProductSchema(tCommon: LocaleTranslator<'common'>) {
  return z.object({
    productId: uuidSchema(tCommon),
  })
}

function buildOptionalSlugSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return optionalTextSchema(tCommon)
    .trim()
    .transform(value => (value.length === 0 ? undefined : value))
    .optional()
    .refine(value => value === undefined || CATEGORY_SLUG_REGEX.test(value), {
      error: tCatalog('validation.invalidSlug'),
    })
}

export function buildCreateCategorySchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    name: requiredTextSchema(tCatalog('validation.categoryNameRequired'), tCommon),
    slug: buildOptionalSlugSchema(tCatalog, tCommon),
    sortOrder: intSchema(tCommon).optional(),
  })
}

export function buildUpdateCategorySchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    name: requiredTextSchema(tCatalog('validation.categoryNameRequired'), tCommon).optional(),
    categoryId: uuidSchema(tCommon),
    slug: buildOptionalSlugSchema(tCatalog, tCommon),
    sortOrder: intSchema(tCommon).optional(),
  })
}

export function buildDeleteCategorySchema(tCommon: LocaleTranslator<'common'>) {
  return z.object({
    categoryId: uuidSchema(tCommon),
  })
}

export function buildReorderProductCategoriesSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    orderedIds: z
      .array(uuidSchema(tCommon), { error: typeOrRequiredError('array', tCommon) })
      .min(1, tCatalog('validation.bulkIdsRequired'))
      .superRefine((ids, ctx) => {
        if (new Set(ids).size !== ids.length) {
          ctx.addIssue({
            code: 'custom',
            message: tCatalog('validation.duplicateCategoryOrder'),
          })
        }
      }),
  })
}

export function buildBulkUpdateOperationSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.discriminatedUnion(
    'type',
    [
      z.object({
        type: z.literal('status', { error: tCommon('validation.invalidValue') }),
        status: z.enum(PRODUCT_STATUSES, { error: tCommon('validation.invalidValue') }),
      }),
      z.object({
        type: z.literal('category', { error: tCommon('validation.invalidValue') }),
        categoryId: uuidSchema(tCommon).nullable(),
      }),
      z.object({
        type: z.literal('stock', { error: tCommon('validation.invalidValue') }),
        mode: z.enum(STOCK_ADJUSTMENT_MODES, { error: tCommon('validation.invalidValue') }),
        quantity: nonNegativeIntSchema(tCatalog('validation.stockNonNegative'), tCommon),
      }),
    ],
    { error: tCommon('validation.invalidValue') },
  )
}

export function buildBulkUpdateProductsSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    operation: buildBulkUpdateOperationSchema(tCatalog, tCommon),
    productIds: z
      .array(uuidSchema(tCommon), { error: typeOrRequiredError('array', tCommon) })
      .min(1, tCatalog('validation.bulkIdsRequired')),
  })
}

export function buildBulkDeleteProductsSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    productIds: z
      .array(uuidSchema(tCommon), { error: typeOrRequiredError('array', tCommon) })
      .min(1, tCatalog('validation.bulkIdsRequired')),
  })
}

export function buildUpdateStockSchema(
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
) {
  return z.object({
    mode: z.enum(STOCK_ADJUSTMENT_MODES, { error: tCommon('validation.invalidValue') }),
    quantity: nonNegativeIntSchema(tCatalog('validation.stockNonNegative'), tCommon),
    productIds: z
      .array(uuidSchema(tCommon), { error: typeOrRequiredError('array', tCommon) })
      .min(1, tCatalog('validation.bulkIdsRequired')),
  })
}

export type SkuInput = z.infer<ReturnType<typeof buildSkuSchema>>
export type SpecificationItemInput = z.infer<ReturnType<typeof buildSpecificationItemSchema>>
export type CreateProductInput = z.infer<ReturnType<typeof buildCreateProductSchema>>
export type UpdateProductFieldsInput = z.infer<ReturnType<typeof buildUpdateProductFieldsSchema>>
export type UpdateProductInput = z.infer<ReturnType<typeof buildUpdateProductSchema>>
export type DeleteProductInput = z.infer<ReturnType<typeof buildDeleteProductSchema>>
export type CreateProductCategoryInput = z.infer<ReturnType<typeof buildCreateCategorySchema>>
export type UpdateProductCategoryInput = z.infer<ReturnType<typeof buildUpdateCategorySchema>>
export type DeleteProductCategoryInput = z.infer<ReturnType<typeof buildDeleteCategorySchema>>
export type ReorderProductCategoriesInput = z.infer<
  ReturnType<typeof buildReorderProductCategoriesSchema>
>
export type BulkUpdateOperationInput = z.infer<ReturnType<typeof buildBulkUpdateOperationSchema>>
export type BulkUpdateProductsInput = z.infer<ReturnType<typeof buildBulkUpdateProductsSchema>>
export type BulkDeleteProductsInput = z.infer<ReturnType<typeof buildBulkDeleteProductsSchema>>
export type UpdateStockInput = z.infer<ReturnType<typeof buildUpdateStockSchema>>
