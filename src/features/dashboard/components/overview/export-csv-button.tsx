'use client'

import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { serializeOverviewReportToCsv } from './overview-csv'

export interface ExportCsvButtonProps {
  locale?: AppLocale
  metrics: TenantAnalyticsMetrics
  onExportDownload?: (csvContent: string, filename: string) => void
  range: AnalyticsRange
  tenantName: string
  tenantSlug: string
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

function triggerCsvDownload(csvContent: string, filename: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(objectUrl)
}

function exportOverviewCsv(
  params: {
    locale: AppLocale
    metrics: TenantAnalyticsMetrics
    range: AnalyticsRange
    tenantName: string
    tenantSlug: string
  },
  onExportDownload?: (csvContent: string, filename: string) => void,
) {
  const now = new Date()
  const dateStamp = new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10)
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
  onExportDownload?.(csvContent, filename)
}

export function ExportCsvButton({
  locale,
  metrics,
  onExportDownload,
  range,
  tenantName,
  tenantSlug,
}: ExportCsvButtonProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')

  const handleExport = () => {
    exportOverviewCsv(
      {
        locale: resolvedLocale,
        metrics,
        range,
        tenantName,
        tenantSlug,
      },
      onExportDownload,
    )
  }
  return (
    <Button size="sm" type="button" variant="outline" onClick={handleExport}>
      <Download aria-hidden="true" className="size-4" />
      {t('overview.actions.exportCsv')}
    </Button>
  )
}
