import { eq, inArray } from 'drizzle-orm'
import { http, HttpResponse } from 'msw'
import { revalidatePath, updateTag } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import React from 'react'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as authRouteHandler } from '@/app/api/auth/[...all]/route'
import { POST as generateHandler } from '@/app/api/generate/route'
import { db } from '@/db'
import { member, organization, session as sessionTable, user } from '@/db/schema/auth'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { createStoreOnboardingAction } from '@/features/auth/actions'
import { DashboardGuard } from '@/features/dashboard/server'
import {
  buildDefaultStorefrontConfigs,
  OPENAI_RESPONSES_API_URL,
  ROAST_CRAFT_DEFAULTS,
} from '@/features/generator/server'
import { auth } from '@/lib/auth/server'
import { resend } from '@/lib/email/resend'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { cleanupTenantRecords, createTestTenant } from '../../fixtures/tenant-fixture'
import { mockOpenAiError } from '../msw/handlers'
import { server } from '../setup'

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

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => ''),
  permanentRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${url}`)
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  })),
}))

describe('Two-Step Registration Wizard and Onboarding Guard (Issue 13)', () => {
  const testEmail = `wizard-${Date.now()}@growfin.test`
  const testPassword = 'SecurePassword123!'
  const testName = 'Wizard Merchant'
  let createdUserId: string | null = null
  let createdOrgId: string | null = null

  async function ensureTestUser(id: string, name: string, emailPrefix: string): Promise<void> {
    await db
      .insert(user)
      .values({
        id,
        name,
        email: `${emailPrefix}-${Date.now()}@growfin.test`,
        emailVerified: true,
      })
      .onConflictDoNothing()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(headers).mockResolvedValue(new Headers())
  })

  afterAll(async () => {
    try {
      if (createdOrgId) {
        await cleanupTenantRecords(createdOrgId)
      }
      if (createdUserId) {
        await db.delete(user).where(eq(user.id, createdUserId))
      }
    } catch {}
  })

  describe('step 1: account registration via Better Auth', () => {
    it('creates a user account when submitting credentials', async () => {
      const request = new Request('http://localhost:3000/api/auth/sign-up/email', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          name: testName,
          email: testEmail,
          password: testPassword,
        }),
      })

      const response = await authRouteHandler(request)
      expect(response.status).toBe(200)

      const body = await response.json()
      expect(body.user).toBeDefined()
      expect(body.user.email).toBe(testEmail)
      expect(body.user.name).toBe(testName)
      createdUserId = body.user.id

      const [dbUser] = await db.select().from(user).where(eq(user.id, createdUserId!))
      expect(dbUser).toBeDefined()
      expect(dbUser.email).toBe(testEmail)
    })
  })

  describe('step 2: store onboarding action (createStoreOnboardingAction)', () => {
    it('rejects unauthenticated requests with Unauthorized error', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      const result = await createStoreOnboardingAction({
        name: 'Toko Kopi Kenangan',
        category: 'Makanan & Minuman',
        phone: '081234567890',
        slug: 'toko-kopi-kenangan',
      })

      expect(result).toEqual({
        serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      })
    })

    it('validates required store inputs and returns fieldErrors', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: createdUserId || 'test-user-id' }),
      )

      const result = await createStoreOnboardingAction({
        name: '',
        category: '',
        phone: '',
        slug: 'INVALID SLUG WITH SPACES',
      })

      expect(result.data).toBeUndefined()
      expect(result.serverError).toBeUndefined()
      expect(result.validationErrors?.fieldErrors).toBeDefined()
      expect(result.validationErrors?.fieldErrors.name).toBeDefined()
      expect(result.validationErrors?.fieldErrors.slug).toBeDefined()
      expect(result.validationErrors?.fieldErrors.category).toBeDefined()
      expect(result.validationErrors?.fieldErrors.phone).toBeDefined()
    })

    it('rejects malformed operatingHours payloads structurally with validationErrors', async () => {
      const invalidSlug = `invalid-hours-${Date.now()}`
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: createdUserId || 'test-user-id' }),
      )

      const result = await createStoreOnboardingAction({
        name: 'Toko Jam Aneh',
        category: 'Coffee Shop & Roastery',
        phone: '081234567890',
        slug: invalidSlug,
        operatingHours: {
          schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: 800 as never }],
        },
      })

      expect(result.data).toBeUndefined()
      expect(result.serverError).toBeUndefined()
      expect(result.validationErrors).toBeDefined()

      const inserted = await db
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.slug, invalidSlug))
      expect(inserted).toHaveLength(0)
    })

    it('validates slug uniqueness when slug is already taken', async () => {
      const existingSlug = `unique-test-${Date.now()}`
      const existingFixture = await createTestTenant({
        name: 'Existing Store',
        slug: existingSlug,
      })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: createdUserId || 'test-user-id' }),
      )

      const result = await createStoreOnboardingAction({
        name: 'Duplicate Store',
        category: 'Retail',
        phone: '081234567890',
        slug: existingSlug,
      })

      expect(result.data).toBeUndefined()
      expect(result.validationErrors?.fieldErrors.slug).toBeDefined()
      expect(result.validationErrors?.fieldErrors.slug?.[0]).toContain('sudah digunakan')

      await existingFixture.cleanup()
    })

    it('rejects reserved platform and locale slugs with localized error and zero DB insert', async () => {
      const reservedSlugs = ['id', 'en', 'admin', 'help', 'api', 'static'] as const

      for (const reservedSlug of reservedSlugs) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ userId: createdUserId || 'test-user-id' }),
        )

        const result = await createStoreOnboardingAction({
          name: 'Reserved Store Attempt',
          category: 'Retail',
          phone: '081234567890',
          slug: reservedSlug,
        })

        expect(result).toEqual({
          validationErrors: {
            formErrors: [],
            fieldErrors: {
              slug: ['Alamat web etalase ini tidak dapat digunakan karena dipesan sistem.'],
            },
          },
        })
      }

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: createdUserId || 'test-user-id' }),
      )
      const englishResult = await createStoreOnboardingAction({
        name: 'Reserved English Store',
        category: 'Retail',
        locale: 'en',
        phone: '081234567890',
        slug: 'admin',
      })
      expect(englishResult).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            slug: ['This storefront web address is reserved by the system and cannot be used.'],
          },
        },
      })

      const inserted = await db
        .select({ id: organization.id })
        .from(organization)
        .where(inArray(organization.slug, [...reservedSlugs]))
      expect(inserted).toHaveLength(0)
    })

    it('rejects landline phone numbers with localized fieldErrors.phone and zero OpenAI/DB mutations', async () => {
      let openAiCalled = false
      server.use(
        http.post(OPENAI_RESPONSES_API_URL, () => {
          openAiCalled = true
          return HttpResponse.json({})
        }),
      )

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: createdUserId || 'test-user-id' }),
      )

      const idLandline = await createStoreOnboardingAction({
        name: 'Toko Telepon Rumah',
        category: 'Coffee Shop & Roastery',
        locale: 'id',
        phone: '0215551234',
        slug: `landline-id-${Date.now()}`,
      })

      expect(idLandline).toMatchObject({
        validationErrors: {
          fieldErrors: {
            phone: [expect.stringContaining('nomor HP')],
          },
        },
      })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: createdUserId || 'test-user-id' }),
      )

      const enLandline = await createStoreOnboardingAction({
        name: 'Landline Cafe',
        category: 'Coffee Shop & Roastery',
        locale: 'en',
        phone: '+62215551234',
        slug: `landline-en-${Date.now()}`,
      })

      expect(enLandline).toMatchObject({
        validationErrors: {
          fieldErrors: {
            phone: [expect.stringContaining('Indonesian mobile')],
          },
        },
      })

      expect(openAiCalled).toBe(false)
    })

    it('invokes OpenAI outside db.transaction and atomically commits organization, Roast Craft configs, catalog, and session', async () => {
      const slug = `toko-wizard-${Date.now()}`
      const storeName = 'Toko Kopi Mantap'
      const category = 'Coffee Shop & Roastery'
      const phone = '0812-9876-5432'
      let orgVisibleDuringOpenAi: boolean | null = null

      server.use(
        http.post(OPENAI_RESPONSES_API_URL, async () => {
          // Verify organization row does NOT exist yet while OpenAI HTTP call is in-flight
          const [inFlightOrg] = await db
            .select({ id: organization.id })
            .from(organization)
            .where(eq(organization.slug, slug))
            .limit(1)
          orgVisibleDuringOpenAi = Boolean(inFlightOrg)

          const seedPayload = JSON.stringify({
            heroSubtitle: 'Racikan kopi nusantara di Bandung',
            heroTitle: 'Toko Kopi Mantap',
            tagline: 'Seduhan segar setiap hari',
            categories: [
              { name: 'Kopi Signature', sortOrder: 0 },
              { name: 'Camilan', sortOrder: 1 },
            ],
            products: [
              {
                name: 'Es Kopi Susu Mantap',
                basePrice: 22000,
                categoryName: 'Kopi Signature',
                description: 'Espresso arabika dengan susu segar dan gula aren.',
                duration: null,
                originalPrice: 25000,
                variants: [
                  {
                    name: 'Ukuran',
                    required: true,
                    options: [
                      { label: 'Regular', priceModifier: 0 },
                      { label: 'Large', priceModifier: 5000 },
                    ],
                  },
                ],
              },
              {
                name: 'Americano Dingin',
                basePrice: 18000,
                categoryName: 'Kopi Signature',
                description: 'Double shot espresso dingin.',
                duration: null,
                originalPrice: null,
                variants: [],
              },
              {
                name: 'Matcha Latte',
                basePrice: 24000,
                categoryName: 'Kopi Signature',
                description: 'Matcha premium dengan susu segar.',
                duration: null,
                originalPrice: null,
                variants: [],
              },
              {
                name: 'Croissant Mentega',
                basePrice: 20000,
                categoryName: 'Camilan',
                description: 'Pastry renyah dipanggang setiap pagi.',
                duration: null,
                originalPrice: null,
                variants: [],
              },
            ],
          })
          return HttpResponse.json({ output_text: seedPayload })
        }),
      )

      const sessionFixture = createMerchantSession({
        userId: createdUserId || 'test-user-id',
      })

      // Insert dummy session into DB so activeOrganizationId can be updated
      await db
        .insert(sessionTable)
        .values({
          id: sessionFixture.session.id,
          expiresAt: sessionFixture.session.expiresAt,
          token: sessionFixture.session.token,
          userId: sessionFixture.user.id,
        })
        .onConflictDoNothing()

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(sessionFixture)

      const result = await createStoreOnboardingAction({
        name: storeName,
        address: 'Jl. Braga No. 12',
        businessType: 'fnb',
        category,
        city: 'Bandung',
        googleMapsUrl: 'https://maps.google.com/?cid=998877',
        googlePlaceId: 'ChIJ_test_place_123',
        googlePlaceTypes: { primaryType: 'coffee_shop', types: ['coffee_shop', 'cafe'] },
        phone,
        slug,
        timeZone: 'Asia/Makassar',
        transactionIntent: 'direct_order',
        operatingHours: {
          isOpen: true,
          schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: '08:00' }],
        },
      })

      expect(orgVisibleDuringOpenAi).toBe(false)
      expect(result).not.toHaveProperty('redirect')
      expect(result.serverError).toBeUndefined()
      expect(result.validationErrors).toBeUndefined()
      expect(result.data?.outcome).toBe('created')
      if (result.data?.outcome !== 'created') return
      expect(result.data.redirectUrl).toBe('/onboarding/preview')
      expect(result.data.aiSeedSucceeded).toBe(true)
      expect(result.data.tenantId).toBeDefined()
      expect(result.data.tenant.id).toBe(result.data.tenantId)
      expect('organization' in result.data).toBe(false)
      expect('organizationId' in result.data).toBe(false)
      createdOrgId = result.data.tenantId

      // Assert organization entity created with merchant-confirmed fields and normalized phone
      const [org] = await db.select().from(organization).where(eq(organization.id, createdOrgId))
      expect(org).toBeDefined()
      expect(org.name).toBe(storeName)
      expect(org.slug).toBe(slug)
      expect(org.businessType).toBe('fnb')
      expect(org.category).toBe(category)
      expect(org.transactionIntent).toBe('direct_order')
      expect(org.phone).toBe('6281298765432')
      expect(org.address).toBe('Jl. Braga No. 12')
      expect(org.city).toBe('Bandung')
      expect(org.timeZone).toBe('Asia/Makassar')
      expect(org.googlePlaceId).toBe('ChIJ_test_place_123')
      expect(org.googleMapsUrl).toBe('https://maps.google.com/?cid=998877')
      expect(org.googlePlaceTypes).toEqual({
        primaryType: 'coffee_shop',
        types: ['coffee_shop', 'cafe'],
      })
      expect(org.packageTier).toBe('trial')
      expect(org.status).toBe('draft')

      // Assert merchant added to member table as 'owner'
      const [ownerMember] = await db
        .select()
        .from(member)
        .where(eq(member.organizationId, createdOrgId))
      expect(ownerMember).toBeDefined()
      expect(ownerMember.userId).toBe(sessionFixture.user.id)
      expect(ownerMember.role).toBe('owner')

      // Assert draft and published storefront_configs provisioned with Roast Craft defaults, AI hero copy, zero Chrome headings, zero reviews
      const expectedConfigs = buildDefaultStorefrontConfigs({
        heroSubtitle: 'Racikan kopi nusantara di Bandung',
        heroTitle: 'Toko Kopi Mantap',
        tagline: 'Seduhan segar setiap hari',
      })
      const configs = await db
        .select()
        .from(storefrontConfigs)
        .where(eq(storefrontConfigs.organizationId, createdOrgId))
      expect(configs).toHaveLength(2)

      const draftConfig = configs.find(c => c.status === 'draft')
      const publishedConfig = configs.find(c => c.status === 'published')
      expect(draftConfig?.theme).toEqual(ROAST_CRAFT_DEFAULTS)
      expect(publishedConfig?.theme).toEqual(ROAST_CRAFT_DEFAULTS)
      expect(draftConfig?.blocks).toEqual(expectedConfigs[0].blocks)
      expect(publishedConfig?.blocks).toEqual(expectedConfigs[1].blocks)

      // Assert status: 'active' catalog rows persisted atomically
      const persistedCategories = await db
        .select()
        .from(categories)
        .where(eq(categories.organizationId, createdOrgId))
      expect(persistedCategories).toHaveLength(2)

      const persistedProducts = await db
        .select()
        .from(products)
        .where(eq(products.organizationId, createdOrgId))
      expect(persistedProducts).toHaveLength(4)
      for (const product of persistedProducts) {
        expect(product.status).toBe('active')
      }

      const firstProduct = persistedProducts.find(p => p.name === 'Es Kopi Susu Mantap')!
      const persistedVariants = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, firstProduct.id))
      expect(persistedVariants).toHaveLength(1)

      const persistedOptions = await db
        .select()
        .from(variantOptions)
        .where(eq(variantOptions.variantId, persistedVariants[0].id))
      expect(persistedOptions).toHaveLength(2)

      // Assert active organization session updated in DB
      const [updatedSession] = await db
        .select()
        .from(sessionTable)
        .where(eq(sessionTable.id, sessionFixture.session.id))
      expect(updatedSession?.activeOrganizationId).toBe(createdOrgId)

      // Assert zero custom active organization cookie writes
      expect(mockCookieStore.set).not.toHaveBeenCalled()
      expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
      expect(revalidatePath).toHaveBeenCalledWith('/onboarding/preview')
      expect(updateTag).toHaveBeenCalledWith(`storefront-${slug}`)
    })

    it('persists activeOrganizationId via Better Auth when request headers include a live session cookie', async () => {
      const liveEmail = `live-onboarding-${Date.now()}@growfin.test`
      vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'live_onboarding_email' },
        error: null,
        headers: null,
      })

      let liveUserId: string | undefined
      let liveOrgId: string | undefined

      try {
        const signUpRes = await authRouteHandler(
          new Request('http://localhost:3000/api/auth/sign-up/email', {
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            body: JSON.stringify({
              name: 'Live Onboarding Merchant',
              email: liveEmail,
              password: 'SecurePassword123!',
            }),
          }),
        )
        expect(signUpRes.status).toBe(200)
        const signUpBody = await signUpRes.json()
        liveUserId = signUpBody.user.id as string

        const cookie = (signUpRes.headers.get('set-cookie') || '').split(';')[0]
        const liveHeaders = new Headers({ cookie })
        vi.mocked(headers).mockResolvedValue(liveHeaders)

        const result = await createStoreOnboardingAction({
          name: 'Live Cookie Coffee',
          category: 'Coffee Shop & Roastery',
          city: 'Denpasar',
          phone: '081234567890',
          slug: `live-cookie-${Date.now()}`,
        })

        expect(result.data?.outcome).toBe('created')
        if (result.data?.outcome !== 'created') return
        liveOrgId = result.data.tenantId
        expect(result.data.tenant.timeZone).toBe('Asia/Makassar')

        const refreshedSession = await auth.api.getSession({ headers: liveHeaders })
        expect(refreshedSession?.session.activeOrganizationId).toBe(liveOrgId)
        expect(mockCookieStore.set).not.toHaveBeenCalled()
      } finally {
        if (liveOrgId) {
          await cleanupTenantRecords(liveOrgId)
        }
        if (liveUserId) {
          await db.delete(user).where(eq(user.id, liveUserId))
        }
      }
    })

    it('commits tenant, membership, and Roast Craft defaults gracefully on OpenAI failure and allows retry via POST /api/generate', async () => {
      const slug = `ai-fallback-${Date.now()}`
      const fallbackUserId = `fallback-user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      await ensureTestUser(fallbackUserId, 'Fallback Merchant', 'fallback')

      const sessionFixture = createMerchantSession({ userId: fallbackUserId })
      await db
        .insert(sessionTable)
        .values({
          id: sessionFixture.session.id,
          expiresAt: sessionFixture.session.expiresAt,
          token: sessionFixture.session.token,
          userId: fallbackUserId,
        })
        .onConflictDoNothing()

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(sessionFixture)
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      server.use(mockOpenAiError(503, { error: { message: 'OpenAI upstream unavailable' } }))

      const result = await createStoreOnboardingAction({
        name: 'Salon Fallback Cantik',
        businessType: 'beauty_wellness',
        category: 'Hair Salon & Barbershop',
        locale: 'id',
        phone: '081311223344',
        slug,
        transactionIntent: 'appointment_booking',
      })

      expect(result.data?.outcome).toBe('created')
      if (result.data?.outcome !== 'created') return

      expect(result.data.aiSeedSucceeded).toBe(false)
      expect(result.data.redirectUrl).toBe('/onboarding/preview')
      const fallbackOrgId = result.data.tenantId

      try {
        const [org] = await db.select().from(organization).where(eq(organization.id, fallbackOrgId))
        expect(org).toBeDefined()
        expect(org.businessType).toBe('beauty_wellness')
        expect(org.transactionIntent).toBe('appointment_booking')
        expect(org.phone).toBe('6281311223344')
        expect(org.status).toBe('draft')
        expect(org.packageTier).toBe('trial')

        const existingProducts = await db
          .select()
          .from(products)
          .where(eq(products.organizationId, fallbackOrgId))
        expect(existingProducts).toHaveLength(0)

        const configs = await db
          .select()
          .from(storefrontConfigs)
          .where(eq(storefrontConfigs.organizationId, fallbackOrgId))
        expect(configs).toHaveLength(2)
        const expectedEmptyDefaults = buildDefaultStorefrontConfigs()
        for (const config of configs) {
          expect(config.theme).toEqual(ROAST_CRAFT_DEFAULTS)
          const expectedForStatus = expectedEmptyDefaults.find(c => c.status === config.status)
          expect(config.blocks).toEqual(expectedForStatus?.blocks)
        }

        // Now OpenAI recovers and merchant retries via POST /api/generate
        server.resetHandlers()
        server.use(
          http.post(OPENAI_RESPONSES_API_URL, () => {
            return HttpResponse.json({
              output_text: JSON.stringify({
                heroSubtitle: 'Perawatan rambut profesional',
                heroTitle: 'Salon Fallback Cantik',
                tagline: 'Tampil percaya diri setiap hari',
                categories: [
                  { name: 'Potong Rambut', sortOrder: 0 },
                  { name: 'Perawatan', sortOrder: 1 },
                ],
                products: [
                  {
                    name: 'Signature Haircut',
                    basePrice: 85000,
                    categoryName: 'Potong Rambut',
                    description: 'Potong rambut dan cuci blow.',
                    duration: 45,
                    originalPrice: null,
                    variants: [],
                  },
                  {
                    name: 'Creambath Spa',
                    basePrice: 120000,
                    categoryName: 'Perawatan',
                    description: 'Creambath relaksasi kulit kepala.',
                    duration: 60,
                    originalPrice: null,
                    variants: [],
                  },
                  {
                    name: 'Hair Coloring',
                    basePrice: 350000,
                    categoryName: 'Perawatan',
                    description: 'Pewarnaan rambut natural.',
                    duration: 90,
                    originalPrice: null,
                    variants: [],
                  },
                  {
                    name: 'Beard Trim',
                    basePrice: 50000,
                    categoryName: 'Potong Rambut',
                    description: 'Rapikan jenggot dan kumis.',
                    duration: 30,
                    originalPrice: null,
                    variants: [],
                  },
                ],
              }),
            })
          }),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce({
          user: sessionFixture.user,
          session: {
            ...sessionFixture.session,
            activeOrganizationId: fallbackOrgId,
          },
        })

        const retryRequest = new Request('http://localhost:3000/api/generate', {
          body: JSON.stringify({}),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
        const retryResponse = await generateHandler(retryRequest as never)
        expect(retryResponse.status).toBe(200)

        const retriedProducts = await db
          .select()
          .from(products)
          .where(eq(products.organizationId, fallbackOrgId))
        expect(retriedProducts).toHaveLength(4)

        const updatedConfigs = await db
          .select()
          .from(storefrontConfigs)
          .where(eq(storefrontConfigs.organizationId, fallbackOrgId))
        for (const cfg of updatedConfigs) {
          expect(cfg.blocks.find(s => s.type === 'hero')?.content).toEqual({
            showOperationalBadge: true,
            subtitle: 'Perawatan rambut profesional',
            title: 'Salon Fallback Cantik',
          })
          expect(cfg.blocks.find(s => s.type === 'storefront_footer')?.content).toEqual({
            tagline: 'Tampil percaya diri setiap hari',
          })
        }
      } finally {
        consoleErrorSpy.mockRestore()
        await cleanupTenantRecords(fallbackOrgId)
        await db.delete(sessionTable).where(eq(sessionTable.id, sessionFixture.session.id))
        if (fallbackUserId !== createdUserId) {
          await db.delete(user).where(eq(user.id, fallbackUserId))
        }
      }
    })
    it('sanitizes unexpected server errors without leaking internal details', async () => {
      const errorSlug = `error-slug-${Date.now()}`
      const errorUserId = `error-user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      await ensureTestUser(errorUserId, 'Error Test Merchant', 'error')

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      try {
        vi.spyOn(auth.api, 'getSession').mockRejectedValueOnce(
          new Error('Fatal auth session crash'),
        )
        const authCrashResult = await createStoreOnboardingAction({
          name: 'Toko Auth Error Test',
          category: 'Retail',
          phone: '081234567890',
          slug: `${errorSlug}-auth`,
        })
        expect(authCrashResult).toEqual({
          serverError: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        })
        expect(JSON.stringify(authCrashResult)).not.toContain('Fatal auth session crash')

        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ userId: errorUserId }),
        )
        vi.mocked(headers).mockResolvedValue(
          new Headers({ cookie: 'better-auth.session_token=invalid-session-token' }),
        )
        server.use(mockOpenAiError(503, { error: { message: 'Skip AI seed' } }))

        const result = await createStoreOnboardingAction({
          name: 'Toko Error Test',
          category: 'Retail',
          phone: '081234567890',
          slug: errorSlug,
        })

        expect(result).toEqual({
          serverError: 'Gagal membuat etalase. Silakan coba lagi.',
        })
      } finally {
        vi.mocked(headers).mockResolvedValue(new Headers())
        consoleErrorSpy.mockRestore()
        const [createdOrg] = await db
          .select({ id: organization.id })
          .from(organization)
          .where(eq(organization.slug, errorSlug))
          .limit(1)
        if (createdOrg) {
          await cleanupTenantRecords(createdOrg.id)
        }
        if (errorUserId !== createdUserId) {
          await db.delete(user).where(eq(user.id, errorUserId))
        }
      }
    })

    it('maps concurrent slug unique race (23505) to fieldErrors.slug and preserves DB 23503 SQLSTATE handling', async () => {
      const raceSlug = `race-slug-${Date.now()}`
      const raceUserId = `race-user-${Date.now()}`
      await ensureTestUser(raceUserId, 'Race Merchant', 'race')

      const cleanupCallbacks: Array<() => Promise<void>> = []
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      try {
        // Simulate another request claiming raceSlug while OpenAI seed generation is in flight
        server.use(
          http.post(OPENAI_RESPONSES_API_URL, async () => {
            const fixture = await createTestTenant({
              name: 'Concurrent Winner Store',
              slug: raceSlug,
            })
            cleanupCallbacks.push(fixture.cleanup)
            return HttpResponse.json({ error: { message: 'Skip AI seed' } }, { status: 503 })
          }),
        )

        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ userId: raceUserId }),
        )

        const raceResult = await createStoreOnboardingAction({
          name: 'Concurrent Loser Store',
          category: 'Retail',
          locale: 'id',
          phone: '081234567890',
          slug: raceSlug,
        })

        expect(raceResult).toEqual({
          validationErrors: {
            formErrors: [],
            fieldErrors: {
              slug: ['Alamat web etalase tersebut sudah digunakan. Pilih nama lain.'],
            },
          },
        })

        // Verify SQLSTATE 23503 (missing user foreign key on member insert) is mapped by handleServerError
        // rather than masked as onboarding.errors.createFailed
        server.resetHandlers()
        server.use(
          http.post(OPENAI_RESPONSES_API_URL, () =>
            HttpResponse.json({ error: { message: 'Skip AI seed' } }, { status: 503 }),
          ),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ userId: crypto.randomUUID() }),
        )

        const fkResult = await createStoreOnboardingAction({
          name: 'Missing User FK Store',
          category: 'Retail',
          locale: 'en',
          phone: '081234567890',
          slug: `fk-slug-${Date.now()}`,
        })

        expect(fkResult).toEqual({
          serverError: 'Referenced record not found',
        })
      } finally {
        consoleErrorSpy.mockRestore()
        for (const cleanup of cleanupCallbacks) {
          await cleanup()
        }
        await db.delete(user).where(eq(user.id, raceUserId))
      }
    })
  })

  describe('onboarding route guard (DashboardGuard)', () => {
    it('redirects unauthenticated merchant to /login', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      await expect(
        DashboardGuard({
          children: React.createElement('div', null, 'Protected Dashboard Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/login')

      expect(redirect).toHaveBeenCalledWith('/login')
    })

    it('redirects authenticated merchant with zero organizations to /onboarding', async () => {
      const zeroOrgUserId = `zero-user-${Date.now()}`
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ userId: zeroOrgUserId }),
      )

      await expect(
        DashboardGuard({
          children: React.createElement('div', null, 'Protected Dashboard Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding')

      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('grants access to authenticated merchant with an organization', async () => {
      const orgUserId = `org-user-${Date.now()}`
      const fixture = await createTestTenant({
        name: 'Merchant With Store',
        userId: orgUserId,
      })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: orgUserId,
        }),
      )

      const element = await DashboardGuard({
        children: React.createElement('div', null, 'Protected Dashboard Content'),
      })

      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      await fixture.cleanup()
    })
  })
})
