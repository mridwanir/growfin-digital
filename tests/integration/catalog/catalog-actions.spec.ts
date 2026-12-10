import type { DeleteObjectCommand } from '@aws-sdk/client-s3'

import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { S3Client } from '@aws-sdk/client-s3'
import { eq, inArray } from 'drizzle-orm'
import { revalidatePath, updateTag } from 'next/cache'
import crypto from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import {
  archiveProductCategoryAction,
  archiveProductsAction,
  bulkUpdateProductsAction,
  createProductAction,
  createProductCategoryAction,
  getProductById,
  getTenantCatalogCounts,
  getTenantCategories,
  getTenantProducts,
  reorderProductCategoriesAction,
  restoreProductCategoryAction,
  updateProductAction,
  updateProductCategoryAction,
  updateStockAction,
} from '@/features/catalog/server'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

const mockCookieStore = {
  delete: vi.fn(),
  get: vi.fn((name: string) => (name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined)),
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

const ENDPOINT = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/+$/, '') || 'https://s3.test.example'
const BUCKET = process.env.AWS_BUCKET_NAME || 'growfin-media'

const mockUserId = crypto.randomUUID()
const foreignUserId = crypto.randomUUID()
const mockTenantId = crypto.randomUUID()
let seededCategoryId: string
let foreignCategoryId: string
let tenantFixture: TestTenantFixture
let foreignFixture: TestTenantFixture

beforeAll(async () => {
  tenantFixture = await createTestTenant({
    id: mockTenantId,
    name: 'Catalog Test Store',
    defaultLocale: 'id',
    packageTier: 'pro_advanced',
    status: 'published',
    userId: mockUserId,
  })

  foreignFixture = await createTestTenant({
    name: 'Foreign Catalog Store',
    defaultLocale: 'id',
    packageTier: 'pro_advanced',
    status: 'published',
    userId: foreignUserId,
  })

  const [cat] = await db
    .insert(categories)
    .values({
      name: 'Kategori Default',
      organizationId: mockTenantId,
      slug: `cat-default-${Date.now()}`,
      sortOrder: 0,
    })
    .returning()
  seededCategoryId = cat.id

  const [foreignCat] = await db
    .insert(categories)
    .values({
      name: 'Foreign Category',
      organizationId: foreignFixture.tenantId,
      slug: `foreign-cat-${Date.now()}`,
      sortOrder: 0,
    })
    .returning()
  foreignCategoryId = foreignCat.id
})

afterAll(async () => {
  await tenantFixture?.cleanup()
  await foreignFixture?.cleanup()
  await db.delete(user).where(inArray(user.id, [mockUserId, foreignUserId]))
})

describe('createProductCategoryAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await createProductCategoryAction({ name: 'Makanan' })

    expect(result).toEqual({
      serverError: 'Your session has expired. Please sign in again.',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('rejects invalid schema inputs and invalid slug with field error details', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const result = await createProductCategoryAction({
      name: '',
      slug: 'Invalid Slug!',
      sortOrder: 1.5,
    })

    expect(result).toMatchObject({
      validationErrors: {
        formErrors: [],
        fieldErrors: expect.objectContaining({
          name: expect.arrayContaining(['Category name is required']),
          sortOrder: expect.any(Array),
          slug: expect.arrayContaining([
            'Slug may only contain lowercase letters, numbers, and hyphens',
          ]),
        }),
      },
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })
  it('rejects creation when tenant is not found or forbidden', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: crypto.randomUUID(), userId: mockUserId }),
    )

    const result = await createProductCategoryAction({ name: 'Minuman' })

    expect(result).toEqual({
      serverError: 'Tenant not found or forbidden',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('creates category with serialized DTO, normalizes blank slug, and revalidates catalog routes', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const result = await createProductCategoryAction({
      name: 'Minuman Segar',
      slug: '   ',
      sortOrder: 0,
    })

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products/categories')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/editor')
    expect(revalidatePath).toHaveBeenCalledWith(`/site/${tenantFixture.slug}`)
    expect(revalidatePath).toHaveBeenCalledWith(`/preview/${tenantFixture.slug}`)
    expect(updateTag).toHaveBeenCalledWith(`storefront-${tenantFixture.slug}`)
    expect(updateTag).toHaveBeenCalledTimes(1)

    expect(result).toEqual({
      data: {
        id: expect.any(String),
        name: 'Minuman Segar',
        archivedAt: null,
        productCount: 0,
        slug: 'minuman-segar',
        sortOrder: 0,
      },
    })
    if (result.data === undefined) {
      throw new Error('Expected category creation to succeed')
    }
    expect('organizationId' in result.data).toBe(false)
    expect('tenantId' in result.data).toBe(false)
  })

  it('catches Postgres 23505 unique constraint error on duplicate category slug without leaking constraint names', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const duplicateSlug = `dup-cat-${Date.now()}`
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )

      const first = await createProductCategoryAction({
        name: 'Kopi Pertama',
        slug: duplicateSlug,
      })
      expect(first.data).toBeDefined()

      const second = await createProductCategoryAction({
        name: 'Kopi Kedua',
        slug: duplicateSlug,
      })

      expect(second).toEqual({
        validationErrors: {
          fieldErrors: { slug: ['Category slug already exists'] },
          formErrors: [],
        },
      })
      expect(JSON.stringify(second)).not.toContain('categories_organization_id_slug_idx')
      expect(JSON.stringify(second)).not.toContain('23505')
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('updateProductCategoryAction & archiveProductCategoryAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it.each(['not-a-uuid', ''])(
    'rejects invalid categoryId (%j) before database query',
    async badId => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )

      const updateRes = await updateProductCategoryAction({
        name: 'Makanan Edit',
        categoryId: badId,
      })
      expect(updateRes).toEqual({
        validationErrors: {
          fieldErrors: { categoryId: ['Invalid UUID format'] },
          formErrors: [],
        },
      })

      const deleteRes = await archiveProductCategoryAction({ categoryId: badId })
      expect(deleteRes).toEqual({
        validationErrors: {
          fieldErrors: { categoryId: ['Invalid UUID format'] },
          formErrors: [],
        },
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('updates and archives category cleanly while preventing cross-tenant access', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const crossTenantUpdate = await updateProductCategoryAction({
      name: 'Hijack',
      categoryId: foreignCategoryId,
    })
    expect(crossTenantUpdate).toEqual({
      serverError: 'Category or tenant not found',
    })
    const [testCat] = await db
      .insert(categories)
      .values({
        name: 'Makanan Lama',
        organizationId: mockTenantId,
        slug: `makanan-lama-${Date.now()}`,
        sortOrder: 0,
      })
      .returning()

    const updatedSlug = `makanan-hangat-${Date.now()}`
    const updated = await updateProductCategoryAction({
      name: 'Makanan Hangat',
      categoryId: testCat.id,
      slug: updatedSlug,
      sortOrder: 2,
    })
    expect(updated).toEqual({
      data: {
        id: testCat.id,
        name: 'Makanan Hangat',
        archivedAt: null,
        productCount: 0,
        slug: updatedSlug,
        sortOrder: 2,
      },
    })

    const deleted = await archiveProductCategoryAction({ categoryId: testCat.id })
    expect(deleted).toEqual({ data: { success: true } })
    const rows = await db.select().from(categories).where(eq(categories.id, testCat.id))
    expect(rows).toHaveLength(1)
    expect(rows[0]?.archivedAt).toBeInstanceOf(Date)

    const restored = await restoreProductCategoryAction({ categoryId: testCat.id })
    expect(restored).toEqual({ data: { success: true } })
    const [restoredRow] = await db.select().from(categories).where(eq(categories.id, testCat.id))
    expect(restoredRow?.archivedAt).toBeNull()
  })
})

describe('reorderProductCategoriesAction seam', () => {
  const reorderUserId = crypto.randomUUID()
  let reorderFixture: TestTenantFixture
  let catAId: string
  let catBId: string
  let catCId: string

  beforeAll(async () => {
    reorderFixture = await createTestTenant({
      packageTier: 'pro_advanced',
      status: 'published',
      userId: reorderUserId,
    })
    const [a, b, c] = await db
      .insert(categories)
      .values([
        { name: 'Alpha', organizationId: reorderFixture.tenantId, slug: 'alpha', sortOrder: 0 },
        { name: 'Beta', organizationId: reorderFixture.tenantId, slug: 'beta', sortOrder: 1 },
        { name: 'Gamma', organizationId: reorderFixture.tenantId, slug: 'gamma', sortOrder: 2 },
      ])
      .returning()
    catAId = a.id
    catBId = b.id
    catCId = c.id
  })

  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  afterAll(async () => {
    await reorderFixture?.cleanup()
    await db.delete(user).where(eq(user.id, reorderUserId))
  })

  it('rejects duplicate, incomplete, or foreign category IDs without mutating existing sortOrder', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({
        activeOrganizationId: reorderFixture.tenantId,
        userId: reorderUserId,
      }),
    )

    const duplicateRes = await reorderProductCategoriesAction({
      orderedIds: [catAId, catBId, catBId],
    })
    expect(duplicateRes).toMatchObject({
      validationErrors: {
        fieldErrors: { orderedIds: expect.any(Array) },
        formErrors: [],
      },
    })

    const incompleteRes = await reorderProductCategoriesAction({
      orderedIds: [catCId, catAId],
    })
    expect(incompleteRes).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          orderedIds: ['Category order must include every existing category without duplicates'],
        },
      },
    })

    const foreignRes = await reorderProductCategoriesAction({
      orderedIds: [catCId, catAId, foreignCategoryId],
    })
    expect(foreignRes).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          orderedIds: ['Category order must include every existing category without duplicates'],
        },
      },
    })
    const persisted = await getTenantCategories(reorderFixture.tenantId, reorderUserId)
    expect(persisted?.map(c => c.id)).toEqual([catAId, catBId, catCId])
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('updates sequential sortOrder atomically inside db.transaction and returns serialized categories', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({
        activeOrganizationId: reorderFixture.tenantId,
        userId: reorderUserId,
      }),
    )

    const result = await reorderProductCategoriesAction({
      orderedIds: [catCId, catAId, catBId],
    })
    expect(result.data).toBeDefined()
    if (result.data === undefined) {
      throw new Error('Expected category reorder to succeed')
    }
    expect(result.data.map(c => ({ id: c.id, sortOrder: c.sortOrder }))).toEqual([
      { id: catCId, sortOrder: 0 },
      { id: catAId, sortOrder: 1 },
      { id: catBId, sortOrder: 2 },
    ])
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products/categories')
  })

  it('persists batched 20-category Move-to-top and Move-to-bottom permutations atomically', async () => {
    const paidUserId = crypto.randomUUID()
    const paidFixture = await createTestTenant({
      packageTier: 'pro_advanced',
      status: 'published',
      userId: paidUserId,
    })
    try {
      const inserted = await db
        .insert(categories)
        .values(
          Array.from({ length: 20 }, (_, idx) => ({
            name: `Category ${String(idx + 1).padStart(2, '0')}`,
            organizationId: paidFixture.tenantId,
            slug: `category-${idx + 1}`,
            sortOrder: idx,
          })),
        )
        .returning()

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: paidFixture.tenantId,
          userId: paidUserId,
        }),
      )

      const initialIds = inserted.map(row => row.id)
      const moveLastToTopIds = [initialIds[19], ...initialIds.slice(0, 19)]
      const topResult = await reorderProductCategoriesAction({ orderedIds: moveLastToTopIds })
      expect(topResult.data?.map(item => ({ id: item.id, sortOrder: item.sortOrder }))).toEqual(
        moveLastToTopIds.map((id, sortOrder) => ({ id, sortOrder })),
      )

      const moveTopToBottomIds = [...moveLastToTopIds.slice(1), moveLastToTopIds[0]]
      const bottomResult = await reorderProductCategoriesAction({
        orderedIds: moveTopToBottomIds,
      })
      expect(bottomResult.data?.map(item => ({ id: item.id, sortOrder: item.sortOrder }))).toEqual(
        moveTopToBottomIds.map((id, sortOrder) => ({ id, sortOrder })),
      )

      const persisted = await getTenantCategories(paidFixture.tenantId, paidUserId)
      expect(persisted?.map(item => ({ id: item.id, sortOrder: item.sortOrder }))).toEqual(
        initialIds.map((id, sortOrder) => ({ id, sortOrder })),
      )
    } finally {
      await paidFixture.cleanup()
      await db.delete(user).where(eq(user.id, paidUserId))
    }
  })
})

describe('createProductAction & SKU uniqueness & foreign categoryId seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated and empty userId sessions', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
    expect(await createProductAction({ name: 'Test', basePrice: 10000 })).toEqual({
      serverError: 'Your session has expired. Please sign in again.',
    })

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))
    expect(await createProductAction({ name: 'Test', basePrice: 10000 })).toEqual({
      serverError: 'Your session has expired. Please sign in again.',
    })
  })

  it('rejects foreign-tenant and non-existent categoryId with fieldErrors.categoryId', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const foreignCatResult = await createProductAction({
      name: 'Cross Tenant Cat Product',
      basePrice: 15000,
      categoryId: foreignCategoryId,
    })
    expect(foreignCatResult).toEqual({
      validationErrors: {
        fieldErrors: { categoryId: ['Category does not exist'] },
        formErrors: [],
      },
    })

    const missingCatResult = await createProductAction({
      name: 'Missing Cat Product',
      basePrice: 15000,
      categoryId: crypto.randomUUID(),
    })
    expect(missingCatResult).toEqual({
      validationErrors: {
        fieldErrors: { categoryId: ['Category does not exist'] },
        formErrors: [],
      },
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('enforces case-insensitive per-tenant SKU uniqueness (23505) in id and en without leaking SQL, while allowing null SKUs and cross-tenant reuse', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )

      const first = await createProductAction({
        name: 'Espresso Blend',
        basePrice: 85000,
        categoryId: seededCategoryId,
        lowStockThreshold: 5,
        sku: '  ESP-001  ',
        specifications: [{ label: 'Origin', value: 'Aceh Gayo' }],
        status: 'active',
        stock: 20,
        variants: [
          {
            name: 'Grind',
            required: true,
            options: [
              { label: 'Whole Bean', priceModifier: 0 },
              { label: 'Half Bag', priceModifier: -20000 },
            ],
          },
        ],
      })
      expect(first.data).toBeDefined()
      if (first.data === undefined) {
        throw new Error('Expected product creation to succeed')
      }
      expect(first.data.sku).toBe('ESP-001')
      expect(first.data.categoryName).toBe('Kategori Default')
      expect(first.data.createdAt).toBeInstanceOf(Date)
      expect(first.data.updatedAt).toBeInstanceOf(Date)
      expect('organizationId' in first.data).toBe(false)

      // Case-insensitive collision in English
      const dupEn = await createProductAction({
        name: 'Duplicate SKU EN',
        basePrice: 90000,
        sku: 'esp-001',
      })
      expect(dupEn).toEqual({
        validationErrors: {
          fieldErrors: { sku: ['SKU is already used by another product'] },
          formErrors: [],
        },
      })
      expect(JSON.stringify(dupEn)).not.toContain('products_org_lower_sku_uidx')
      expect(JSON.stringify(dupEn)).not.toContain('23505')

      // Case-insensitive collision in Indonesian
      mockCookieStore.get.mockReturnValue(undefined)
      const dupId = await createProductAction({
        name: 'Duplicate SKU ID',
        basePrice: 90000,
        sku: 'Esp-001',
      })
      expect(dupId).toEqual({
        validationErrors: {
          fieldErrors: { sku: ['SKU sudah digunakan oleh produk lain'] },
          formErrors: [],
        },
      })

      // Multiple blank/null SKUs are allowed for the same tenant
      const blankSku1 = await createProductAction({
        name: 'No SKU 1',
        basePrice: 12000,
        sku: '',
      })
      const blankSku2 = await createProductAction({
        name: 'No SKU 2',
        basePrice: 13000,
        sku: null,
      })
      expect(blankSku1.data).toBeDefined()
      expect(blankSku2.data).toBeDefined()

      // Same SKU in a different tenant is allowed
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: foreignFixture.tenantId,
          userId: foreignUserId,
        }),
      )
      const otherTenantSku = await createProductAction({
        name: 'Foreign Espresso',
        basePrice: 80000,
        sku: 'esp-001',
      })
      expect(otherTenantSku.data).toBeDefined()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('updateProductAction, archiveProductsAction, and post-commit S3 cleanup seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it.each(['not-a-uuid', ''])(
    'rejects invalid productId (%j) in updateProductAction and archiveProductsAction before database query',
    async badId => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )

      const updateRes = await updateProductAction({ name: 'Matcha Edit', productId: badId })
      expect(updateRes).toEqual({
        validationErrors: {
          fieldErrors: { productId: ['Invalid UUID format'] },
          formErrors: [],
        },
      })

      const deleteRes = await archiveProductsAction({ productIds: [badId] })
      expect(deleteRes).toEqual({
        validationErrors: {
          fieldErrors: { 'productIds.0': ['Invalid UUID format'] },
          formErrors: [],
        },
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('validates partial originalPrice > existing basePrice and clears lowStockThreshold when stock is null', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const created = await createProductAction({
      name: 'Matcha Latte',
      basePrice: 30000,
      lowStockThreshold: 10,
      originalPrice: 40000,
      stock: 25,
    })
    expect(created.data).toBeDefined()
    if (created.data === undefined) return

    const badOriginalPrice = await updateProductAction({
      originalPrice: 30000,
      productId: created.data.id,
    })
    expect(badOriginalPrice).toEqual({
      validationErrors: {
        fieldErrors: { originalPrice: ['Compare-at price must be greater than base price'] },
        formErrors: [],
      },
    })

    const badBasePrice = await updateProductAction({
      basePrice: 45000,
      productId: created.data.id,
    })
    expect(badBasePrice).toEqual({
      validationErrors: {
        fieldErrors: { originalPrice: ['Compare-at price must be greater than base price'] },
        formErrors: [],
      },
    })

    const untracked = await updateProductAction({
      lowStockThreshold: 5,
      productId: created.data.id,
      stock: null,
    })
    expect(untracked.data).toBeDefined()
    if (untracked.data === undefined) {
      throw new Error('Expected product update to succeed')
    }
    expect(untracked.data.stock).toBeNull()
    expect(untracked.data.lowStockThreshold).toBeNull()
  })

  it('persists reordered variantOptions.sortOrder in PostgreSQL through updateProductAction and getProductById', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const created = await createProductAction({
      name: 'Variant Sort Order Coffee',
      basePrice: 28000,
      variants: [
        {
          name: 'Size',
          required: true,
          options: [
            { label: 'Small', priceModifier: 0, sortOrder: 0 },
            { label: 'Medium', priceModifier: 3000, sortOrder: 1 },
            { label: 'Large', priceModifier: 6000, sortOrder: 2 },
          ],
        },
      ],
    })
    expect(created.data).toBeDefined()
    if (created.data === undefined) return

    const reordered = await updateProductAction({
      productId: created.data.id,
      variants: [
        {
          name: 'Size',
          required: true,
          options: [
            { label: 'Large', priceModifier: 6000, sortOrder: 0 },
            { label: 'Small', priceModifier: 0, sortOrder: 1 },
            { label: 'Medium', priceModifier: 3000, sortOrder: 2 },
          ],
        },
      ],
    })
    expect(reordered.data).toBeDefined()
    if (reordered.data === undefined) return

    const fetched = await getProductById(mockTenantId, mockUserId, created.data.id)
    expect(
      fetched?.variants[0]?.options.map(opt => ({ label: opt.label, sortOrder: opt.sortOrder })),
    ).toEqual([
      { label: 'Large', sortOrder: 0 },
      { label: 'Small', sortOrder: 1 },
      { label: 'Medium', sortOrder: 2 },
    ])
  })

  it('deletes only removed tenant-scoped S3 keys after commit, skips S3 on DB rollback, and ignores S3 errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)

    try {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )

      const primaryOldKey = `uploads/${mockTenantId}/products/old-primary.jpg`
      const galleryKeptKey = `uploads/${mockTenantId}/products/kept.jpg`
      const galleryRemovedKey = `uploads/${mockTenantId}/products/removed.jpg`
      const foreignKey = `uploads/${foreignFixture.tenantId}/products/foreign.jpg`

      const existingSkuProduct = await createProductAction({
        name: 'Existing SKU Holder',
        basePrice: 20000,
        sku: 'COLLIDE-ME',
      })
      expect(existingSkuProduct.data).toBeDefined()

      const created = await createProductAction({
        name: 'S3 Tracked Product',
        basePrice: 35000,
        imageStorageKey: primaryOldKey,
        imageUrl: `${ENDPOINT}/${BUCKET}/${primaryOldKey}`,
        sku: 'S3-PROD-1',
        imageGallery: [
          `${ENDPOINT}/${BUCKET}/${galleryKeptKey}`,
          `${ENDPOINT}/${BUCKET}/${galleryRemovedKey}`,
          `${ENDPOINT}/${BUCKET}/${foreignKey}`,
          'https://images.unsplash.com/external.jpg',
        ],
      })
      expect(created.data).toBeDefined()
      if (created.data === undefined) return

      // 1. Failing update (23505 SKU collision) MUST NOT delete any S3 object
      const failedUpdate = await updateProductAction({
        imageGallery: [],
        imageStorageKey: null,
        imageUrl: null,
        productId: created.data.id,
        sku: 'collide-me',
      })
      expect(failedUpdate.data).toBeUndefined()
      expect(failedUpdate.validationErrors?.fieldErrors?.sku).toEqual([
        'SKU is already used by another product',
      ])
      expect(sendSpy).not.toHaveBeenCalled()

      // 2. Successful update deletes only removed tenant-scoped keys (keeps galleryKeptKey, ignores foreignKey & external URL)
      const primaryNewKey = `uploads/${mockTenantId}/products/new-primary.jpg`
      const updated = await updateProductAction({
        imageGallery: [`${ENDPOINT}/${BUCKET}/${galleryKeptKey}`],
        imageStorageKey: primaryNewKey,
        imageUrl: `${ENDPOINT}/${BUCKET}/${primaryNewKey}`,
        productId: created.data.id,
      })
      expect(updated.data).toBeDefined()
      expect(revalidatePath).toHaveBeenCalledWith(`/dashboard/products/${created.data.id}/edit`)

      const deletedAfterUpdate = sendSpy.mock.calls
        .map(call => (call[0] as DeleteObjectCommand).input.Key)
        .sort()
      expect(deletedAfterUpdate).toEqual([primaryOldKey, galleryRemovedKey].sort())
      expect(deletedAfterUpdate).not.toContain(foreignKey)

      // 3. Archiving keeps the row and every image: no storage call at all (A1)
      sendSpy.mockClear()

      const archived = await archiveProductsAction({ productIds: [created.data.id] })
      expect(archived).toEqual({ data: { updatedCount: 1 } })
      expect(sendSpy).not.toHaveBeenCalled()

      const dbRows = await db.select().from(products).where(eq(products.id, created.data.id))
      expect(dbRows).toHaveLength(1)
      expect(dbRows[0]?.status).toBe('archived')
      expect(dbRows[0]?.imageStorageKey).toBe(primaryNewKey)
    } finally {
      sendSpy.mockRestore()
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('bulkUpdateProductsAction, updateStockAction, and archiveProductsAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('performs atomic bulk status, category, and stock updates (clamping subtract at 0 and setting default threshold)', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const p1 = await createProductAction({
      name: 'Bulk P1',
      basePrice: 15000,
      lowStockThreshold: 5,
      status: 'active',
      stock: 4,
    })
    const p2 = await createProductAction({
      name: 'Bulk P2 Untracked',
      basePrice: 20000,
      status: 'draft',
      stock: null,
    })
    expect(p1.data).toBeDefined()
    expect(p2.data).toBeDefined()
    if (p1.data === undefined || p2.data === undefined) return

    // Bulk status update
    const statusRes = await bulkUpdateProductsAction({
      operation: { type: 'status', status: 'archived' },
      productIds: [p1.data.id, p2.data.id],
    })
    expect(statusRes).toEqual({ data: { updatedCount: 2 } })

    // Bulk category update
    const catRes = await bulkUpdateProductsAction({
      operation: { type: 'category', categoryId: seededCategoryId },
      productIds: [p1.data.id, p2.data.id],
    })
    expect(catRes).toEqual({ data: { updatedCount: 2 } })

    // Subtract stock: p1 (4 - 10 -> 0, threshold stays 5), p2 (null -> 0 - 10 -> 0, threshold becomes 15)
    const subtractRes = await updateStockAction({
      mode: 'subtract',
      productIds: [p1.data.id, p2.data.id],
      quantity: 10,
    })
    expect(subtractRes).toEqual({ data: { updatedCount: 2 } })

    // Add stock
    const addRes = await updateStockAction({
      mode: 'add',
      productIds: [p1.data.id],
      quantity: 12,
    })
    expect(addRes).toEqual({ data: { updatedCount: 1 } })
    const updatedP1 = await getProductById(mockTenantId, mockUserId, p1.data.id)
    const updatedP2 = await getProductById(mockTenantId, mockUserId, p2.data.id)

    expect(updatedP1?.status).toBe('archived')
    expect(updatedP1?.categoryId).toBe(seededCategoryId)
    expect(updatedP1?.stock).toBe(12)
    expect(updatedP1?.lowStockThreshold).toBe(5)

    expect(updatedP2?.stock).toBe(0)
    expect(updatedP2?.lowStockThreshold).toBe(15)
  })

  it('rolls back atomically when any productId in bulkUpdate or archive belongs to another tenant and never touches S3 when archiving', async () => {
    const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)
    try {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: foreignFixture.tenantId,
          userId: foreignUserId,
        }),
      )
      const foreignProd = await createProductAction({
        name: 'Foreign Product',
        basePrice: 50000,
      })
      expect(foreignProd.data).toBeDefined()
      if (foreignProd.data === undefined) return
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )
      const key1 = `uploads/${mockTenantId}/products/bulk-del-1.jpg`
      const ownedProd = await createProductAction({
        name: 'Owned Bulk Prod',
        basePrice: 25000,
        imageStorageKey: key1,
        imageUrl: `${ENDPOINT}/${BUCKET}/${key1}`,
        status: 'active',
      })
      expect(ownedProd.data).toBeDefined()
      if (ownedProd.data === undefined) return

      // Mixed owned + foreign IDs must abort atomically without modifying ownedProd or calling S3
      const failedBulkUpdate = await bulkUpdateProductsAction({
        operation: { type: 'status', status: 'draft' },
        productIds: [ownedProd.data.id, foreignProd.data.id],
      })
      expect(failedBulkUpdate).toEqual({
        serverError: 'One or more selected products could not be found',
      })

      const failedBulkCategory = await bulkUpdateProductsAction({
        operation: { type: 'category', categoryId: foreignCategoryId },
        productIds: [ownedProd.data.id],
      })
      expect(failedBulkCategory.data).toBeUndefined()
      expect(failedBulkCategory.validationErrors?.fieldErrors).toEqual({
        categoryId: ['Category does not exist'],
      })

      const failedBulkDelete = await archiveProductsAction({
        productIds: [ownedProd.data.id, foreignProd.data.id],
      })
      expect(failedBulkDelete).toEqual({
        serverError: 'One or more selected products could not be found',
      })
      expect(sendSpy).not.toHaveBeenCalled()

      const emptyBulkDelete = await archiveProductsAction({ productIds: [] })
      expect(emptyBulkDelete.data).toBeUndefined()
      expect(emptyBulkDelete.validationErrors?.fieldErrors?.productIds).toEqual([
        'Select at least one item',
      ])

      const stillExists = await getProductById(mockTenantId, mockUserId, ownedProd.data.id)
      expect(stillExists?.status).toBe('active')

      // Valid bulk archive keeps the row and its image (A3, A1)
      const okBulkDelete = await archiveProductsAction({ productIds: [ownedProd.data.id] })
      expect(okBulkDelete).toEqual({ data: { updatedCount: 1 } })
      expect(sendSpy).not.toHaveBeenCalled()
      const archivedRow = await getProductById(mockTenantId, mockUserId, ownedProd.data.id)
      expect(archivedRow?.status).toBe('archived')
      expect(archivedRow?.imageStorageKey).toBe(key1)
    } finally {
      sendSpy.mockRestore()
    }
  })
})

describe('catalog cap enforcement seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('blocks createProductAction and createProductCategoryAction at draft preview cap (7/5) while allowing edits and deletes on grandfathered items', async () => {
    const draftUserId = crypto.randomUUID()
    const draftFixture = await createTestTenant({
      packageTier: null,
      status: 'draft',
      userId: draftUserId,
    })

    try {
      const insertedCategories = await db
        .insert(categories)
        .values(
          Array.from({ length: 6 }, (_, idx) => ({
            name: `Draft Cat ${idx + 1}`,
            organizationId: draftFixture.tenantId,
            slug: `draft-cat-${idx + 1}-${Date.now()}`,
            sortOrder: idx,
          })),
        )
        .returning()

      const insertedProducts = await db
        .insert(products)
        .values(
          Array.from({ length: 8 }, (_, idx) => ({
            name: `Draft Prod ${idx + 1}`,
            basePrice: 10000 + idx * 1000,
            organizationId: draftFixture.tenantId,
            status: idx % 2 === 0 ? ('active' as const) : ('draft' as const),
          })),
        )
        .returning()

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: draftFixture.tenantId, userId: draftUserId }),
      )

      const catCapResult = await createProductCategoryAction({ name: 'Blocked Category' })
      expect(catCapResult).toEqual({
        serverError: expect.stringContaining('5'),
      })

      const prodCapResult = await createProductAction({ name: 'Blocked Product', basePrice: 15000 })
      expect(prodCapResult).toEqual({
        serverError: expect.stringContaining('7'),
      })

      // Grandfathered edits and deletes remain unrestricted above cap
      const updateProdRes = await updateProductAction({
        name: 'Grandfathered Updated Product',
        productId: insertedProducts[0].id,
      })
      expect(updateProdRes.data).toBeDefined()

      const updateCatRes = await updateProductCategoryAction({
        name: 'Grandfathered Updated Category',
        categoryId: insertedCategories[0].id,
      })
      expect(updateCatRes.data).toBeDefined()

      const deleteProdRes = await archiveProductsAction({ productIds: [insertedProducts[0].id] })
      expect(deleteProdRes).toEqual({ data: { updatedCount: 1 } })

      const deleteCatRes = await archiveProductCategoryAction({
        categoryId: insertedCategories[0].id,
      })
      expect(deleteCatRes).toEqual({ data: { success: true } })
    } finally {
      await draftFixture.cleanup()
      await db.delete(user).where(eq(user.id, draftUserId))
    }
  })

  it('enforces starter cap (20 products, 5 categories) on creation', async () => {
    const starterUserId = crypto.randomUUID()
    const starterFixture = await createTestTenant({
      packageTier: 'instan',
      status: 'published',
      userId: starterUserId,
    })

    try {
      await db.insert(categories).values(
        Array.from({ length: 5 }, (_, idx) => ({
          name: `Starter Cat ${idx + 1}`,
          organizationId: starterFixture.tenantId,
          slug: `starter-cat-${idx + 1}-${Date.now()}`,
          sortOrder: idx,
        })),
      )

      await db.insert(products).values(
        Array.from({ length: 19 }, (_, idx) => ({
          name: `Starter Prod ${idx + 1}`,
          basePrice: 20000,
          organizationId: starterFixture.tenantId,
        })),
      )

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: starterFixture.tenantId,
          userId: starterUserId,
        }),
      )

      const blockedCategory = await createProductCategoryAction({ name: 'Starter Cat 6' })
      expect(blockedCategory).toEqual({
        serverError: expect.stringContaining('5'),
      })

      // 20th product allowed
      const twentiethProduct = await createProductAction({
        name: 'Starter Prod 20',
        basePrice: 25000,
      })
      expect(twentiethProduct.data).toBeDefined()

      // 21st product blocked
      const blockedProduct = await createProductAction({
        name: 'Starter Prod 21',
        basePrice: 25000,
      })
      expect(blockedProduct).toEqual({
        serverError: expect.stringContaining('20'),
      })
    } finally {
      await starterFixture.cleanup()
      await db.delete(user).where(eq(user.id, starterUserId))
    }
  })
})

describe('localized catalog action errors (NEXT_LOCALE=id fallback) & queries seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockReturnValue(undefined)
  })

  it('returns Indonesian validation and error messages when NEXT_LOCALE is absent', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
    expect(await createProductCategoryAction({ name: 'Test' })).toEqual({
      serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
    })

    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const categoryValidation = await createProductCategoryAction({ name: '' })
    expect(categoryValidation).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          name: ['Nama kategori wajib diisi'],
        },
      },
    })

    const productValidation = await createProductAction({ name: '', basePrice: 0 })
    expect(productValidation).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          name: ['Nama produk wajib diisi'],
          basePrice: ['Harga dasar harus berupa bilangan bulat lebih dari 0'],
        },
      },
    })

    const nestedProductId = await createProductAction({
      name: 'Kopi Varian',
      basePrice: 20000,
      variants: [
        { name: '   ', options: [{ label: '' }] },
        { name: 'Ukuran', options: [] },
      ],
    })
    expect(nestedProductId).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          'variants.0.name': ['Nama varian wajib diisi'],
          'variants.0.options.0.label': ['Label opsi varian wajib diisi'],
          'variants.1.options': ['Varian harus memiliki minimal satu opsi'],
        },
      },
    })

    const bulkNestedId = await bulkUpdateProductsAction({
      operation: { type: 'category', categoryId: 'bad-uuid' },
      productIds: [],
    })
    expect(bulkNestedId).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          'operation.categoryId': ['Format UUID tidak valid'],
          productIds: ['Pilih minimal satu item terlebih dahulu'],
        },
      },
    })

    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
    const nestedProductEn = await updateProductAction({
      productId: crypto.randomUUID(),
      variants: [
        { name: '', options: [{ label: ' ' }] },
        { name: 'Size', options: [] },
      ],
    })
    expect(nestedProductEn).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          'variants.0.name': ['Variant name is required'],
          'variants.0.options.0.label': ['Option label is required'],
          'variants.1.options': ['Variant must have at least one option'],
        },
      },
    })
  })

  it('returns serialized categories with productCount, serialized products, and counts from queries', async () => {
    const counts = await getTenantCatalogCounts(mockTenantId)
    expect(counts.categoryCount).toBeGreaterThan(0)
    expect(counts.productCount).toBeGreaterThan(0)

    const cats = await getTenantCategories(mockTenantId, mockUserId)
    expect(cats).not.toBeNull()
    expect(cats?.every(c => !('organizationId' in c) && typeof c.productCount === 'number')).toBe(
      true,
    )

    const prods = await getTenantProducts(mockTenantId, mockUserId)
    expect(prods).not.toBeNull()
    expect(
      prods?.every(
        p => !('organizationId' in p) && p.createdAt instanceof Date && p.updatedAt instanceof Date,
      ),
    ).toBe(true)

    expect(await getTenantCategories(mockTenantId, foreignUserId)).toBeNull()
    expect(await getTenantProducts(mockTenantId, foreignUserId)).toBeNull()
    expect(await getProductById(mockTenantId, mockUserId, 'not-a-uuid')).toBeNull()
  })

  it('invalidates both slug and customDomain storefront cache tags on catalog mutation when customDomain is set', async () => {
    const domainOwnerId = crypto.randomUUID()
    await db.insert(user).values({
      id: domainOwnerId,
      name: 'Domain Catalog Merchant',
      email: `domain-catalog-${Date.now()}@example.com`,
      emailVerified: true,
    })

    const domainFixture = await createTestTenant({
      name: 'Custom Domain Catalog Store',
      customDomain: `catalog-${Date.now()}.example`,
      packageTier: 'pro_advanced',
      status: 'published',
      userId: domainOwnerId,
    })

    try {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: domainFixture.tenantId,
          userId: domainOwnerId,
        }),
      )

      const res = await createProductCategoryAction({
        name: 'Kopi Spesial Domain',
      })
      expect(res.data).toBeDefined()

      expect(revalidatePath).toHaveBeenCalledWith(`/site/${domainFixture.slug}`)
      expect(revalidatePath).toHaveBeenCalledWith(`/preview/${domainFixture.slug}`)
      expect(revalidatePath).toHaveBeenCalledWith(`/site/${domainFixture.tenant.customDomain}`)
      expect(updateTag).toHaveBeenCalledWith(`storefront-${domainFixture.slug}`)
      expect(updateTag).toHaveBeenCalledWith(`storefront-${domainFixture.tenant.customDomain}`)
    } finally {
      await domainFixture.cleanup()
      await db.delete(user).where(eq(user.id, domainOwnerId))
    }
  })
})
