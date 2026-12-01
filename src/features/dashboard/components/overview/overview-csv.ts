import type { TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import {
  formatActivityBucketLabel,
  formatSignedPercentDelta,
  resolveTrafficChannelLabel,
} from './formatters'

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/
const NEEDS_QUOTING_REGEX = /[",\n\r]/

export function sanitizeOverviewCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }

  let text = String(value)
  if (FORMULA_PREFIX_REGEX.test(text)) {
    text = `'${text}`
  }

  if (NEEDS_QUOTING_REGEX.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }

  return text
}

export interface OverviewCsvReportInput {
  generatedAt?: Date
  metrics: TenantAnalyticsMetrics
  tenantName: string
  tenantSlug: string
}

export interface SerializeOverviewCsvOptions {
  locale?: AppLocale
}

function encodeCsvRow(cells: readonly unknown[]): string {
  return cells.map(cell => sanitizeOverviewCsvCell(cell)).join(',')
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

  const rows: string[] = [
    encodeCsvRow([t('overview.csv.reportTitle')]),
    encodeCsvRow([t('overview.csv.meta.tenant'), `${tenantName} (${tenantSlug})`]),
    encodeCsvRow([t('overview.csv.meta.range'), rangeLabel]),
    encodeCsvRow([t('overview.csv.meta.generatedAt'), generatedAtFormatted]),
    '',
    encodeCsvRow([t('overview.csv.sections.summary')]),
    encodeCsvRow([
      t('overview.csv.headers.metric'),
      t('overview.csv.headers.value'),
      t('overview.csv.headers.priorValue'),
      t('overview.csv.headers.delta'),
    ]),
    encodeCsvRow([
      t('overview.csv.metrics.storefrontViews'),
      metrics.kpis.storefrontViews,
      metrics.kpis.storefrontViewsPrevious,
      formatSignedPercentDelta(metrics.kpis.storefrontViewsDeltaPercent, formatDeltaValue),
    ]),
    encodeCsvRow([
      t('overview.csv.metrics.uniqueDailyVisits'),
      metrics.kpis.uniqueDailyVisits,
      metrics.kpis.uniqueDailyVisitsPrevious,
      formatSignedPercentDelta(metrics.kpis.uniqueDailyVisitsDeltaPercent, formatDeltaValue),
    ]),
    encodeCsvRow([
      t('overview.csv.metrics.whatsappDispatches'),
      metrics.kpis.whatsappDispatches,
      metrics.kpis.whatsappDispatchesPrevious,
      formatSignedPercentDelta(metrics.kpis.whatsappDispatchesDeltaPercent, formatDeltaValue),
    ]),
    encodeCsvRow([
      t('overview.csv.metrics.checkoutStarts'),
      metrics.kpis.checkoutStarts,
      null,
      null,
    ]),
    encodeCsvRow([
      t('overview.csv.metrics.conversionRate'),
      `${formatter.number(metrics.kpis.conversionRate, { maximumFractionDigits: 2 })}%`,
      `${formatter.number(metrics.kpis.conversionRatePrevious, { maximumFractionDigits: 2 })}%`,
      formatSignedPercentDelta(conversionDeltaValue, formatDeltaValue),
    ]),
    '',
    encodeCsvRow([t('overview.csv.sections.activity')]),
    encodeCsvRow([
      t('overview.csv.headers.bucket'),
      t('overview.csv.headers.views'),
      t('overview.csv.headers.dispatches'),
    ]),
    ...metrics.activitySeries.map(point =>
      encodeCsvRow([
        formatActivityBucketLabel(point.bucketKey, metrics.range, formatter),
        point.views,
        point.dispatches,
      ]),
    ),
    '',
    encodeCsvRow([t('overview.csv.sections.traffic')]),
    encodeCsvRow([
      t('overview.csv.headers.channel'),
      t('overview.csv.headers.visits'),
      t('overview.csv.headers.share'),
      t('overview.csv.headers.priorValue'),
      t('overview.csv.headers.delta'),
    ]),
    ...metrics.trafficSources.items.map(source =>
      encodeCsvRow([
        resolveTrafficChannelLabel(source, t),
        source.visits,
        `${formatter.number(source.sharePercent, { maximumFractionDigits: 1 })}%`,
        source.previousVisits,
        formatSignedPercentDelta(source.deltaPercent, formatDeltaValue),
      ]),
    ),
    '',
    encodeCsvRow([t('overview.csv.sections.popularProducts')]),
    encodeCsvRow([
      t('overview.csv.headers.productName'),
      t('overview.csv.headers.category'),
      t('overview.csv.headers.basePrice'),
      t('overview.csv.headers.clicks'),
      t('overview.csv.headers.whatsapp'),
    ]),
    ...metrics.popularProducts.map(product =>
      encodeCsvRow([
        product.name,
        product.categoryName ?? t('overview.popularProducts.uncategorized'),
        product.basePrice,
        product.clicks,
        product.dispatches,
      ]),
    ),
  ]

  return `\uFEFF${rows.join('\r\n')}`
}
