import { eq } from 'drizzle-orm'
import crypto from 'node:crypto'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { member, organization, session as sessionTable, user } from '@/db/schema/auth'
import { storefrontConfigs } from '@/db/schema/storefront'
import { createStoreOnboardingAction } from '@/features/auth/actions'
import { persistGeneratedWebsite, ROAST_CRAFT_DEFAULTS } from '@/features/generator/server'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { cleanupTenantRecords } from '../../fixtures/tenant-fixture'
import { mockOpenAiError } from '../msw/handlers'
import { server } from '../setup'

const mockCookieGet = vi.fn<(name: string) => { name: string; value: string } | undefined>()
const mockCookieStore = {
  delete: vi.fn(),
  get: mockCookieGet,
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

const FROZEN_CHROME_HEADINGS = [
  'Toko Online',
  'Belanja mudah dan cepat',
  'Katalog Produk',
  'Ulasan Pelanggan',
  'Galeri Foto',
  'Jam Operasional',
  'Product Catalog',
  'Customer Reviews',
  'Photo Gallery',
  'Operating Hours',
]

describe('Onboarding defaultLocale persistence and dynamic Storefront Chrome seeding', () => {
  const createdOrgIds: string[] = []
  const createdUserIds: string[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieGet.mockReturnValue(undefined)
  })

  afterAll(async () => {
    for (const orgId of createdOrgIds) {
      await db.delete(storefrontConfigs).where(eq(storefrontConfigs.organizationId, orgId))
      await db.delete(member).where(eq(member.organizationId, orgId))
      await cleanupTenantRecords(orgId)
    }
    for (const userId of createdUserIds) {
      await db.delete(sessionTable).where(eq(sessionTable.userId, userId))
      await db.delete(user).where(eq(user.id, userId))
    }
  })

  async function createAuthenticatedUserSession() {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)

    await db.insert(user).values({
      id: userId,
      name: 'Locale Test Merchant',
      email: `onboarding-locale-${userId}@growfin.test`,
      emailVerified: true,
    })

    const sessionFixture = createMerchantSession({ userId })
    await db
      .insert(sessionTable)
      .values({
        id: sessionFixture.session.id,
        expiresAt: sessionFixture.session.expiresAt,
        token: sessionFixture.session.token,
        userId,
      })
      .onConflictDoNothing()

    vi.spyOn(auth.api, 'getSession').mockResolvedValue(sessionFixture)
    return sessionFixture
  }

  it('persists defaultLocale="id" by default and omits frozen Storefront Chrome headings from seeded storefront_configs', async () => {
    await createAuthenticatedUserSession()
    const slug = `locale-default-${crypto.randomUUID().slice(0, 8)}`

    const result = await createStoreOnboardingAction({
      name: 'Warung Kopi Lokal',
      category: 'Food & Beverage',
      phone: '081234567890',
      slug,
    })

    expect(result.data?.outcome).toBe('created')
    if (result.data?.outcome !== 'created') return
    createdOrgIds.push(result.data.tenantId)

    expect(result.data.tenant.defaultLocale).toBe('id')

    const [org] = await db
      .select()
      .from(organization)
      .where(eq(organization.id, result.data.tenantId))
    expect(org.defaultLocale).toBe('id')

    const configs = await db
      .select()
      .from(storefrontConfigs)
      .where(eq(storefrontConfigs.organizationId, result.data.tenantId))
    expect(configs).toHaveLength(2)

    for (const config of configs) {
      expect(config.theme).toEqual(ROAST_CRAFT_DEFAULTS)
      const serialized = JSON.stringify(config.blocks)
      for (const frozenHeading of FROZEN_CHROME_HEADINGS) {
        expect(serialized).not.toContain(frozenHeading)
      }
      const heroSection = config.blocks.find(s => s.type === 'hero')
      const footerSection = config.blocks.find(s => s.type === 'storefront_footer')
      const otherSections = config.blocks.filter(
        s => s.type !== 'hero' && s.type !== 'storefront_footer',
      )
      expect(heroSection?.content.title).toBeDefined()
      expect(heroSection?.content.subtitle).toBeDefined()
      expect(footerSection?.content.tagline).toBeDefined()
      for (const section of otherSections) {
        expect(section.content).not.toHaveProperty('title')
        expect(section.content).not.toHaveProperty('subtitle')
      }
    }

    // Also verify empty fallback sections when OpenAI is unavailable
    await createAuthenticatedUserSession()
    server.use(mockOpenAiError(500))
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fallbackSlug = `locale-fallback-${crypto.randomUUID().slice(0, 8)}`
    const fallbackResult = await createStoreOnboardingAction({
      name: 'Warung Tanpa AI',
      category: 'Food & Beverage',
      phone: '081234567898',
      slug: fallbackSlug,
    })
    consoleErrorSpy.mockRestore()
    expect(fallbackResult.data?.outcome).toBe('created')
    if (fallbackResult.data?.outcome !== 'created') return
    createdOrgIds.push(fallbackResult.data.tenantId)
    expect(fallbackResult.data.aiSeedSucceeded).toBe(false)

    const fallbackConfigs = await db
      .select()
      .from(storefrontConfigs)
      .where(eq(storefrontConfigs.organizationId, fallbackResult.data.tenantId))
    for (const config of fallbackConfigs) {
      expect(config.theme).toEqual(ROAST_CRAFT_DEFAULTS)
      for (const section of config.blocks) {
        expect(section.content).not.toHaveProperty('title')
        expect(section.content).not.toHaveProperty('subtitle')
        expect(section.content).not.toHaveProperty('tagline')
      }
    }
  })

  it('persists defaultLocale="en" when NEXT_LOCALE cookie is "en"', async () => {
    await createAuthenticatedUserSession()
    mockCookieGet.mockImplementation(name =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
    const slug = `locale-cookie-en-${crypto.randomUUID().slice(0, 8)}`

    const result = await createStoreOnboardingAction({
      name: 'Senja Coffee Roastery',
      category: 'Food & Beverage',
      phone: '081234567891',
      slug,
    })

    expect(result.data?.outcome).toBe('created')
    if (result.data?.outcome !== 'created') return
    createdOrgIds.push(result.data.tenantId)

    expect(result.data.tenant.defaultLocale).toBe('en')
    const [org] = await db
      .select()
      .from(organization)
      .where(eq(organization.id, result.data.tenantId))
    expect(org.defaultLocale).toBe('en')
  })

  it('prefers explicit locale input over NEXT_LOCALE cookie and falls back to "id" for unsupported cookie values', async () => {
    await createAuthenticatedUserSession()
    mockCookieGet.mockImplementation(name =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'id' } : undefined,
    )
    const explicitEnSlug = `locale-explicit-en-${crypto.randomUUID().slice(0, 8)}`

    const enResult = await createStoreOnboardingAction({
      name: 'Explicit English Roasters',
      category: 'Food & Beverage',
      locale: 'en',
      phone: '081234567892',
      slug: explicitEnSlug,
    })

    expect(enResult.data?.outcome).toBe('created')
    if (enResult.data?.outcome !== 'created') return
    createdOrgIds.push(enResult.data.tenantId)
    expect(enResult.data.tenant.defaultLocale).toBe('en')

    await createAuthenticatedUserSession()
    mockCookieGet.mockImplementation(name =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'fr' } : undefined,
    )
    const fallbackSlug = `locale-invalid-cookie-${crypto.randomUUID().slice(0, 8)}`

    const fallbackResult = await createStoreOnboardingAction({
      name: 'Fallback Indonesian Shop',
      category: 'Retail',
      phone: '081234567893',
      slug: fallbackSlug,
    })

    expect(fallbackResult.data?.outcome).toBe('created')
    if (fallbackResult.data?.outcome !== 'created') return
    createdOrgIds.push(fallbackResult.data.tenantId)
    expect(fallbackResult.data.tenant.defaultLocale).toBe('id')
  })

  it('persists optional business.defaultLocale and omits frozen Indonesian section fallback titles in persistGeneratedWebsite', async () => {
    const persisted = await persistGeneratedWebsite({
      categories: [{ name: 'Coffee', sortOrder: 0 }],
      business: {
        name: 'Kemang Brew Co',
        address: 'Jl. Kemang Raya No. 1',
        category: 'Coffee Shop & Cafe',
        city: 'Jakarta',
        defaultLocale: 'en',
        operatingHours: {},
        phone: '081234567899',
        tagline: 'Freshly roasted daily',
        theme: { layoutId: 'modern' },
      },
      products: [
        {
          name: 'V60 Manual Brew',
          basePrice: 35000,
          categoryName: 'Coffee',
          description: 'Single origin filter coffee',
          imageGallery: [],
          sortOrder: 0,
          specifications: [],
          variants: [],
        },
      ],
    })

    createdOrgIds.push(persisted.tenant.id)
    expect(persisted.tenant.defaultLocale).toBe('en')

    const configs = await db
      .select()
      .from(storefrontConfigs)
      .where(eq(storefrontConfigs.organizationId, persisted.tenant.id))
    expect(configs).toHaveLength(2)

    for (const config of configs) {
      const catalogSection = config.blocks.find(s => s.type === 'catalog_grid')
      const reviewsSection = config.blocks.find(s => s.type === 'reviews')
      const gallerySection = config.blocks.find(s => s.type === 'gallery')
      const hoursSection = config.blocks.find(s => s.type === 'operating_hours')

      expect(catalogSection?.content).not.toHaveProperty('title')
      expect(reviewsSection?.content).not.toHaveProperty('title')
      expect(gallerySection?.content).not.toHaveProperty('title')
      expect(hoursSection?.content).toEqual({})
    }
  })

  it('returns localized validation, unauthorized, and slug-taken errors in "id" and "en"', async () => {
    // Unauthorized in English via NEXT_LOCALE cookie
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
    mockCookieGet.mockImplementation(name =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
    const enUnauth = await createStoreOnboardingAction({
      name: 'Unauth Shop',
      category: 'Retail',
      phone: '081234567890',
      slug: 'unauth-shop',
    })
    expect(enUnauth).toEqual({
      serverError: 'Your session has expired. Please sign in again.',
    })

    await createAuthenticatedUserSession()

    // Validation errors in Indonesian
    mockCookieGet.mockReturnValue(undefined)
    const idValidation = await createStoreOnboardingAction({
      name: '',
      category: '',
      locale: 'id',
      phone: '',
      slug: 'BAD SLUG!',
    })
    expect(idValidation).toMatchObject({
      validationErrors: {
        fieldErrors: {
          name: ['Nama usaha wajib diisi'],
          category: ['Tipe usaha wajib dipilih'],
          phone: ['Nomor telepon wajib diisi'],
          slug: [
            'Format alamat web etalase tidak valid (gunakan huruf kecil, angka, dan tanda hubung)',
          ],
        },
      },
    })

    // Validation errors in English
    const enValidation = await createStoreOnboardingAction({
      name: '',
      category: '',
      locale: 'en',
      phone: '',
      slug: 'BAD SLUG!',
    })
    expect(enValidation).toMatchObject({
      validationErrors: {
        fieldErrors: {
          name: ['Business name is required'],
          category: ['Business type is required'],
          phone: ['Phone number is required'],
          slug: [
            'Invalid storefront web address format (use lowercase letters, numbers, and hyphens)',
          ],
        },
      },
    })

    // Create a store first, then assert localized slugTaken error in id and en
    const takenSlug = `locale-taken-${Date.now()}`
    const created = await createStoreOnboardingAction({
      name: 'Existing Locale Shop',
      category: 'Retail',
      locale: 'id',
      phone: '081234567894',
      slug: takenSlug,
    })
    expect(created.data?.outcome).toBe('created')
    if (created.data?.outcome !== 'created') return
    createdOrgIds.push(created.data.tenantId)
    await createAuthenticatedUserSession()
    const idSlugTaken = await createStoreOnboardingAction({
      name: 'Duplicate Shop',
      category: 'Retail',
      locale: 'id',
      phone: '081234567895',
      slug: takenSlug,
    })
    expect(idSlugTaken).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          slug: ['Alamat web etalase tersebut sudah digunakan. Pilih nama lain.'],
        },
      },
    })

    const enSlugTaken = await createStoreOnboardingAction({
      name: 'Duplicate Shop',
      category: 'Retail',
      locale: 'en',
      phone: '081234567895',
      slug: takenSlug,
    })
    expect(enSlugTaken).toEqual({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          slug: ['That storefront web address is already in use. Please choose another.'],
        },
      },
    })
  })
})
