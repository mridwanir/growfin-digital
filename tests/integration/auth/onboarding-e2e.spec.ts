import type { VerifiedBusinessProfile } from '@/features/generator'

import { eq } from 'drizzle-orm'
import { delay, http, HttpResponse } from 'msw'
import { headers } from 'next/headers'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as authRouteHandler } from '@/app/api/auth/[...all]/route'
import { POST as generateHandler } from '@/app/api/generate/route'
import { POST as resolveMapsLinkHandler } from '@/app/api/onboarding/resolve-maps-link/route'
import { GET as slugAvailabilityHandler } from '@/app/api/onboarding/slug-availability/route'
import { db } from '@/db'
import { member, organization, session as sessionTable, user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { deriveUserNameFromEmail } from '@/features/auth'
import { createStoreOnboardingAction } from '@/features/auth/actions'
import { getTenantCatalogCounts } from '@/features/catalog/server'
import {
  MAPSTOOLS_RESOLVE_URLS_ENDPOINT,
  OPENAI_RESPONSES_API_URL,
  resetOnboardingLookupStateForTests,
  ROAST_CRAFT_DEFAULTS,
} from '@/features/generator/server'
import { auth } from '@/lib/auth/server'
import { resend } from '@/lib/email/resend'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'
import { server } from '../setup'

const PLACES_DETAILS_URL_PATTERN = /^https:\/\/places\.googleapis\.com\/v1\/places\/([^/?]+)$/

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

function buildOpenAiSeedForLocale(locale: 'en' | 'id', businessName: string) {
  if (locale === 'en') {
    return {
      heroSubtitle: `Artisan coffee and fresh pastries from ${businessName} in South Jakarta.`,
      heroTitle: businessName,
      tagline: 'Crafted daily for your morning ritual',
      categories: [
        { name: 'Signature Coffee', sortOrder: 0 },
        { name: 'Fresh Pastries', sortOrder: 1 },
      ],
      products: [
        {
          name: 'Senopati Cold Brew',
          basePrice: 32000,
          categoryName: 'Signature Coffee',
          description: 'Slow-steeped single-origin cold brew with citrus notes.',
          duration: null,
          originalPrice: 36000,
          variants: [
            {
              name: 'Size',
              required: true,
              options: [
                { label: 'Regular', priceModifier: 0 },
                { label: 'Large', priceModifier: 6000 },
              ],
            },
          ],
        },
        {
          name: 'Oat Flat White',
          basePrice: 38000,
          categoryName: 'Signature Coffee',
          description: 'Double espresso with velvety steamed oat milk.',
          duration: null,
          originalPrice: null,
          variants: [],
        },
        {
          name: 'Butter Croissant',
          basePrice: 28000,
          categoryName: 'Fresh Pastries',
          description: 'Flaky laminated French-butter pastry baked every morning.',
          duration: null,
          originalPrice: null,
          variants: [],
        },
        {
          name: 'Cinnamon Brioche',
          basePrice: 30000,
          categoryName: 'Fresh Pastries',
          description: 'Soft brioche swirl dusted with brown sugar and cinnamon.',
          duration: null,
          originalPrice: null,
          variants: [],
        },
      ],
    }
  }

  return {
    heroSubtitle: `Seduhan kopi pilihan dan roti hangat dari ${businessName} di Bandung.`,
    heroTitle: businessName,
    tagline: 'Racikan kopi Nusantara setiap hari',
    categories: [
      { name: 'Kopi Signature', sortOrder: 0 },
      { name: 'Roti & Kue', sortOrder: 1 },
    ],
    products: [
      {
        name: 'Es Kopi Susu Gula Aren',
        basePrice: 22000,
        categoryName: 'Kopi Signature',
        description: 'Espresso arabika dengan susu segar dan gula aren asli.',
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
        description: 'Double shot espresso disajikan dingin dan segar.',
        duration: null,
        originalPrice: null,
        variants: [],
      },
      {
        name: 'Croissant Mentega',
        basePrice: 24000,
        categoryName: 'Roti & Kue',
        description: 'Pastry renyah berlapis mentega dipanggang setiap pagi.',
        duration: null,
        originalPrice: null,
        variants: [],
      },
      {
        name: 'Roti Brioche Kayu Manis',
        basePrice: 26000,
        categoryName: 'Roti & Kue',
        description: 'Roti lembut dengan taburan gula palem dan kayu manis.',
        duration: null,
        originalPrice: null,
        variants: [],
      },
    ],
  }
}

describe('End-to-End Onboarding Flow (Maps -> Slug Check -> Create -> Retry)', () => {
  const createdOrgIds: string[] = []
  const createdUserIds: string[] = []
  const createdSessionIds: string[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(headers).mockResolvedValue(new Headers())
    resetOnboardingLookupStateForTests()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.mocked(headers).mockResolvedValue(new Headers())
    resetOnboardingLookupStateForTests()
  })
  afterAll(async () => {
    for (const orgId of createdOrgIds) {
      await db.delete(organization).where(eq(organization.id, orgId))
    }
    for (const sessionId of createdSessionIds) {
      await db.delete(sessionTable).where(eq(sessionTable.id, sessionId))
    }
    for (const userId of createdUserIds) {
      await db.delete(user).where(eq(user.id, userId))
    }
  })

  async function createPersistedMerchantSession() {
    const userId = `e2e-user-${crypto.randomUUID()}`
    await db.insert(user).values({
      id: userId,
      name: 'E2E Merchant',
      email: `${userId}@meracikweb.test`,
      emailVerified: true,
    })
    createdUserIds.push(userId)

    const sessionFixture = createMerchantSession({ userId })
    await db.insert(sessionTable).values({
      id: sessionFixture.session.id,
      expiresAt: sessionFixture.session.expiresAt,
      token: sessionFixture.session.token,
      userId,
    })
    createdSessionIds.push(sessionFixture.session.id)

    vi.spyOn(auth.api, 'getSession').mockResolvedValue(sessionFixture)
    return sessionFixture
  }

  it.each(['id', 'en'] as const)(
    'completes full Maps -> slug availability -> OpenAI seeding flow in %s locale',
    async locale => {
      await createPersistedMerchantSession()

      const suffix = `${locale}-${Date.now()}`
      const placeId = `ChIJ_e2e_success_${suffix}`
      const placeName = locale === 'en' ? `Senopati Brew ${suffix}` : `Kopi Braga ${suffix}`
      const expectedSlug = placeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')

      server.use(
        http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () => {
          return HttpResponse.json({
            entities: [{ place: `places/${placeId}` }],
          })
        }),
        http.get(PLACES_DETAILS_URL_PATTERN, () => {
          return HttpResponse.json({
            id: placeId,
            businessStatus: 'OPERATIONAL',
            displayName: { languageCode: locale, text: placeName },
            formattedAddress: 'Jl. Senopati No. 12, Jakarta Selatan',
            googleMapsUri: `https://maps.google.com/?cid=${suffix}`,
            nationalPhoneNumber: '0812-3456-7890',
            primaryType: 'coffee_shop',
            primaryTypeDisplayName: { languageCode: locale, text: 'Coffee Shop' },
            types: ['coffee_shop', 'cafe', 'food'],
            addressComponents: [
              {
                longText: 'Jakarta Selatan',
                shortText: 'Jaksel',
                types: ['administrative_area_level_2', 'political'],
              },
            ],
            regularOpeningHours: {
              weekdayDescriptions: ['Monday: 08:00 - 22:00'],
              periods: [
                {
                  close: { day: 1, hour: 22, minute: 0 },
                  open: { day: 1, hour: 8, minute: 0 },
                },
              ],
            },
          })
        }),
        http.post(OPENAI_RESPONSES_API_URL, async ({ request }) => {
          const body = (await request.json()) as { input?: string }
          expect(body.input).toContain(`Content Language: ${locale}`)
          return HttpResponse.json({
            output_text: JSON.stringify(buildOpenAiSeedForLocale(locale, placeName)),
          })
        }),
      )

      // 1. Resolve Google Maps link
      const lookupResponse = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
          body: JSON.stringify({
            input: `https://www.google.com/maps/place/${encodeURIComponent(placeName)}/@-6.26,106.81,17z/data=!3m1!4b1!4m6!3m5!1s0x2e69f3e945e34b4d:0x537894c6f1a2b3c4!8m2!3d-6.26!4d106.81`,
            locale,
          }),
        }),
      )
      expect(lookupResponse.status).toBe(200)
      const lookupPayload = (await lookupResponse.json()) as {
        profile: VerifiedBusinessProfile
        status: string
      }
      expect(lookupPayload.status).toBe('resolved')
      expect(lookupPayload.profile.name).toBe(placeName)
      expect(lookupPayload.profile.localMobileInput).toBe('81234567890')

      // 2. Check slug availability
      const slugResponse = await slugAvailabilityHandler(
        new NextRequest(
          `http://localhost:3000/api/onboarding/slug-availability?slug=${encodeURIComponent(expectedSlug)}`,
          { method: 'GET' },
        ),
      )
      expect(slugResponse.status).toBe(200)
      expect(await slugResponse.json()).toEqual({
        available: true,
        reason: null,
        slug: expectedSlug,
      })

      // 3. Submit Step 2 onboarding action
      const createResult = await createStoreOnboardingAction({
        name: lookupPayload.profile.name,
        address: lookupPayload.profile.address,
        businessType: lookupPayload.profile.classification.businessType,
        category: lookupPayload.profile.classification.category ?? '',
        city: lookupPayload.profile.city,
        googleMapsUrl: lookupPayload.profile.googleMapsUrl,
        googlePlaceId: lookupPayload.profile.googlePlaceId,
        googlePlaceTypes: lookupPayload.profile.googlePlaceTypes,
        locale,
        operatingHours: lookupPayload.profile.operatingHours ?? null,
        phone: `62${lookupPayload.profile.localMobileInput}`,
        slug: expectedSlug,
        transactionIntent: lookupPayload.profile.classification.transactionIntent,
      })

      expect(createResult.data?.outcome).toBe('created')
      if (createResult.data?.outcome !== 'created') return
      createdOrgIds.push(createResult.data.tenantId)

      expect(createResult.data.aiSeedSucceeded).toBe(true)
      expect(createResult.data.redirectUrl).toBe('/onboarding/preview')

      const [org] = await db
        .select()
        .from(organization)
        .where(eq(organization.id, createResult.data.tenantId))
      expect(org.defaultLocale).toBe(locale)
      expect(org.phone).toBe('6281234567890')
      expect(org.googlePlaceId).toBe(placeId)
      expect(org.status).toBe('draft')
      expect(org.address).toBe('Jl. Senopati No. 12, Jakarta Selatan')
      expect(org.city).toBe('Jakarta Selatan')
      expect(org.timeZone).toBe('Asia/Jakarta')
      expect(org.operatingHours).toMatchObject({
        schedules: expect.arrayContaining([
          expect.objectContaining({
            close: '22:00',
            day: 'monday',
            isClosed: false,
            open: '08:00',
          }),
        ]),
      })

      const counts = await getTenantCatalogCounts(createResult.data.tenantId)
      expect(counts.categoryCount).toBe(2)
      expect(counts.productCount).toBe(4)
    },
  )

  it.each(['id', 'en'] as const)(
    'handles OpenAI timeout fallback cleanly and recovers via /dashboard POST /api/generate retry in %s locale',
    async locale => {
      const sessionFixture = await createPersistedMerchantSession()

      const suffix = `${locale}-timeout-${Date.now()}`
      const placeId = `ChIJ_e2e_timeout_${suffix}`
      const placeName = locale === 'en' ? `Timeout Roastery ${suffix}` : `Kopi Timeout ${suffix}`
      const expectedSlug = placeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')

      server.use(
        http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () => {
          return HttpResponse.json({
            resolvedUrls: [{ place: `places/${placeId}`, status: { code: 0 } }],
          })
        }),
        http.get(PLACES_DETAILS_URL_PATTERN, () => {
          return HttpResponse.json({
            id: placeId,
            businessStatus: 'OPERATIONAL',
            displayName: { languageCode: locale, text: placeName },
            formattedAddress: 'Jl. Braga No. 88, Bandung',
            googleMapsUri: `https://maps.google.com/?cid=${suffix}`,
            nationalPhoneNumber: '081399887766',
            primaryType: 'coffee_shop',
            types: ['coffee_shop', 'cafe'],
          })
        }),
        http.post(OPENAI_RESPONSES_API_URL, async () => {
          await delay(50)
          return HttpResponse.json({
            output_text: JSON.stringify(buildOpenAiSeedForLocale(locale, placeName)),
          })
        }),
      )

      // 1. Resolve Google Maps link
      const lookupResponse = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ input: placeId, locale }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(lookupResponse.status).toBe(200)
      const lookupPayload = (await lookupResponse.json()) as {
        profile: VerifiedBusinessProfile
      }

      // 2. Check slug availability
      const slugResponse = await slugAvailabilityHandler(
        new NextRequest(
          `http://localhost:3000/api/onboarding/slug-availability?slug=${encodeURIComponent(expectedSlug)}`,
          { method: 'GET' },
        ),
      )
      expect(slugResponse.status).toBe(200)
      expect(await slugResponse.json()).toMatchObject({ available: true, slug: expectedSlug })

      // 3. Simulate OpenAI 12s timeout during createStoreOnboardingAction
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.spyOn(AbortSignal, 'timeout').mockImplementationOnce(() =>
        AbortSignal.abort(
          new DOMException('The operation was aborted due to timeout', 'TimeoutError'),
        ),
      )

      const createResult = await createStoreOnboardingAction({
        name: lookupPayload.profile.name,
        businessType: lookupPayload.profile.classification.businessType,
        category: lookupPayload.profile.classification.category ?? '',
        googleMapsUrl: lookupPayload.profile.googleMapsUrl,
        googlePlaceId: lookupPayload.profile.googlePlaceId,
        googlePlaceTypes: lookupPayload.profile.googlePlaceTypes,
        locale,
        operatingHours: null,
        phone: `62${lookupPayload.profile.localMobileInput}`,
        slug: expectedSlug,
        transactionIntent: lookupPayload.profile.classification.transactionIntent,
      })
      consoleErrorSpy.mockRestore()

      expect(createResult.data?.outcome).toBe('created')
      if (createResult.data?.outcome !== 'created') return
      createdOrgIds.push(createResult.data.tenantId)

      expect(createResult.data.aiSeedSucceeded).toBe(false)
      expect(createResult.data.redirectUrl).toBe('/onboarding/preview')

      // Confirm empty catalog triggers /dashboard retry banner condition (productCount === 0)
      const emptyCounts = await getTenantCatalogCounts(createResult.data.tenantId)
      expect(emptyCounts.productCount).toBe(0)

      const initialConfigs = await db
        .select()
        .from(storefrontConfigs)
        .where(eq(storefrontConfigs.organizationId, createResult.data.tenantId))
      expect(initialConfigs).toHaveLength(2)
      for (const cfg of initialConfigs) {
        expect(cfg.theme).toEqual(ROAST_CRAFT_DEFAULTS)
      }

      // 4. Retry via POST /api/generate { replaceEmptyOnly: true } as called by CatalogRetryBanner
      vi.spyOn(auth.api, 'getSession').mockResolvedValue({
        user: sessionFixture.user,
        session: {
          ...sessionFixture.session,
          activeOrganizationId: createResult.data.tenantId,
        },
      })

      const retryResponse = await generateHandler(
        new NextRequest('http://localhost:3000/api/generate', {
          body: JSON.stringify({ replaceEmptyOnly: true }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(retryResponse.status).toBe(200)

      const populatedCounts = await getTenantCatalogCounts(createResult.data.tenantId)
      expect(populatedCounts.categoryCount).toBe(2)
      expect(populatedCounts.productCount).toBe(4)

      const persistedCategories = await db
        .select()
        .from(categories)
        .where(eq(categories.organizationId, createResult.data.tenantId))
      expect(persistedCategories).toHaveLength(2)

      const persistedProducts = await db
        .select()
        .from(products)
        .where(eq(products.organizationId, createResult.data.tenantId))
      expect(persistedProducts).toHaveLength(4)
    },
  )

  it('runs pre-auth Maps/slug checks unauthenticated, registers via email, recovers from mid-signup slug race, and creates draft Roast Craft tenant on retry', async () => {
    const suffix = `preauth-${Date.now()}`
    const placeId = `ChIJ_preauth_${suffix}`
    const placeName = `Kopi PreAuth ${suffix}`
    const initialSlug = `kopi-preauth-${suffix}`
    const retrySlug = `kopi-preauth-retry-${suffix}`
    const email = `founder-${suffix}@meracikweb.test`

    vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: `verify_${suffix}` },
      error: null,
      headers: null,
    })

    server.use(
      http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () => {
        return HttpResponse.json({
          entities: [{ place: `places/${placeId}` }],
        })
      }),
      http.get(PLACES_DETAILS_URL_PATTERN, () => {
        return HttpResponse.json({
          id: placeId,
          businessStatus: 'OPERATIONAL',
          displayName: { languageCode: 'en', text: placeName },
          formattedAddress: 'Jl. Kemang Raya No. 10, Jakarta Selatan',
          googleMapsUri: `https://maps.google.com/?cid=${suffix}`,
          nationalPhoneNumber: '0812-2233-4455',
          primaryType: 'coffee_shop',
          types: ['coffee_shop', 'cafe'],
        })
      }),
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({
          output_text: JSON.stringify(buildOpenAiSeedForLocale('en', placeName)),
        })
      }),
    )

    // 1. Pre-auth lookups execute unauthenticated
    const getSessionSpy = vi
      .spyOn(auth.api, 'getSession')
      .mockResolvedValueOnce(createUnauthenticatedSession())

    const lookupRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ input: placeId, locale: 'en' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(lookupRes.status).toBe(200)
    const lookupBody = (await lookupRes.json()) as { profile: VerifiedBusinessProfile }

    const slugCheckRes = await slugAvailabilityHandler(
      new NextRequest(
        `http://localhost:3000/api/onboarding/slug-availability?slug=${encodeURIComponent(initialSlug)}`,
        { method: 'GET' },
      ),
    )
    expect(slugCheckRes.status).toBe(200)
    expect(await slugCheckRes.json()).toEqual({
      available: true,
      reason: null,
      slug: initialSlug,
    })

    // 2. Register via Better Auth without Full name (derived from email local-part)
    getSessionSpy.mockRestore()
    const signUpRes = await authRouteHandler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          name: deriveUserNameFromEmail(email),
          email,
          password: 'SecurePassword123!',
        }),
      }),
    )
    expect(signUpRes.status).toBe(200)
    const signUpBody = (await signUpRes.json()) as { user: { id: string; name: string } }
    createdUserIds.push(signUpBody.user.id)
    expect(signUpBody.user.name).toBe(`founder-${suffix}`)

    const sessionCookie = (signUpRes.headers.get('set-cookie') || '').split(';')[0]
    vi.mocked(headers).mockResolvedValue(new Headers({ cookie: sessionCookie }))

    // 3. Another merchant claims initialSlug while visitor is authenticating
    const competitorFixture = await createTestTenant({
      name: 'Competitor Coffee',
      slug: initialSlug,
    })

    try {
      const raceResult = await createStoreOnboardingAction({
        name: lookupBody.profile.name,
        address: lookupBody.profile.address,
        businessType: lookupBody.profile.classification.businessType,
        category: lookupBody.profile.classification.category ?? 'Coffee Shop & Roastery',
        city: lookupBody.profile.city,
        googleMapsUrl: lookupBody.profile.googleMapsUrl,
        googlePlaceId: lookupBody.profile.googlePlaceId,
        googlePlaceTypes: lookupBody.profile.googlePlaceTypes,
        locale: 'en',
        operatingHours: lookupBody.profile.operatingHours ?? null,
        phone: '6281222334455',
        slug: initialSlug,
        transactionIntent: lookupBody.profile.classification.transactionIntent,
      })

      expect(raceResult).toEqual({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            slug: ['That storefront web address is already in use. Please choose another.'],
          },
        },
      })

      // 4. Authenticated merchant retries with a new slug and succeeds
      const retryResult = await createStoreOnboardingAction({
        name: lookupBody.profile.name,
        address: lookupBody.profile.address,
        businessType: lookupBody.profile.classification.businessType,
        category: lookupBody.profile.classification.category ?? 'Coffee Shop & Roastery',
        city: lookupBody.profile.city,
        googleMapsUrl: lookupBody.profile.googleMapsUrl,
        googlePlaceId: lookupBody.profile.googlePlaceId,
        googlePlaceTypes: lookupBody.profile.googlePlaceTypes,
        locale: 'en',
        operatingHours: lookupBody.profile.operatingHours ?? null,
        phone: '6281222334455',
        slug: retrySlug,
        transactionIntent: lookupBody.profile.classification.transactionIntent,
      })

      expect(retryResult.data?.outcome).toBe('created')
      if (retryResult.data?.outcome !== 'created') return
      createdOrgIds.push(retryResult.data.tenantId)

      expect(retryResult.data.aiSeedSucceeded).toBe(true)
      expect(retryResult.data.slug).toBe(retrySlug)
      expect(retryResult.data.tenant.status).toBe('draft')
      expect(retryResult.data.tenant.packageTier).toBe('trial')

      const configs = await db
        .select()
        .from(storefrontConfigs)
        .where(eq(storefrontConfigs.organizationId, retryResult.data.tenantId))
      expect(configs).toHaveLength(2)
      for (const cfg of configs) {
        expect(cfg.theme).toEqual(ROAST_CRAFT_DEFAULTS)
      }

      const counts = await getTenantCatalogCounts(retryResult.data.tenantId)
      expect(counts.categoryCount).toBe(2)
      expect(counts.productCount).toBe(4)
    } finally {
      await competitorFixture.cleanup()
    }
  })

  it('blocks createStoreOnboardingAction for an authenticated user who already owns a Tenant without invoking OpenAI or mutating the existing Tenant', async () => {
    const ownerId = crypto.randomUUID()
    createdUserIds.push(ownerId)
    const existingFixture = await createTestTenant({
      name: 'Existing Owner Coffee',
      slug: `existing-owner-${Date.now()}`,
      userId: ownerId,
    })
    await db
      .insert(user)
      .values({
        id: ownerId,
        name: 'Existing Owner',
        email: `existing-owner-${ownerId}@meracikweb.test`,
        emailVerified: true,
      })
      .onConflictDoNothing()

    let openAiCalled = false
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        openAiCalled = true
        return HttpResponse.json({
          output_text: JSON.stringify(buildOpenAiSeedForLocale('id', 'Second Store')),
        })
      }),
    )

    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({
        activeOrganizationId: existingFixture.tenantId,
        email: `existing-owner-${ownerId}@meracikweb.test`,
        userId: ownerId,
      }),
    )

    try {
      const secondSlug = `second-store-${Date.now()}`
      const result = await createStoreOnboardingAction({
        name: 'Second Store Attempt',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        locale: 'id',
        phone: '081299988877',
        slug: secondSlug,
        transactionIntent: 'direct_order',
      })

      expect(result.serverError).toBeUndefined()
      expect(result.data).toEqual({
        message: 'Akun ini sudah memiliki etalase. Buka dasbor Anda atau daftar dengan email lain.',
        outcome: 'already_has_tenant',
      })
      expect(openAiCalled).toBe(false)

      const memberships = await db.select().from(member).where(eq(member.userId, ownerId))
      expect(memberships).toHaveLength(1)
      expect(memberships[0]?.organizationId).toBe(existingFixture.tenantId)

      const [existingOrg] = await db
        .select()
        .from(organization)
        .where(eq(organization.id, existingFixture.tenantId))
      expect(existingOrg?.name).toBe('Existing Owner Coffee')
      expect(existingOrg?.slug).toBe(existingFixture.slug)

      const [blockedOrg] = await db
        .select()
        .from(organization)
        .where(eq(organization.slug, secondSlug))
      expect(blockedOrg).toBeUndefined()
    } finally {
      await existingFixture.cleanup()
    }
  })

  it('allows signing into a zero-tenant account via Better Auth sign-in and completing onboarding', async () => {
    const suffix = `zero-login-${Date.now()}`
    const email = `returning-${suffix}@meracikweb.test`
    const password = 'ReturningPassword123!'
    const slug = `returning-coffee-${suffix}`

    vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: `verify_${suffix}` },
      error: null,
      headers: null,
    })

    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({
          output_text: JSON.stringify(buildOpenAiSeedForLocale('en', 'Returning Coffee')),
        })
      }),
    )

    const signUpRes = await authRouteHandler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          name: deriveUserNameFromEmail(email),
          email,
          password,
        }),
      }),
    )
    expect(signUpRes.status).toBe(200)
    const signUpBody = (await signUpRes.json()) as { user: { id: string } }
    createdUserIds.push(signUpBody.user.id)

    const signInRes = await authRouteHandler(
      new Request('http://localhost:3000/api/auth/sign-in/email', {
        body: JSON.stringify({ email, password }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(signInRes.status).toBe(200)
    const sessionCookie = (signInRes.headers.get('set-cookie') || '').split(';')[0]
    vi.mocked(headers).mockResolvedValue(new Headers({ cookie: sessionCookie }))

    const createResult = await createStoreOnboardingAction({
      name: 'Returning Coffee',
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      locale: 'en',
      phone: '6281234567890',
      slug,
      transactionIntent: 'direct_order',
    })

    expect(createResult.data?.outcome).toBe('created')
    if (createResult.data?.outcome !== 'created') return
    createdOrgIds.push(createResult.data.tenantId)
    expect(createResult.data.slug).toBe(slug)
  })
})
