import type { CatalogCategory, CatalogProduct } from './types'

import { createLoader, createSerializer } from 'nuqs/server'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import { serializeProductsToCsv } from './csv'
import { catalogPageParser, catalogSearchParams, filterAndSortCatalogProducts } from './filters'
import { computeCatalogKpis, getProductStockState, isProductLowStock } from './kpis'
import {
  buildBulkDeleteProductsSchema,
  buildBulkUpdateProductsSchema,
  buildCreateCategorySchema,
  buildCreateProductSchema,
  buildDeleteCategorySchema,
  buildDeleteProductSchema,
  buildReorderProductCategoriesSchema,
  buildSkuSchema,
  buildSpecificationItemSchema,
  buildUpdateCategorySchema,
  buildUpdateProductFieldsSchema,
  buildUpdateProductSchema,
  buildUpdateStockSchema,
  buildVariantOptionSchema,
  buildVariantSchema,
  CATALOG_PAGE_SIZE,
  CATALOG_SORT_OPTIONS,
  CATALOG_STOCK_FILTERS,
  CATEGORY_SLUG_REGEX,
  DEFAULT_LOW_STOCK_THRESHOLD,
  MAX_PRODUCT_GALLERY_IMAGES,
  MAX_PRODUCT_PHOTOS,
  SKU_MAX_LENGTH,
  slugifyCategoryName,
  STOCK_ADJUSTMENT_MODES,
} from './schemas'
import { toCatalogCategory, toCatalogProduct } from './serializers'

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

describe('buildSkuSchema', () => {
  it('trims SKU, normalizes empty string to null, and enforces localized max 64 chars', () => {
    const enSku = buildSkuSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const idSku = buildSkuSchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )

    expect(enSku.parse(undefined)).toBeUndefined()
    expect(enSku.parse(null)).toBeNull()
    expect(enSku.parse('')).toBeNull()
    expect(enSku.parse('   ')).toBeNull()
    expect(enSku.parse('  SKU-001  ')).toBe('SKU-001')
    expect(enSku.parse(`  ${'A'.repeat(64)}  `)).toBe('A'.repeat(64))

    const tooLongEn = enSku.safeParse('A'.repeat(65))
    expect(tooLongEn.success).toBe(false)
    if (tooLongEn.success) throw new Error('Expected tooLongEn to fail')
    expect(tooLongEn.error.issues[0]?.message).toBe('SKU must be at most 64 characters')

    const tooLongId = idSku.safeParse('A'.repeat(65))
    expect(tooLongId.success).toBe(false)
    if (tooLongId.success) throw new Error('Expected tooLongId to fail')
    expect(tooLongId.error.issues[0]?.message).toBe('SKU maksimal 64 karakter')
  })
})

describe('buildCreateProductSchema & buildUpdateProductSchema', () => {
  it('validates localized product fields in en and id including originalPrice <= basePrice', () => {
    const enSchema = buildCreateProductSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const idSchema = buildCreateProductSchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )

    const zeroPriceEn = enSchema.safeParse({
      name: '   ',
      basePrice: 0,
    })
    expect(zeroPriceEn.success).toBe(false)
    if (zeroPriceEn.success) throw new Error('Expected zeroPriceEn to fail')
    expect(z.flattenError(zeroPriceEn.error).fieldErrors).toEqual({
      name: ['Product name is required'],
      basePrice: ['Base price must be a positive integer greater than 0'],
    })

    const zeroPriceId = idSchema.safeParse({
      name: '',
      basePrice: 0,
    })
    expect(zeroPriceId.success).toBe(false)
    if (zeroPriceId.success) throw new Error('Expected zeroPriceId to fail')
    expect(z.flattenError(zeroPriceId.error).fieldErrors).toEqual({
      name: ['Nama produk wajib diisi'],
      basePrice: ['Harga dasar harus berupa bilangan bulat lebih dari 0'],
    })
    const equalCompareAt = enSchema.safeParse({
      name: 'Kopi',
      basePrice: 25000,
      originalPrice: 25000,
    })
    expect(equalCompareAt.success).toBe(false)
    if (equalCompareAt.success) {
      throw new Error('Expected equalCompareAt to fail')
    }
    expect(z.flattenError(equalCompareAt.error).fieldErrors.originalPrice).toEqual([
      'Compare-at price must be greater than base price',
    ])

    const lowerCompareAtId = idSchema.safeParse({
      name: 'Kopi',
      basePrice: 25000,
      originalPrice: 20000,
    })
    expect(lowerCompareAtId.success).toBe(false)
    if (lowerCompareAtId.success) {
      throw new Error('Expected lowerCompareAtId to fail')
    }
    expect(z.flattenError(lowerCompareAtId.error).fieldErrors.originalPrice).toEqual([
      'Harga coret harus lebih besar dari harga dasar',
    ])

    const valid = enSchema.parse({
      name: '  Kopi Susu  ',
      basePrice: 25000,
      originalPrice: 30000,
      sku: '   ',
    })
    expect(valid.name).toBe('Kopi Susu')
    expect(valid.sku).toBeNull()
    expect(valid.originalPrice).toBe(30000)
  })

  it('normalizes lowStockThreshold to null when stock is null and localizes inventory and UUID errors', () => {
    const enCreate = buildCreateProductSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const idCreate = buildCreateProductSchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )
    const enUpdate = buildUpdateProductSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const enUpdateFields = buildUpdateProductFieldsSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const enDelete = buildDeleteProductSchema(createTestLocaleTranslator('en', 'common'))

    const untrackedCreate = enCreate.parse({
      name: 'Kopi',
      basePrice: 20000,
      lowStockThreshold: 15,
      stock: null,
    })
    expect(untrackedCreate.stock).toBeNull()
    expect(untrackedCreate.lowStockThreshold).toBeNull()

    const untrackedUpdate = enUpdate.parse({
      lowStockThreshold: 10,
      productId: SAMPLE_UUID_1,
      stock: null,
    })
    expect(untrackedUpdate.productId).toBe(SAMPLE_UUID_1)
    expect(untrackedUpdate.stock).toBeNull()
    expect(untrackedUpdate.lowStockThreshold).toBeNull()

    const badProductId = enUpdate.safeParse({ name: 'Kopi', productId: 'not-a-uuid' })
    expect(badProductId.success).toBe(false)
    if (badProductId.success) throw new Error('Expected badProductId to fail')
    expect(z.flattenError(badProductId.error).fieldErrors.productId).toEqual([
      'Invalid UUID format',
    ])
    expect(enDelete.safeParse({ productId: 'not-a-uuid' }).success).toBe(false)
    expect(enUpdateFields.parse({ lowStockThreshold: 10, stock: null })).toEqual({
      lowStockThreshold: null,
      stock: null,
    })

    const negInventoryId = idCreate.safeParse({
      name: 'Kopi',
      basePrice: 20000,
      lowStockThreshold: -1,
      stock: -1,
    })
    expect(negInventoryId.success).toBe(false)
    if (negInventoryId.success) throw new Error('Expected negInventoryId to fail')
    expect(z.flattenError(negInventoryId.error).fieldErrors).toEqual({
      lowStockThreshold: ['Batas peringatan stok harus berupa bilangan bulat non-negatif'],
      stock: ['Stok harus berupa bilangan bulat non-negatif'],
    })
  })

  it('preserves full nested variant, option, and specification error paths in en and id', () => {
    const enCreate = buildCreateProductSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const idCreate = buildCreateProductSchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )
    const enVariant = buildVariantSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const enOption = buildVariantOptionSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const enSpec = buildSpecificationItemSchema(createTestLocaleTranslator('en', 'common'))

    expect(enOption.safeParse({ label: ' ' }).success).toBe(false)
    expect(enVariant.safeParse({ name: 'Size', options: [] }).success).toBe(false)
    expect(enSpec.safeParse({ label: '', value: 'Arabica' }).success).toBe(false)

    const parsed = enCreate.parse({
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

    const invalidEn = enCreate.safeParse({
      name: 'Latte',
      basePrice: 30000,
      duration: 0,
      imageGallery: ['1', '2', '3', '4', '5', '6'],
      specifications: [{ label: '', value: 'Medium' }],
      variants: [
        { name: '   ', options: [{ label: '' }] },
        { name: 'Milk', options: [] },
      ],
    })
    expect(invalidEn.success).toBe(false)
    if (invalidEn.success) throw new Error('Expected invalidEn to fail')
    expect(
      invalidEn.error.issues.map(issue => ({
        message: issue.message,
        path: issue.path,
      })),
    ).toEqual([
      { message: 'Service duration must be greater than 0 minutes', path: ['duration'] },
      { message: 'Maximum 5 additional gallery photos allowed', path: ['imageGallery'] },
      { message: 'This field is required', path: ['specifications', 0, 'label'] },
      { message: 'Variant name is required', path: ['variants', 0, 'name'] },
      { message: 'Option label is required', path: ['variants', 0, 'options', 0, 'label'] },
      { message: 'Variant must have at least one option', path: ['variants', 1, 'options'] },
    ])

    const invalidId = idCreate.safeParse({
      name: 'Latte',
      basePrice: 30000,
      duration: 0,
      imageGallery: ['1', '2', '3', '4', '5', '6'],
      variants: [
        { name: '', options: [{ label: '' }] },
        { name: 'Susu', options: [] },
      ],
    })
    expect(invalidId.success).toBe(false)
    if (invalidId.success) throw new Error('Expected invalidId to fail')
    expect(
      invalidId.error.issues.map(issue => ({
        message: issue.message,
        path: issue.path,
      })),
    ).toEqual([
      { message: 'Durasi layanan harus lebih dari 0 menit', path: ['duration'] },
      { message: 'Maksimal 5 foto galeri tambahan yang diperbolehkan', path: ['imageGallery'] },
      { message: 'Nama varian wajib diisi', path: ['variants', 0, 'name'] },
      { message: 'Label opsi varian wajib diisi', path: ['variants', 0, 'options', 0, 'label'] },
      { message: 'Varian harus memiliki minimal satu opsi', path: ['variants', 1, 'options'] },
    ])
  })
})

describe('category, reorder, bulk, and stock schema factories', () => {
  it('validates category slug, required name, and categoryId UUID in en and id', () => {
    const enCreate = buildCreateCategorySchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const idCreate = buildCreateCategorySchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )
    const enUpdate = buildUpdateCategorySchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const enDelete = buildDeleteCategorySchema(createTestLocaleTranslator('en', 'common'))

    expect(enCreate.parse({ name: '  Kopi  ', slug: '   ' })).toEqual({
      name: 'Kopi',
      slug: undefined,
    })

    expect(enUpdate.parse({ categoryId: SAMPLE_UUID_1, slug: '  kopi-dingin-2  ' })).toEqual({
      categoryId: SAMPLE_UUID_1,
      slug: 'kopi-dingin-2',
    })
    const badUuid = enUpdate.safeParse({ name: 'Kopi', categoryId: 'not-a-uuid' })
    expect(badUuid.success).toBe(false)
    if (badUuid.success) throw new Error('Expected badUuid to fail')
    expect(z.flattenError(badUuid.error).fieldErrors.categoryId).toEqual(['Invalid UUID format'])
    expect(enDelete.safeParse({ categoryId: 'not-a-uuid' }).success).toBe(false)

    const badSlugEn = enCreate.safeParse({ name: '', slug: 'Bad Slug!' })
    expect(badSlugEn.success).toBe(false)
    if (badSlugEn.success) throw new Error('Expected badSlugEn to fail')
    expect(z.flattenError(badSlugEn.error).fieldErrors).toEqual({
      name: ['Category name is required'],
      slug: ['Slug may only contain lowercase letters, numbers, and hyphens'],
    })

    const badSlugId = idCreate.safeParse({ name: '', slug: 'Bad Slug!' })
    expect(badSlugId.success).toBe(false)
    if (badSlugId.success) throw new Error('Expected badSlugId to fail')
    expect(z.flattenError(badSlugId.error).fieldErrors).toEqual({
      name: ['Nama kategori wajib diisi'],
      slug: ['Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung'],
    })
  })

  it('rejects empty or duplicate orderedIds with localized messages in buildReorderProductCategoriesSchema', () => {
    const enReorder = buildReorderProductCategoriesSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const idReorder = buildReorderProductCategoriesSchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )

    const emptyRes = enReorder.safeParse({ orderedIds: [] })
    expect(emptyRes.success).toBe(false)
    if (emptyRes.success) throw new Error('Expected emptyRes to fail')
    expect(z.flattenError(emptyRes.error).fieldErrors.orderedIds).toEqual([
      'Select at least one item',
    ])

    const dupResId = idReorder.safeParse({ orderedIds: [SAMPLE_UUID_1, SAMPLE_UUID_1] })
    expect(dupResId.success).toBe(false)
    if (dupResId.success) throw new Error('Expected dupResId to fail')
    expect(z.flattenError(dupResId.error).fieldErrors.orderedIds).toEqual([
      'Daftar urutan kategori tidak boleh memiliki duplikasi',
    ])
    expect(
      enReorder.parse({
        orderedIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
      }),
    ).toEqual({
      orderedIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
    })
  })

  it('validates buildBulkUpdateProductsSchema, buildBulkDeleteProductsSchema, and buildUpdateStockSchema', () => {
    const enBulkUpdate = buildBulkUpdateProductsSchema(
      createTestLocaleTranslator('en', 'catalog'),
      createTestLocaleTranslator('en', 'common'),
    )
    const idBulkDelete = buildBulkDeleteProductsSchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )
    const idUpdateStock = buildUpdateStockSchema(
      createTestLocaleTranslator('id', 'catalog'),
      createTestLocaleTranslator('id', 'common'),
    )

    expect(
      enBulkUpdate.parse({
        operation: { type: 'status', status: 'archived' },
        productIds: [SAMPLE_UUID_1],
      }),
    ).toEqual({
      operation: { type: 'status', status: 'archived' },
      productIds: [SAMPLE_UUID_1],
    })

    expect(
      enBulkUpdate.parse({
        operation: { type: 'category', categoryId: null },
        productIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
      }),
    ).toEqual({
      operation: { type: 'category', categoryId: null },
      productIds: [SAMPLE_UUID_1, SAMPLE_UUID_2],
    })

    expect(
      enBulkUpdate.parse({
        operation: { type: 'stock', mode: 'subtract', quantity: 5 },
        productIds: [SAMPLE_UUID_1],
      }),
    ).toEqual({
      operation: { type: 'stock', mode: 'subtract', quantity: 5 },
      productIds: [SAMPLE_UUID_1],
    })

    const badStockId = idUpdateStock.safeParse({
      mode: 'set',
      productIds: [SAMPLE_UUID_1],
      quantity: -2,
    })
    expect(badStockId.success).toBe(false)
    if (badStockId.success) throw new Error('Expected badStockId to fail')
    expect(z.flattenError(badStockId.error).fieldErrors.quantity).toEqual([
      'Stok harus berupa bilangan bulat non-negatif',
    ])

    const emptyDeleteId = idBulkDelete.safeParse({ productIds: [] })
    expect(emptyDeleteId.success).toBe(false)
    if (emptyDeleteId.success) throw new Error('Expected emptyDeleteId to fail')
    expect(z.flattenError(emptyDeleteId.error).fieldErrors.productIds).toEqual([
      'Pilih minimal satu item terlebih dahulu',
    ])
  })
})

function makeTestProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: overrides.id ?? SAMPLE_UUID_1,
    name: overrides.name ?? 'Es Kopi Susu',
    basePrice: overrides.basePrice ?? 25000,
    categoryId: overrides.categoryId !== undefined ? overrides.categoryId : SAMPLE_UUID_1,
    categoryName: overrides.categoryName !== undefined ? overrides.categoryName : 'Kopi',
    createdAt: overrides.createdAt ?? new Date('2026-10-01T10:00:00.000Z'),
    description: overrides.description ?? null,
    duration: overrides.duration ?? null,
    imageGallery: overrides.imageGallery ?? [],
    imageStorageKey: overrides.imageStorageKey ?? null,
    imageUrl: overrides.imageUrl ?? null,
    lowStockThreshold: overrides.lowStockThreshold !== undefined ? overrides.lowStockThreshold : 15,
    originalPrice: overrides.originalPrice ?? null,
    sku: overrides.sku !== undefined ? overrides.sku : 'EKS-01',
    sortOrder: overrides.sortOrder ?? 0,
    specifications: overrides.specifications ?? [],
    status: overrides.status ?? 'active',
    stock: overrides.stock !== undefined ? overrides.stock : 20,
    updatedAt: overrides.updatedAt ?? new Date('2026-10-01T10:00:00.000Z'),
    variants: overrides.variants ?? [],
  }
}

function makeTestCategory(overrides: Partial<CatalogCategory> = {}): CatalogCategory {
  return {
    id: overrides.id ?? SAMPLE_UUID_1,
    name: overrides.name ?? 'Kopi',
    productCount: overrides.productCount ?? 1,
    slug: overrides.slug ?? 'kopi',
    sortOrder: overrides.sortOrder ?? 0,
  }
}

describe('isProductLowStock, getProductStockState, and computeCatalogKpis', () => {
  it('classifies stock states and low-stock thresholds accurately', () => {
    const unlimited = makeTestProduct({ lowStockThreshold: null, stock: null })
    const outOfStock = makeTestProduct({ lowStockThreshold: 15, stock: 0 })
    const atDefaultThreshold = makeTestProduct({ lowStockThreshold: null, stock: 15 })
    const aboveDefaultThreshold = makeTestProduct({ lowStockThreshold: null, stock: 16 })
    const customLow = makeTestProduct({ lowStockThreshold: 5, stock: 5 })
    const customInStock = makeTestProduct({ lowStockThreshold: 5, stock: 6 })

    expect(isProductLowStock(unlimited)).toBe(false)
    expect(getProductStockState(unlimited)).toBe('unlimited')

    expect(isProductLowStock(outOfStock)).toBe(true)
    expect(getProductStockState(outOfStock)).toBe('out')

    expect(isProductLowStock(atDefaultThreshold)).toBe(true)
    expect(getProductStockState(atDefaultThreshold)).toBe('low')

    expect(isProductLowStock(aboveDefaultThreshold)).toBe(false)
    expect(getProductStockState(aboveDefaultThreshold)).toBe('in_stock')

    expect(isProductLowStock(customLow)).toBe(true)
    expect(getProductStockState(customLow)).toBe('low')

    expect(isProductLowStock(customInStock)).toBe(false)
    expect(getProductStockState(customInStock)).toBe('in_stock')
  })

  it('computes unfiltered KPIs across all statuses and handles empty catalogs', () => {
    expect(computeCatalogKpis([], [])).toEqual({
      activeCount: 0,
      activePercentage: 0,
      archivedCount: 0,
      categoryCount: 0,
      draftCount: 0,
      inventoryValueIdr: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      totalProducts: 0,
      trackedProductCount: 0,
      trackedUnits: 0,
    })

    const products = [
      makeTestProduct({
        id: 'p1',
        basePrice: 20000,
        lowStockThreshold: 15,
        status: 'active',
        stock: 10,
      }),
      makeTestProduct({
        id: 'p2',
        basePrice: 30000,
        lowStockThreshold: 5,
        status: 'active',
        stock: 0,
      }),
      makeTestProduct({
        id: 'p3',
        basePrice: 50000,
        lowStockThreshold: 2,
        status: 'draft',
        stock: 4,
      }),
      makeTestProduct({
        id: 'p4',
        basePrice: 100000,
        lowStockThreshold: null,
        status: 'archived',
        stock: null,
      }),
    ]
    const categories = [
      makeTestCategory({ id: SAMPLE_UUID_1 }),
      makeTestCategory({ id: SAMPLE_UUID_2 }),
    ]

    const kpis = computeCatalogKpis(products, categories)
    expect(kpis).toEqual({
      activeCount: 2,
      activePercentage: 50,
      archivedCount: 1,
      categoryCount: 2,
      draftCount: 1,
      inventoryValueIdr: 400000,
      lowStockCount: 2,
      outOfStockCount: 1,
      totalProducts: 4,
      trackedProductCount: 3,
      trackedUnits: 14,
    })
  })
})

describe('catalogPageParser & catalogSearchParams', () => {
  const loadCatalogSearchParams = createLoader(catalogSearchParams)
  const serializeCatalogSearchParams = createSerializer(catalogSearchParams)

  it('clamps page to positive integers >= 1 and defaults invalid values to 1', () => {
    expect(catalogPageParser.parse('3')).toBe(3)
    expect(catalogPageParser.parse('0')).toBeNull()
    expect(catalogPageParser.parse('-4')).toBeNull()
    expect(catalogPageParser.parse('abc')).toBeNull()
    expect(catalogPageParser.serialize(0)).toBe('1')
    expect(catalogPageParser.serialize(2.9)).toBe('2')
    expect(loadCatalogSearchParams({ page: '-4' }).page).toBe(1)
    expect(loadCatalogSearchParams({ page: '0' }).page).toBe(1)
    expect(loadCatalogSearchParams({ page: '4' }).page).toBe(4)
  })

  it('parses URLSearchParams and Record searchParams with sanitization and defaults', () => {
    const fromUrl = loadCatalogSearchParams(
      new URLSearchParams(
        `q=kopi&status=active,bogus,draft&category=${SAMPLE_UUID_1},uncategorized&stock=low,invalid,untracked&sort=price_desc&page=3`,
      ),
    )
    expect(fromUrl).toEqual({
      category: [SAMPLE_UUID_1, 'uncategorized'],
      page: 3,
      q: 'kopi',
      sort: 'price_desc',
      status: ['active', 'draft'],
      stock: ['low', 'untracked'],
    })

    const fromRecord = loadCatalogSearchParams({
      page: '-4',
      q: '',
      sort: 'best_selling',
      status: 'archived,active',
    })
    expect(fromRecord).toEqual({
      category: [],
      page: 1,
      q: '',
      sort: 'default',
      status: ['archived', 'active'],
      stock: [],
    })
  })

  it('serializes query strings omitting default values (clearOnDefault)', () => {
    expect(
      serializeCatalogSearchParams({
        category: [],
        page: 1,
        q: '',
        sort: 'default',
        status: [],
        stock: [],
      }),
    ).toBe('')

    const serialized = serializeCatalogSearchParams({
      category: [SAMPLE_UUID_1, 'uncategorized'],
      page: 2,
      q: 'latte',
      sort: 'name_asc',
      status: ['active', 'draft'],
      stock: ['low', 'out'],
    })
    const params = new URLSearchParams(serialized)
    expect(params.get('q')).toBe('latte')
    expect(params.get('status')).toBe('active,draft')
    expect(params.get('category')).toBe(`${SAMPLE_UUID_1},uncategorized`)
    expect(params.get('stock')).toBe('low,out')
    expect(params.get('sort')).toBe('name_asc')
    expect(params.get('page')).toBe('2')
  })
})

describe('filterAndSortCatalogProducts', () => {
  it('filters across search query (name, sku, categoryName), status, category/uncategorized, and stock', () => {
    const catalog = [
      makeTestProduct({
        id: 'p1',
        name: 'Kopi Susu',
        basePrice: 25000,
        categoryId: SAMPLE_UUID_1,
        categoryName: 'Minuman',
        lowStockThreshold: 15,
        sku: 'SKU-100',
        status: 'active',
        stock: 5,
      }),
      makeTestProduct({
        id: 'p2',
        name: 'Croissant',
        basePrice: 30000,
        categoryId: null,
        categoryName: null,
        lowStockThreshold: 10,
        sku: 'BAK-001',
        status: 'draft',
        stock: 0,
      }),
      makeTestProduct({
        id: 'p3',
        name: 'Gift Voucher',
        basePrice: 100000,
        categoryId: SAMPLE_UUID_2,
        categoryName: 'Merchandise',
        lowStockThreshold: null,
        sku: 'GFT-99',
        status: 'archived',
        stock: null,
      }),
    ]

    expect(
      filterAndSortCatalogProducts(catalog, { q: 'bak-001' }).filteredProducts.map(p => p.id),
    ).toEqual(['p2'])

    expect(
      filterAndSortCatalogProducts(catalog, { q: 'merch' }).filteredProducts.map(p => p.id),
    ).toEqual(['p3'])

    expect(
      filterAndSortCatalogProducts(catalog, { category: ['uncategorized'] }).filteredProducts.map(
        p => p.id,
      ),
    ).toEqual(['p2'])

    expect(
      filterAndSortCatalogProducts(catalog, {
        status: ['active', 'draft'],
        stock: ['out'],
      }).filteredProducts.map(p => p.id),
    ).toEqual(['p2'])

    expect(
      filterAndSortCatalogProducts(catalog, { stock: ['untracked'] }).filteredProducts.map(
        p => p.id,
      ),
    ).toEqual(['p3'])
  })

  it('sorts by default, newest, name_asc, price_asc, price_desc, stock_asc and paginates by 20 items', () => {
    const many = Array.from({ length: 25 }, (_, idx) =>
      makeTestProduct({
        id: `prod-${String(idx + 1).padStart(2, '0')}`,
        name: `Product ${String(25 - idx).padStart(2, '0')}`,
        basePrice: (idx + 1) * 1000,
        createdAt: new Date(`2026-10-${String((idx % 28) + 1).padStart(2, '0')}T10:00:00.000Z`),
        sortOrder: idx,
        stock: idx === 0 ? null : 25 - idx,
      }),
    )

    const page1 = filterAndSortCatalogProducts(many, { page: 1, sort: 'price_asc' })
    expect(page1.totalFiltered).toBe(25)
    expect(page1.totalPages).toBe(2)
    expect(page1.currentPage).toBe(1)
    expect(page1.pagedProducts).toHaveLength(20)
    expect(page1.pagedProducts[0]?.basePrice).toBe(1000)

    const page2 = filterAndSortCatalogProducts(many, { page: 2, sort: 'price_asc' })
    expect(page2.currentPage).toBe(2)
    expect(page2.pagedProducts).toHaveLength(5)
    expect(page2.pagedProducts[0]?.basePrice).toBe(21000)

    const clamped = filterAndSortCatalogProducts(many, { page: 99, sort: 'name_asc' })
    expect(clamped.currentPage).toBe(2)
    expect(clamped.filteredProducts[0]?.name).toBe('Product 01')

    const stockSorted = filterAndSortCatalogProducts(many, { sort: 'stock_asc' })
    expect(stockSorted.filteredProducts[0]?.stock).toBe(1)
    expect(stockSorted.filteredProducts.at(-1)?.stock).toBeNull()

    const priceDesc = filterAndSortCatalogProducts(many, { sort: 'price_desc' })
    expect(priceDesc.filteredProducts[0]?.basePrice).toBe(25000)

    const newest = filterAndSortCatalogProducts(many, { sort: 'newest' })
    expect(newest.filteredProducts[0]?.createdAt).toEqual(new Date('2026-10-25T10:00:00.000Z'))
  })
})

describe('serializeProductsToCsv', () => {
  it('emits UTF-8 BOM, headers, formatted variants (including negative price modifiers), and respects columnGroups', () => {
    const products: CatalogProduct[] = [
      makeTestProduct({
        name: '=SUM(1,2)',
        basePrice: 35000,
        categoryName: 'Coffee',
        duration: 15,
        lowStockThreshold: 10,
        originalPrice: 42000,
        sku: '+SKU-01',
        status: 'active',
        stock: 25,
        variants: [
          {
            id: 'v-1',
            name: 'Size',
            productId: SAMPLE_UUID_1,
            required: true,
            options: [
              { id: 'o-1', label: 'Regular', priceModifier: 0, sortOrder: 0, variantId: 'v-1' },
              { id: 'o-2', label: 'Large', priceModifier: 5000, sortOrder: 1, variantId: 'v-1' },
              { id: 'o-3', label: 'Small', priceModifier: -3000, sortOrder: 2, variantId: 'v-1' },
            ],
          },
        ],
      }),
      makeTestProduct({
        id: SAMPLE_UUID_2,
        name: 'Plain "Tea", Iced',
        basePrice: 20000,
        categoryName: null,
        duration: null,
        lowStockThreshold: null,
        originalPrice: null,
        sku: null,
        status: 'draft',
        stock: null,
        variants: [],
      }),
    ]

    const fullCsv = serializeProductsToCsv(products)
    expect(fullCsv.startsWith('\uFEFF')).toBe(true)

    const lines = fullCsv.slice(1).split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toBe(
      'Name,SKU,Base Price (IDR),Compare-at Price (IDR),Stock,Low Stock Threshold,Variants,Category,Status,Duration (min)',
    )
    expect(lines[1]).toBe(
      `"'=SUM(1,2)",'+SKU-01,35000,42000,25,10,"Size: Regular (+Rp 0), Large (+Rp 5000), Small (-Rp 3000)",Coffee,active,15`,
    )
    expect(lines[2]).toBe(`"Plain ""Tea"", Iced",,20000,,,,,Uncategorized,draft,`)

    const skuOnlyCsv = serializeProductsToCsv(products, {
      columnGroups: ['sku_pricing'],
    })
    const skuLines = skuOnlyCsv.slice(1).split('\r\n')
    expect(skuLines[0]).toBe('Name,SKU,Base Price (IDR),Compare-at Price (IDR)')
    expect(skuLines[1]).toBe(`"'=SUM(1,2)",'+SKU-01,35000,42000`)

    const localizedCsv = serializeProductsToCsv([products[1]], {
      columnGroups: ['category_status'],
      statusLabels: { active: 'Aktif', archived: 'Diarsipkan', draft: 'Draf' },
      uncategorizedLabel: 'Tanpa Kategori',
    })
    const localizedLines = localizedCsv.slice(1).split('\r\n')
    expect(localizedLines[0]).toBe('Name,Category,Status,Duration (min)')
    expect(localizedLines[1]).toBe(`"Plain ""Tea"", Iced",Tanpa Kategori,Draf,`)
  })
})

describe('toCatalogProduct & toCatalogCategory', () => {
  it('preserves native Date timestamps and omits organizationId', () => {
    const createdAt = new Date('2026-11-30T08:15:30.000Z')
    const updatedAt = new Date('2026-11-30T09:45:00.000Z')

    const product = toCatalogProduct({
      id: SAMPLE_UUID_1,
      name: 'Kopi Tubruk',
      basePrice: 18000,
      category: { name: 'Manual Brew' },
      categoryId: SAMPLE_UUID_1,
      createdAt,
      description: null,
      duration: null,
      imageGallery: [],
      imageStorageKey: null,
      imageUrl: null,
      lowStockThreshold: 5,
      organizationId: 'org-secret-1',
      originalPrice: null,
      sku: 'KTB-01',
      sortOrder: 0,
      specifications: [],
      status: 'active',
      stock: 10,
      updatedAt,
      variants: [],
    })

    expect(product.createdAt).toBeInstanceOf(Date)
    expect(product.updatedAt).toBeInstanceOf(Date)
    expect(product.createdAt).toBe(createdAt)
    expect(product.updatedAt).toBe(updatedAt)
    expect('organizationId' in product).toBe(false)
    expect('category' in product).toBe(false)

    const category = toCatalogCategory(
      {
        id: SAMPLE_UUID_1,
        name: 'Manual Brew',
        organizationId: 'org-secret-1',
        slug: 'manual-brew',
        sortOrder: 1,
      },
      4,
    )

    expect(category).toEqual({
      id: SAMPLE_UUID_1,
      name: 'Manual Brew',
      productCount: 4,
      slug: 'manual-brew',
      sortOrder: 1,
    })
    expect('organizationId' in category).toBe(false)
  })
})
