import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { revalidatePath, updateTag } from 'next/cache'
import crypto from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { organization as tenants, user } from '@/db/schema/auth'
import { updateTenantSettingsAction } from '@/features/dashboard/server'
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

const mockUserId = crypto.randomUUID()
const mockTenantId = crypto.randomUUID()
let tenantFixture: TestTenantFixture

beforeAll(async () => {
  await db.insert(user).values({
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
      isOpen: true,
      raw: '08:00 - 21:00',
      schedules: [{ close: '21:00', day: 'monday', isClosed: false, open: '08:00' }],
    },
  })
})

afterAll(async () => {
  await tenantFixture?.cleanup()
  await db.delete(user).where(eq(user.id, mockUserId))
})

describe('updateTenantSettingsAction seam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('rejects unauthenticated requests with Unauthorized error', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const result = await updateTenantSettingsAction({
      address: 'Jl. Merdeka No. 1',
    })

    expect(result).toEqual({
      serverError: 'Your session has expired. Please sign in again.',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated requests when session user id is missing', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId: '' }))

    const result = await updateTenantSettingsAction({
      address: 'Jl. Merdeka No. 1',
    })

    expect(result).toEqual({
      serverError: 'Your session has expired. Please sign in again.',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('rejects invalid schema inputs with field error details', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const invalidInput = {
      address: 99999,
      operatingHours: {
        isOpen: 'not-a-boolean',
      },
    } as never

    const result = await updateTenantSettingsAction(invalidInput)

    expect(result.data).toBeUndefined()
    expect(result.serverError).toBeUndefined()
    expect(result.validationErrors).toEqual({
      formErrors: [],
      fieldErrors: {
        address: ['Invalid value type (expected string)'],
      },
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('rejects modification of tenant owned by another user or non-existent tenant', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: crypto.randomUUID(), userId: mockUserId }),
    )

    const result = await updateTenantSettingsAction({
      address: 'Jl. Sudirman No. 10',
      city: 'Jakarta Selatan',
      phone: '08123456789',
    })

    expect(result).toEqual({
      serverError: 'Tenant not found or forbidden',
    })
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('updates tenant settings, normalizes +62 phone, persists weekly schedules, and revalidates routes', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const weeklySchedules = [
      { close: '21:00', day: 'monday' as const, isClosed: false, open: '08:00' },
      { close: '21:00', day: 'tuesday' as const, isClosed: false, open: '08:00' },
      { close: '21:00', day: 'wednesday' as const, isClosed: false, open: '08:00' },
      { close: '21:00', day: 'thursday' as const, isClosed: false, open: '08:00' },
      { close: '22:00', day: 'friday' as const, isClosed: false, open: '08:00' },
      { close: '22:00', day: 'saturday' as const, isClosed: false, open: '09:00' },
      { close: '18:00', day: 'sunday' as const, isClosed: true, open: '09:00' },
    ]

    const payload = {
      name: 'Kopi Senopati',
      address: 'Jl. Senopati No. 42',
      businessType: 'fnb' as const,
      category: 'Coffee Shop & Roastery',
      city: 'Jakarta Selatan',
      defaultLocale: 'en' as const,
      phone: '08123456789',
      timeZone: 'Asia/Jayapura' as const,
      transactionIntent: 'appointment_booking' as const,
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
    expect(updateTag).toHaveBeenCalledWith(`storefront-${tenantFixture.slug}`)
    expect(updateTag).toHaveBeenCalledWith('storefront-teststore.meracik.example')
    expect(updateTag).toHaveBeenCalledTimes(2)

    expect(result.serverError).toBeUndefined()
    expect(result.validationErrors).toBeUndefined()
    expect(result).toMatchObject({
      data: {
        id: mockTenantId,
        name: 'Kopi Senopati',
        address: 'Jl. Senopati No. 42',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        city: 'Jakarta Selatan',
        defaultLocale: 'en',
        phone: '628123456789',
        timeZone: 'Asia/Jayapura',
        transactionIntent: 'appointment_booking',
        operatingHours: expect.objectContaining({
          isOpen: true,
          schedules: weeklySchedules,
        }),
      },
    })
    expect(result.data?.updatedAt).toBeInstanceOf(Date)

    const [updated] = await db.select().from(tenants).where(eq(tenants.id, mockTenantId))
    expect(updated.name).toBe('Kopi Senopati')
    expect(updated.businessType).toBe('fnb')
    expect(updated.category).toBe('Coffee Shop & Roastery')
    expect(updated.transactionIntent).toBe('appointment_booking')
    expect(updated.defaultLocale).toBe('en')
    expect(updated.address).toBe('Jl. Senopati No. 42')
    expect(updated.city).toBe('Jakarta Selatan')
    expect(updated.phone).toBe('628123456789')
    expect(updated.timeZone).toBe('Asia/Jayapura')
    expect(updated.operatingHours?.schedules).toEqual(weeklySchedules)
  })

  it('preserves weekly schedules when toggling temporarily closed (isOpen: false)', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const result = await updateTenantSettingsAction({
      operatingHours: {
        isOpen: false,
      },
    })

    expect(result).toMatchObject({
      data: {
        operatingHours: {
          isOpen: false,
          schedules: expect.arrayContaining([
            expect.objectContaining({
              close: '21:00',
              day: 'monday',
              isClosed: false,
              open: '08:00',
            }),
          ]),
        },
      },
    })
    if (!result.data) {
      throw new Error('Expected updateTenantSettingsAction to succeed')
    }
    expect(result.data.operatingHours?.schedules).toHaveLength(7)
  })

  it.each(['0215551234', '0812', 'abc123'])(
    'rejects invalid Indonesian mobile phone %j with fieldErrors.phone',
    async badPhone => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )

      const result = await updateTenantSettingsAction({
        phone: badPhone,
      })

      expect(result).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            phone: ['Invalid Indonesian mobile number'],
          },
        },
      })
      expect(revalidatePath).not.toHaveBeenCalled()
      expect(updateTag).not.toHaveBeenCalled()
    },
  )

  it('resolves active organization from session.activeOrganizationId when tenantId is omitted', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const payload = {
      address: 'Jl. Melawai No. 12',
      city: 'Jakarta Selatan',
    }

    const result = await updateTenantSettingsAction(payload)

    expect(result).toMatchObject({
      data: {
        id: mockTenantId,
        address: 'Jl. Melawai No. 12',
      },
    })
  })

  it('fails closed when session activeOrganizationId is null even if better-auth.active_organization_id cookie is set', async () => {
    mockCookieStore.get.mockImplementation((name: string) => {
      if (name === NEXT_LOCALE_COOKIE) return { name, value: 'en' }
      if (
        name === 'better-auth.active_organization_id' ||
        name === '__Secure-better-auth.active_organization_id'
      ) {
        return { name, value: mockTenantId }
      }
      return undefined
    })

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: null, userId: mockUserId }),
    )

    const result = await updateTenantSettingsAction({
      address: 'Jl. Panglima Polim No. 5',
    })

    expect(result).toEqual({
      serverError: 'Tenant not found or forbidden',
    })
    expect(mockCookieStore.set).not.toHaveBeenCalled()
  })

  it('fails closed without falling back to first tenant when session activeOrganizationId is missing or unowned', async () => {
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: null, userId: mockUserId }),
    )

    const result = await updateTenantSettingsAction({
      city: 'Jakarta Pusat',
    })

    expect(result).toEqual({
      serverError: 'Tenant not found or forbidden',
    })
    expect(mockCookieStore.set).not.toHaveBeenCalled()
  })

  it('catches unexpected server errors during auth or revalidation and returns sanitized SafeActionResult', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.spyOn(auth.api, 'getSession').mockRejectedValueOnce(
        new Error('SELECT * FROM organization failed: ECONNREFUSED 10.0.0.5:5432'),
      )

      const authErrResult = await updateTenantSettingsAction({ city: 'Bandung' })

      expect(authErrResult).toEqual({
        serverError: 'Your session has expired. Please sign in again.',
      })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
      )
      vi.mocked(revalidatePath).mockImplementationOnce(() => {
        throw new Error('Next cache error: internal stack')
      })

      const revalErrResult = await updateTenantSettingsAction({ city: 'Surabaya' })

      expect(revalErrResult).toEqual({
        serverError: 'An error occurred',
      })
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('invalidates only slug storefront cache tag when customDomain is absent', async () => {
    const noDomainFixture = await createTestTenant({
      name: 'No Domain Settings Store',
      customDomain: null,
      status: 'published',
      userId: mockUserId,
    })

    try {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: noDomainFixture.tenantId,
          userId: mockUserId,
        }),
      )

      const result = await updateTenantSettingsAction({
        defaultLocale: 'en',
      })
      expect(result.data?.defaultLocale).toBe('en')

      expect(revalidatePath).toHaveBeenCalledWith(`/site/${noDomainFixture.slug}`)
      expect(revalidatePath).toHaveBeenCalledWith(`/preview/${noDomainFixture.slug}`)
      expect(updateTag).toHaveBeenCalledWith(`storefront-${noDomainFixture.slug}`)
      expect(updateTag).toHaveBeenCalledTimes(1)
    } finally {
      await noDomainFixture.cleanup()
    }
  })
})

describe('localized dashboard action errors (NEXT_LOCALE=id fallback)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockReturnValue(undefined)
  })

  it('returns Indonesian unauthorized, validation, and Zod error map messages when NEXT_LOCALE is id or absent', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
    const unauth = await updateTenantSettingsAction({ city: 'Bandung' })
    expect(unauth).toEqual({
      serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
    })

    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: mockTenantId, userId: mockUserId }),
    )

    const settingsValidation = await updateTenantSettingsAction({
      name: '   ',
      address: 99999 as never,
      businessType: 'invalid' as never,
      defaultLocale: 'fr' as never,
      operatingHours: 'invalid' as never,
      phone: '0215551234',
      transactionIntent: 'invalid' as never,
    })
    expect(settingsValidation).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          name: ['Wajib diisi'],
          address: ['Tipe data tidak sesuai (diharapkan string)'],
          businessType: ['Pilihan tidak valid'],
          defaultLocale: ['Pilihan tidak valid'],
          operatingHours: ['Tipe data tidak sesuai (diharapkan object)'],
          phone: ['Nomor HP Indonesia tidak valid'],
          transactionIntent: ['Pilihan tidak valid'],
        },
      },
    })
  })
})
