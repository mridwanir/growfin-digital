import type { TrafficSourcesSummary } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Globe } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { formatSignedPercentDelta, resolveTrafficChannelLabel } from './formatters'

export interface TrafficSourcesCardProps {
  locale?: AppLocale
  trafficSources: TrafficSourcesSummary
}

const TRAFFIC_COLORS = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
] as const

export function TrafficSourcesCard({ locale, trafficSources }: TrafficSourcesCardProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)
  const { items, topDriver, totalVisits } = trafficSources

  const formatDeltaValue = (value: number) => formatter.number(value, { maximumFractionDigits: 1 })
  const topDriverDelta = topDriver
    ? formatSignedPercentDelta(topDriver.deltaPercent, formatDeltaValue)
    : null
  const topDriverLabel = topDriver ? resolveTrafficChannelLabel(topDriver, t) : null

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-base font-semibold">{t('overview.traffic.title')}</CardTitle>
          <CardDescription>{t('overview.traffic.description')}</CardDescription>
        </div>

        <div className="flex flex-col items-end">
          <span className="text-secondary text-xs">{t('overview.traffic.totalVisitsLabel')}</span>
          <span className="font-heading text-primary text-lg font-bold tabular-nums">
            {formatter.number(totalVisits)}
          </span>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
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
            <div className="flex flex-col gap-2">
              <div
                aria-label={t('overview.traffic.stackedBarAriaLabel')}
                className="bg-sunken flex h-3 w-full overflow-hidden rounded-full"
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

              {topDriverLabel && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <Badge
                    tone={
                      topDriver?.deltaPercent && topDriver.deltaPercent > 0 ? 'success' : 'neutral'
                    }
                  >
                    {topDriverDelta
                      ? t('overview.traffic.topDriver', {
                          channel: topDriverLabel,
                          delta: topDriverDelta,
                        })
                      : t('overview.traffic.topDriverNoBaseline', {
                          channel: topDriverLabel,
                        })}
                  </Badge>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-secondary text-xs font-semibold tracking-wider uppercase">
                {t('overview.traffic.acquisitionHeading')}
              </span>
              <ul className="flex flex-col gap-2.5">
                {items.map((item, index) => (
                  <li
                    key={item.channelKey}
                    className="border-separator flex items-center justify-between gap-3 border-b pb-2 text-sm last:border-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: TRAFFIC_COLORS[index % TRAFFIC_COLORS.length] }}
                      />
                      <span className="text-primary truncate font-medium">
                        {resolveTrafficChannelLabel(item, t)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                      <span className="text-secondary">
                        {t('overview.traffic.visitsCount', {
                          count: formatter.number(item.visits),
                        })}
                      </span>
                      <span className="text-primary font-semibold">
                        {formatter.number(item.sharePercent, { maximumFractionDigits: 1 })}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
