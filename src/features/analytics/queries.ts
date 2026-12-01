import type {
  AnalyticsActivityPoint,
  AnalyticsRange,
  CategoryInterestItem,
  CheckoutFunnelStep,
  PopularProductItem,
  TenantAnalyticsMetrics,
  TrafficSourceItem,
} from './types'

import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm'

import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { member } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { tenants } from '@/features/auth/server'

import { normalizeAcquisitionChannel } from './attribution'
import { CHECKOUT_FUNNEL_STEPS } from './types'

import 'server-only'

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const UUID_REGEX = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'

export interface JakartaWindowBounds {
  bucketKeys: string[]
  currentEnd: Date
  currentStart: Date
  previousEnd: Date
  previousStart: Date
}

export interface GetTenantAnalyticsOptions {
  now?: Date
}

/**
 * Computes percentage change vs the prior equal-length period, returning `null` when the prior
 * period has no baseline (`<= 0`).
 */
export function computePeriodDeltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) {
    return null
  }
  return Number((((current - previous) / previous) * 100).toFixed(1))
}

/**
 * Resolves exact `Asia/Jakarta` (UTC+7) active and prior comparison boundaries plus zero-fill
 * bucket keys (`00:00..23:00` for `today`, `YYYY-MM-DD` for `7d`/`30d`).
 */
export function getJakartaWindowBounds(
  range: AnalyticsRange,
  now: Date = new Date(),
): JakartaWindowBounds {
  const currentEnd = new Date(now.getTime())
  const shiftedNow = new Date(now.getTime() + WIB_OFFSET_MS)
  const todayWibStartMs =
    Date.UTC(
      shiftedNow.getUTCFullYear(),
      shiftedNow.getUTCMonth(),
      shiftedNow.getUTCDate(),
      0,
      0,
      0,
      0,
    ) - WIB_OFFSET_MS

  if (range === 'today') {
    const currentStart = new Date(todayWibStartMs)
    const previousStart = new Date(todayWibStartMs - DAY_MS)
    const bucketKeys = Array.from(
      { length: 24 },
      (_, hour) => `${String(hour).padStart(2, '0')}:00`,
    )

    return {
      bucketKeys,
      currentEnd,
      currentStart,
      previousEnd: currentStart,
      previousStart,
    }
  }

  const days = range === '7d' ? 7 : 30
  const currentStart = new Date(todayWibStartMs - (days - 1) * DAY_MS)
  const previousStart = new Date(todayWibStartMs - (2 * days - 1) * DAY_MS)
  const bucketKeys = Array.from({ length: days }, (_, index) => {
    const dayWib = new Date(currentStart.getTime() + WIB_OFFSET_MS + index * DAY_MS)
    return dayWib.toISOString().slice(0, 10)
  })

  return {
    bucketKeys,
    currentEnd,
    currentStart,
    previousEnd: currentStart,
    previousStart,
  }
}

function buildCheckoutFunnel(
  counts: Record<(typeof CHECKOUT_FUNNEL_STEPS)[number], number>,
): CheckoutFunnelStep[] {
  let previousStepCount = 0

  return CHECKOUT_FUNNEL_STEPS.map((step, index) => {
    const rawCount = counts[step]
    const count = index === 0 ? rawCount : Math.min(rawCount, previousStepCount)
    const dropPercent =
      index > 0 && previousStepCount > 0
        ? Number((((previousStepCount - count) / previousStepCount) * 100).toFixed(1))
        : null
    previousStepCount = count
    return { count, dropPercent, step }
  })
}

/**
 * Aggregates behavioral storefront analytics in `Asia/Jakarta` (UTC+7) for a tenant, including
 * equal-length prior-period comparisons, traffic source normalization, category interest, 5-step
 * checkout funnel, and top 5 popular products.
 */
export async function getTenantAnalyticsMetrics(
  tenantId: string,
  userId?: string,
  range: AnalyticsRange = '30d',
  options?: GetTenantAnalyticsOptions,
): Promise<TenantAnalyticsMetrics | null> {
  if (userId) {
    const [ownedTenant] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .innerJoin(member, eq(member.organizationId, tenants.id))
      .where(and(eq(tenants.id, tenantId), eq(member.userId, userId)))
      .limit(1)

    if (!ownedTenant) {
      return null
    }
  }

  const bounds = getJakartaWindowBounds(range, options?.now)

  const inCurrentExpr = sql`${analyticsEvents.createdAt} >= ${bounds.currentStart} AND ${analyticsEvents.createdAt} <= ${bounds.currentEnd}`
  const inPreviousExpr = sql`${analyticsEvents.createdAt} >= ${bounds.previousStart} AND ${analyticsEvents.createdAt} < ${bounds.previousEnd}`

  const bucketExpr =
    range === 'today'
      ? sql<string>`to_char(${analyticsEvents.createdAt} AT TIME ZONE 'Asia/Jakarta', 'HH24') || ':00'`
      : sql<string>`to_char(${analyticsEvents.createdAt} AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')`

  const clickProductUuidExpr = sql`CASE WHEN (${analyticsEvents.eventData}->>'productId') ~* ${UUID_REGEX} THEN (${analyticsEvents.eventData}->>'productId')::uuid ELSE NULL END`
  const clickEventCategoryUuidExpr = sql`CASE WHEN (${analyticsEvents.eventData}->>'categoryId') ~* ${UUID_REGEX} THEN (${analyticsEvents.eventData}->>'categoryId')::uuid ELSE NULL END`
  const resolvedCategoryUuidExpr = sql`COALESCE(${products.categoryId}, ${clickEventCategoryUuidExpr})`

  const [kpiRows, activityRows, categoryRows, trafficRows, popularProductResult] =
    await Promise.all([
      db
        .select({
          checkoutStarts: sql<number>`coalesce(count(*) filter (where ${inCurrentExpr} and ${analyticsEvents.event} = 'checkout_start'), 0)::int`,
          productClicks: sql<number>`coalesce(count(*) filter (where ${inCurrentExpr} and ${analyticsEvents.event} = 'product_click'), 0)::int`,
          storefrontViews: sql<number>`coalesce(count(*) filter (where ${inCurrentExpr} and ${analyticsEvents.event} = 'page_view'), 0)::int`,
          storefrontViewsPrevious: sql<number>`coalesce(count(*) filter (where ${inPreviousExpr} and ${analyticsEvents.event} = 'page_view'), 0)::int`,
          trayAdditions: sql<number>`coalesce(count(*) filter (where ${inCurrentExpr} and ${analyticsEvents.event} = 'cart_add'), 0)::int`,
          uniqueDailyVisits: sql<number>`coalesce(count(distinct ${analyticsEvents.visitorHash}) filter (where ${inCurrentExpr}), 0)::int`,
          uniqueDailyVisitsPrevious: sql<number>`coalesce(count(distinct ${analyticsEvents.visitorHash}) filter (where ${inPreviousExpr}), 0)::int`,
          whatsappDispatches: sql<number>`coalesce(count(*) filter (where ${inCurrentExpr} and ${analyticsEvents.event} = 'checkout_complete'), 0)::int`,
          whatsappDispatchesPrevious: sql<number>`coalesce(count(*) filter (where ${inPreviousExpr} and ${analyticsEvents.event} = 'checkout_complete'), 0)::int`,
        })
        .from(analyticsEvents)
        .where(
          and(
            eq(analyticsEvents.organizationId, tenantId),
            gte(analyticsEvents.createdAt, bounds.previousStart),
            lte(analyticsEvents.createdAt, bounds.currentEnd),
          ),
        ),

      db
        .select({
          bucketKey: bucketExpr,
          dispatches: sql<number>`coalesce(count(*) filter (where ${analyticsEvents.event} = 'checkout_complete'), 0)::int`,
          views: sql<number>`coalesce(count(*) filter (where ${analyticsEvents.event} = 'page_view'), 0)::int`,
        })
        .from(analyticsEvents)
        .where(
          and(
            eq(analyticsEvents.organizationId, tenantId),
            inArray(analyticsEvents.event, ['page_view', 'checkout_complete']),
            gte(analyticsEvents.createdAt, bounds.currentStart),
            lte(analyticsEvents.createdAt, bounds.currentEnd),
          ),
        )
        .groupBy(bucketExpr),

      db
        .select({
          categoryId: categories.id,
          categoryName: categories.name,
          clicks: sql<number>`count(*)::int`,
        })
        .from(analyticsEvents)
        .leftJoin(
          products,
          and(eq(products.organizationId, tenantId), sql`${products.id} = ${clickProductUuidExpr}`),
        )
        .leftJoin(
          categories,
          and(
            eq(categories.organizationId, tenantId),
            sql`${categories.id} = ${resolvedCategoryUuidExpr}`,
          ),
        )
        .where(
          and(
            eq(analyticsEvents.organizationId, tenantId),
            eq(analyticsEvents.event, 'product_click'),
            gte(analyticsEvents.createdAt, bounds.currentStart),
            lte(analyticsEvents.createdAt, bounds.currentEnd),
          ),
        )
        .groupBy(categories.id, categories.name)
        .orderBy(desc(sql`count(*)`), asc(categories.name)),

      db
        .select({
          acquisition: analyticsEvents.acquisition,
          currentVisits: sql<number>`coalesce(count(*) filter (where ${inCurrentExpr}), 0)::int`,
          previousVisits: sql<number>`coalesce(count(*) filter (where ${inPreviousExpr}), 0)::int`,
        })
        .from(analyticsEvents)
        .where(
          and(
            eq(analyticsEvents.organizationId, tenantId),
            eq(analyticsEvents.event, 'page_view'),
            gte(analyticsEvents.createdAt, bounds.previousStart),
            lte(analyticsEvents.createdAt, bounds.currentEnd),
          ),
        )
        .groupBy(analyticsEvents.acquisition),

      db.execute<{
        name: string
        basePrice: number | string
        categoryName: string | null
        clicks: number
        dispatches: number
        imageUrl: string | null
        productId: string
      }>(sql`
      WITH product_clicks AS (
        SELECT
          (${analyticsEvents.eventData}->>'productId')::uuid AS product_id,
          count(*)::int AS clicks,
          0::int AS dispatches
        FROM ${analyticsEvents}
        WHERE ${analyticsEvents.organizationId} = ${tenantId}
          AND ${analyticsEvents.event} = 'product_click'
          AND ${analyticsEvents.createdAt} >= ${bounds.currentStart}
          AND ${analyticsEvents.createdAt} <= ${bounds.currentEnd}
          AND (${analyticsEvents.eventData}->>'productId') ~* ${UUID_REGEX}
        GROUP BY (${analyticsEvents.eventData}->>'productId')::uuid
      ),
      product_dispatches AS (
        SELECT
          (item->>'productId')::uuid AS product_id,
          0::int AS clicks,
          coalesce(sum(
            CASE
              WHEN (item->>'quantity') ~ '^[0-9]+$' THEN (item->>'quantity')::int
              ELSE 0
            END
          ), 0)::int AS dispatches
        FROM ${analyticsEvents},
          LATERAL jsonb_array_elements(
            CASE
              WHEN jsonb_typeof(${analyticsEvents.eventData}->'items') = 'array'
                THEN ${analyticsEvents.eventData}->'items'
              ELSE '[]'::jsonb
            END
          ) AS item
        WHERE ${analyticsEvents.organizationId} = ${tenantId}
          AND ${analyticsEvents.event} = 'checkout_complete'
          AND ${analyticsEvents.createdAt} >= ${bounds.currentStart}
          AND ${analyticsEvents.createdAt} <= ${bounds.currentEnd}
          AND (item->>'productId') ~* ${UUID_REGEX}
        GROUP BY (item->>'productId')::uuid
      ),
      combined AS (
        SELECT
          product_id,
          sum(clicks)::int AS clicks,
          sum(dispatches)::int AS dispatches
        FROM (
          SELECT * FROM product_clicks
          UNION ALL
          SELECT * FROM product_dispatches
        ) AS all_signals
        GROUP BY product_id
      )
      SELECT
        p.id AS "productId",
        p.name AS "name",
        c.name AS "categoryName",
        p.image_url AS "imageUrl",
        p.base_price AS "basePrice",
        combined.clicks AS "clicks",
        combined.dispatches AS "dispatches"
      FROM combined
      INNER JOIN ${products} AS p
        ON p.id = combined.product_id
        AND p.organization_id = ${tenantId}
      LEFT JOIN ${categories} AS c
        ON c.id = p.category_id
        AND c.organization_id = ${tenantId}
      WHERE combined.clicks > 0 OR combined.dispatches > 0
      ORDER BY combined.clicks DESC, combined.dispatches DESC, p.name ASC
      LIMIT 5
    `),
    ])

  const kpi = kpiRows[0]
  const storefrontViews = Number(kpi?.storefrontViews ?? 0)
  const storefrontViewsPrevious = Number(kpi?.storefrontViewsPrevious ?? 0)
  const uniqueDailyVisits = Number(kpi?.uniqueDailyVisits ?? 0)
  const uniqueDailyVisitsPrevious = Number(kpi?.uniqueDailyVisitsPrevious ?? 0)
  const whatsappDispatches = Number(kpi?.whatsappDispatches ?? 0)
  const whatsappDispatchesPrevious = Number(kpi?.whatsappDispatchesPrevious ?? 0)
  const checkoutStarts = Number(kpi?.checkoutStarts ?? 0)
  const productClicks = Number(kpi?.productClicks ?? 0)
  const trayAdditions = Number(kpi?.trayAdditions ?? 0)

  const conversionRate =
    uniqueDailyVisits > 0 ? Number(((whatsappDispatches / uniqueDailyVisits) * 100).toFixed(2)) : 0
  const conversionRatePrevious =
    uniqueDailyVisitsPrevious > 0
      ? Number(((whatsappDispatchesPrevious / uniqueDailyVisitsPrevious) * 100).toFixed(2))
      : 0
  const conversionRateDelta = Number((conversionRate - conversionRatePrevious).toFixed(2))

  // Zero-filled activity time series
  const activityByBucket = new Map<string, { dispatches: number; views: number }>()
  for (const row of activityRows) {
    activityByBucket.set(row.bucketKey, {
      dispatches: Number(row.dispatches ?? 0),
      views: Number(row.views ?? 0),
    })
  }

  const activitySeries: AnalyticsActivityPoint[] = bounds.bucketKeys.map(bucketKey => {
    const counts = activityByBucket.get(bucketKey)
    return {
      bucketKey,
      bucketLabel: bucketKey,
      dispatches: counts?.dispatches ?? 0,
      views: counts?.views ?? 0,
    }
  })

  // Category interest (top 5 + Other)
  const totalClicks = categoryRows.reduce((sum, row) => sum + Number(row.clicks ?? 0), 0)
  const mappedCategories: CategoryInterestItem[] =
    totalClicks === 0
      ? []
      : categoryRows.map(row => {
          const clicks = Number(row.clicks ?? 0)
          const sharePercent = Number(((clicks / totalClicks) * 100).toFixed(1))
          if (!row.categoryId || !row.categoryName) {
            return {
              name: 'Uncategorized',
              categoryId: null,
              clicks,
              isUncategorized: true,
              sharePercent,
            }
          }
          return {
            name: row.categoryName,
            categoryId: row.categoryId,
            clicks,
            sharePercent,
          }
        })

  const categoryItems: CategoryInterestItem[] =
    mappedCategories.length > 5
      ? [
          ...mappedCategories.slice(0, 5),
          (() => {
            const otherClicks = mappedCategories
              .slice(5)
              .reduce((sum, item) => sum + item.clicks, 0)
            return {
              name: 'Other',
              categoryId: null,
              clicks: otherClicks,
              isOther: true,
              sharePercent: Number(((otherClicks / totalClicks) * 100).toFixed(1)),
            }
          })(),
        ]
      : mappedCategories

  // Traffic sources grouped by normalized acquisition channel
  const channelTotals = new Map<
    string,
    {
      channelKey: string
      isCanonicalGroup: boolean
      label: string
      previousVisits: number
      visits: number
    }
  >()

  for (const row of trafficRows) {
    const normalized = normalizeAcquisitionChannel(row.acquisition)
    const existing = channelTotals.get(normalized.channelKey)
    const currentVisits = Number(row.currentVisits ?? 0)
    const previousVisits = Number(row.previousVisits ?? 0)

    if (existing) {
      existing.visits += currentVisits
      existing.previousVisits += previousVisits
    } else {
      channelTotals.set(normalized.channelKey, {
        channelKey: normalized.channelKey,
        isCanonicalGroup: normalized.isCanonicalGroup,
        label: normalized.label,
        previousVisits,
        visits: currentVisits,
      })
    }
  }

  const totalVisits = Array.from(channelTotals.values()).reduce(
    (sum, entry) => sum + entry.visits,
    0,
  )

  const trafficItems: TrafficSourceItem[] = Array.from(channelTotals.values())
    .filter(entry => entry.visits > 0)
    .sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label))
    .map(entry => ({
      channelKey: entry.channelKey,
      deltaPercent: computePeriodDeltaPercent(entry.visits, entry.previousVisits),
      isCanonicalGroup: entry.isCanonicalGroup,
      label: entry.label,
      previousVisits: entry.previousVisits,
      sharePercent: totalVisits > 0 ? Number(((entry.visits / totalVisits) * 100).toFixed(1)) : 0,
      visits: entry.visits,
    }))

  const checkoutFunnel = buildCheckoutFunnel({
    checkout_starts: checkoutStarts,
    product_clicks: productClicks,
    storefront_views: storefrontViews,
    tray_additions: trayAdditions,
    whatsapp_dispatches: whatsappDispatches,
  })

  const popularProducts: PopularProductItem[] = popularProductResult.rows.map(row => ({
    name: row.name,
    basePrice: Number(row.basePrice ?? 0),
    categoryName: row.categoryName ?? null,
    clicks: Number(row.clicks ?? 0),
    dispatches: Number(row.dispatches ?? 0),
    imageUrl: row.imageUrl ?? null,
    productId: row.productId,
  }))

  const storefrontViewsDeltaPercent = computePeriodDeltaPercent(
    storefrontViews,
    storefrontViewsPrevious,
  )
  const uniqueDailyVisitsDeltaPercent = computePeriodDeltaPercent(
    uniqueDailyVisits,
    uniqueDailyVisitsPrevious,
  )
  const whatsappDispatchesDeltaPercent = computePeriodDeltaPercent(
    whatsappDispatches,
    whatsappDispatchesPrevious,
  )

  return {
    activitySeries,
    checkoutFunnel,
    popularProducts,
    range,
    categoryInterest: {
      items: categoryItems,
      totalClicks,
    },
    kpis: {
      checkoutStarts,
      conversionRate,
      conversionRateDelta,
      conversionRatePrevious,
      storefrontViews,
      storefrontViewsDeltaPercent,
      storefrontViewsPrevious,
      uniqueDailyVisits,
      uniqueDailyVisitsDeltaPercent,
      uniqueDailyVisitsPrevious,
      whatsappDispatches,
      whatsappDispatchesDeltaPercent,
      whatsappDispatchesPrevious,
    },
    trafficSources: {
      items: trafficItems,
      topDriver: trafficItems[0] ?? null,
      totalVisits,
    },
  }
}
