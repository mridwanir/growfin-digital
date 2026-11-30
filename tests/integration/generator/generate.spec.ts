import type { GeneratedSeed, GeneratedWebsiteData } from '@/features/generator/server'

import { count, eq } from 'drizzle-orm'
import { http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { POST as generateHandler } from '@/app/api/generate/route'
import { db } from '@/db'
import { member, organization as tenants } from '@/db/schema/auth'
import { categories, products, productVariants, variantOptions } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import {
  generatedSeedSchema,
  generatedWebsiteSchema,
  OPENAI_RESPONSES_API_URL,
  persistGeneratedWebsite,
  seedExistingTenantCatalog,
} from '@/features/generator/server'
import { auth } from '@/lib/auth/server'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'
import { mockOpenAiError } from '../msw/handlers'
import { server } from '../setup'

const mockOpenAiSeed: GeneratedSeed = generatedSeedSchema.parse({
  heroSubtitle: 'Diseduh dengan biji kopi pilihan nusantara',
  heroTitle: 'Nikmati Kopi Senja Autentik',
  tagline: 'Secangkir Kopi Terbaik di Jakarta',
  categories: [
    { name: 'Signature Coffee', sortOrder: 0 },
    { name: 'Non-Coffee', sortOrder: 1 },
  ],
  products: [
    {
      name: 'Es Kopi Susu Senja',
      basePrice: 22000,
      categoryName: 'Signature Coffee',
      description: 'Espresso dengan susu segar dan gula aren asli',
      duration: null,
      originalPrice: 25000,
      variants: [
        {
          name: 'Ukuran',
          required: false,
          options: [
            { label: 'Regular', priceModifier: 0 },
            { label: 'Large', priceModifier: 5000 },
          ],
        },
      ],
    },
    {
      name: 'Matcha Latte',
      basePrice: 28000,
      categoryName: 'Non-Coffee',
      description: 'Matcha murni dari Uji dengan fresh milk',
      duration: null,
      originalPrice: null,
      variants: [],
    },
    {
      name: 'Cold Brew Nusantara',
      basePrice: 25000,
      categoryName: 'Signature Coffee',
      description: 'Seduhan dingin 12 jam biji kopi Gayo',
      duration: null,
      originalPrice: null,
      variants: [],
    },
    {
      name: 'Hojicha Oat Latte',
      basePrice: 30000,
      categoryName: 'Non-Coffee',
      description: 'Teh hijau panggang dengan susu oat lembut',
      duration: null,
      originalPrice: null,
      variants: [],
    },
  ],
})

const mockWebsiteOutput: GeneratedWebsiteData = generatedWebsiteSchema.parse({
  business: {
    name: 'Kopi Senja Utama',
    address: 'Jl. Senopati No. 42, Kebayoran Baru',
    category: 'Coffee Shop & Roastery',
    city: 'Jakarta Selatan',
    googleMapsUrl: 'https://maps.google.com/?cid=123456789',
    phone: '6281234567890',
    tagline: 'Secangkir Kopi Terbaik di Jakarta',
    brandingContent: {
      heroSubtitle: 'Diseduh dengan biji kopi pilihan nusantara',
      heroTitle: 'Nikmati Kopi Senja Autentik',
      tagline: 'Secangkir Kopi Terbaik di Jakarta',
    },
    operatingHours: {
      closeTime: '22:00',
      openTime: '08:00',
      raw: 'Senin - Minggu: 08:00 - 22:00',
    },
    themeConfig: {
      fbType: 'DINE_IN',
      layoutId: 'fnb-theme-classic',
      themeColor: '#78350f',
    },
  },
  categories: [
    { name: 'Signature Coffee', sortOrder: 0 },
    { name: 'Non-Coffee', sortOrder: 1 },
  ],
  products: [
    {
      name: 'Es Kopi Susu Senja',
      basePrice: 22000,
      categoryName: 'Signature Coffee',
      description: 'Espresso dengan susu segar dan gula aren asli',
      originalPrice: 25000,
      sortOrder: 0,
      variants: [
        {
          name: 'Ukuran',
          required: false,
          options: [
            { label: 'Regular', priceModifier: 0, sortOrder: 0 },
            { label: 'Large', priceModifier: 5000, sortOrder: 1 },
          ],
        },
      ],
    },
    {
      name: 'Matcha Latte',
      basePrice: 28000,
      categoryName: 'Non-Coffee',
      description: 'Matcha murni dari Uji dengan fresh milk',
      originalPrice: null,
      sortOrder: 1,
      stock: 25,
      variants: [],
    },
  ],
})

describe('Authenticated AI Catalog Generator Pipeline (POST /api/generate)', () => {
  const createdTenantIds: string[] = []
  const cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    vi.restoreAllMocks()
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop()
      if (cleanup) {
        await cleanup()
      }
    }
    for (const id of createdTenantIds) {
      await db.delete(tenants).where(eq(tenants.id, id))
    }
    createdTenantIds.length = 0
  })

  it('returns 401 JSON when unauthenticated without calling OpenAI or creating organizations', async () => {
    let openAiCalled = false
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        openAiCalled = true
        return HttpResponse.json({ output_text: JSON.stringify(mockOpenAiSeed) })
      }),
    )
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const [{ value: beforeOrgCount }] = await db.select({ value: count() }).from(tenants)

    const request = new NextRequest('http://localhost:3000/api/generate', {
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })

    const response = await generateHandler(request)
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Unauthorized' })
    expect(openAiCalled).toBe(false)

    const [{ value: afterOrgCount }] = await db.select({ value: count() }).from(tenants)
    expect(afterOrgCount).toBe(beforeOrgCount)
  })

  it('returns 403 JSON when authenticated user owns zero tenants', async () => {
    let openAiCalled = false
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        openAiCalled = true
        return HttpResponse.json({ output_text: JSON.stringify(mockOpenAiSeed) })
      }),
    )
    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ userId: `no-tenant-user-${Date.now()}` }),
    )

    const request = new NextRequest('http://localhost:3000/api/generate', {
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })

    const response = await generateHandler(request)
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: 'Tenant not found or forbidden' })
    expect(openAiCalled).toBe(false)
  })

  it('returns 400 when request body is malformed JSON or fails Zod schema validation', async () => {
    const userId = `bad-req-user-${Date.now()}`
    const fixture = await createTestTenant({ name: 'Bad Req Cafe', userId })
    cleanups.push(fixture.cleanup)

    vi.spyOn(auth, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId }),
    )

    const malformedRequest = new NextRequest('http://localhost:3000/api/generate', {
      body: '{invalid-json',
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    const malformedResponse = await generateHandler(malformedRequest)
    expect(malformedResponse.status).toBe(400)
    expect(await malformedResponse.json()).toEqual({ error: 'Invalid JSON request body' })

    const invalidZodRequest = new NextRequest('http://localhost:3000/api/generate', {
      body: JSON.stringify({ contentLanguage: 'fr', replaceEmptyOnly: 'yes' }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    const invalidZodResponse = await generateHandler(invalidZodRequest)
    expect(invalidZodResponse.status).toBe(400)
    const invalidData = await invalidZodResponse.json()
    expect(invalidData.error).toBeDefined()
    expect(invalidData.fieldErrors).toBeDefined()
  })

  it('returns 409 Conflict when active tenant already has products unless replaceEmptyOnly is false', async () => {
    const userId = `conflict-user-${Date.now()}`
    const fixture = await createTestTenant({
      name: 'Existing Catalog Cafe',
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      transactionIntent: 'direct_order',
      userId,
    })
    cleanups.push(fixture.cleanup)

    await db.insert(products).values({
      name: 'Existing Espresso',
      basePrice: 20000,
      organizationId: fixture.tenantId,
      status: 'active',
    })

    let openAiCalled = false
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        openAiCalled = true
        return HttpResponse.json({ output_text: JSON.stringify(mockOpenAiSeed) })
      }),
    )
    vi.spyOn(auth, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId }),
    )

    const conflictResponse = await generateHandler(
      new NextRequest('http://localhost:3000/api/generate', {
        body: JSON.stringify({}),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(conflictResponse.status).toBe(409)
    const conflictJson = await conflictResponse.json()
    expect(conflictJson.error).toBeDefined()
    expect(openAiCalled).toBe(false)

    // Explicit replaceEmptyOnly: false proceeds and seeds into existing tenant
    const overrideResponse = await generateHandler(
      new NextRequest('http://localhost:3000/api/generate', {
        body: JSON.stringify({ replaceEmptyOnly: false }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(overrideResponse.status).toBe(200)
    expect(openAiCalled).toBe(true)

    const tenantProducts = await db
      .select()
      .from(products)
      .where(eq(products.organizationId, fixture.tenantId))
    expect(tenantProducts).toHaveLength(5)
  })

  it('seeds catalog and storefront hero/tagline strictly for the authenticated active tenant without inserting orphan organizations', async () => {
    const userId = `seed-user-${Date.now()}`
    const fixture = await createTestTenant({
      name: 'Kopi Senja Utama',
      address: 'Jl. Senopati No. 42',
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      city: 'Jakarta Selatan',
      defaultLocale: 'en',
      googlePlaceTypes: { primaryType: 'coffee_shop', types: ['coffee_shop'] },
      transactionIntent: 'direct_order',
      userId,
    })
    cleanups.push(fixture.cleanup)

    let capturedPrompt = ''
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, async ({ request }) => {
        const payload = (await request.json()) as { input?: string }
        capturedPrompt = payload.input ?? ''
        return HttpResponse.json({
          output_text: JSON.stringify(mockOpenAiSeed),
        })
      }),
    )

    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId }),
    )

    const [{ value: beforeOrgCount }] = await db.select({ value: count() }).from(tenants)
    const [{ value: beforeMemberCount }] = await db.select({ value: count() }).from(member)

    const request = new NextRequest('http://localhost:3000/api/generate', {
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })

    const response = await generateHandler(request)
    expect(response.status).toBe(200)

    const result = await response.json()
    expect(result).toMatchObject({
      categoriesCount: 2,
      productsCount: 4,
      slug: fixture.slug,
      storefrontUpdated: true,
      success: true,
      tenantId: fixture.tenantId,
    })

    // Verify zero orphan organization or member rows were created
    const [{ value: afterOrgCount }] = await db.select({ value: count() }).from(tenants)
    const [{ value: afterMemberCount }] = await db.select({ value: count() }).from(member)
    expect(afterOrgCount).toBe(beforeOrgCount)
    expect(afterMemberCount).toBe(beforeMemberCount)

    // Verify OpenAI prompt received active tenant context
    expect(capturedPrompt).toContain('Kopi Senja Utama')
    expect(capturedPrompt).toContain('Jakarta Selatan')
    expect(capturedPrompt).toContain('coffee_shop')
    expect(capturedPrompt).toContain('English')

    // Verify storefrontConfigs updated with hero & tagline without Chrome headings or reviews
    const persistedConfigs = await db
      .select()
      .from(storefrontConfigs)
      .where(eq(storefrontConfigs.organizationId, fixture.tenantId))
    expect(persistedConfigs).toHaveLength(2)
    for (const cfg of persistedConfigs) {
      expect(cfg.sections.find(s => s.id === 'sec-hero')?.content).toEqual({
        subtitle: 'Diseduh dengan biji kopi pilihan nusantara',
        title: 'Nikmati Kopi Senja Autentik',
      })
      expect(cfg.sections.find(s => s.id === 'sec-footer')?.content).toEqual({
        tagline: 'Secangkir Kopi Terbaik di Jakarta',
      })
      expect(cfg.sections.find(s => s.id === 'sec-reviews')?.content).toEqual({})
    }

    // Assert Categories, Products, Variants, Variant Options inserted for fixture.tenantId
    const persistedCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.organizationId, fixture.tenantId))
    expect(persistedCategories).toHaveLength(2)
    const sigCategory = persistedCategories.find(c => c.name === 'Signature Coffee')!

    const persistedProducts = await db
      .select()
      .from(products)
      .where(eq(products.organizationId, fixture.tenantId))
    expect(persistedProducts).toHaveLength(4)

    const coffeeProduct = persistedProducts.find(p => p.name === 'Es Kopi Susu Senja')!
    expect(coffeeProduct.basePrice).toBe(22000)
    expect(coffeeProduct.originalPrice).toBe(25000)
    expect(coffeeProduct.categoryId).toBe(sigCategory.id)
    expect(coffeeProduct.status).toBe('active')
    expect(coffeeProduct.lowStockThreshold).toBeNull()

    const persistedVariants = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, coffeeProduct.id))
    expect(persistedVariants).toHaveLength(1)
    expect(persistedVariants[0].name).toBe('Ukuran')

    const persistedOptions = await db
      .select()
      .from(variantOptions)
      .where(eq(variantOptions.variantId, persistedVariants[0].id))
    expect(persistedOptions).toHaveLength(2)
  })

  it('returns sanitized 502 on OpenAI API failure and 504 on timeout with zero partial DB mutations', async () => {
    const userId = `error-user-${Date.now()}`
    const fixture = await createTestTenant({ name: 'Kopi Error Test', userId })
    cleanups.push(fixture.cleanup)
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    vi.spyOn(auth, 'getSession').mockResolvedValue(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId }),
    )

    server.use(mockOpenAiError(429, { error: { message: 'OpenAI API quota exceeded' } }))

    const errorResponse = await generateHandler(
      new NextRequest('http://localhost:3000/api/generate', {
        body: JSON.stringify({}),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(errorResponse.status).toBe(502)
    const errorData = await errorResponse.json()
    expect(errorData.error).toBeDefined()
    expect(errorData.error).not.toContain('quota exceeded')

    // Simulate timeout (AbortSignal.timeout rejects with DOMException 'TimeoutError')
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        const timeoutErr = new DOMException('The operation timed out.', 'TimeoutError')
        throw timeoutErr
      }),
    )

    const timeoutResponse = await generateHandler(
      new NextRequest('http://localhost:3000/api/generate', {
        body: JSON.stringify({}),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(timeoutResponse.status).toBe(504)
    const timeoutData = await timeoutResponse.json()
    expect(timeoutData.error).toContain('timed out')

    const persistedCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.organizationId, fixture.tenantId))
    const persistedProducts = await db
      .select()
      .from(products)
      .where(eq(products.organizationId, fixture.tenantId))
    expect(persistedCategories).toHaveLength(0)
    expect(persistedProducts).toHaveLength(0)

    consoleErrorSpy.mockRestore()
  })

  it('verifies actual Postgres transaction rollback in persistGeneratedWebsite and seedExistingTenantCatalog', async () => {
    const rollbackData: GeneratedWebsiteData = {
      ...mockWebsiteOutput,
      business: {
        ...mockWebsiteOutput.business,
        name: 'Atomic Rollback Verification Store',
      },
      products: [
        {
          ...mockWebsiteOutput.products[0],
          name: null as unknown as string,
        },
      ],
    }

    await expect(persistGeneratedWebsite(rollbackData, db)).rejects.toThrow()

    const persisted = await db
      .select()
      .from(tenants)
      .where(eq(tenants.name, 'Atomic Rollback Verification Store'))
    expect(persisted).toHaveLength(0)

    const fixture = await createTestTenant({ name: 'Seed Rollback Store' })
    cleanups.push(fixture.cleanup)

    await expect(
      seedExistingTenantCatalog({
        database: db,
        tenantId: fixture.tenantId,
        seed: {
          ...mockOpenAiSeed,
          products: [
            {
              ...mockOpenAiSeed.products[0],
              name: null as unknown as string,
            },
          ],
        },
      }),
    ).rejects.toThrow()

    const rolledBackCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.organizationId, fixture.tenantId))
    expect(rolledBackCategories).toHaveLength(0)
  })
})
