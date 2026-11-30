import { describe, expect, it } from 'vitest'

import { createLocaleTranslator } from '@/lib/i18n/messages'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import {
  bulkDeleteProductsSchema,
  bulkUpdateProductsSchema,
  CATALOG_PAGE_SIZE,
  CATALOG_SORT_OPTIONS,
  CATALOG_STOCK_FILTERS,
  CATEGORY_FIELD_MESSAGES,
  CATEGORY_SLUG_REGEX,
  createProductCategorySchema,
  createProductSchema,
  DEFAULT_LOW_STOCK_THRESHOLD,
  MAX_PRODUCT_GALLERY_IMAGES,
  MAX_PRODUCT_PHOTOS,
  PRODUCT_FIELD_MESSAGES,
  reorderProductCategoriesSchema,
  SKU_MAX_LENGTH,
  skuSchema,
  slugifyCategoryName,
  STOCK_ADJUSTMENT_MODES,
  updateProductCategorySchema,
  updateProductSchema,
  updateStockSchema,
} from './schemas'

const SAMPLE_UUID_1 = '11111111-1111-4111-8111-111111111111'
const SAMPLE_UUID_2 = '22222222-2222-4222-8222-222222222222'

describe('Catalog constants & slugifyCategoryName', () => {
  it('exports required catalog constants', () => {
    expect(CATALOG_PAGE_SIZE).toBe(20)
    expect(DEFAULT_LOW_STOCK_THRESHOLD).toBe(15)
    expect(MAX_PRODUCT_PHOTOS).toBe(6)
    expect(MAX_PRODUCT_GALLERY_IMAGES).toBe(5)
    expect(SKU_MAX_LENGTH).toBe(64)
    expect(CATEGORY_SLUG_REGEX.test('whole-bean-123')).toBe(true)
    expect(CATEGORY_SLUG_REGEX.test('Invalid_Slug')).toBe(false)
    expect(CATALOG_SORT_OPTIONS).toEqual([
      'default',
      'newest',
      'name_asc',
      'price_asc',
      'price_desc',
      'stock_asc',
    ])
    expect(CATALOG_STOCK_FILTERS).toEqual(['low', 'out', 'untracked'])
    expect(STOCK_ADJUSTMENT_MODES).toEqual(['set', 'add', 'subtract'])
  })

  it('slugifies category names into lowercase hyphenated tokens', () => {
    expect(slugifyCategoryName('  Minuman Dingin & Es!  ')).toBe('minuman-dingin-es')
    expect(slugifyCategoryName('Kopi_Susu_Aren')).toBe('kopi-susu-aren')
    expect(slugifyCategoryName('---Only Symbols---')).toBe('only-symbols')
    expect(slugifyCategoryName('!!!')).toBe('')
  })
})

describe('skuSchema', () => {
  it('trims SKU, normalizes empty string to null, and enforces max 64 chars', () => {
    expect(skuSchema.parse(undefined)).toBeUndefined()
    expect(skuSchema.parse(null)).toBeNull()
    expect(skuSchema.parse('')).toBeNull()
    expect(skuSchema.parse('   ')).toBeNull()
    expect(skuSchema.parse('  SKU-001  ')).toBe('SKU-001')
    expect(skuSchema.parse(`  ${'A'.repeat(64)}  `)).toBe('A'.repeat(64))

    const tooLong = skuSchema.safeParse('A'.repeat(65))
    expect(tooLong.success).toBe(false)
  })
})

describe('createProductSchema & updateProductSchema', () => {
  it('requires positive integer basePrice and rejects originalPrice <= basePrice', () => {
    const zeroPrice = createProductSchema.safeParse({
      name: 'Kopi',
      basePrice: 0,
    })
    expect(zeroPrice.success).toBe(false)

    const equalCompareAt = createProductSchema.safeParse(
      {
        name: 'Kopi',
        basePrice: 25000,
        originalPrice: 25000,
      },
      {
        error: createZodErrorMap(createLocaleTranslator('en'), {
          fieldMessages: PRODUCT_FIELD_MESSAGES,
        }),
      },
    )
    expect(equalCompareAt.success).toBe(false)
    if (equalCompareAt.success) {
      throw new Error('Expected equalCompareAt to fail')
    }
    expect(equalCompareAt.error.flatten().fieldErrors.originalPrice).toEqual([
      'Compare-at price must be greater than base price',
    ])

    const lowerCompareAtId = createProductSchema.safeParse(
      {
        name: 'Kopi',
        basePrice: 25000,
        originalPrice: 20000,
      },
      {
        error: createZodErrorMap(createLocaleTranslator('id'), {
          fieldMessages: PRODUCT_FIELD_MESSAGES,
        }),
      },
    )
    expect(lowerCompareAtId.success).toBe(false)
    if (lowerCompareAtId.success) {
      throw new Error('Expected lowerCompareAtId to fail')
    }
    expect(lowerCompareAtId.error.flatten().fieldErrors.originalPrice).toEqual([
      'Harga coret harus lebih besar dari harga dasar',
    ])

    const valid = createProductSchema.parse({
      name: '  Kopi Susu  ',
      basePrice: 25000,
      originalPrice: 30000,
      sku: '   ',
    })
    expect(valid.name).toBe('Kopi Susu')
    expect(valid.sku).toBeNull()
    expect(valid.originalPrice).toBe(30000)
  })

  it('normalizes lowStockThreshold to null when stock is null and rejects negative inventory values', () => {
    const untrackedCreate = createProductSchema.parse({
      name: 'Kopi',
      basePrice: 20000,
      lowStockThreshold: 15,
      stock: null,
    })
    expect(untrackedCreate.stock).toBeNull()
    expect(untrackedCreate.lowStockThreshold).toBeNull()

    const untrackedUpdate = updateProductSchema.parse({
      lowStockThreshold: 10,
      stock: null,
    })
    expect(untrackedUpdate.stock).toBeNull()
    expect(untrackedUpdate.lowStockThreshold).toBeNull()

    expect(
      createProductSchema.safeParse({
        name: 'Kopi',
        basePrice: 20000,
        stock: -1,
      }).success,
    ).toBe(false)

    expect(
      createProductSchema.safeParse({
        name: 'Kopi',
        basePrice: 20000,
        lowStockThreshold: -1,
        stock: 10,
      }).success,
    ).toBe(false)
  })

  it('supports negative, zero, and positive variant priceModifier and enforces max 5 gallery images and positive duration', () => {
    const parsed = createProductSchema.parse({
      name: 'Latte',
      basePrice: 30000,
      duration: 45,
      imageGallery: ['1', '2', '3', '4', '5'],
      specifications: [{ label: 'Roast', value: 'Medium' }],
      variants: [
        {
          name: 'Size',
          required: true,
          options: [
            { label: 'Small', priceModifier: -5000 },
            { label: 'Regular', priceModifier: 0 },
            { label: 'Large', priceModifier: 5000 },
          ],
        },
      ],
    })
    expect(parsed.variants?.[0]?.options.map(o => o.priceModifier)).toEqual([-5000, 0, 5000])
    expect(parsed.imageGallery).toHaveLength(5)
    expect(parsed.duration).toBe(45)

    expect(
      createProductSchema.safeParse({
        name: 'Latte',
        basePrice: 30000,
        imageGallery: ['1', '2', '3', '4', '5', '6'],
      }).success,
    ).toBe(false)

    expect(
      createProductSchema.safeParse({
        name: 'Latte',
        basePrice: 30000,
        duration: 0,
      }).success,
    ).toBe(false)
  })
})

describe('category, reorder, bulk, and stock schemas', () => {
  it('validates category slug against CATEGORY_SLUG_REGEX and normalizes blank slug to undefined', () => {
    expect(createProductCategorySchema.parse({ name: '  Kopi  ', slug: '   ' })).toEqual({
      name: 'Kopi',
      slug: undefined,
    })

    expect(updateProductCategorySchema.parse({ slug: '  kopi-dingin-2  ' })).toEqual({
      slug: 'kopi-dingin-2',
    })

    const badSlug = createProductCategorySchema.safeParse(
      { name: 'Kopi', slug: 'Bad Slug!' },
      {
        error: createZodErrorMap(createLocaleTranslator('en'), {
          fieldMessages: CATEGORY_FIELD_MESSAGES,
        }),
      },
    )
    expect(badSlug.success).toBe(false)
    if (badSlug.success) {
      throw new Error('Expected badSlug to fail')
    }
    expect(badSlug.error.flatten().fieldErrors.slug).toEqual([
      'Slug may only contain lowercase letters, numbers, and hyphens',
    ])
  })

  it('rejects empty or duplicate orderedIds in reorderProductCategoriesSchema', () => {
    expect(reorderProductCategoriesSchema.safeParse({ orderedIds: [] }).success).toBe(false)
    expect(
      reorderProductCategoriesSchema.safeParse({
        orderedIds: [SAMPLE_UUID_1, SAMPLE_UUID_1],
      }).success,
    ).toBe(false)
    expect(
      reorderProductCategoriesSchema.parse({
        orderedIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
      }),
    ).toEqual({
      orderedIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
    })
  })

  it('validates bulkUpdateProductsSchema, bulkDeleteProductsSchema, and updateStockSchema', () => {
    expect(
      bulkUpdateProductsSchema.parse({
        operation: { type: 'status', status: 'archived' },
        productIds: [SAMPLE_UUID_1],
      }),
    ).toEqual({
      operation: { type: 'status', status: 'archived' },
      productIds: [SAMPLE_UUID_1],
    })

    expect(
      bulkUpdateProductsSchema.parse({
        operation: { type: 'category', categoryId: null },
        productIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
      }),
    ).toEqual({
      operation: { type: 'category', categoryId: null },
      productIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
    })

    expect(
      bulkUpdateProductsSchema.parse({
        operation: { type: 'stock', mode: 'subtract', quantity: 5 },
        productIds: [SAMPLE_UUID_1],
      }),
    ).toEqual({
      operation: { type: 'stock', mode: 'subtract', quantity: 5 },
      productIds: [SAMPLE_UUID_1],
    })

    expect(
      updateStockSchema.safeParse({
        mode: 'set',
        productIds: [SAMPLE_UUID_1],
        quantity: -2,
      }).success,
    ).toBe(false)

    expect(bulkDeleteProductsSchema.safeParse({ productIds: [] }).success).toBe(false)
  })
})
