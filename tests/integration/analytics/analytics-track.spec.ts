import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { POST as trackHandler } from '@/app/api/analytics/track/route'
import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'

import { createTestTenant } from '../../fixtures/tenant-fixture'

describe('Analytics tracking API seam: POST /api/analytics/track', () => {
  let fixture: TestTenantFixture
  let testSlug: string
  let tenantId: string

  beforeAll(async () => {
    fixture = await createTestTenant({
      name: 'Analytics Test Store',
      category: 'Retail & Fashion',
    })
    testSlug = fixture.slug
    tenantId = fixture.tenantId
  })

  beforeEach(async () => {
    await db.delete(analyticsEvents).where(eq(analyticsEvents.organizationId, tenantId))
  })

  afterAll(async () => {
    await fixture?.cleanup()
  })

  it('returns 400 when the request body is malformed JSON', async () => {
    const req = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: '{invalid-json',
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })
    const res = await trackHandler(req)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid JSON request body' })
  })

  it('returns 400 when the request body is missing required fields (slug, event)', async () => {
    const req1 = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'page_view' }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })
    const res1 = await trackHandler(req1)
    expect(res1.status).toBe(400)
    const data1 = await res1.json()
    expect(data1.error).toBeDefined()
    expect(data1.fieldErrors).toBeDefined()

    const req2 = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ slug: testSlug }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })
    const res2 = await trackHandler(req2)
    expect(res2.status).toBe(400)
    const data2 = await res2.json()
    expect(data2.error).toBeDefined()
    expect(data2.fieldErrors).toBeDefined()
  })

  it('returns 400 when event is not in the allowed union', async () => {
    const req = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'unknown_event', slug: testSlug }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })
    const res = await trackHandler(req)
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toContain('Invalid event')
    expect(data.fieldErrors).toBeDefined()
  })

  it('returns 400 when slug does not match any tenant', async () => {
    const req = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'page_view', slug: 'non-existent-tenant-slug' }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })
    const res = await trackHandler(req)
    expect(res.status).toBe(400)
    const data = await res.json()
    expect(data.error).toBe('Tenant not found')
  })

  it('returns 204 and inserts one row with correct tenant_id, event, visitor_hash, and created_at', async () => {
    const req = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'page_view',
        slug: testSlug,
      }),
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0 TestBrowser',
        'x-forwarded-for': '192.168.1.100',
      },
    })

    const res = await trackHandler(req)
    expect(res.status).toBe(204)

    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(rows).toHaveLength(1)
    const row = rows[0]
    expect(row.organizationId).toBe(tenantId)
    expect(row.event).toBe('page_view')
    expect(typeof row.visitorHash).toBe('string')
    expect(row.visitorHash.length).toBe(64)
    expect(row.createdAt).toBeInstanceOf(Date)
  })

  it('inserts acquisition data when UTM params and Referer are present on a page_view event', async () => {
    const req = new NextRequest(
      'http://localhost:3000/api/analytics/track?utm_source=google&utm_medium=cpc&utm_campaign=summer-sale',
      {
        method: 'POST',
        body: JSON.stringify({
          event: 'page_view',
          slug: testSlug,
        }),
        headers: {
          'content-type': 'application/json',
          referer: 'https://google.com/search?q=growfin',
          'user-agent': 'TestAgent',
          'x-forwarded-for': '10.0.0.1',
        },
      },
    )

    const res = await trackHandler(req)
    expect(res.status).toBe(204)

    const [row] = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(row.acquisition).toEqual({
      campaign: 'summer-sale',
      medium: 'cpc',
      referrer: 'https://google.com/search?q=growfin',
      source: 'google',
    })
  })

  it('inserts acquisition: null when no UTM params or Referer are present', async () => {
    const req = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'page_view',
        slug: testSlug,
      }),
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '10.0.0.2',
      },
    })

    const res = await trackHandler(req)
    expect(res.status).toBe(204)

    const [row] = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(row.acquisition).toBeNull()
  })

  it('rejects monetary fields and unexpected metadata with 400 and fieldErrors', async () => {
    const productId = crypto.randomUUID()
    for (const payload of [
      {
        event: 'checkout_start',
        metadata: { cartTotal: 150000, itemsCount: 3 },
        slug: testSlug,
      },
      {
        event: 'checkout_complete',
        slug: testSlug,
        metadata: {
          fulfillmentMode: 'DINE_IN',
          itemCount: 1,
          items: [{ productId, quantity: 1 }],
          total: 45000,
          transactionIntent: 'direct_order',
        },
      },
      {
        event: 'cart_add',
        slug: testSlug,
        metadata: {
          categoryId: null,
          productId: 'not-a-uuid',
          quantity: 1,
        },
      },
    ]) {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        body: JSON.stringify(payload),
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '10.0.0.3',
        },
      })
      const res = await trackHandler(req)
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.error).toBeDefined()
      expect(data.fieldErrors).toBeDefined()
    }

    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))
    expect(rows).toHaveLength(0)
  })
  it('rejects customer PII fields (customerName, address, tableNumber) with 400 and fieldErrors', async () => {
    const productId = crypto.randomUUID()
    for (const piiField of [
      { customerName: 'Budi Santoso' },
      { address: 'Jl. Sudirman No. 10' },
      { tableNumber: 'A12' },
    ]) {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        method: 'POST',
        body: JSON.stringify({
          event: 'checkout_complete',
          slug: testSlug,
          metadata: {
            fulfillmentMode: 'DINE_IN',
            itemCount: 1,
            items: [{ productId, quantity: 1 }],
            transactionIntent: 'direct_order',
            ...piiField,
          },
        }),
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '10.0.0.8',
        },
      })
      const res = await trackHandler(req)
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.error).toBeDefined()
      expect(data.fieldErrors).toBeDefined()
    }

    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))
    expect(rows).toHaveLength(0)
  })

  it('resolves tenant by customDomain as well as canonical slug', async () => {
    const customDomain = `custom-${crypto.randomUUID().slice(0, 8)}.example.com`
    const domainFixture = await createTestTenant({
      name: 'Custom Domain Analytics Store',
      customDomain,
    })

    try {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        method: 'POST',
        body: JSON.stringify({
          event: 'page_view',
          slug: customDomain,
        }),
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '10.0.0.9',
        },
      })

      const res = await trackHandler(req)
      expect(res.status).toBe(204)

      const rows = await db
        .select()
        .from(analyticsEvents)
        .where(eq(analyticsEvents.organizationId, domainFixture.tenantId))
      expect(rows).toHaveLength(1)
      expect(rows[0]?.event).toBe('page_view')
    } finally {
      await domainFixture.cleanup()
    }
  })

  it('stores validated event_data for product_click, cart_add, and checkout_complete events', async () => {
    const productId = crypto.randomUUID()
    const categoryId = crypto.randomUUID()

    const productClickMetadata = { categoryId, productId }
    const cartAddMetadata = { categoryId: null, productId, quantity: 2 }
    const checkoutCompleteMetadata = {
      fulfillmentMode: 'TAKEAWAY' as const,
      itemCount: 2,
      items: [{ productId, quantity: 2 }],
      transactionIntent: 'direct_order' as const,
    }

    for (const payload of [
      { event: 'product_click', metadata: productClickMetadata, slug: testSlug },
      { event: 'cart_add', metadata: cartAddMetadata, slug: testSlug },
      { event: 'checkout_complete', metadata: checkoutCompleteMetadata, slug: testSlug },
    ]) {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        body: JSON.stringify(payload),
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '10.0.0.4',
        },
      })
      const res = await trackHandler(req)
      expect(res.status).toBe(204)
    }

    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(rows).toHaveLength(3)
    expect(rows.find(r => r.event === 'product_click')?.eventData).toEqual(productClickMetadata)
    expect(rows.find(r => r.event === 'cart_add')?.eventData).toEqual(cartAddMetadata)
    expect(rows.find(r => r.event === 'checkout_complete')?.eventData).toEqual(
      checkoutCompleteMetadata,
    )
    expect(rows.every(r => r.acquisition === null)).toBe(true)
  })

  it('produces different visitor_hash values for different IPs with the same user agent and tenant', async () => {
    const ua = 'Mozilla/5.0 IdenticalAgent'

    const req1 = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'page_view', slug: testSlug }),
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': ua,
        'x-forwarded-for': '1.1.1.1',
      },
    })
    await trackHandler(req1)

    const req2 = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'page_view', slug: testSlug }),
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': ua,
        'x-forwarded-for': '2.2.2.2',
      },
    })
    await trackHandler(req2)

    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(rows).toHaveLength(2)
    expect(rows[0].visitorHash).not.toBe(rows[1].visitorHash)
  })

  it('produces the same visitor_hash for the same IP, user agent, and tenant within the same day', async () => {
    const ip = '192.168.1.50'
    const ua = 'Mozilla/5.0 Consistent'

    const req1 = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'page_view', slug: testSlug }),
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': ua,
        'x-forwarded-for': ip,
      },
    })
    await trackHandler(req1)

    const req2 = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'page_view', slug: testSlug }),
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': ua,
        'x-forwarded-for': ip,
      },
    })
    await trackHandler(req2)

    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(rows).toHaveLength(2)
    expect(rows[0].visitorHash).toBe(rows[1].visitorHash)
  })

  it('returns 429 after 60 requests from the same IP within one minute', async () => {
    const ip = '172.16.0.99'

    for (let i = 0; i < 60; i++) {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        method: 'POST',
        body: JSON.stringify({
          event: 'page_view',
          slug: testSlug,
        }),
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': ip,
        },
      })
      const res = await trackHandler(req)
      expect(res.status).toBe(204)
    }

    const blockedReq = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'page_view',
        slug: testSlug,
      }),
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': ip,
      },
    })
    const blockedRes = await trackHandler(blockedReq)
    expect(blockedRes.status).toBe(429)
  })
})
