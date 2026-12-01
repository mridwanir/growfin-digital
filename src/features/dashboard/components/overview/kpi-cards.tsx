'use client'

import type { AnalyticsKpiSummary } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Info } from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { cn } from '@/lib/utils'

export interface OverviewKpiCardsProps {
  kpis: AnalyticsKpiSummary
  locale?: AppLocale
}

function resolveDeltaTone(delta: number | null): string {
  if (delta === null || delta === 0) {
    return 'text-secondary'
  }
  return delta > 0 ? 'text-success-text' : 'text-danger-text'
}

function formatSignedPercentDelta(
  delta: number | null,
  formatAbsolute: (value: number) => string,
): string | null {
  if (delta === null || !Number.isFinite(delta)) {
    return null
  }
  const absFormatted = formatAbsolute(Math.abs(delta))
  if (delta > 0) {
    return `+${absFormatted}%`
  }
  if (delta < 0) {
    return `-${absFormatted}%`
  }
  return `${absFormatted}%`
}

export function OverviewKpiCards({ kpis, locale }: OverviewKpiCardsProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)
  const formatDeltaValue = (value: number) => formatter.number(value, { maximumFractionDigits: 1 })

  const storefrontViewsDelta = formatSignedPercentDelta(
    kpis.storefrontViewsDeltaPercent,
    formatDeltaValue,
  )
  const uniqueVisitsDelta = formatSignedPercentDelta(
    kpis.uniqueDailyVisitsDeltaPercent,
    formatDeltaValue,
  )
  const whatsappDispatchesDelta = formatSignedPercentDelta(
    kpis.whatsappDispatchesDeltaPercent,
    formatDeltaValue,
  )
  const conversionDeltaValue = kpis.uniqueDailyVisitsPrevious > 0 ? kpis.conversionRateDelta : null
  const conversionRateDelta = formatSignedPercentDelta(conversionDeltaValue, formatDeltaValue)

  const formattedConversionRate = `${formatter.number(kpis.conversionRate, {
    maximumFractionDigits: 2,
  })}%`

  return (
    <TooltipProvider delay={0}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card size="sm">
          <CardHeader className="pb-1">
            <CardDescription>{t('overview.kpis.storefrontViews')}</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums">
              {formatter.number(kpis.storefrontViews)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <p
              className={cn(
                'text-xs font-medium tabular-nums',
                resolveDeltaTone(kpis.storefrontViewsDeltaPercent),
              )}
            >
              {storefrontViewsDelta
                ? t('overview.kpis.deltaVsPrior', { delta: storefrontViewsDelta })
                : t('overview.kpis.noPriorBaseline')}
            </p>
            <p className="text-secondary text-xs">{t('overview.kpis.storefrontViewsHint')}</p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between gap-1.5">
              <CardDescription>{t('overview.kpis.uniqueDailyVisits')}</CardDescription>
              <Tooltip>
                <TooltipTrigger
                  aria-label={t('overview.kpis.uniqueDailyVisitsInfoLabel')}
                  className="text-secondary hover:text-primary focus-visible:outline-focus inline-flex size-5 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                  type="button"
                >
                  <Info aria-hidden="true" className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>{t('overview.kpis.uniqueDailyVisitsTooltip')}</TooltipContent>
              </Tooltip>
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums">
              {formatter.number(kpis.uniqueDailyVisits)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <p
              className={cn(
                'text-xs font-medium tabular-nums',
                resolveDeltaTone(kpis.uniqueDailyVisitsDeltaPercent),
              )}
            >
              {uniqueVisitsDelta
                ? t('overview.kpis.deltaVsPrior', { delta: uniqueVisitsDelta })
                : t('overview.kpis.noPriorBaseline')}
            </p>
            <p className="text-secondary text-xs">{t('overview.kpis.uniqueDailyVisitsNote')}</p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader className="pb-1">
            <CardDescription>{t('overview.kpis.whatsappDispatches')}</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums">
              {formatter.number(kpis.whatsappDispatches)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <p
              className={cn(
                'text-xs font-medium tabular-nums',
                resolveDeltaTone(kpis.whatsappDispatchesDeltaPercent),
              )}
            >
              {whatsappDispatchesDelta
                ? t('overview.kpis.deltaVsPrior', { delta: whatsappDispatchesDelta })
                : t('overview.kpis.noPriorBaseline')}
            </p>
            <p className="text-secondary text-xs tabular-nums">
              {t('overview.kpis.whatsappDispatchesStarts', {
                count: formatter.number(kpis.checkoutStarts),
              })}
            </p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader className="pb-1">
            <CardDescription>{t('overview.kpis.conversionRate')}</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums">
              {formattedConversionRate}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <p
              className={cn(
                'text-xs font-medium tabular-nums',
                resolveDeltaTone(conversionDeltaValue),
              )}
            >
              {conversionRateDelta
                ? t('overview.kpis.deltaVsPrior', { delta: conversionRateDelta })
                : t('overview.kpis.noPriorBaseline')}
            </p>
            <p className="text-secondary text-xs">{t('overview.kpis.conversionRateHint')}</p>
          </CardContent>
        </Card>
      </div>
    </TooltipProvider>
  )
}
