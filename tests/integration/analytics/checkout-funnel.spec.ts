import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { NextRequest } from 'next/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { POST as trackHandler } from '@/app/api/analytics/track/route'
import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'

import { createTestTenant } from '../../fixtures/tenant-fixture'

describe('Checkout funnel analytics integration', () => {
  let fixture: TestTenantFixture
  let storeSlug: string
  let tenantId: string

  beforeAll(async () => {
    fixture = await createTestTenant({
      name: 'Funnel Test Store',
      category: 'Food & Beverage',
    })
    storeSlug = fixture.slug
    tenantId = fixture.tenantId
  })

  afterAll(async () => {
    await fixture?.cleanup()
  })

  it('tracks checkout_start event when cart drawer opens', async () => {
    const startRequest = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'checkout_start',
        slug: storeSlug,
      }),
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.10',
      },
    })

    const response = await trackHandler(startRequest)
    expect(response.status).toBe(204)

    const events = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    const startEvent = events.find(e => e.event === 'checkout_start')
    expect(startEvent).toBeDefined()
    expect(startEvent?.organizationId).toBe(tenantId)
  })

  it('tracks checkout_complete event with contextual metadata when checkout CTA is clicked', async () => {
    const metadata = {
      fulfillmentMode: 'DINE_IN' as const,
      itemCount: 2,
      items: [{ productId: crypto.randomUUID(), quantity: 2 }],
      transactionIntent: 'direct_order' as const,
    }

    const completeRequest = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'checkout_complete',
        metadata,
        slug: storeSlug,
      }),
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.10',
      },
    })

    const response = await trackHandler(completeRequest)
    expect(response.status).toBe(204)

    const events = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    const completeEvent = events.find(e => e.event === 'checkout_complete')
    expect(completeEvent).toBeDefined()
    expect(completeEvent?.organizationId).toBe(tenantId)
    expect(completeEvent?.eventData).toEqual(metadata)
  })

  it('rejects checkout_complete payloads containing monetary total with 400 and fieldErrors', async () => {
    const badRequest = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'checkout_complete',
        slug: storeSlug,
        metadata: {
          fulfillmentMode: 'DINE_IN',
          itemCount: 2,
          items: [{ productId: crypto.randomUUID(), quantity: 2 }],
          total: 45000,
          transactionIntent: 'direct_order',
        },
      }),
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.11',
      },
    })

    const response = await trackHandler(badRequest)
    expect(response.status).toBe(400)
    const data = await response.json()
    expect(data.error).toBeDefined()
    expect(data.fieldErrors).toBeDefined()
  })

  it('complete user journey produces page_view, checkout_start, and checkout_complete rows', async () => {
    // Clear previous events for a fresh journey test
    await db.delete(analyticsEvents).where(eq(analyticsEvents.organizationId, tenantId))

    const visitorIp = '203.0.113.99'
    const userAgent = 'Mozilla/5.0 MobileJourney/1.0'

    // Step 1: Visitor lands on storefront -> page_view
    const pageViewReq = new NextRequest(
      'http://localhost:3000/api/analytics/track?utm_source=tiktok&utm_medium=video',
      {
        method: 'POST',
        body: JSON.stringify({
          event: 'page_view',
          slug: storeSlug,
        }),
        headers: {
          'content-type': 'application/json',
          referer: 'https://tiktok.com/',
          'user-agent': userAgent,
          'x-forwarded-for': visitorIp,
        },
      },
    )
    const pageViewRes = await trackHandler(pageViewReq)
    expect(pageViewRes.status).toBe(204)

    // Step 2: Visitor opens cart drawer -> checkout_start
    const checkoutStartReq = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'checkout_start',
        slug: storeSlug,
      }),
      headers: {
        'content-type': 'application/json',
        'user-agent': userAgent,
        'x-forwarded-for': visitorIp,
      },
    })
    const checkoutStartRes = await trackHandler(checkoutStartReq)
    expect(checkoutStartRes.status).toBe(204)

    // Step 3: Visitor completes order via WhatsApp -> checkout_complete
    const checkoutCompleteReq = new NextRequest('http://localhost:3000/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({
        event: 'checkout_complete',
        slug: storeSlug,
        metadata: {
          fulfillmentMode: 'TAKEAWAY',
          itemCount: 3,
          items: [{ productId: crypto.randomUUID(), quantity: 3 }],
          transactionIntent: 'direct_order',
        },
      }),
      headers: {
        'content-type': 'application/json',
        'user-agent': userAgent,
        'x-forwarded-for': visitorIp,
      },
    })
    const checkoutCompleteRes = await trackHandler(checkoutCompleteReq)
    expect(checkoutCompleteRes.status).toBe(204)

    // Verify all 3 events are stored with same tenantId and same visitorHash
    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(rows).toHaveLength(3)

    const eventsRecorded = rows.map(r => r.event)
    expect(eventsRecorded).toContain('page_view')
    expect(eventsRecorded).toContain('checkout_start')
    expect(eventsRecorded).toContain('checkout_complete')

    // All events in the same session share the same visitor hash
    const visitorHashes = new Set(rows.map(r => r.visitorHash))
    expect(visitorHashes.size).toBe(1)
  })
  it('tracks full five-event funnel (page_view, product_click, cart_add, checkout_start, checkout_complete)', async () => {
    await db.delete(analyticsEvents).where(eq(analyticsEvents.organizationId, tenantId))

    const productId = crypto.randomUUID()
    const categoryId = crypto.randomUUID()
    const headers = {
      'content-type': 'application/json',
      'user-agent': 'Mozilla/5.0 FiveEventFunnel/1.0',
      'x-forwarded-for': '203.0.113.120',
    }

    const payloads = [
      { event: 'page_view', slug: storeSlug },
      { event: 'product_click', metadata: { categoryId, productId }, slug: storeSlug },
      { event: 'cart_add', metadata: { categoryId, productId, quantity: 2 }, slug: storeSlug },
      { event: 'checkout_start', slug: storeSlug },
      {
        event: 'checkout_complete',
        slug: storeSlug,
        metadata: {
          fulfillmentMode: 'PICKUP',
          itemCount: 2,
          items: [{ productId, quantity: 2 }],
          transactionIntent: 'direct_order',
        },
      },
    ]

    for (const payload of payloads) {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        body: JSON.stringify(payload),
        headers,
        method: 'POST',
      })
      const res = await trackHandler(req)
      expect(res.status).toBe(204)
    }

    const rows = await db
      .select()
      .from(analyticsEvents)
      .where(eq(analyticsEvents.organizationId, tenantId))

    expect(rows.map(r => r.event)).toEqual([
      'page_view',
      'product_click',
      'cart_add',
      'checkout_start',
      'checkout_complete',
    ])
    expect(new Set(rows.map(r => r.visitorHash)).size).toBe(1)
  })
})
