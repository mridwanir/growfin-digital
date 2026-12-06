'use client'

import type { OverviewCsvLabels } from '../labels'
import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatDateStampInTimeZone, triggerCsvDownload } from '@/lib/csv-download'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { resolveIndonesianTimeZone } from '@/lib/i18n/timezone'

import { serializeOverviewReportToCsv } from './overview-csv'

export interface ExportCsvButtonProps {
  csvLabels: OverviewCsvLabels
  label: string
  locale?: AppLocale
  metrics: TenantAnalyticsMetrics
  range: AnalyticsRange
  tenantName: string
  tenantSlug: string
  timeZone?: IndonesianTimeZone | null
}

function exportOverviewCsv(params: {
  csvLabels: OverviewCsvLabels
  locale: AppLocale
  metrics: TenantAnalyticsMetrics
  range: AnalyticsRange
  tenantName: string
  tenantSlug: string
  timeZone?: IndonesianTimeZone | null
}) {
  const now = new Date()
  const resolvedTimeZone = resolveIndonesianTimeZone(params.timeZone ?? params.metrics.timeZone)
  const dateStamp = formatDateStampInTimeZone(now, resolvedTimeZone)
  const filename = `overview-${params.tenantSlug}-${params.range}-${dateStamp}.csv`
  const csvContent = serializeOverviewReportToCsv(
    {
      generatedAt: now,
      metrics: params.metrics,
      tenantName: params.tenantName,
      tenantSlug: params.tenantSlug,
    },
    { labels: params.csvLabels, locale: params.locale, timeZone: resolvedTimeZone },
  )

  triggerCsvDownload(csvContent, filename)
}

export function ExportCsvButton({
  csvLabels,
  label,
  locale,
  metrics,
  range,
  tenantName,
  tenantSlug,
  timeZone,
}: ExportCsvButtonProps) {
  const resolvedLocale = resolveSupportedLocale(locale)

  const handleExport = () => {
    exportOverviewCsv({
      csvLabels,
      locale: resolvedLocale,
      metrics,
      range,
      tenantName,
      tenantSlug,
      timeZone,
    })
  }

  return (
    <Button size="default" type="button" variant="outline" onClick={handleExport}>
      <Download aria-hidden="true" className="size-4" />
      {label}
    </Button>
  )
}
