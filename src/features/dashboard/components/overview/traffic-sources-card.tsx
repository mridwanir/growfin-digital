import type { AnalyticsRange, TrafficSourcesSummary } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Globe } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { resolveAnalyticsRange } from '@/features/analytics'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { cn } from '@/lib/utils'

import { formatSignedDelta, resolveDeltaTone, resolveTrafficChannelLabel } from './formatters'

export interface TrafficSourcesCardProps {
  locale?: AppLocale
  range?: AnalyticsRange
  trafficSources: TrafficSourcesSummary
}

const TRAFFIC_COLORS = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
] as const

export function TrafficSourcesCard({ locale, range, trafficSources }: TrafficSourcesCardProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const resolvedRange = resolveAnalyticsRange(range)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)
  const { items, topDriver, totalVisits } = trafficSources

  const formatDeltaValue = (value: number) => formatter.number(value, { maximumFractionDigits: 1 })
  const topDriverDelta = topDriver
    ? formatSignedDelta(topDriver.deltaPercent, formatDeltaValue)
    : null
  const topDriverLabel = topDriver ? resolveTrafficChannelLabel(topDriver, t) : null

  return (
    <Card className="flex h-full flex-col [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="font-heading text-h3 text-primary font-semibold">
          {t('overview.traffic.title')}
        </CardTitle>
        <span className="text-secondary shrink-0 text-xs font-medium tabular-nums">
          {t('overview.traffic.visitsCount', {
            count: formatter.number(totalVisits),
          })}
        </span>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-6">
        {totalVisits === 0 || items.length === 0 ? (
          <Empty className="border-subtle border py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Globe aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t('overview.traffic.title')}</EmptyTitle>
              <EmptyDescription>{t('overview.traffic.empty')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="flex flex-col gap-6">
              <div
                aria-label={t('overview.traffic.stackedBarAriaLabel')}
                className="bg-sunken flex h-6 w-full gap-0.5 overflow-hidden rounded-full"
                role="img"
              >
                {items.map((item, index) => {
                  const widthPercent = totalVisits > 0 ? (item.visits / totalVisits) * 100 : 0
                  return (
                    <div
                      key={item.channelKey}
                      className="h-full transition-all"
                      style={{
                        backgroundColor: TRAFFIC_COLORS[index % TRAFFIC_COLORS.length],
                        width: `${widthPercent.toFixed(2)}%`,
                      }}
                    />
                  )
                })}
              </div>

              <ul className="flex flex-col gap-3">
                {items.map((item, index) => (
                  <li
                    key={item.channelKey}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: TRAFFIC_COLORS[index % TRAFFIC_COLORS.length] }}
                      />
                      <span className="text-primary truncate font-medium">
                        {resolveTrafficChannelLabel(item, t)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 tabular-nums">
                      <span className="text-secondary text-xs">
                        {formatter.number(item.visits)}
                      </span>
                      <span className="text-primary text-sm font-semibold">
                        {formatter.number(item.sharePercent, { maximumFractionDigits: 1 })}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {topDriver && topDriverLabel && (
              <div className="border-separator flex items-center justify-between gap-3 border-t pt-4">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-secondary text-xs">
                    {t('overview.traffic.topDriverLabel')}
                  </span>
                  <span className="text-primary truncate text-xs font-semibold">
                    {t('overview.traffic.topDriverSummary', {
                      channel: topDriverLabel,
                      share: formatter.number(topDriver.sharePercent, { maximumFractionDigits: 1 }),
                    })}
                  </span>
                </div>
                <span
                  className={cn(
                    'shrink-0 text-xs font-semibold tabular-nums',
                    resolveDeltaTone(topDriver.deltaPercent),
                  )}
                >
                  {topDriverDelta
                    ? t(`overview.traffic.topDriverDeltaVsPrior.${resolvedRange}`, {
                        delta: topDriverDelta,
                      })
                    : t('overview.traffic.topDriverNoBaseline')}
                </span>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
