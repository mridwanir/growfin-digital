import type { TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { serializeCsv } from '@/lib/csv'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import {
  formatActivityBucketLabel,
  formatSignedDelta,
  resolveTrafficChannelLabel,
} from './formatters'

export interface OverviewCsvReportInput {
  generatedAt?: Date
  metrics: TenantAnalyticsMetrics
  tenantName: string
  tenantSlug: string
}

export interface SerializeOverviewCsvOptions {
  locale?: AppLocale
}

export function serializeOverviewReportToCsv(
  report: OverviewCsvReportInput,
  options: SerializeOverviewCsvOptions = {},
): string {
  const resolvedLocale = resolveSupportedLocale(options.locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)
  const { metrics, tenantName, tenantSlug } = report
  const generatedAt = report.generatedAt ?? new Date()

  const formatDeltaValue = (value: number) => formatter.number(value, { maximumFractionDigits: 1 })
  const rangeLabel = t(`overview.range.options.${metrics.range}`)
  const generatedAtFormatted = formatter.dateTime(generatedAt, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  const conversionDeltaValue =
    metrics.kpis.uniqueDailyVisitsPrevious > 0 ? metrics.kpis.conversionRateDelta : null

  const rows: readonly unknown[][] = [
    [t('overview.csv.reportTitle')],
    [t('overview.csv.meta.tenant'), `${tenantName} (${tenantSlug})`],
    [t('overview.csv.meta.range'), rangeLabel],
    [t('overview.csv.meta.generatedAt'), generatedAtFormatted],
    [],
    [t('overview.csv.sections.summary')],
    [
      t('overview.csv.headers.metric'),
      t('overview.csv.headers.value'),
      t('overview.csv.headers.priorValue'),
      t('overview.csv.headers.delta'),
    ],
    [
      t('overview.csv.metrics.storefrontViews'),
      metrics.kpis.storefrontViews,
      metrics.kpis.storefrontViewsPrevious,
      formatSignedDelta(metrics.kpis.storefrontViewsDeltaPercent, formatDeltaValue),
    ],
    [
      t('overview.csv.metrics.uniqueDailyVisits'),
      metrics.kpis.uniqueDailyVisits,
      metrics.kpis.uniqueDailyVisitsPrevious,
      formatSignedDelta(metrics.kpis.uniqueDailyVisitsDeltaPercent, formatDeltaValue),
    ],
    [
      t('overview.csv.metrics.whatsappDispatches'),
      metrics.kpis.whatsappDispatches,
      metrics.kpis.whatsappDispatchesPrevious,
      formatSignedDelta(metrics.kpis.whatsappDispatchesDeltaPercent, formatDeltaValue),
    ],
    [t('overview.csv.metrics.checkoutStarts'), metrics.kpis.checkoutStarts, null, null],
    [
      t('overview.csv.metrics.conversionRate'),
      `${formatter.number(metrics.kpis.conversionRate, { maximumFractionDigits: 2 })}%`,
      `${formatter.number(metrics.kpis.conversionRatePrevious, { maximumFractionDigits: 2 })}%`,
      formatSignedDelta(conversionDeltaValue, formatDeltaValue),
    ],
    [],
    [t('overview.csv.sections.activity')],
    [
      t('overview.csv.headers.bucket'),
      t('overview.csv.headers.views'),
      t('overview.csv.headers.dispatches'),
    ],
    ...metrics.activitySeries.map(point => [
      formatActivityBucketLabel(point.bucketKey, metrics.range, formatter),
      point.views,
      point.dispatches,
    ]),
    [],
    [t('overview.csv.sections.traffic')],
    [
      t('overview.csv.headers.channel'),
      t('overview.csv.headers.visits'),
      t('overview.csv.headers.share'),
      t('overview.csv.headers.priorValue'),
      t('overview.csv.headers.delta'),
    ],
    ...metrics.trafficSources.items.map(source => [
      resolveTrafficChannelLabel(source, t),
      source.visits,
      `${formatter.number(source.sharePercent, { maximumFractionDigits: 1 })}%`,
      source.previousVisits,
      formatSignedDelta(source.deltaPercent, formatDeltaValue),
    ]),
    [],
    [t('overview.csv.sections.popularProducts')],
    [
      t('overview.csv.headers.productName'),
      t('overview.csv.headers.category'),
      t('overview.csv.headers.basePrice'),
      t('overview.csv.headers.clicks'),
      t('overview.csv.headers.whatsapp'),
    ],
    ...metrics.popularProducts.map(product => [
      product.name,
      product.categoryName ?? t('overview.popularProducts.uncategorized'),
      product.basePrice,
      product.clicks,
      product.dispatches,
    ]),
  ]

  return serializeCsv(rows)
}
