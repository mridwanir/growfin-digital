import type { AnalyticsRange } from '@/features/analytics'
import type { SubscriptionTier } from '@/features/billing'
import type { LocaleTranslator } from '@/lib/i18n/messages'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { isSubscriptionTier } from '@/features/billing'
import { DEFAULT_TIME_ZONE, getTimeZoneAbbreviation } from '@/lib/i18n/timezone'

export type TenantStatusBadgeKey = 'draft' | 'expired' | 'live' | 'locked'

export function resolveTenantStatusBadgeKey(
  status: string | null | undefined,
  isPlanExpired = false,
): TenantStatusBadgeKey {
  if (isPlanExpired) {
    return 'expired'
  }

  switch (status) {
    case 'published':
      return 'live'
    case 'locked':
      return 'locked'
    default:
      return 'draft'
  }
}

export function resolveTenantTierBadgeKey(
  tier: string | null | undefined,
): SubscriptionTier | 'draft' {
  return isSubscriptionTier(tier) ? tier : 'draft'
}

export interface NavMainLabels {
  campaigns: string
  customers: string
  discounts: string
  helpDocs: string
  opensInNewTab: string
  orders: string
  overview: string
  products: string
  settings: string
  soonBadge: string
  storefrontEditor: string
  storefrontGroup: string
  workspaceGroup: string
}

export interface NavUserLabels {
  merchantFallback: string
  signOut: string
}

export interface TenantSwitcherLabels {
  activeBusiness: string
  businessSettings: string
  openStorefront: string
  previewDraft: string
  statusDraft: string
  statusExpired: string
  statusLive: string
  storefrontUrl: string
  subscriptionTier: string
  tierBadges: Record<SubscriptionTier | 'draft', string>
}

export interface DashboardSidebarLabels {
  navMain: NavMainLabels
  navUser: NavUserLabels
  tenantSwitcher: TenantSwitcherLabels
}

export type TrafficChannelLabels = Record<
  'direct' | 'organic' | 'social' | 'utm' | 'whatsapp',
  string
>

export interface OverviewCsvLabels {
  channels: TrafficChannelLabels
  headers: {
    basePrice: string
    bucket: string
    category: string
    channel: string
    clicks: string
    delta: string
    dispatches: string
    metric: string
    priorValue: string
    productName: string
    share: string
    value: string
    views: string
    visits: string
    whatsapp: string
  }
  meta: {
    generatedAt: string
    range: string
    tenant: string
  }
  metrics: {
    checkoutStarts: string
    conversionRate: string
    storefrontViews: string
    uniqueDailyVisits: string
    whatsappDispatches: string
  }
  rangeOptions: Record<AnalyticsRange, string>
  reportTitle: string
  sections: {
    activity: string
    popularProducts: string
    summary: string
    traffic: string
  }
  uncategorized: string
}

export interface OverviewRangeSelectLabels {
  label: string
  options: Record<AnalyticsRange, string>
}

export interface OverviewKpiCardsLabels {
  conversionRate: string
  conversionRateContext: string
  conversionRatePtsTemplate: string
  noDelta: string
  noPriorBaseline: string
  storefrontViews: string
  uniqueDailyVisits: string
  uniqueDailyVisitsInfoLabel: string
  uniqueDailyVisitsTooltip: string
  vsPriorRange: Record<AnalyticsRange, string>
  whatsappDispatches: string
  whatsappDispatchesStartsTemplate: string
}

export interface CatalogRetryBannerLabels {
  button: string
  description: string
  error: string
  loading: string
  success: string
  title: string
}

export function buildDashboardSidebarLabels(
  dashboardT: LocaleTranslator<'dashboard'>,
  billingT: LocaleTranslator<'billing'>,
): DashboardSidebarLabels {
  return {
    navMain: {
      campaigns: dashboardT('sidebar.campaigns'),
      customers: dashboardT('sidebar.customers'),
      discounts: dashboardT('sidebar.discounts'),
      helpDocs: dashboardT('sidebar.helpDocs'),
      opensInNewTab: dashboardT('sidebar.opensInNewTab'),
      orders: dashboardT('sidebar.orders'),
      overview: dashboardT('sidebar.overview'),
      products: dashboardT('sidebar.products'),
      settings: dashboardT('sidebar.settings'),
      soonBadge: dashboardT('sidebar.soonBadge'),
      storefrontEditor: dashboardT('sidebar.storefrontEditor'),
      storefrontGroup: dashboardT('sidebar.storefrontGroup'),
      workspaceGroup: dashboardT('sidebar.workspaceGroup'),
    },
    navUser: {
      merchantFallback: dashboardT('sidebar.merchantFallback'),
      signOut: dashboardT('sidebar.signOut'),
    },
    tenantSwitcher: {
      activeBusiness: dashboardT('sidebar.activeBusiness'),
      businessSettings: dashboardT('sidebar.businessSettings'),
      openStorefront: dashboardT('sidebar.openStorefront'),
      previewDraft: dashboardT('sidebar.previewDraft'),
      statusDraft: billingT('statuses.draft'),
      statusExpired: billingT('statuses.expired'),
      statusLive: billingT('statuses.live'),
      storefrontUrl: dashboardT('sidebar.storefrontUrl'),
      subscriptionTier: dashboardT('sidebar.subscriptionTier'),
      tierBadges: {
        draft: billingT('tierBadges.draft'),
        enterprise: billingT('tierBadges.enterprise'),
        instan: billingT('tierBadges.instan'),
        pro_advanced: billingT('tierBadges.pro_advanced'),
        pro_basic: billingT('tierBadges.pro_basic'),
        trial: billingT('tierBadges.trial'),
      },
    },
  }
}

export function buildOverviewCsvLabels(
  t: LocaleTranslator<'dashboard'>,
  timeZone: IndonesianTimeZone | string | null = DEFAULT_TIME_ZONE,
): OverviewCsvLabels {
  const tzAbbr = getTimeZoneAbbreviation(timeZone)
  return {
    reportTitle: t('overview.csv.reportTitle'),
    uncategorized: t('overview.popularProducts.uncategorized'),
    channels: {
      direct: t('overview.traffic.channels.direct'),
      organic: t('overview.traffic.channels.organic'),
      social: t('overview.traffic.channels.social'),
      utm: t('overview.traffic.channels.utm'),
      whatsapp: t('overview.traffic.channels.whatsapp'),
    },
    headers: {
      basePrice: t('overview.csv.headers.basePrice'),
      bucket: t('overview.csv.headers.bucket', { tzAbbr }),
      category: t('overview.csv.headers.category'),
      channel: t('overview.csv.headers.channel'),
      clicks: t('overview.csv.headers.clicks'),
      delta: t('overview.csv.headers.delta'),
      dispatches: t('overview.csv.headers.dispatches'),
      metric: t('overview.csv.headers.metric'),
      priorValue: t('overview.csv.headers.priorValue'),
      productName: t('overview.csv.headers.productName'),
      share: t('overview.csv.headers.share'),
      value: t('overview.csv.headers.value'),
      views: t('overview.csv.headers.views'),
      visits: t('overview.csv.headers.visits'),
      whatsapp: t('overview.csv.headers.whatsapp'),
    },
    meta: {
      generatedAt: t('overview.csv.meta.generatedAt', { tzAbbr }),
      range: t('overview.csv.meta.range'),
      tenant: t('overview.csv.meta.tenant'),
    },
    metrics: {
      checkoutStarts: t('overview.csv.metrics.checkoutStarts'),
      conversionRate: t('overview.csv.metrics.conversionRate'),
      storefrontViews: t('overview.csv.metrics.storefrontViews'),
      uniqueDailyVisits: t('overview.csv.metrics.uniqueDailyVisits'),
      whatsappDispatches: t('overview.csv.metrics.whatsappDispatches'),
    },
    rangeOptions: {
      '7d': t('overview.range.options.7d'),
      '30d': t('overview.range.options.30d'),
      today: t('overview.range.options.today'),
    },
    sections: {
      activity: t('overview.csv.sections.activity'),
      popularProducts: t('overview.csv.sections.popularProducts'),
      summary: t('overview.csv.sections.summary'),
      traffic: t('overview.csv.sections.traffic'),
    },
  }
}

export function buildOverviewRangeSelectLabels(
  t: LocaleTranslator<'dashboard'>,
): OverviewRangeSelectLabels {
  return {
    label: t('overview.range.label'),
    options: {
      '7d': t('overview.range.options.7d'),
      '30d': t('overview.range.options.30d'),
      today: t('overview.range.options.today'),
    },
  }
}

export function buildOverviewKpiCardsLabels(
  t: LocaleTranslator<'dashboard'>,
): OverviewKpiCardsLabels {
  return {
    conversionRate: t('overview.kpis.conversionRate'),
    conversionRateContext: t('overview.kpis.conversionRateContext'),
    conversionRatePtsTemplate: t('overview.kpis.conversionRatePts', { delta: '{delta}' }),
    noDelta: t('overview.kpis.noDelta'),
    noPriorBaseline: t('overview.kpis.noPriorBaseline'),
    storefrontViews: t('overview.kpis.storefrontViews'),
    uniqueDailyVisits: t('overview.kpis.uniqueDailyVisits'),
    uniqueDailyVisitsInfoLabel: t('overview.kpis.uniqueDailyVisitsInfoLabel'),
    uniqueDailyVisitsTooltip: t('overview.kpis.uniqueDailyVisitsTooltip'),
    whatsappDispatches: t('overview.kpis.whatsappDispatches'),
    vsPriorRange: {
      '7d': t('overview.kpis.vsPriorRange.7d'),
      '30d': t('overview.kpis.vsPriorRange.30d'),
      today: t('overview.kpis.vsPriorRange.today'),
    },
    whatsappDispatchesStartsTemplate: t('overview.kpis.whatsappDispatchesStarts', {
      count: '{count}',
    }),
  }
}

export function buildCatalogRetryBannerLabels(
  t: LocaleTranslator<'dashboard'>,
): CatalogRetryBannerLabels {
  return {
    button: t('overview.catalogRetry.button'),
    description: t('overview.catalogRetry.description'),
    error: t('overview.catalogRetry.error'),
    loading: t('overview.catalogRetry.loading'),
    success: t('overview.catalogRetry.success'),
    title: t('overview.catalogRetry.title'),
  }
}
