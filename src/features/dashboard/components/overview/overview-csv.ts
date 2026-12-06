import type { OverviewCsvLabels } from '../labels'
import type { TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { serializeCsv } from '@/lib/csv'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { resolveIndonesianTimeZone } from '@/lib/i18n/timezone'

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

export type { OverviewCsvLabels }

export interface SerializeOverviewCsvOptions {
  labels: OverviewCsvLabels
  locale?: AppLocale
  timeZone?: IndonesianTimeZone | string | null
}

export function serializeOverviewReportToCsv(
  report: OverviewCsvReportInput,
  options: SerializeOverviewCsvOptions,
): string {
  const resolvedLocale = resolveSupportedLocale(options.locale)
  const resolvedTimeZone = resolveIndonesianTimeZone(options.timeZone ?? report.metrics.timeZone)
  const { labels } = options
  const formatter = createLocaleFormatter(resolvedLocale, resolvedTimeZone)
  const { metrics, tenantName, tenantSlug } = report
  const generatedAt = report.generatedAt ?? new Date()

  const formatDeltaValue = (value: number) => formatter.number(value, { maximumFractionDigits: 1 })
  const rangeLabel = labels.rangeOptions[metrics.range]
  const generatedAtFormatted = formatter.dateTime(generatedAt, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  const conversionDeltaValue =
    metrics.kpis.uniqueDailyVisitsPrevious > 0 ? metrics.kpis.conversionRateDelta : null

  const rows: readonly unknown[][] = [
    [labels.reportTitle],
    [labels.meta.tenant, `${tenantName} (${tenantSlug})`],
    [labels.meta.range, rangeLabel],
    [labels.meta.generatedAt, generatedAtFormatted],
    [],
    [labels.sections.summary],
    [labels.headers.metric, labels.headers.value, labels.headers.priorValue, labels.headers.delta],
    [
      labels.metrics.storefrontViews,
      metrics.kpis.storefrontViews,
      metrics.kpis.storefrontViewsPrevious,
      formatSignedDelta(metrics.kpis.storefrontViewsDeltaPercent, formatDeltaValue),
    ],
    [
      labels.metrics.uniqueDailyVisits,
      metrics.kpis.uniqueDailyVisits,
      metrics.kpis.uniqueDailyVisitsPrevious,
      formatSignedDelta(metrics.kpis.uniqueDailyVisitsDeltaPercent, formatDeltaValue),
    ],
    [
      labels.metrics.whatsappDispatches,
      metrics.kpis.whatsappDispatches,
      metrics.kpis.whatsappDispatchesPrevious,
      formatSignedDelta(metrics.kpis.whatsappDispatchesDeltaPercent, formatDeltaValue),
    ],
    [labels.metrics.checkoutStarts, metrics.kpis.checkoutStarts, null, null],
    [
      labels.metrics.conversionRate,
      `${formatter.number(metrics.kpis.conversionRate, { maximumFractionDigits: 2 })}%`,
      `${formatter.number(metrics.kpis.conversionRatePrevious, { maximumFractionDigits: 2 })}%`,
      formatSignedDelta(conversionDeltaValue, formatDeltaValue),
    ],
    [],
    [labels.sections.activity],
    [labels.headers.bucket, labels.headers.views, labels.headers.dispatches],
    ...metrics.activitySeries.map(point => [
      formatActivityBucketLabel(point.bucketKey, metrics.range, formatter),
      point.views,
      point.dispatches,
    ]),
    [],
    [labels.sections.traffic],
    [
      labels.headers.channel,
      labels.headers.visits,
      labels.headers.share,
      labels.headers.priorValue,
      labels.headers.delta,
    ],
    ...metrics.trafficSources.items.map(source => [
      resolveTrafficChannelLabel(source, labels.channels),
      source.visits,
      `${formatter.number(source.sharePercent, { maximumFractionDigits: 1 })}%`,
      source.previousVisits,
      formatSignedDelta(source.deltaPercent, formatDeltaValue),
    ]),
    [],
    [labels.sections.popularProducts],
    [
      labels.headers.productName,
      labels.headers.category,
      labels.headers.basePrice,
      labels.headers.clicks,
      labels.headers.whatsapp,
    ],
    ...metrics.popularProducts.map(product => [
      product.name,
      product.categoryName ?? labels.uncategorized,
      product.basePrice,
      product.clicks,
      product.dispatches,
    ]),
  ]

  return serializeCsv(rows)
}
