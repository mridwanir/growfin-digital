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
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))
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
    businessType: 'retail',
    category: 'Fashion, Beauty & Lifestyle Retail',
    city: 'Jakarta Selatan',
    customDomain: 'teststore.meracik.example',
    defaultLocale: 'id',
    phone: '628123456789',
    status: 'published',
    transactionIntent: 'direct_order',
    userId: mockUserId,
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
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await updateTenantSettingsAction({
      address: 'Jl. Merdeka No. 1',
    })

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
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
      error: 'Your session has expired. Please sign in again.',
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

  it('updates tenant settings, normalizes +62 phone, persists weekly schedules, and revalidates routes', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const weeklySchedules = [
      { close: '21:00', closed: false, day: 'monday', open: '08:00' },
      { close: '21:00', closed: false, day: 'tuesday', open: '08:00' },
      { close: '21:00', closed: false, day: 'wednesday', open: '08:00' },
      { close: '21:00', closed: false, day: 'thursday', open: '08:00' },
      { close: '22:00', closed: false, day: 'friday', open: '08:00' },
      { close: '22:00', closed: false, day: 'saturday', open: '09:00' },
      { close: '18:00', closed: true, day: 'sunday', open: '09:00' },
    ]

    const payload = {
      name: 'Kopi Senopati',
      address: 'Jl. Senopati No. 42',
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      city: 'Jakarta Selatan',
      defaultLocale: 'en',
      phone: '08123456789',
      transactionIntent: 'appointment_booking',
      operatingHours: {
        isOpen: true,
        schedules: weeklySchedules,
      },
    }

    const result = await updateTenantSettingsAction(payload)

    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/settings')
    expect(revalidatePath).toHaveBeenCalledWith(`/site/${tenantFixture.slug}`)
    expect(revalidatePath).toHaveBeenCalledWith(`/preview/${tenantFixture.slug}`)
    expect(revalidatePath).toHaveBeenCalledWith('/site/teststore.meracik.example')

    expect(result).toMatchObject({
      success: true,
      data: {
        id: mockTenantId,
        name: 'Kopi Senopati',
        address: 'Jl. Senopati No. 42',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        city: 'Jakarta Selatan',
        defaultLocale: 'en',
        phone: '628123456789',
        transactionIntent: 'appointment_booking',
        operatingHours: expect.objectContaining({
          isOpen: true,
          schedules: weeklySchedules,
        }),
      },
    })

    const [updated] = await db.select().from(tenants).where(eq(tenants.id, mockTenantId))
    expect(updated.name).toBe('Kopi Senopati')
    expect(updated.businessType).toBe('fnb')
    expect(updated.category).toBe('Coffee Shop & Roastery')
    expect(updated.transactionIntent).toBe('appointment_booking')
    expect(updated.defaultLocale).toBe('en')
    expect(updated.address).toBe('Jl. Senopati No. 42')
    expect(updated.city).toBe('Jakarta Selatan')
    expect(updated.phone).toBe('628123456789')
    expect(updated.operatingHours?.schedules).toEqual(weeklySchedules)
  })

  it('preserves weekly schedules when toggling temporarily closed (isOpen: false)', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: mockUserId }),
    )

    const result = await updateTenantSettingsAction({
      operatingHours: {
        isOpen: false,
      },
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        operatingHours: {
          isOpen: false,
          schedules: expect.arrayContaining([
            expect.objectContaining({
              close: '21:00',
              closed: false,
              day: 'monday',
              open: '08:00',
            }),
          ]),
        },
      },
    })
    if (!result.success) {
      throw new Error('Expected updateTenantSettingsAction to succeed')
    }
    expect(result.data.operatingHours?.schedules).toHaveLength(7)
  })

  it.each(['0215551234', '0812', 'abc123'])(
    'rejects invalid Indonesian mobile phone %j with fieldErrors.phone',
    async badPhone => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: mockUserId }),
      )

      const result = await updateTenantSettingsAction({
        phone: badPhone,
      })

      expect(result).toMatchObject({
        success: false,
        fieldErrors: {
          phone: expect.any(Array),
        },
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    },
  )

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
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })
})

describe('createProductCategoryAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await createProductCategoryAction({ name: 'Makanan' })

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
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
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await updateProductCategoryAction(crypto.randomUUID(), {
      name: 'Makanan Baru',
    })

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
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
        fieldErrors: { categoryId: ['Invalid UUID format'] },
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
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await deleteProductCategoryAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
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
        fieldErrors: { categoryId: ['Invalid UUID format'] },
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
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await createProductAction({
      name: 'Test Product',
      basePrice: 50000,
    })

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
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
      error: 'Your session has expired. Please sign in again.',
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
      originalPrice: 35000,
      status: 'active',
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
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await deleteProductAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
      success: false,
    })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated requests when session user id is missing', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))

    const result = await deleteProductAction(crypto.randomUUID())

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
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
        fieldErrors: { productId: ['Invalid UUID format'] },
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
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await updateProductAction(crypto.randomUUID(), {
      name: 'Updated Product',
      basePrice: 50000,
    })

    expect(result).toEqual({
      error: 'Your session has expired. Please sign in again.',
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
      error: 'Your session has expired. Please sign in again.',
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
        fieldErrors: { productId: ['Invalid UUID format'] },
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
      originalPrice: 40000,
      status: 'active',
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

describe('catalog cap enforcement seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('blocks createProductAction and createProductCategoryAction at draft preview cap (7/5) while allowing edits and deletes on grandfathered items', async () => {
    const draftUserId = crypto.randomUUID()
    await db.insert(userInNeonAuth).values({
      id: draftUserId,
      name: 'Draft Cap Merchant',
      email: `draft-cap-${Date.now()}@example.com`,
      emailVerified: true,
    })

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

      vi.spyOn(auth, 'getSession').mockResolvedValue(
        createMerchantSession({ activeOrganizationId: draftFixture.tenantId, userId: draftUserId }),
      )

      const catCapResult = await createProductCategoryAction({ name: 'Blocked Category' })
      expect(catCapResult).toEqual({
        error: expect.stringContaining('5'),
        success: false,
      })

      const prodCapResult = await createProductAction({ name: 'Blocked Product', basePrice: 15000 })
      expect(prodCapResult).toEqual({
        error: expect.stringContaining('7'),
        success: false,
      })

      // Grandfathered edits and deletes remain unrestricted above cap
      const updateProdRes = await updateProductAction(insertedProducts[0].id, {
        name: 'Grandfathered Updated Product',
      })
      expect(updateProdRes.success).toBe(true)

      const updateCatRes = await updateProductCategoryAction(insertedCategories[0].id, {
        name: 'Grandfathered Updated Category',
      })
      expect(updateCatRes.success).toBe(true)

      const deleteProdRes = await deleteProductAction(insertedProducts[0].id)
      expect(deleteProdRes).toEqual({ data: { success: true }, success: true })

      const deleteCatRes = await deleteProductCategoryAction(insertedCategories[0].id)
      expect(deleteCatRes).toEqual({ data: { success: true }, success: true })
    } finally {
      await draftFixture.cleanup()
      await db.delete(userInNeonAuth).where(eq(userInNeonAuth.id, draftUserId))
    }
  })

  it('enforces starter cap (20 products, 5 categories) on creation', async () => {
    const starterUserId = crypto.randomUUID()
    await db.insert(userInNeonAuth).values({
      id: starterUserId,
      name: 'Starter Cap Merchant',
      email: `starter-cap-${Date.now()}@example.com`,
      emailVerified: true,
    })

    const starterFixture = await createTestTenant({
      packageTier: 'starter',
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

      vi.spyOn(auth, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: starterFixture.tenantId,
          userId: starterUserId,
        }),
      )

      const blockedCategory = await createProductCategoryAction({ name: 'Starter Cat 6' })
      expect(blockedCategory).toEqual({
        error: expect.stringContaining('5'),
        success: false,
      })

      // 20th product allowed
      const twentiethProduct = await createProductAction({
        name: 'Starter Prod 20',
        basePrice: 25000,
      })
      expect(twentiethProduct.success).toBe(true)

      // 21st product blocked
      const blockedProduct = await createProductAction({
        name: 'Starter Prod 21',
        basePrice: 25000,
      })
      expect(blockedProduct).toEqual({
        error: expect.stringContaining('20'),
        success: false,
      })
    } finally {
      await starterFixture.cleanup()
      await db.delete(userInNeonAuth).where(eq(userInNeonAuth.id, starterUserId))
    }
  })
})

describe('localized dashboard action errors (NEXT_LOCALE=id fallback)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockReturnValue(undefined)
  })

  it('returns Indonesian unauthorized, validation, and Zod error map messages when NEXT_LOCALE is id or absent', async () => {
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
    const unauth = await updateTenantSettingsAction({ city: 'Bandung' })
    expect(unauth).toEqual({
      error: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      success: false,
    })

    vi.spyOn(auth, 'getSession').mockResolvedValue(createMerchantSession({ userId: mockUserId }))

    const settingsValidation = await updateTenantSettingsAction({ phone: '0215551234' })
    expect(settingsValidation).toMatchObject({
      error: 'Nomor HP Indonesia tidak valid',
      success: false,
      fieldErrors: {
        phone: ['Nomor HP Indonesia tidak valid'],
      },
    })

    const categoryValidation = await createProductCategoryAction({ name: '' })
    expect(categoryValidation).toMatchObject({
      error: 'Nama kategori wajib diisi',
      success: false,
      fieldErrors: {
        name: ['Nama kategori wajib diisi'],
      },
    })

    const productValidation = await createProductAction({ name: '', basePrice: -10 })
    expect(productValidation).toMatchObject({
      success: false,
      fieldErrors: {
        name: ['Nama produk wajib diisi'],
        basePrice: ['Harga dasar harus berupa bilangan bulat non-negatif'],
      },
    })
  })
})
