import type { CheckoutFunnelStep } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { cn } from '@/lib/utils'

export interface CheckoutFunnelCardProps {
  checkoutFunnel: CheckoutFunnelStep[]
  locale?: AppLocale
}

const FUNNEL_COLORS = [
  'var(--color-chart-funnel-1)',
  'var(--color-chart-funnel-2)',
  'var(--color-chart-funnel-3)',
  'var(--color-chart-funnel-4)',
  'var(--color-chart-funnel-5)',
] as const

export function CheckoutFunnelCard({ checkoutFunnel, locale }: CheckoutFunnelCardProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)

  const maxCount = checkoutFunnel.reduce((max, step) => Math.max(max, step.count), 0)

  return (
    <Card className="flex h-full flex-col [--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle className="font-heading text-h3 text-primary font-semibold">
          {t('overview.funnel.title')}
        </CardTitle>
      </CardHeader>

      <CardContent className="flex-1">
        <div className="grid h-full grid-cols-2 items-stretch gap-x-3 gap-y-5 sm:grid-cols-5 sm:gap-0">
          {checkoutFunnel.map((step, index) => {
            const heightPercent =
              maxCount > 0 && step.count > 0 ? Math.max(8, (step.count / maxCount) * 100) : 0
            const deltaLabel =
              index === 0
                ? t('overview.funnel.baseline')
                : step.dropPercent !== null
                  ? t('overview.funnel.dropLabel', {
                      drop: formatter.number(step.dropPercent, { maximumFractionDigits: 1 }),
                    })
                  : t('overview.funnel.noDelta')

            return (
              <div
                key={step.step}
                className={cn(
                  'flex flex-col justify-between gap-4 sm:gap-6',
                  index === checkoutFunnel.length - 1 && 'col-span-2 sm:col-span-1',
                  index > 0 && 'sm:border-separator sm:border-l',
                )}
              >
                <div
                  className={cn(
                    'flex flex-col gap-2 py-1 sm:px-3',
                    index === 0 && 'sm:pl-0',
                    index === checkoutFunnel.length - 1 && 'sm:pr-0',
                  )}
                >
                  <span className="text-secondary text-xs leading-4 font-semibold sm:min-h-8">
                    {t(`overview.funnel.steps.${step.step}`)}
                  </span>
                  <div className="flex flex-col gap-1">
                    <span className="font-heading text-h3 text-primary font-semibold tabular-nums">
                      {formatter.number(step.count)}
                    </span>
                    <span className="text-secondary text-xs tabular-nums">{deltaLabel}</span>
                  </div>
                </div>

                <div className="flex h-12 items-end sm:h-[156px]">
                  <div
                    className="w-full rounded-t-[10px] transition-all"
                    style={{
                      backgroundColor: FUNNEL_COLORS[index % FUNNEL_COLORS.length],
                      height: `${heightPercent.toFixed(2)}%`,
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
