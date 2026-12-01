import type { CategoryInterestSummary } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { PieChart } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export interface CategoryInterestCardProps {
  categoryInterest: CategoryInterestSummary
  locale?: AppLocale
}

const CHART_COLORS = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
  'var(--color-chart-6)',
] as const
const DONUT_SIZE = 140
const DONUT_CENTER = DONUT_SIZE / 2
const DONUT_RADIUS = 50
const DONUT_STROKE_WIDTH = 18
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS

export function CategoryInterestCard({ categoryInterest, locale }: CategoryInterestCardProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)
  const { items, totalClicks } = categoryInterest

  const resolveItemLabel = (item: CategoryInterestSummary['items'][number]) => {
    if (item.isUncategorized) {
      return t('overview.categoryInterest.uncategorized')
    }
    if (item.isOther) {
      return t('overview.categoryInterest.other')
    }
    return item.name
  }

  let cumulativeLength = 0
  const segments =
    totalClicks > 0
      ? items.map((item, index) => {
          const length = (item.clicks / totalClicks) * DONUT_CIRCUMFERENCE
          const segment = {
            key: item.categoryId ?? `${item.isOther ? 'other' : 'uncategorized'}-${index}`,
            color: CHART_COLORS[index % CHART_COLORS.length],
            item,
            label: resolveItemLabel(item),
            length,
            offset: cumulativeLength,
          }
          cumulativeLength += length
          return segment
        })
      : []

  return (
    <Card className="h-full [--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle className="font-heading text-h3 text-primary font-semibold">
          {t('overview.categoryInterest.title')}
        </CardTitle>
      </CardHeader>

      <CardContent>
        {totalClicks === 0 || items.length === 0 ? (
          <Empty className="border-subtle border py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PieChart aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t('overview.categoryInterest.emptyTitle')}</EmptyTitle>
              <EmptyDescription>{t('overview.categoryInterest.emptyDescription')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative flex shrink-0 items-center justify-center">
              <svg
                aria-label={t('overview.categoryInterest.chartAriaLabel')}
                className="size-[140px]"
                role="img"
                viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}
              >
                <circle
                  cx={DONUT_CENTER}
                  cy={DONUT_CENTER}
                  fill="none"
                  r={DONUT_RADIUS}
                  stroke="var(--background-color-sunken)"
                  strokeWidth={DONUT_STROKE_WIDTH}
                />
                {segments.map(segment => (
                  <circle
                    key={segment.key}
                    cx={DONUT_CENTER}
                    cy={DONUT_CENTER}
                    fill="none"
                    r={DONUT_RADIUS}
                    stroke={segment.color}
                    strokeDasharray={`${segment.length.toFixed(2)} ${(DONUT_CIRCUMFERENCE - segment.length).toFixed(2)}`}
                    strokeDashoffset={(-segment.offset).toFixed(2)}
                    strokeWidth={DONUT_STROKE_WIDTH}
                    transform={`rotate(-90 ${DONUT_CENTER} ${DONUT_CENTER})`}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-heading text-primary text-xl font-bold tabular-nums">
                  {formatter.number(totalClicks)}
                </span>
                <span className="text-secondary text-[11px] font-medium">
                  {t('overview.categoryInterest.totalClicksLabel')}
                </span>
              </div>
            </div>

            <ul className="flex w-full min-w-0 flex-1 flex-col gap-3">
              {segments.map(segment => (
                <li key={segment.key} className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: segment.color }}
                    />
                    <div className="flex min-w-0 flex-col">
                      <span className="text-primary truncate font-medium">{segment.label}</span>
                      <span className="text-secondary text-xs tabular-nums">
                        {t('overview.categoryInterest.clicksCount', {
                          count: formatter.number(segment.item.clicks),
                        })}
                      </span>
                    </div>
                  </div>
                  <span className="text-primary shrink-0 text-sm font-semibold tabular-nums">
                    {formatter.number(segment.item.sharePercent, { maximumFractionDigits: 1 })}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
