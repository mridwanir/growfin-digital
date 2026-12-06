import type { IndonesianTimeZone } from '@/lib/i18n/timezone'
import type {
  Acquisition,
  AnalyticsEventData,
  AnalyticsEventName,
  TrackEventPayload,
} from '@/lib/schemas/analytics'

import { DEFAULT_TIME_ZONE, resolveIndonesianTimeZone } from '@/lib/i18n/timezone'
import {
  acquisitionSchema,
  ANALYTICS_EVENTS,
  analyticsEventDataSchema,
  analyticsTrackSchema,
  cartAddEventDataSchema,
  checkoutCompleteEventDataSchema,
  productClickEventDataSchema,
} from '@/lib/schemas/analytics'

export {
  acquisitionSchema,
  ANALYTICS_EVENTS,
  analyticsEventDataSchema,
  analyticsTrackSchema,
  cartAddEventDataSchema,
  checkoutCompleteEventDataSchema,
  productClickEventDataSchema,
}
export type { Acquisition, AnalyticsEventData, AnalyticsEventName, TrackEventPayload }
export type AnalyticsEvent = AnalyticsEventName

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
  timeZone: IndonesianTimeZone
  trafficSources: TrafficSourcesSummary
}

export function createEmptyAnalyticsMetrics(
  range: AnalyticsRange = '30d',
  timeZone: IndonesianTimeZone | string | null = DEFAULT_TIME_ZONE,
): TenantAnalyticsMetrics {
  return {
    activitySeries: [],
    popularProducts: [],
    range,
    timeZone: resolveIndonesianTimeZone(timeZone),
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
