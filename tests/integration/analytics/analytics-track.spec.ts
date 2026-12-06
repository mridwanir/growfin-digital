import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as trackHandler } from '@/app/api/analytics/track/route'
import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { organization } from '@/db/schema/auth'
import { resetRateLimitFallbackForTests } from '@/lib/rate-limit'
import { resetRedisClientForTests } from '@/lib/redis'

import { createTestTenant } from '../../fixtures/tenant-fixture'
import { server } from '../setup'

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
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
    await db.delete(analyticsEvents).where(eq(analyticsEvents.organizationId, tenantId))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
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

  it('keeps visitor_hash continuous across 00:00 UTC (07:00 WIB) and rotates at Tenant Timezone local midnight', async () => {
    const ip = '198.51.100.10'
    const ua = 'Mozilla/5.0 MidnightCheck'
    const makeRequest = () =>
      new NextRequest('http://localhost:3000/api/analytics/track', {
        body: JSON.stringify({ event: 'page_view', slug: testSlug }),
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': ua,
          'x-forwarded-for': ip,
        },
      })

    vi.useFakeTimers()
    try {
      // WIB (Asia/Jakarta): 06:45 WIB (23:45 UTC Nov 30) and 07:15 WIB (00:15 UTC Dec 1) share the same WIB day
      vi.setSystemTime(new Date('2026-11-30T23:45:00.000Z'))
      await trackHandler(makeRequest())
      vi.setSystemTime(new Date('2026-12-01T00:15:00.000Z'))
      await trackHandler(makeRequest())

      const wibRows = await db
        .select()
        .from(analyticsEvents)
        .where(eq(analyticsEvents.organizationId, tenantId))
      expect(wibRows).toHaveLength(2)
      expect(wibRows[0].visitorHash).toBe(wibRows[1].visitorHash)

      // Switch tenant to WITA (Asia/Makassar): rotates at 16:00 UTC (00:00 WITA)
      await db
        .update(organization)
        .set({ timeZone: 'Asia/Makassar' })
        .where(eq(organization.id, tenantId))

      vi.setSystemTime(new Date('2026-12-01T15:55:00.000Z')) // 23:55 WITA Dec 1
      await trackHandler(makeRequest())
      vi.setSystemTime(new Date('2026-12-01T16:05:00.000Z')) // 00:05 WITA Dec 2
      await trackHandler(makeRequest())

      const allRows = await db
        .select()
        .from(analyticsEvents)
        .where(eq(analyticsEvents.organizationId, tenantId))
      expect(allRows).toHaveLength(4)
      expect(allRows[2].visitorHash).not.toBe(allRows[3].visitorHash)
    } finally {
      vi.useRealTimers()
      await db
        .update(organization)
        .set({ timeZone: 'Asia/Jakarta' })
        .where(eq(organization.id, tenantId))
    }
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
    expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
  })

  it('ignores spoofed leftmost x-forwarded-for values for both rate limiting and visitor_hash', async () => {
    const ua = 'Mozilla/5.0 SpoofCheck'
    const realClientIp = '198.51.100.77'

    for (let i = 0; i < 60; i++) {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        body: JSON.stringify({ event: 'page_view', slug: testSlug }),
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': ua,
          'x-forwarded-for': `10.0.0.${i + 1}, ${realClientIp}`,
        },
      })
      const res = await trackHandler(req)
      expect(res.status).toBe(204)
    }

    const blockedReq = new NextRequest('http://localhost:3000/api/analytics/track', {
      body: JSON.stringify({ event: 'page_view', slug: testSlug }),
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': ua,
        'x-forwarded-for': `10.0.99.99, ${realClientIp}`,
      },
    })
    const blockedRes = await trackHandler(blockedReq)
    expect(blockedRes.status).toBe(429)
    expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)

    const rows = await db
      .select({ visitorHash: analyticsEvents.visitorHash })
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))
    expect(rows).toHaveLength(60)
    expect(new Set(rows.map(r => r.visitorHash)).size).toBe(1)
  })

  it('shares rate-limit quota across an IPv6 /64 subnet while keeping distinct visitor_hash per host', async () => {
    const ua = 'Mozilla/5.0 IPv6Test'

    for (let i = 0; i < 30; i++) {
      const resA = await trackHandler(
        new NextRequest('http://localhost:3000/api/analytics/track', {
          body: JSON.stringify({ event: 'page_view', slug: testSlug }),
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'user-agent': ua,
            'x-real-ip': '2001:db8:aaaa:bbbb::1',
          },
        }),
      )
      expect(resA.status).toBe(204)

      const resB = await trackHandler(
        new NextRequest('http://localhost:3000/api/analytics/track', {
          body: JSON.stringify({ event: 'page_view', slug: testSlug }),
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'user-agent': ua,
            'x-real-ip': '2001:db8:aaaa:bbbb::2',
          },
        }),
      )
      expect(resB.status).toBe(204)
    }

    const blockedHostC = await trackHandler(
      new NextRequest('http://localhost:3000/api/analytics/track', {
        body: JSON.stringify({ event: 'page_view', slug: testSlug }),
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': ua,
          'x-real-ip': '2001:db8:aaaa:bbbb::3',
        },
      }),
    )
    expect(blockedHostC.status).toBe(429)
    expect(Number(blockedHostC.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)

    const rows = await db
      .select({ visitorHash: analyticsEvents.visitorHash })
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))
    expect(rows).toHaveLength(60)
    expect(new Set(rows.map(r => r.visitorHash)).size).toBe(2)
  })

  describe('msw-mocked Upstash Redis mode', () => {
    const UPSTASH_URL = 'https://mock-redis.upstash.io'
    const UPSTASH_TOKEN = 'mock-upstash-token'

    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)
    })

    it('enforces distributed rate limits via Upstash REST and returns 429 with Retry-After', async () => {
      const counters = new Map<string, number>()
      server.use(
        http.post(`${UPSTASH_URL}/pipeline`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(`Bearer ${UPSTASH_TOKEN}`)
          const commands = (await request.json()) as Array<Array<string | number>>
          const results = commands.map(cmd => {
            const key = String(cmd[3] ?? 'default')
            const limit = Number(cmd[4] ?? 60)
            const next = (counters.get(key) ?? 0) + 1
            counters.set(key, next)
            return { result: [next, limit] }
          })
          return HttpResponse.json(results)
        }),
      )

      for (let i = 0; i < 60; i++) {
        const res = await trackHandler(
          new NextRequest('http://localhost:3000/api/analytics/track', {
            body: JSON.stringify({ event: 'page_view', slug: testSlug }),
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-vercel-forwarded-for': '203.0.113.88',
            },
          }),
        )
        expect(res.status).toBe(204)
      }

      const blockedRes = await trackHandler(
        new NextRequest('http://localhost:3000/api/analytics/track', {
          body: JSON.stringify({ event: 'page_view', slug: testSlug }),
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-vercel-forwarded-for': '203.0.113.88',
          },
        }),
      )
      expect(blockedRes.status).toBe(429)
      expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    })

    it('fails open and persists analytics event when Upstash REST returns 500', async () => {
      let upstashCalled = false
      server.use(
        http.post(`${UPSTASH_URL}/*`, () => {
          upstashCalled = true
          return HttpResponse.json({ error: 'Upstash outage' }, { status: 500 })
        }),
      )

      const res = await trackHandler(
        new NextRequest('http://localhost:3000/api/analytics/track', {
          body: JSON.stringify({ event: 'page_view', slug: testSlug }),
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-real-ip': '203.0.113.91',
          },
        }),
      )
      expect(res.status).toBe(204)
      expect(upstashCalled).toBe(true)

      const rows = await db
        .select()
        .from(analyticsEvents)
        .where(eq(analyticsEvents.organizationId, tenantId))
      expect(rows).toHaveLength(1)
    })

    it('fails open and persists analytics event when Upstash REST times out', async () => {
      let upstashCalled = false
      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          upstashCalled = true
          await delay(1_250)
          return HttpResponse.json([{ result: [1, 60] }])
        }),
      )

      const res = await trackHandler(
        new NextRequest('http://localhost:3000/api/analytics/track', {
          body: JSON.stringify({ event: 'page_view', slug: testSlug }),
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-real-ip': '203.0.113.92',
          },
        }),
      )
      expect(res.status).toBe(204)
      expect(upstashCalled).toBe(true)

      const rows = await db
        .select()
        .from(analyticsEvents)
        .where(eq(analyticsEvents.organizationId, tenantId))
      expect(rows).toHaveLength(1)
    })
  })
})
