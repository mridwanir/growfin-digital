import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import crypto from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { organization as tenants, userInNeonAuth } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import {
  createProductAction,
  createProductCategoryAction,
  deleteProductAction,
  deleteProductCategoryAction,
  updateProductAction,
  updateProductCategoryAction,
  updateTenantSettingsAction,
} from '@/features/dashboard/server'
import { auth } from '@/lib/auth/server'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))
const mockCookieStore = {
  delete: vi.fn(),
  get: vi.fn(),
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

const mockUserId = crypto.randomUUID()
const mockTenantId = crypto.randomUUID()
let seededCategoryId: string
let tenantFixture: TestTenantFixture

beforeAll(async () => {
  await db.insert(userInNeonAuth).values({
    id: mockUserId,
    name: 'Merchant Test',
    email: `merchant-actions-${Date.now()}@example.com`,
    emailVerified: true,
  })

  tenantFixture = await createTestTenant({
    id: mockTenantId,
    name: 'Test Store',
    address: 'Jl. Senopati No. 10',
    category: 'Retail & Fashion',
    city: 'Jakarta Selatan',
    phone: '08123456789',
    status: 'published',
    userId: mockUserId,
    brandingContent: {
      socialLinks: {
        instagram: { active: true, url: 'https://instagram.com/test' },
      },
    },
    operatingHours: {
      closeTime: '21:00',
      isOpen: true,
      openTime: '08:00',
      raw: '08:00 - 21:00',
    },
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
})

afterAll(async () => {
  await tenantFixture?.cleanup()
  await db.delete(userInNeonAuth).where(eq(userInNeonAuth.id, mockUserId))
})

describe('updateTenantSettingsAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await updateTenantSettingsAction({
      address: 'Jl. Merdeka No. 1',
    })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated requests when session user id is missing', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))

    const result = await updateTenantSettingsAction({
      address: 'Jl. Merdeka No. 1',
    })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects invalid schema inputs with field error details', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const invalidInput = {
      address: 99999,
      operatingHours: {
        isOpen: 'not-a-boolean',
      },
    }

    const result = await updateTenantSettingsAction(invalidInput)

    expect(result).toMatchObject({
      error: expect.any(String),
      success: false,
      fieldErrors: expect.objectContaining({
        address: expect.any(Array),
      }),
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects modification of tenant owned by another user or non-existent tenant', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: crypto.randomUUID(), userId: mockUserId }),
    )

    const result = await updateTenantSettingsAction({
      address: 'Jl. Sudirman No. 10',
      city: 'Jakarta Selatan',
      phone: '08123456789',
    })

    expect(result).toEqual({
      error: 'Tenant not found or forbidden',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('updates tenant settings, calls revalidatePath, and returns success result object', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const payload = {
      address: 'Jl. Senopati No. 42',
      city: 'Jakarta Selatan',
      phone: '08123456789',
      operatingHours: {
        closeTime: '21:00',
        isOpen: true,
        openTime: '08:00',
        raw: '08:00 - 21:00',
      },
      socialLinks: {
        instagram: { active: true, url: 'https://instagram.com/test' },
      },
    }

    const result = await updateTenantSettingsAction(payload)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/settings')
    expect(result).toMatchObject({
      success: true,
      data: {
        id: mockTenantId,
        address: 'Jl. Senopati No. 42',
        city: 'Jakarta Selatan',
        phone: '08123456789',
      },
    })

    const [updated] = await db.select().from(tenants).where(eq(tenants.id, mockTenantId))
    expect(updated.address).toBe('Jl. Senopati No. 42')
    expect(updated.city).toBe('Jakarta Selatan')
    expect(updated.phone).toBe('08123456789')
  })

  it('resolves active organization from session.activeOrganizationId when tenantId is omitted', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const payload = {
      address: 'Jl. Melawai No. 12',
      city: 'Jakarta Selatan',
    }

    const result = await updateTenantSettingsAction(payload)

    expect(result).toMatchObject({
      success: true,
      data: {
        id: mockTenantId,
        address: 'Jl. Melawai No. 12',
      },
    })
  })

  it('resolves active organization from cookie when tenantId is omitted and session activeOrganizationId is null', async () => {
    mockCookieStore.get.mockImplementation((name: string) => {
      if (name === 'better-auth.active_organization_id') {
        return { name, value: mockTenantId }
      }
      return undefined
    })

    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: null, userId: mockUserId }),
    )

    const payload = {
      address: 'Jl. Panglima Polim No. 5',
    }

    const result = await updateTenantSettingsAction(payload)

    expect(result).toMatchObject({
      success: true,
      data: {
        id: mockTenantId,
        address: 'Jl. Panglima Polim No. 5',
      },
    })
  })

  it('falls back to user first organization when tenantId is omitted and no cookie or session activeOrganizationId exists', async () => {
    mockCookieStore.get.mockReturnValue(undefined)

    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: null, userId: mockUserId }),
    )

    const payload = {
      city: 'Jakarta Pusat',
    }

    const result = await updateTenantSettingsAction(payload)

    expect(result).toMatchObject({
      success: true,
      data: {
        id: mockTenantId,
        city: 'Jakarta Pusat',
      },
    })
  })

  it('catches unexpected server errors during auth or revalidation and returns sanitized ActionResult', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.spyOn(auth, 'getSession').mockRejectedValueOnce(
        new Error('SELECT * FROM organization failed: ECONNREFUSED 10.0.0.5:5432'),
      )

      const authErrResult = await updateTenantSettingsAction({ city: 'Bandung' })

      expect(authErrResult).toEqual({
        error: 'Failed to update tenant settings',
        success: false,
      })
      expect(consoleErrorSpy).toHaveBeenCalled()

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )
      vi.mocked(revalidatePath).mockImplementationOnce(() => {
        throw new Error('Next cache error: internal stack')
      })

      const revalErrResult = await updateTenantSettingsAction({ city: 'Surabaya' })

      expect(revalErrResult).toEqual({
        error: 'Failed to update tenant settings',
        success: false,
      })
      expect(consoleErrorSpy).toHaveBeenCalledTimes(2)
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('createProductCategoryAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await createProductCategoryAction({ name: 'Makanan' })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects invalid schema inputs with field error details', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await createProductCategoryAction({
      name: '',
      sortOrder: 1.5,
    })

    expect(result).toMatchObject({
      error: 'Category name is required',
      success: false,
      fieldErrors: expect.objectContaining({
        name: expect.arrayContaining(['Category name is required']),
        sortOrder: expect.any(Array),
      }),
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects creation when tenant is not found or forbidden', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: crypto.randomUUID(), userId: mockUserId }),
    )

    const result = await createProductCategoryAction({ name: 'Minuman' })

    expect(result).toEqual({
      error: 'Tenant not found or forbidden',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
  it('creates category, calls revalidatePath, and returns success result object', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const payload = {
      name: 'Minuman Segar',
      slug: `minuman-segar-${Date.now()}`,
      sortOrder: 0,
    }

    const result = await createProductCategoryAction(payload)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products')
    expect(result).toMatchObject({
      success: true,
      data: {
        name: 'Minuman Segar',
        tenantId: mockTenantId,
      },
    })
  })

  it('resolves active organization from session when tenantId is omitted', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const result = await createProductCategoryAction({
      name: 'Minuman Dingin Session',
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        name: 'Minuman Dingin Session',
        organizationId: mockTenantId,
      },
    })
  })

  it('catches Postgres 23505 unique constraint error on duplicate category slug and returns sanitized ActionResult', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const duplicateSlug = `dup-cat-${Date.now()}`
      vi.spyOn(auth, 'getSession').mockResolvedValue(createMerchantSession({ userId: mockUserId }))

      const first = await createProductCategoryAction({
        name: 'Kopi Pertama',
        slug: duplicateSlug,
      })
      expect(first.success).toBe(true)

      const second = await createProductCategoryAction({
        name: 'Kopi Kedua',
        slug: duplicateSlug,
      })

      expect(second).toEqual({
        error: 'Category slug already exists',
        fieldErrors: { slug: ['Category slug already exists'] },
        success: false,
      })
      expect(JSON.stringify(second)).not.toContain('categories_organization_id_slug_idx')
      expect(JSON.stringify(second)).not.toContain('23505')
      expect(revalidatePath).toHaveBeenCalledTimes(2)
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('updateProductCategoryAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await updateProductCategoryAction(crypto.randomUUID(), {
      name: 'Makanan Baru',
    })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects invalid schema inputs with field error details', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await updateProductCategoryAction(crypto.randomUUID(), {
      name: '',
      sortOrder: 'invalid' as unknown as number,
    })

    expect(result).toMatchObject({
      error: expect.any(String),
      success: false,
      fieldErrors: expect.objectContaining({
        name: expect.any(Array),
        sortOrder: expect.any(Array),
      }),
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['not-a-uuid', ''])(
    'rejects invalid categoryId (%j) before database query',
    async badId => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await updateProductCategoryAction(badId, {
        name: 'Makanan Edit',
      })

      expect(result).toEqual({
        error: 'Invalid category ID',
        fieldErrors: { categoryId: ['Invalid UUID'] },
        success: false,
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('rejects update when category or tenant is not found', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await updateProductCategoryAction(crypto.randomUUID(), {
      name: 'Makanan Edit',
    })

    expect(result).toEqual({
      error: 'Category or tenant not found',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('updates category, calls revalidatePath, and returns success result object', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const [testCat] = await db
      .insert(categories)
      .values({
        name: 'Makanan Lama',
        organizationId: mockTenantId,
        slug: `makanan-lama-${Date.now()}`,
        sortOrder: 0,
      })
      .returning()

    const payload = {
      name: 'Makanan Hangat',
      slug: `makanan-hangat-${Date.now()}`,
      sortOrder: 1,
    }

    const result = await updateProductCategoryAction(testCat.id, payload)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products')
    expect(result).toMatchObject({
      success: true,
      data: {
        id: testCat.id,
        name: 'Makanan Hangat',
        sortOrder: 1,
      },
    })
  })

  it('catches Postgres 23505 unique constraint error when updating category slug to an existing slug', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const takenSlug = `taken-slug-${Date.now()}`
      const [catA, catB] = await db
        .insert(categories)
        .values([
          {
            name: 'Cat A',
            organizationId: mockTenantId,
            slug: takenSlug,
            sortOrder: 0,
          },
          {
            name: 'Cat B',
            organizationId: mockTenantId,
            slug: `cat-b-${Date.now()}`,
            sortOrder: 1,
          },
        ])
        .returning()

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await updateProductCategoryAction(catB.id, { slug: takenSlug })

      expect(result).toEqual({
        error: 'Category slug already exists',
        fieldErrors: { slug: ['Category slug already exists'] },
        success: false,
      })
      expect(revalidatePath).not.toHaveBeenCalled()
      expect(consoleErrorSpy).toHaveBeenCalled()
      void catA
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('deleteProductCategoryAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await deleteProductCategoryAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['not-a-uuid', ''])(
    'rejects invalid categoryId (%j) before database query',
    async badId => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await deleteProductCategoryAction(badId)

      expect(result).toEqual({
        error: 'Invalid category ID',
        fieldErrors: { categoryId: ['Invalid UUID'] },
        success: false,
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('rejects deletion when category or tenant is not found', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await deleteProductCategoryAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Category or tenant not found',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
  it('deletes category, calls revalidatePath, and returns success result object', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const [cat] = await db
      .insert(categories)
      .values({
        name: 'Makanan Hapus',
        organizationId: mockTenantId,
        slug: `makanan-hapus-${Date.now()}`,
        sortOrder: 0,
      })
      .returning()

    const result = await deleteProductCategoryAction(cat.id)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products')
    expect(result).toEqual({
      data: { success: true },
      success: true,
    })

    const rows = await db.select().from(categories).where(eq(categories.id, cat.id))
    expect(rows).toHaveLength(0)
  })

  it('catches unexpected server errors and returns sanitized ActionResult', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.spyOn(auth, 'getSession').mockRejectedValueOnce(new Error('DB socket failure'))

      const result = await deleteProductCategoryAction(crypto.randomUUID())

      expect(result).toEqual({
        error: 'Failed to delete category',
        success: false,
      })
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('createProductAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await createProductAction({
      name: 'Test Product',
      basePrice: 50000,
    })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated requests when session user id is missing', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))

    const result = await createProductAction({
      name: 'Test Product',
      basePrice: 50000,
    })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects invalid schema inputs with field error details', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await createProductAction({
      name: '',
      basePrice: -10,
      variants: [
        {
          name: '',
          options: [],
        },
      ],
    })

    expect(result).toMatchObject({
      error: expect.any(String),
      success: false,
      fieldErrors: expect.objectContaining({
        name: expect.arrayContaining(['Product name is required']),
        basePrice: expect.arrayContaining(['Base price must be a non-negative integer']),
      }),
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects creation when tenant is not found or forbidden', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: crypto.randomUUID(), userId: mockUserId }),
    )

    const result = await createProductAction({
      name: 'Nasi Goreng',
      basePrice: 25000,
    })

    expect(result).toEqual({
      error: 'Tenant not found or forbidden',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('creates product, calls revalidatePath, and returns success result object', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const payload = {
      name: 'Nasi Goreng Spesial',
      basePrice: 30000,
      categoryId: seededCategoryId,
      description: 'Enak dan lezat',
      imageStorageKey: 'products/img.jpg',
      imageUrl: 'https://example.com/img.jpg',
      isActive: true,
      originalPrice: 35000,
      stock: 50,
      variants: [
        {
          name: 'Pedas',
          required: false,
          options: [
            {
              label: 'Sedang',
              priceModifier: 0,
              sortOrder: 0,
            },
          ],
        },
      ],
    }

    const result = await createProductAction(payload)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products')
    expect(result).toMatchObject({
      success: true,
      data: {
        name: 'Nasi Goreng Spesial',
        basePrice: 30000,
        variants: [
          expect.objectContaining({
            name: 'Pedas',
            options: [expect.objectContaining({ label: 'Sedang', priceModifier: 0 })],
          }),
        ],
      },
    })
  })

  it('resolves active organization from session when tenantId is omitted', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const result = await createProductAction({
      name: 'Mie Ayam Session',
      basePrice: 20000,
      categoryId: seededCategoryId,
      description: 'Session scoped product',
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        name: 'Mie Ayam Session',
        organizationId: mockTenantId,
      },
    })
  })

  it('catches Postgres 23503 foreign key violation on non-existent categoryId and returns sanitized ActionResult', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await createProductAction({
        name: 'Produk FK Gagal',
        basePrice: 15000,
        categoryId: crypto.randomUUID(),
      })

      expect(result).toEqual({
        error: 'Referenced category not found',
        fieldErrors: { categoryId: ['Category does not exist'] },
        success: false,
      })
      expect(JSON.stringify(result)).not.toContain('products_category_id')
      expect(JSON.stringify(result)).not.toContain('23503')
      expect(revalidatePath).not.toHaveBeenCalled()
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('deleteProductAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await deleteProductAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated requests when session user id is missing', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))

    const result = await deleteProductAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['not-a-uuid', ''])(
    'rejects invalid productId (%j) before database query',
    async badId => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await deleteProductAction(badId)

      expect(result).toEqual({
        error: 'Invalid product ID',
        fieldErrors: { productId: ['Invalid UUID'] },
        success: false,
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('rejects deletion when product or tenant is not found', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await deleteProductAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Product or tenant not found',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('deletes product, calls revalidatePath, and returns success result object', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const [prod] = await db
      .insert(products)
      .values({
        name: 'Prod To Delete',
        basePrice: 20000,
        organizationId: mockTenantId,
      })
      .returning()

    const result = await deleteProductAction(prod.id)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products')
    expect(result).toEqual({
      data: { success: true },
      success: true,
    })

    const rows = await db.select().from(products).where(eq(products.id, prod.id))
    expect(rows).toHaveLength(0)
  })

  it('catches unexpected server errors and returns sanitized ActionResult', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.spyOn(auth, 'getSession').mockRejectedValueOnce(new Error('DB pool exhausted'))

      const result = await deleteProductAction(crypto.randomUUID())

      expect(result).toEqual({
        error: 'Failed to delete product',
        success: false,
      })
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('updateProductAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await updateProductAction(crypto.randomUUID(), {
      name: 'Updated Product',
      basePrice: 50000,
    })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated requests when session user id is missing', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))

    const result = await updateProductAction(crypto.randomUUID(), {
      name: 'Updated Product',
      basePrice: 50000,
    })

    expect(result).toEqual({
      error: 'Unauthorized',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['not-a-uuid', ''])(
    'rejects invalid productId (%j) before database query',
    async badId => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await updateProductAction(badId, {
        name: 'Updated Product',
        basePrice: 50000,
      })

      expect(result).toEqual({
        error: 'Invalid product ID',
        fieldErrors: { productId: ['Invalid UUID'] },
        success: false,
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('rejects invalid schema inputs with field error details', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await updateProductAction(crypto.randomUUID(), {
      name: '',
      basePrice: -5000,
      variants: [
        {
          name: '',
          options: [],
        },
      ],
    })

    expect(result).toMatchObject({
      error: expect.any(String),
      success: false,
      fieldErrors: expect.objectContaining({
        name: expect.arrayContaining(['Product name is required']),
        basePrice: expect.arrayContaining(['Base price must be a non-negative integer']),
      }),
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects invalid variant option labels and non-integer price modifiers', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await updateProductAction(crypto.randomUUID(), {
      variants: [
        {
          name: 'Ukuran',
          options: [
            {
              label: '',
              priceModifier: 2500.5,
            },
          ],
        },
      ],
    })

    expect(result).toMatchObject({
      error: expect.any(String),
      fieldErrors: expect.any(Object),
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects modification when product or tenant is not found', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await updateProductAction(crypto.randomUUID(), {
      name: 'Nasi Goreng Mercon',
      basePrice: 28000,
    })

    expect(result).toEqual({
      error: 'Product or tenant not found',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
  it('updates product and variants atomically, calls revalidatePath, and returns success result object', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const [prod] = await db
      .insert(products)
      .values({
        name: 'Nasi Goreng Lama',
        basePrice: 25000,
        categoryId: seededCategoryId,
        organizationId: mockTenantId,
      })
      .returning()

    const payload = {
      name: 'Nasi Goreng Spesial Pedas',
      basePrice: 32000,
      categoryId: seededCategoryId,
      description: 'Pedas nikmat',
      imageStorageKey: 'products/img-2.jpg',
      imageUrl: 'https://example.com/img-2.jpg',
      isActive: true,
      originalPrice: 40000,
      stock: 30,
      variants: [
        {
          name: 'Level Pedas',
          required: true,
          options: [
            {
              label: 'Level 5',
              priceModifier: 3000,
              sortOrder: 0,
            },
          ],
        },
      ],
    }

    const result = await updateProductAction(prod.id, payload)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/products')
    expect(result).toMatchObject({
      success: true,
      data: {
        id: prod.id,
        name: 'Nasi Goreng Spesial Pedas',
        basePrice: 32000,
        variants: [
          expect.objectContaining({
            name: 'Level Pedas',
            options: [expect.objectContaining({ label: 'Level 5', priceModifier: 3000 })],
          }),
        ],
      },
    })

    const [updated] = await db.select().from(products).where(eq(products.id, prod.id))
    expect(updated.name).toBe('Nasi Goreng Spesial Pedas')
    expect(updated.basePrice).toBe(32000)
  })

  it('catches Postgres 23503 foreign key violation when updating product with non-existent categoryId', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const [prod] = await db
        .insert(products)
        .values({
          name: 'Produk FK Update',
          basePrice: 18000,
          categoryId: seededCategoryId,
          organizationId: mockTenantId,
        })
        .returning()

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await updateProductAction(prod.id, {
        categoryId: crypto.randomUUID(),
      })

      expect(result).toEqual({
        error: 'Referenced category not found',
        fieldErrors: { categoryId: ['Category does not exist'] },
        success: false,
      })
      expect(JSON.stringify(result)).not.toContain('products_category_id')
      expect(JSON.stringify(result)).not.toContain('23503')
      expect(revalidatePath).not.toHaveBeenCalled()
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})
