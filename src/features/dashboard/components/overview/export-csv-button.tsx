'use client'

import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatWibDateStamp, triggerCsvDownload } from '@/lib/csv-download'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { serializeOverviewReportToCsv } from './overview-csv'

export interface ExportCsvButtonProps {
  locale?: AppLocale
  metrics: TenantAnalyticsMetrics
  range: AnalyticsRange
  tenantName: string
  tenantSlug: string
}

function exportOverviewCsv(params: {
  locale: AppLocale
  metrics: TenantAnalyticsMetrics
  range: AnalyticsRange
  tenantName: string
  tenantSlug: string
}) {
  const now = new Date()
  const dateStamp = formatWibDateStamp(now)
  const filename = `overview-${params.tenantSlug}-${params.range}-${dateStamp}.csv`
  const csvContent = serializeOverviewReportToCsv(
    {
      generatedAt: now,
      metrics: params.metrics,
      tenantName: params.tenantName,
      tenantSlug: params.tenantSlug,
    },
    { locale: params.locale },
  )

  triggerCsvDownload(csvContent, filename)
}

export function ExportCsvButton({
  locale,
  metrics,
  range,
  tenantName,
  tenantSlug,
}: ExportCsvButtonProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')

  const handleExport = () => {
    exportOverviewCsv({
      locale: resolvedLocale,
      metrics,
      range,
      tenantName,
      tenantSlug,
    })
  }
  return (
    <Button size="default" type="button" variant="outline" onClick={handleExport}>
      <Download aria-hidden="true" className="size-4" />
      {t('overview.actions.exportCsv')}
    </Button>
  )
}
