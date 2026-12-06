import type { AnalyticsActivityPoint, AnalyticsRange } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { Activity } from 'lucide-react'
import { useId } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { ActivityChartTooltipOverlay } from './activity-chart-tooltip-overlay'
import { formatActivityBucketLabel } from './formatters'

export interface ActivityChartProps {
  activitySeries: AnalyticsActivityPoint[]
  locale?: AppLocale
  range: AnalyticsRange
  timeZone?: IndonesianTimeZone | null
}

const VIEWBOX_WIDTH = 640
const VIEWBOX_HEIGHT = 240
const PAD_LEFT = 48
const PAD_RIGHT = 24
const PAD_TOP = 16
const PAD_BOTTOM = 32
const PLOT_WIDTH = VIEWBOX_WIDTH - PAD_LEFT - PAD_RIGHT
const PLOT_HEIGHT = VIEWBOX_HEIGHT - PAD_TOP - PAD_BOTTOM

function selectAxisTickIndices(length: number, range: AnalyticsRange): number[] {
  if (length <= 0) {
    return []
  }
  if (length === 1) {
    return [0]
  }
  if (range === '7d' && length <= 7) {
    return Array.from({ length }, (_, index) => index)
  }
  if (range === 'today') {
    const desired = [0, 4, 8, 12, 16, 20, length - 1]
    return Array.from(new Set(desired.filter(index => index >= 0 && index < length)))
  }

  const targetCount = 6
  const indices = new Set<number>([0, length - 1])
  for (let step = 1; step < targetCount - 1; step += 1) {
    indices.add(Math.round((step * (length - 1)) / (targetCount - 1)))
  }
  return Array.from(indices).sort((a, b) => a - b)
}

export function ActivityChart({ activitySeries, locale, range, timeZone }: ActivityChartProps) {
  const gradientId = useId()
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale, timeZone)

  if (activitySeries.length === 0) {
    return (
      <Card className="[--card-spacing:--spacing(6)]">
        <CardHeader>
          <CardTitle className="font-heading text-h3 text-primary font-semibold">
            {t('overview.activity.title')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Empty className="border-subtle border py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Activity aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t('overview.activity.title')}</EmptyTitle>
              <EmptyDescription>{t('overview.activity.empty')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    )
  }

  const maxObserved = activitySeries.reduce(
    (max, point) => Math.max(max, point.views, point.dispatches),
    0,
  )
  const yScaleMax = maxObserved <= 1 ? 2 : maxObserved % 2 === 1 ? maxObserved + 1 : maxObserved

  const resolveX = (index: number) => {
    if (activitySeries.length <= 1) {
      return PAD_LEFT + PLOT_WIDTH / 2
    }
    return PAD_LEFT + (index / (activitySeries.length - 1)) * PLOT_WIDTH
  }

  const resolveY = (value: number) => PAD_TOP + PLOT_HEIGHT - (value / yScaleMax) * PLOT_HEIGHT

  const viewPoints = activitySeries.map((point, index) => ({
    x: Number(resolveX(index).toFixed(2)),
    y: Number(resolveY(point.views).toFixed(2)),
  }))

  const dispatchPoints = activitySeries.map((point, index) => ({
    x: Number(resolveX(index).toFixed(2)),
    y: Number(resolveY(point.dispatches).toFixed(2)),
  }))

  const viewsPath = viewPoints
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ')

  const dispatchesPath = dispatchPoints
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ')

  const baselineY = PAD_TOP + PLOT_HEIGHT
  const firstPoint = viewPoints[0]
  const lastPoint = viewPoints[viewPoints.length - 1]
  const areaPath =
    viewPoints.length > 1
      ? `${viewsPath} L ${lastPoint.x} ${baselineY} L ${firstPoint.x} ${baselineY} Z`
      : ''

  const yTicks = [0, 0.5, 1].map(ratio => ({
    label: formatter.number(Math.round(yScaleMax * ratio)),
    y: Number((PAD_TOP + PLOT_HEIGHT * (1 - ratio)).toFixed(2)),
  }))

  const xTickIndices = selectAxisTickIndices(activitySeries.length, range)
  const formattedPoints = activitySeries.map((point, index) => {
    const label = formatActivityBucketLabel(point.bucketKey, range, formatter)
    const viewsFormatted = formatter.number(point.views)
    const dispatchesFormatted = formatter.number(point.dispatches)
    const viewsY = resolveY(point.views)
    const dispatchesY = resolveY(point.dispatches)

    return {
      bucketKey: point.bucketKey,
      dispatchesFormatted,
      dispatchesPlotYPercent: Number((((dispatchesY - PAD_TOP) / PLOT_HEIGHT) * 100).toFixed(4)),
      label,
      viewsFormatted,
      viewsPlotYPercent: Number((((viewsY - PAD_TOP) / PLOT_HEIGHT) * 100).toFixed(4)),
      xPercent: Number(((resolveX(index) / VIEWBOX_WIDTH) * 100).toFixed(4)),
      ariaLabel: t('overview.activity.pointAriaLabel', {
        dispatches: dispatchesFormatted,
        label,
        views: viewsFormatted,
      }),
    }
  })

  const plotTopPercent = Number(((PAD_TOP / VIEWBOX_HEIGHT) * 100).toFixed(4))
  const plotBottomPercent = Number(((PAD_BOTTOM / VIEWBOX_HEIGHT) * 100).toFixed(4))
  const plotWidthPercent = Number(((PLOT_WIDTH / VIEWBOX_WIDTH) * 100).toFixed(4))

  return (
    <Card className="[--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-col gap-2">
        <CardTitle className="font-heading text-h3 text-primary font-semibold">
          {t('overview.activity.title')}
        </CardTitle>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-[3px] w-3 rounded-full"
              style={{ backgroundColor: 'var(--color-chart-1)' }}
            />
            <span className="text-secondary font-medium">{t('overview.activity.viewsLabel')}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-0 w-4 border-t-2 border-dashed"
              style={{ borderColor: 'var(--color-chart-3)' }}
            />
            <span className="text-secondary font-medium">
              {t('overview.activity.dispatchesLabel')}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-2">
        <div className="relative aspect-640/240 w-full">
          <svg
            aria-label={t('overview.activity.chartAriaLabel')}
            className="block size-full"
            role="img"
            viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--color-chart-area-top)" />
                <stop offset="100%" stopColor="var(--color-chart-area-bottom)" />
              </linearGradient>
            </defs>

            {yTicks.map(tick => (
              <g key={tick.y}>
                <line
                  stroke="var(--color-separator)"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                  x1={PAD_LEFT}
                  x2={VIEWBOX_WIDTH - PAD_RIGHT}
                  y1={tick.y}
                  y2={tick.y}
                />
                <text
                  className="text-[11px] tabular-nums"
                  dominantBaseline="middle"
                  fill="var(--text-color-secondary)"
                  textAnchor="end"
                  x={PAD_LEFT - 8}
                  y={tick.y}
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

            {viewsPath && (
              <path
                d={viewsPath}
                fill="none"
                stroke="var(--color-chart-1)"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.25}
              />
            )}

            {dispatchesPath && (
              <path
                d={dispatchesPath}
                fill="none"
                stroke="var(--color-chart-3)"
                strokeDasharray="5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
              />
            )}

            {viewPoints.length === 1 && (
              <>
                <circle cx={firstPoint.x} cy={firstPoint.y} fill="var(--color-chart-1)" r={4} />
                <circle
                  cx={dispatchPoints[0].x}
                  cy={dispatchPoints[0].y}
                  fill="var(--color-chart-3)"
                  r={4}
                />
              </>
            )}

            {xTickIndices.map(index => {
              const point = activitySeries[index]
              const x = Number(resolveX(index).toFixed(2))
              const anchor =
                index === 0 && activitySeries.length > 1
                  ? 'start'
                  : index === activitySeries.length - 1 && activitySeries.length > 1
                    ? 'end'
                    : 'middle'

              return (
                <text
                  key={point.bucketKey}
                  className="text-[11px] tabular-nums"
                  fill="var(--text-color-secondary)"
                  textAnchor={anchor}
                  x={x}
                  y={VIEWBOX_HEIGHT - 8}
                >
                  {formatActivityBucketLabel(point.bucketKey, range, formatter)}
                </text>
              )
            })}
          </svg>
          <ActivityChartTooltipOverlay
            plotBottomPercent={plotBottomPercent}
            plotTopPercent={plotTopPercent}
            plotWidthPercent={plotWidthPercent}
            points={formattedPoints}
            labels={{
              dispatchesLabel: t('overview.activity.dispatchesLabel'),
              groupAriaLabel: t('overview.activity.tooltipGroupAriaLabel'),
              viewsLabel: t('overview.activity.viewsLabel'),
            }}
          />
        </div>

        <table className="sr-only">
          <caption>{t('overview.activity.tableCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('overview.activity.periodLabel')}</th>
              <th scope="col">{t('overview.activity.viewsLabel')}</th>
              <th scope="col">{t('overview.activity.dispatchesLabel')}</th>
            </tr>
          </thead>
          <tbody>
            {formattedPoints.map(point => (
              <tr key={point.bucketKey}>
                <th scope="row">{point.label}</th>
                <td>{point.viewsFormatted}</td>
                <td>{point.dispatchesFormatted}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {maxObserved === 0 && (
          <p className="text-secondary text-center text-xs">{t('overview.activity.empty')}</p>
        )}
      </CardContent>
    </Card>
  )
}
