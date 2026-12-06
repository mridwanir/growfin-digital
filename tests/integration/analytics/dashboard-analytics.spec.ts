import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { organization, user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { getTenantAnalyticsMetrics } from '@/features/analytics/server'

import { createTestTenant } from '../../fixtures/tenant-fixture'

describe('Dashboard analytics metrics seam (getTenantAnalyticsMetrics)', () => {
  const merchant1Id = '99999999-9999-4999-8999-999999999991'
  const merchant2Id = '99999999-9999-4999-8999-999999999992'

  let tenant1Fixture: TestTenantFixture
  let tenant2Fixture: TestTenantFixture
  let tenant1Id: string
  let tenant2Id: string

  beforeAll(async () => {
    await db.insert(user).values([
      {
        id: merchant1Id,
        name: 'Merchant One Analytics',
        email: 'merchant1-analytics@example.com',
        emailVerified: true,
      },
      {
        id: merchant2Id,
        name: 'Merchant Two Analytics',
        email: 'merchant2-analytics@example.com',
        emailVerified: true,
      },
    ])

    tenant1Fixture = await createTestTenant({
      name: 'Merchant 1 Analytics Store',
      category: 'Retail & Fashion',
      userId: merchant1Id,
    })
    tenant2Fixture = await createTestTenant({
      name: 'Merchant 2 Analytics Store',
      category: 'Food & Beverage',
      userId: merchant2Id,
    })

    tenant1Id = tenant1Fixture.tenantId
    tenant2Id = tenant2Fixture.tenantId
  })

  beforeEach(async () => {
    await db.delete(analyticsEvents).where(eq(analyticsEvents.organizationId, tenant1Id))
    await db.delete(analyticsEvents).where(eq(analyticsEvents.organizationId, tenant2Id))
  })

  afterAll(async () => {
    await tenant1Fixture?.cleanup()
    await tenant2Fixture?.cleanup()
    await db.delete(user).where(eq(user.id, merchant1Id))
    await db.delete(user).where(eq(user.id, merchant2Id))
  })

  it('returns zeroed 30d defaults with 30 zero-filled buckets and zero monetary fields', async () => {
    const now = new Date('2026-12-01T10:00:00.000Z')
    const metrics = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '30d', { now })

    expect(metrics).not.toBeNull()
    expect(metrics?.range).toBe('30d')
    expect(metrics?.kpis).toEqual({
      checkoutStarts: 0,
      conversionRate: 0,
      conversionRateDelta: 0,
      conversionRatePrevious: 0,
      storefrontViews: 0,
      storefrontViewsDeltaPercent: null,
      storefrontViewsPrevious: 0,
      uniqueDailyVisits: 0,
      uniqueDailyVisitsDeltaPercent: null,
      uniqueDailyVisitsPrevious: 0,
      whatsappDispatches: 0,
      whatsappDispatchesDeltaPercent: null,
      whatsappDispatchesPrevious: 0,
    })
    expect(metrics?.activitySeries).toHaveLength(30)
    expect(metrics?.activitySeries[0]).toEqual({
      bucketKey: '2026-11-02',
      bucketLabel: '2026-11-02',
      dispatches: 0,
      views: 0,
    })
    expect(metrics?.activitySeries[29]).toEqual({
      bucketKey: '2026-12-01',
      bucketLabel: '2026-12-01',
      dispatches: 0,
      views: 0,
    })
    expect(metrics?.categoryInterest).toEqual({ items: [], totalClicks: 0 })
    expect(metrics?.trafficSources).toEqual({ items: [], topDriver: null, totalVisits: 0 })
    expect(metrics?.checkoutFunnel).toEqual([
      { count: 0, dropPercent: null, step: 'storefront_views' },
      { count: 0, dropPercent: null, step: 'product_clicks' },
      { count: 0, dropPercent: null, step: 'tray_additions' },
      { count: 0, dropPercent: null, step: 'checkout_starts' },
      { count: 0, dropPercent: null, step: 'whatsapp_dispatches' },
    ])
    expect(metrics?.popularProducts).toEqual([])

    // Verify strictly JSON-serializable DTO (no Date instances) and zero monetary order fields
    expect(JSON.parse(JSON.stringify(metrics))).toEqual(metrics)
    expect(JSON.stringify(metrics)).not.toMatch(/totalRevenue|averageOrderValue|orderTotal/)
  })

  it('buckets today in Asia/Jakarta (UTC+7) across 17:00 UTC midnight with 24 hourly slots and prior-day deltas', async () => {
    // 2026-12-01 05:30 WIB = 2026-11-30 22:30 UTC
    const now = new Date('2026-11-30T22:30:00.000Z')

    await db.insert(analyticsEvents).values([
      // 2026-11-30 23:59 WIB (= 16:59 UTC on Nov 30) -> belongs to YESTERDAY in WIB!
      {
        acquisition: { source: 'google' },
        createdAt: new Date('2026-11-30T16:59:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'visitor-prev-1',
      },
      {
        acquisition: { source: 'google' },
        createdAt: new Date('2026-11-30T16:59:30.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'visitor-prev-2',
      },
      {
        createdAt: new Date('2026-11-30T16:59:45.000Z'),
        event: 'checkout_complete',
        organizationId: tenant1Id,
        visitorHash: 'visitor-prev-1',
      },
      // 2026-12-01 00:01 WIB (= 17:01 UTC on Nov 30) -> belongs to TODAY in WIB (hour 00:00)!
      {
        acquisition: { source: 'google' },
        createdAt: new Date('2026-11-30T17:01:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'visitor-today-1',
      },
      // 2026-12-01 03:15 WIB (= 20:15 UTC on Nov 30) -> hour 03:00
      {
        acquisition: { source: 'instagram' },
        createdAt: new Date('2026-11-30T20:15:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'visitor-today-1',
      },
      {
        acquisition: { source: 'instagram' },
        createdAt: new Date('2026-11-30T20:20:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'visitor-today-2',
      },
      {
        createdAt: new Date('2026-11-30T20:25:00.000Z'),
        event: 'checkout_complete',
        organizationId: tenant1Id,
        visitorHash: 'visitor-today-2',
      },
      {
        createdAt: new Date('2026-11-30T20:26:00.000Z'),
        event: 'checkout_complete',
        organizationId: tenant1Id,
        visitorHash: 'visitor-today-1',
      },
      // Excluded: 2 days ago in WIB (2026-11-29 22:00 WIB)
      {
        createdAt: new Date('2026-11-29T15:00:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'visitor-older',
      },
    ])

    const metrics = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, 'today', { now })

    expect(metrics?.range).toBe('today')
    expect(metrics?.kpis).toEqual({
      checkoutStarts: 0,
      conversionRate: 100, // 2 dispatches / 2 unique visits = 100%
      conversionRateDelta: 50, // 100% - 50%
      conversionRatePrevious: 50, // 1 dispatch / 2 unique visits = 50%
      storefrontViews: 3,
      storefrontViewsDeltaPercent: 50, // (3 - 2) / 2 = +50%
      storefrontViewsPrevious: 2,
      uniqueDailyVisits: 2,
      uniqueDailyVisitsDeltaPercent: 0,
      uniqueDailyVisitsPrevious: 2,
      whatsappDispatches: 2,
      whatsappDispatchesDeltaPercent: 100, // (2 - 1) / 1 = +100%
      whatsappDispatchesPrevious: 1,
    })

    expect(metrics?.activitySeries).toHaveLength(24)
    expect(metrics?.activitySeries[0]).toEqual({
      bucketKey: '00:00',
      bucketLabel: '00:00',
      dispatches: 0,
      views: 1,
    })
    expect(metrics?.activitySeries[3]).toEqual({
      bucketKey: '03:00',
      bucketLabel: '03:00',
      dispatches: 2,
      views: 2,
    })
  })

  it('computes 7d and 30d WIB daily buckets and equal-length prior-period deltas', async () => {
    // 2026-12-01 12:00 WIB = 2026-12-01 05:00 UTC
    const now = new Date('2026-12-01T05:00:00.000Z')

    await db.insert(analyticsEvents).values([
      // Active 7d window starts 2026-11-25 00:00 WIB (= 2026-11-24 17:00 UTC)
      {
        createdAt: new Date('2026-11-24T17:05:00.000Z'), // 2026-11-25 00:05 WIB
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'w1',
      },
      {
        createdAt: new Date('2026-12-01T04:00:00.000Z'), // 2026-12-01 11:00 WIB
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'w2',
      },
      {
        createdAt: new Date('2026-12-01T04:10:00.000Z'),
        event: 'checkout_complete',
        organizationId: tenant1Id,
        visitorHash: 'w2',
      },
      // Prior 7d window: 2026-11-18 00:00 WIB .. 2026-11-25 00:00 WIB
      {
        createdAt: new Date('2026-11-24T16:55:00.000Z'), // 2026-11-24 23:55 WIB
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'p1',
      },
      {
        createdAt: new Date('2026-11-19T10:00:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'p2',
      },
      {
        createdAt: new Date('2026-11-19T10:05:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'p3',
      },
      {
        createdAt: new Date('2026-11-19T10:10:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'p4',
      },
      // Prior 30d window (before prior 7d): 2026-10-15 10:00 WIB
      {
        createdAt: new Date('2026-10-15T03:00:00.000Z'),
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'old-30d',
      },
    ])

    const sevenDays = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '7d', { now })
    expect(sevenDays?.activitySeries).toHaveLength(7)
    expect(sevenDays?.activitySeries[0]).toEqual({
      bucketKey: '2026-11-25',
      bucketLabel: '2026-11-25',
      dispatches: 0,
      views: 1,
    })
    expect(sevenDays?.activitySeries[6]).toEqual({
      bucketKey: '2026-12-01',
      bucketLabel: '2026-12-01',
      dispatches: 1,
      views: 1,
    })
    expect(sevenDays?.kpis.storefrontViews).toBe(2)
    expect(sevenDays?.kpis.storefrontViewsPrevious).toBe(4)
    expect(sevenDays?.kpis.storefrontViewsDeltaPercent).toBe(-50)

    const thirtyDays = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '30d', { now })
    expect(thirtyDays?.activitySeries).toHaveLength(30)
    expect(thirtyDays?.kpis.storefrontViews).toBe(6)
    expect(thirtyDays?.kpis.storefrontViewsPrevious).toBe(1)
    expect(thirtyDays?.kpis.storefrontViewsDeltaPercent).toBe(500)
  })

  it('groups null acquisition into Direct & Bookmarks alongside normalized channels and top driver delta', async () => {
    const now = new Date('2026-12-01T05:00:00.000Z')
    const prior = new Date('2026-10-20T05:00:00.000Z')

    await db.insert(analyticsEvents).values([
      // Active window: 3 Direct (null acquisition), 2 Organic, 1 Social, 1 WhatsApp, 1 UTM
      {
        acquisition: null,
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v1',
      },
      {
        acquisition: null,
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v2',
      },
      {
        acquisition: null,
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v3',
      },
      {
        acquisition: { referrer: 'https://www.google.co.id/search', source: 'google.co.id' },
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v4',
      },
      {
        acquisition: { source: 'bing' },
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v5',
      },
      {
        acquisition: { source: 'instagram' },
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v6',
      },
      {
        acquisition: { referrer: 'https://wa.me/62812345' },
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v7',
      },
      {
        acquisition: { campaign: 'payday_sale', source: 'tiktok' },
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'v8',
      },
      // Non-page_view event should NOT affect trafficSources
      {
        acquisition: null,
        createdAt: now,
        event: 'checkout_complete',
        organizationId: tenant1Id,
        visitorHash: 'v1',
      },
      // Prior window: 2 Direct
      {
        acquisition: null,
        createdAt: prior,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'pv1',
      },
      {
        acquisition: null,
        createdAt: prior,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: 'pv2',
      },
    ])

    const metrics = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '30d', { now })

    expect(metrics?.trafficSources.totalVisits).toBe(8)
    expect(metrics?.trafficSources.topDriver).toEqual({
      channelKey: 'direct',
      deltaPercent: 50, // (3 - 2) / 2 = +50%
      isCanonicalGroup: true,
      label: 'Direct & Bookmarks',
      previousVisits: 2,
      sharePercent: 37.5,
      visits: 3,
    })
    expect(metrics?.trafficSources.items).toEqual([
      {
        channelKey: 'direct',
        deltaPercent: 50,
        isCanonicalGroup: true,
        label: 'Direct & Bookmarks',
        previousVisits: 2,
        sharePercent: 37.5,
        visits: 3,
      },
      {
        channelKey: 'organic',
        deltaPercent: null,
        isCanonicalGroup: true,
        label: 'Organic Search',
        previousVisits: 0,
        sharePercent: 25,
        visits: 2,
      },
      {
        channelKey: 'social',
        deltaPercent: null,
        isCanonicalGroup: true,
        label: 'Social Media',
        previousVisits: 0,
        sharePercent: 12.5,
        visits: 1,
      },
      {
        channelKey: 'utm',
        deltaPercent: null,
        isCanonicalGroup: true,
        label: 'UTM Campaigns',
        previousVisits: 0,
        sharePercent: 12.5,
        visits: 1,
      },
      {
        channelKey: 'whatsapp',
        deltaPercent: null,
        isCanonicalGroup: true,
        label: 'WhatsApp & Referral',
        previousVisits: 0,
        sharePercent: 12.5,
        visits: 1,
      },
    ])
  })

  it('aggregates Category Interest (top 5 + Other and Uncategorized), 5-step Checkout Funnel, and Most Popular Products from JSONB items', async () => {
    const now = new Date('2026-12-01T05:00:00.000Z')

    const seededCategories = await db
      .insert(categories)
      .values([
        { name: 'Coffee', organizationId: tenant1Id, slug: 'coffee' },
        { name: 'Pastries', organizationId: tenant1Id, slug: 'pastries' },
        { name: 'Tea', organizationId: tenant1Id, slug: 'tea' },
        { name: 'Beans', organizationId: tenant1Id, slug: 'beans' },
        { name: 'Merchandise', organizationId: tenant1Id, slug: 'merchandise' },
        { name: 'Bottled', organizationId: tenant1Id, slug: 'bottled' },
      ])
      .returning()

    const [catCoffee, catPastries, catTea, catBeans, catMerch, catBottled] = seededCategories

    const seededProducts = await db
      .insert(products)
      .values([
        {
          name: 'Kopi Susu Gula Aren',
          basePrice: 28000,
          categoryId: catCoffee.id,
          imageUrl: 'https://cdn.example.com/latte.jpg',
          organizationId: tenant1Id,
        },
        {
          name: 'Butter Croissant',
          basePrice: 32000,
          categoryId: catPastries.id,
          organizationId: tenant1Id,
        },
        {
          name: 'Matcha Latte',
          basePrice: 25000,
          categoryId: catTea.id,
          organizationId: tenant1Id,
        },
        {
          name: 'House Blend 250g',
          basePrice: 120000,
          categoryId: catBeans.id,
          organizationId: tenant1Id,
        },
        {
          name: 'Canvas Tote',
          basePrice: 85000,
          categoryId: catMerch.id,
          organizationId: tenant1Id,
        },
        {
          name: 'Cold Brew 500ml',
          basePrice: 45000,
          categoryId: catBottled.id,
          organizationId: tenant1Id,
        },
        {
          name: 'Extra Espresso Shot',
          basePrice: 15000,
          categoryId: null,
          organizationId: tenant1Id,
        },
      ])
      .returning()

    const [pLatte, pCroissant, pMatcha, pBeans, pTote, pColdBrew, pExtra] = seededProducts

    // 10 page_views -> 12 product_clicks? No, make realistic funnel:
    // 20 page_views -> 14 product_clicks -> 7 cart_add -> 4 checkout_start -> 2 checkout_complete
    const eventsToInsert: Array<typeof analyticsEvents.$inferInsert> = []

    for (let i = 0; i < 20; i++) {
      eventsToInsert.push({
        createdAt: now,
        event: 'page_view',
        organizationId: tenant1Id,
        visitorHash: `fv-${i}`,
      })
    }

    // 14 product clicks distributed across 6 categories + 1 Uncategorized:
    // Coffee: 4, Pastries: 3, Tea: 2, Beans: 2, Merchandise: 1, Bottled: 1, Uncategorized: 1 => total 14
    const clickPlan: Array<{ catId: string | null; count: number; prodId: string }> = [
      { catId: catCoffee.id, count: 4, prodId: pLatte.id },
      { catId: catPastries.id, count: 3, prodId: pCroissant.id },
      { catId: catTea.id, count: 2, prodId: pMatcha.id },
      { catId: catBeans.id, count: 2, prodId: pBeans.id },
      { catId: catMerch.id, count: 1, prodId: pTote.id },
      { catId: catBottled.id, count: 1, prodId: pColdBrew.id },
      { catId: null, count: 1, prodId: pExtra.id },
    ]
    for (const entry of clickPlan) {
      for (let i = 0; i < entry.count; i++) {
        eventsToInsert.push({
          createdAt: now,
          event: 'product_click',
          eventData: { categoryId: entry.catId, productId: entry.prodId },
          organizationId: tenant1Id,
          visitorHash: 'fv-0',
        })
      }
    }

    for (let i = 0; i < 7; i++) {
      eventsToInsert.push({
        createdAt: now,
        event: 'cart_add',
        eventData: { categoryId: catCoffee.id, productId: pLatte.id, quantity: 1 },
        organizationId: tenant1Id,
        visitorHash: `fv-${i}`,
      })
    }

    for (let i = 0; i < 4; i++) {
      eventsToInsert.push({
        createdAt: now,
        event: 'checkout_start',
        organizationId: tenant1Id,
        visitorHash: `fv-${i}`,
      })
    }

    // 2 checkout_complete events expanding JSONB items arrays
    eventsToInsert.push(
      {
        createdAt: now,
        event: 'checkout_complete',
        organizationId: tenant1Id,
        visitorHash: 'fv-0',
        eventData: {
          fulfillmentMode: 'PICKUP',
          itemCount: 5,
          transactionIntent: 'direct_order',
          items: [
            { productId: pLatte.id, quantity: 3 },
            { productId: pCroissant.id, quantity: 2 },
          ],
        },
      },
      {
        createdAt: now,
        event: 'checkout_complete',
        organizationId: tenant1Id,
        visitorHash: 'fv-1',
        eventData: {
          fulfillmentMode: 'DELIVERY',
          itemCount: 6,
          transactionIntent: 'direct_order',
          items: [
            { productId: pLatte.id, quantity: 2 },
            { productId: pColdBrew.id, quantity: 4 },
          ],
        },
      },
    )

    await db.insert(analyticsEvents).values(eventsToInsert)

    const metrics = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '30d', { now })

    // Category Interest: 7 groups -> top 5 + Other (1 + 1 = 2 clicks)
    expect(metrics?.categoryInterest.totalClicks).toBe(14)
    expect(metrics?.categoryInterest.items).toHaveLength(6)
    expect(metrics?.categoryInterest.items[0]).toEqual({
      name: 'Coffee',
      categoryId: catCoffee.id,
      clicks: 4,
      sharePercent: 28.6,
    })
    expect(metrics?.categoryInterest.items[1]).toEqual({
      name: 'Pastries',
      categoryId: catPastries.id,
      clicks: 3,
      sharePercent: 21.4,
    })
    expect(metrics?.categoryInterest.items[5]).toEqual({
      name: 'Other',
      categoryId: null,
      clicks: 2,
      isOther: true,
      sharePercent: 14.3,
    })

    // 5-step Checkout Funnel with drop percentages
    expect(metrics?.checkoutFunnel).toEqual([
      { count: 20, dropPercent: null, step: 'storefront_views' },
      { count: 14, dropPercent: 30, step: 'product_clicks' },
      { count: 7, dropPercent: 50, step: 'tray_additions' },
      { count: 4, dropPercent: 42.9, step: 'checkout_starts' },
      { count: 2, dropPercent: 50, step: 'whatsapp_dispatches' },
    ])

    // Popular Products: top 5 ordered by clicks DESC, dispatches DESC
    expect(metrics?.popularProducts).toEqual([
      {
        name: 'Kopi Susu Gula Aren',
        basePrice: 28000,
        categoryName: 'Coffee',
        clicks: 4,
        dispatches: 5,
        imageUrl: 'https://cdn.example.com/latte.jpg',
        productId: pLatte.id,
      },
      {
        name: 'Butter Croissant',
        basePrice: 32000,
        categoryName: 'Pastries',
        clicks: 3,
        dispatches: 2,
        imageUrl: null,
        productId: pCroissant.id,
      },
      {
        name: 'House Blend 250g',
        basePrice: 120000,
        categoryName: 'Beans',
        clicks: 2,
        dispatches: 0,
        imageUrl: null,
        productId: pBeans.id,
      },
      {
        name: 'Matcha Latte',
        basePrice: 25000,
        categoryName: 'Tea',
        clicks: 2,
        dispatches: 0,
        imageUrl: null,
        productId: pMatcha.id,
      },
      {
        name: 'Cold Brew 500ml',
        basePrice: 45000,
        categoryName: 'Bottled',
        clicks: 1,
        dispatches: 4,
        imageUrl: null,
        productId: pColdBrew.id,
      },
    ])
  })

  it('flags Uncategorized category clicks cleanly when <= 5 categories exist', async () => {
    const now = new Date('2026-12-01T05:00:00.000Z')
    const [uncatProduct] = await db
      .insert(products)
      .values({
        name: 'Mineral Water',
        basePrice: 18000,
        categoryId: null,
        organizationId: tenant1Id,
      })
      .returning()

    await db.insert(analyticsEvents).values([
      {
        createdAt: now,
        event: 'product_click',
        eventData: { categoryId: null, productId: uncatProduct.id },
        organizationId: tenant1Id,
        visitorHash: 'u1',
      },
    ])

    const metrics = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '30d', { now })
    expect(metrics?.categoryInterest).toEqual({
      totalClicks: 1,
      items: [
        {
          name: 'Uncategorized',
          categoryId: null,
          clicks: 1,
          isUncategorized: true,
          sharePercent: 100,
        },
      ],
    })
  })

  it('scopes metrics to authenticated merchant tenants only and rejects unauthorized access', async () => {
    const unauthorized = await getTenantAnalyticsMetrics(tenant1Id, merchant2Id)
    expect(unauthorized).toBeNull()

    const ownMetrics = await getTenantAnalyticsMetrics(tenant2Id, merchant2Id)
    expect(ownMetrics?.kpis.storefrontViews).toBe(0)
    expect(ownMetrics?.trafficSources.totalVisits).toBe(0)
  })

  it('normalizes non-monotonic raw funnel counts (1 -> 3 -> 2 -> 4 -> 1) monotonically', async () => {
    const now = new Date('2026-12-01T05:00:00.000Z')

    await db.insert(analyticsEvents).values([
      { createdAt: now, event: 'page_view', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'product_click', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'product_click', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'product_click', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'cart_add', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'cart_add', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'checkout_start', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'checkout_start', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'checkout_start', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'checkout_start', organizationId: tenant1Id, visitorHash: 'm1' },
      { createdAt: now, event: 'checkout_complete', organizationId: tenant1Id, visitorHash: 'm1' },
    ])

    const metrics = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '30d', { now })
    expect(metrics?.checkoutFunnel).toEqual([
      { count: 1, dropPercent: null, step: 'storefront_views' },
      { count: 1, dropPercent: 0, step: 'product_clicks' },
      { count: 1, dropPercent: 0, step: 'tray_additions' },
      { count: 1, dropPercent: 0, step: 'checkout_starts' },
      { count: 1, dropPercent: 0, step: 'whatsapp_dispatches' },
    ])
  })

  it('buckets today and 7d metrics in Asia/Makassar (WITA) and Asia/Jayapura (WIT) and rejects invalid timezones', async () => {
    // Update tenant1 to Asia/Makassar (UTC+8)
    await db
      .update(organization)
      .set({ timeZone: 'Asia/Makassar' })
      .where(eq(organization.id, tenant1Id))

    try {
      // 2026-12-01 01:30 WITA = 2026-11-30 17:30 UTC
      const nowWita = new Date('2026-11-30T17:30:00.000Z')
      await db.insert(analyticsEvents).values([
        // 2026-11-30 23:55 WITA (= 15:55 UTC) -> yesterday in WITA
        {
          createdAt: new Date('2026-11-30T15:55:00.000Z'),
          event: 'page_view',
          organizationId: tenant1Id,
          visitorHash: 'wita-prev',
        },
        // 2026-12-01 00:05 WITA (= 16:05 UTC) -> today hour 00:00 in WITA
        {
          createdAt: new Date('2026-11-30T16:05:00.000Z'),
          event: 'page_view',
          organizationId: tenant1Id,
          visitorHash: 'wita-today-1',
        },
        // 2026-12-01 01:10 WITA (= 17:10 UTC) -> today hour 01:00 in WITA
        {
          createdAt: new Date('2026-11-30T17:10:00.000Z'),
          event: 'checkout_complete',
          organizationId: tenant1Id,
          visitorHash: 'wita-today-1',
        },
      ])

      const witaToday = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, 'today', {
        now: nowWita,
      })
      expect(witaToday?.timeZone).toBe('Asia/Makassar')
      expect(witaToday?.kpis.storefrontViews).toBe(1)
      expect(witaToday?.kpis.storefrontViewsPrevious).toBe(1)
      expect(witaToday?.kpis.whatsappDispatches).toBe(1)
      expect(witaToday?.activitySeries[0]).toEqual({
        bucketKey: '00:00',
        bucketLabel: '00:00',
        dispatches: 0,
        views: 1,
      })
      expect(witaToday?.activitySeries[1]).toEqual({
        bucketKey: '01:00',
        bucketLabel: '01:00',
        dispatches: 1,
        views: 0,
      })

      // Update tenant1 to Asia/Jayapura (UTC+9) for 7d date_trunc bucketing
      await db
        .update(organization)
        .set({ timeZone: 'Asia/Jayapura' })
        .where(eq(organization.id, tenant1Id))

      // 2026-11-30 15:05 UTC == 2026-12-01 00:05 WIT (Dec 1 in WIT, Nov 30 in WIB/WITA/UTC!)
      await db.insert(analyticsEvents).values([
        {
          createdAt: new Date('2026-11-30T15:05:00.000Z'),
          event: 'page_view',
          organizationId: tenant1Id,
          visitorHash: 'wit-dec1',
        },
      ])

      const wit7d = await getTenantAnalyticsMetrics(tenant1Id, merchant1Id, '7d', {
        now: new Date('2026-11-30T18:00:00.000Z'), // 2026-12-01 03:00 WIT
      })
      expect(wit7d?.timeZone).toBe('Asia/Jayapura')
      const dec1Bucket = wit7d?.activitySeries.find(point => point.bucketKey === '2026-12-01')
      expect(dec1Bucket?.views).toBe(3) // 15:05Z + 15:55Z + 16:05Z are all Dec 1 in WIT (UTC+9)!
      expect(dec1Bucket?.dispatches).toBe(1) // 17:10Z checkout_complete on Dec 1 WIT

      // Invalid timezone must fail Zod allowlist before reaching SQL (no SQLSTATE 22023)
      await expect(
        getTenantAnalyticsMetrics(tenant1Id, merchant1Id, 'today', {
          timeZone: 'Asia/Invalid' as never,
        }),
      ).rejects.toThrow()
    } finally {
      await db
        .update(organization)
        .set({ timeZone: 'Asia/Jakarta' })
        .where(eq(organization.id, tenant1Id))
    }
  })
})
