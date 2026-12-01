import type { Acquisition, AnalyticsEventData } from '@/db/schema/analytics'

import { z } from 'zod'

export type { Acquisition, AnalyticsEventData }

export const ANALYTICS_EVENTS = [
  'page_view',
  'product_click',
  'cart_add',
  'checkout_start',
  'checkout_complete',
] as const

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number]
export type AnalyticsEvent = AnalyticsEventName

const slugSchema = z.string().trim().min(1, 'Slug is required')

const productClickMetadataSchema = z
  .object({
    categoryId: z.string().uuid().nullable(),
    productId: z.string().uuid(),
  })
  .strict()

const cartAddMetadataSchema = z
  .object({
    categoryId: z.string().uuid().nullable(),
    productId: z.string().uuid(),
    quantity: z.number().int().min(1).max(999),
  })
  .strict()

const checkoutCompleteMetadataSchema = z
  .object({
    fulfillmentMode: z.enum(['DINE_IN', 'TAKEAWAY', 'PICKUP', 'DELIVERY']).optional(),
    itemCount: z.number().int().min(1),
    items: z
      .array(
        z
          .object({
            productId: z.string().uuid(),
            quantity: z.number().int().min(1),
          })
          .strict(),
      )
      .max(100),
    transactionIntent: z.enum([
      'direct_order',
      'appointment_booking',
      'inquiry_quote',
      'reservation',
    ]),
  })
  .strict()

export const analyticsTrackSchema = z.discriminatedUnion('event', [
  z
    .object({
      event: z.literal('page_view'),
      metadata: z.null().optional(),
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('product_click'),
      metadata: productClickMetadataSchema,
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('cart_add'),
      metadata: cartAddMetadataSchema,
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('checkout_start'),
      metadata: z.null().optional(),
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('checkout_complete'),
      metadata: checkoutCompleteMetadataSchema,
      slug: slugSchema,
    })
    .strict(),
])

export type TrackEventPayload = z.infer<typeof analyticsTrackSchema>

export const ANALYTICS_RANGES = ['today', '7d', '30d'] as const
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number]

export function resolveAnalyticsRange(value?: string | null): AnalyticsRange {
  const normalized = value?.trim()
  if (normalized === 'today' || normalized === '7d' || normalized === '30d') {
    return normalized
  }
  return '30d'
}

export interface AnalyticsKpiSummary {
  checkoutStarts: number
  conversionRate: number
  conversionRateDelta: number
  conversionRatePrevious: number
  storefrontViews: number
  storefrontViewsDeltaPercent: number | null
  storefrontViewsPrevious: number
  uniqueDailyVisits: number
  uniqueDailyVisitsDeltaPercent: number | null
  uniqueDailyVisitsPrevious: number
  whatsappDispatches: number
  whatsappDispatchesDeltaPercent: number | null
  whatsappDispatchesPrevious: number
}

export interface AnalyticsActivityPoint {
  bucketKey: string
  bucketLabel: string
  dispatches: number
  views: number
}

export interface CategoryInterestItem {
  categoryId: string | null
  clicks: number
  isOther?: boolean
  isUncategorized?: boolean
  name: string
  sharePercent: number
}

export interface CategoryInterestSummary {
  items: CategoryInterestItem[]
  totalClicks: number
}

export interface TrafficSourceItem {
  channelKey: string
  deltaPercent: number | null
  isCanonicalGroup: boolean
  label: string
  previousVisits: number
  sharePercent: number
  visits: number
}

export interface TrafficSourcesSummary {
  items: TrafficSourceItem[]
  topDriver: TrafficSourceItem | null
  totalVisits: number
}

export const CHECKOUT_FUNNEL_STEPS = [
  'storefront_views',
  'product_clicks',
  'tray_additions',
  'checkout_starts',
  'whatsapp_dispatches',
] as const

export type CheckoutFunnelStepKey = (typeof CHECKOUT_FUNNEL_STEPS)[number]

export interface CheckoutFunnelStep {
  count: number
  dropPercent: number | null
  step: CheckoutFunnelStepKey
}

export interface PopularProductItem {
  basePrice: number
  categoryName: string | null
  clicks: number
  dispatches: number
  imageUrl: string | null
  name: string
  productId: string
}

export interface TenantAnalyticsMetrics {
  activitySeries: AnalyticsActivityPoint[]
  categoryInterest: CategoryInterestSummary
  checkoutFunnel: CheckoutFunnelStep[]
  kpis: AnalyticsKpiSummary
  popularProducts: PopularProductItem[]
  range: AnalyticsRange
  trafficSources: TrafficSourcesSummary
}

export function createEmptyAnalyticsMetrics(range: AnalyticsRange = '30d'): TenantAnalyticsMetrics {
  return {
    activitySeries: [],
    popularProducts: [],
    range,
    categoryInterest: {
      items: [],
      totalClicks: 0,
    },
    checkoutFunnel: CHECKOUT_FUNNEL_STEPS.map(step => ({
      count: 0,
      dropPercent: null,
      step,
    })),
    kpis: {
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
    },
    trafficSources: {
      items: [],
      topDriver: null,
      totalVisits: 0,
    },
  }
}
