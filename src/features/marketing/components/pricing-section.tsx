import type { SubscriptionTier } from '@/features/billing'
import type { AppLocale } from '@/lib/i18n/locales'

import { Check } from 'lucide-react'
import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { PLAN_DEFINITIONS, SUBSCRIPTION_TIERS } from '@/features/billing'
import { buildSupportWhatsAppUrl } from '@/lib/config/support'

export interface PricingPlanBullets {
  b1: string
  b2: string
  b3: string
  b4: string
  b5: string
}

export interface PricingPlanLabels {
  bullets: PricingPlanBullets
  cta: string
  description: string
}

export interface PricingSectionLabels {
  enterprisePrice: string
  enterpriseWhatsAppMessage: string
  headline: string
  lifetimeSuffix: string
  mostPopular: string
  plans: Record<SubscriptionTier, PricingPlanLabels>
  subhead: string
}

export interface PricingSectionProps {
  labels: PricingSectionLabels
  locale: AppLocale
}

const BULLET_KEYS = ['b1', 'b2', 'b3', 'b4', 'b5'] as const

export function PricingSection({ labels, locale }: PricingSectionProps) {
  const numberFormatter = new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-US')

  return (
    <section
      aria-labelledby="pricing-heading"
      className="bg-page desktop:px-24 scroll-mt-24 px-4 py-24 md:px-8"
      id="pricing"
    >
      <div className="max-w-content mx-auto">
        <div className="mx-auto flex max-w-[680px] flex-col items-center gap-4 text-center">
          <h2
            className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance"
            id="pricing-heading"
          >
            {labels.headline}
          </h2>
          <p className="text-body-l text-secondary max-w-[600px] text-pretty">{labels.subhead}</p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          {SUBSCRIPTION_TIERS.map(tierId => {
            const plan = PLAN_DEFINITIONS[tierId]
            const planLabels = labels.plans[tierId]
            const isFeatured = plan.featured
            const maxProducts = numberFormatter.format(plan.capabilities.maxProducts)
            const maxCategories = numberFormatter.format(plan.capabilities.maxCategories)

            const resolvedBullets = BULLET_KEYS.map(key =>
              planLabels.bullets[key]
                .replaceAll('{maxProducts}', maxProducts)
                .replaceAll('{maxCategories}', maxCategories),
            )

            return (
              <article
                key={plan.id}
                className={
                  isFeatured
                    ? 'bg-accent-solid text-on-accent border-accent-solid shadow-floating flex flex-col justify-between rounded-lg border p-7'
                    : 'bg-card border-subtle shadow-raised flex flex-col justify-between rounded-lg border p-7'
                }
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3
                      className={
                        isFeatured
                          ? 'font-heading text-h3 text-on-accent font-semibold'
                          : 'font-heading text-h3 text-primary font-semibold'
                      }
                    >
                      {plan.name}
                    </h3>
                    {isFeatured ? (
                      <span className="bg-card text-accent-text text-caption inline-flex h-[26px] shrink-0 items-center rounded-full px-2.5 font-semibold whitespace-nowrap">
                        {labels.mostPopular}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-wrap items-baseline gap-x-1">
                    {plan.selfServeCheckout ? (
                      <>
                        <span
                          className={
                            isFeatured
                              ? 'font-heading text-h2 text-on-accent font-bold tabular-nums'
                              : 'font-heading text-h2 text-primary font-bold tabular-nums'
                          }
                        >
                          {plan.priceDisplay}
                        </span>
                        <span
                          className={
                            isFeatured ? 'text-ui text-accent-subtle' : 'text-ui text-secondary'
                          }
                        >
                          {labels.lifetimeSuffix}
                        </span>
                      </>
                    ) : (
                      <span className="font-heading text-h2 text-primary font-bold">
                        {labels.enterprisePrice}
                      </span>
                    )}
                  </div>

                  <p
                    className={
                      isFeatured
                        ? 'text-ui text-accent-subtle mt-3 text-pretty'
                        : 'text-ui text-secondary mt-3 text-pretty'
                    }
                  >
                    {planLabels.description}
                  </p>

                  <hr
                    className={
                      isFeatured
                        ? 'border-accent-border/30 my-6 border-t'
                        : 'border-separator my-6 border-t'
                    }
                  />

                  <ul className="text-ui flex flex-col gap-3">
                    {resolvedBullets.map(bullet => (
                      <li key={bullet} className="flex items-start gap-2.5">
                        <Check
                          aria-hidden="true"
                          className={
                            isFeatured
                              ? 'text-on-accent mt-0.5 size-4 shrink-0'
                              : 'text-accent-text mt-0.5 size-4 shrink-0'
                          }
                        />
                        <span className={isFeatured ? 'text-on-accent' : 'text-body'}>
                          {bullet}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.selfServeCheckout ? (
                  <NextLink
                    href={`/register?plan=${plan.id}`}
                    className={
                      isFeatured
                        ? buttonVariants({
                            className: 'bg-card text-accent-text hover:bg-card-hover mt-8 w-full',
                            size: 'lg',
                            variant: 'ghost',
                          })
                        : buttonVariants({
                            className: 'mt-8 w-full',
                            size: 'lg',
                            variant: 'outline',
                          })
                    }
                  >
                    {planLabels.cta}
                  </NextLink>
                ) : (
                  <a
                    href={buildSupportWhatsAppUrl(labels.enterpriseWhatsAppMessage)}
                    rel="noopener noreferrer"
                    target="_blank"
                    className={buttonVariants({
                      className: 'mt-8 w-full',
                      size: 'lg',
                      variant: 'outline',
                    })}
                  >
                    {planLabels.cta}
                  </a>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
