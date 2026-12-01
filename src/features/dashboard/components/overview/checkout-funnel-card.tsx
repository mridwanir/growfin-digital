import type { CheckoutFunnelStep } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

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
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">{t('overview.funnel.title')}</CardTitle>
        <CardDescription>{t('overview.funnel.description')}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {checkoutFunnel.map((step, index) => {
          const widthPercent =
            maxCount > 0 && step.count > 0 ? Math.max(6, (step.count / maxCount) * 100) : 0
          const showDrop = index > 0 && step.dropPercent !== null

          return (
            <div key={step.step} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-primary font-medium">
                  {t(`overview.funnel.steps.${step.step}`)}
                </span>
                <div className="flex items-center gap-2 tabular-nums">
                  {showDrop && step.dropPercent !== null && (
                    <span className="text-secondary text-xs">
                      {t('overview.funnel.dropLabel', {
                        drop: formatter.number(step.dropPercent, { maximumFractionDigits: 1 }),
                      })}
                    </span>
                  )}
                  <span className="text-primary font-semibold">{formatter.number(step.count)}</span>
                </div>
              </div>
              <div className="bg-sunken h-2.5 w-full overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    backgroundColor: FUNNEL_COLORS[index % FUNNEL_COLORS.length],
                    width: `${widthPercent.toFixed(2)}%`,
                  }}
                />
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
