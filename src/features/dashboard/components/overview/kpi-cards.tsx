'use client'

import type { LucideIcon } from 'lucide-react'

import type { AnalyticsKpiSummary, AnalyticsRange } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Eye, Info, MessageCircle, TrendingDown, TrendingUp, Users } from 'lucide-react'

import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { resolveAnalyticsRange } from '@/features/analytics'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { cn } from '@/lib/utils'

import { formatSignedDelta, resolveDeltaTone } from './formatters'

export interface OverviewKpiCardsProps {
  kpis: AnalyticsKpiSummary
  locale?: AppLocale
  range?: AnalyticsRange
}

interface KpiCardItem {
  context: string
  deltaFormatted: string | null
  deltaNumeric: number | null
  icon: LucideIcon
  iconTileClass: string
  key: string
  label: string
  tooltip?: {
    ariaLabel: string
    content: string
  }
  value: string
}

export function OverviewKpiCards({ kpis, locale, range }: OverviewKpiCardsProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const resolvedRange = resolveAnalyticsRange(range)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)
  const formatPercentValue = (value: number) =>
    formatter.number(value, { maximumFractionDigits: 1 })
  const formatPointsValue = (value: number) => formatter.number(value, { maximumFractionDigits: 2 })

  const priorRangeContext = t(`overview.kpis.vsPriorRange.${resolvedRange}`)
  const noPriorBaseline = t('overview.kpis.noPriorBaseline')

  const storefrontViewsDelta = formatSignedDelta(
    kpis.storefrontViewsDeltaPercent,
    formatPercentValue,
  )
  const uniqueVisitsDelta = formatSignedDelta(
    kpis.uniqueDailyVisitsDeltaPercent,
    formatPercentValue,
  )
  const whatsappDispatchesDelta = formatSignedDelta(
    kpis.whatsappDispatchesDeltaPercent,
    formatPercentValue,
  )
  const conversionDeltaValue = kpis.uniqueDailyVisitsPrevious > 0 ? kpis.conversionRateDelta : null
  const conversionPointsRaw = formatSignedDelta(conversionDeltaValue, formatPointsValue, '')
  const conversionRateDelta = conversionPointsRaw
    ? t('overview.kpis.conversionRatePts', { delta: conversionPointsRaw })
    : null

  const formattedConversionRate = `${formatter.number(kpis.conversionRate, {
    maximumFractionDigits: 2,
  })}%`

  const cards: KpiCardItem[] = [
    {
      key: 'storefrontViews',
      context: storefrontViewsDelta ? priorRangeContext : noPriorBaseline,
      deltaFormatted: storefrontViewsDelta,
      deltaNumeric: kpis.storefrontViewsDeltaPercent,
      icon: Eye,
      iconTileClass: 'bg-accent-subtle border-accent-border text-accent-text',
      label: t('overview.kpis.storefrontViews'),
      value: formatter.number(kpis.storefrontViews),
    },
    {
      key: 'uniqueDailyVisits',
      context: uniqueVisitsDelta ? priorRangeContext : noPriorBaseline,
      deltaFormatted: uniqueVisitsDelta,
      deltaNumeric: kpis.uniqueDailyVisitsDeltaPercent,
      icon: Users,
      iconTileClass: 'bg-info-subtle border-info-border text-info-text',
      label: t('overview.kpis.uniqueDailyVisits'),
      value: formatter.number(kpis.uniqueDailyVisits),
      tooltip: {
        ariaLabel: t('overview.kpis.uniqueDailyVisitsInfoLabel'),
        content: t('overview.kpis.uniqueDailyVisitsTooltip'),
      },
    },
    {
      key: 'whatsappDispatches',
      deltaFormatted: whatsappDispatchesDelta,
      deltaNumeric: kpis.whatsappDispatchesDeltaPercent,
      icon: MessageCircle,
      iconTileClass: 'bg-accent-subtle border-accent-border text-accent-text',
      label: t('overview.kpis.whatsappDispatches'),
      value: formatter.number(kpis.whatsappDispatches),
      context: t('overview.kpis.whatsappDispatchesStarts', {
        count: formatter.number(kpis.checkoutStarts),
      }),
    },
    {
      key: 'conversionRate',
      context: t('overview.kpis.conversionRateContext'),
      deltaFormatted: conversionRateDelta,
      deltaNumeric: conversionDeltaValue,
      icon: TrendingUp,
      iconTileClass: 'bg-success-subtle border-success-border text-success-text',
      label: t('overview.kpis.conversionRate'),
      value: formattedConversionRate,
    },
  ]

  return (
    <TooltipProvider delay={0}>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(card => {
          const Icon = card.icon
          const DeltaIcon =
            card.deltaNumeric !== null && card.deltaNumeric < 0 ? TrendingDown : TrendingUp

          return (
            <Card key={card.key} className="[--card-spacing:--spacing(6)]">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-secondary truncate text-sm font-medium">{card.label}</span>
                  {card.tooltip && (
                    <Tooltip>
                      <TooltipTrigger
                        aria-label={card.tooltip.ariaLabel}
                        className="text-secondary hover:text-primary focus-visible:outline-focus inline-flex size-4 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                        type="button"
                      >
                        <Info aria-hidden="true" className="size-3.5" />
                      </TooltipTrigger>
                      <TooltipContent>{card.tooltip.content}</TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-md border',
                    card.iconTileClass,
                  )}
                >
                  <Icon className="size-5" />
                </span>
              </CardHeader>
              <CardContent className="flex items-end justify-between gap-3">
                <p className="font-heading text-h2 text-primary font-semibold tabular-nums">
                  {card.value}
                </p>
                <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                  <p
                    className={cn(
                      'flex items-center gap-1 text-sm font-semibold tabular-nums',
                      resolveDeltaTone(card.deltaNumeric),
                    )}
                  >
                    {card.deltaFormatted ? (
                      <>
                        {card.deltaNumeric !== null && card.deltaNumeric !== 0 && (
                          <DeltaIcon aria-hidden="true" className="size-3.5 shrink-0" />
                        )}
                        <span>{card.deltaFormatted}</span>
                      </>
                    ) : (
                      <span>{t('overview.kpis.noDelta')}</span>
                    )}
                  </p>
                  <p className="text-secondary text-xs tabular-nums">{card.context}</p>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </TooltipProvider>
  )
}
