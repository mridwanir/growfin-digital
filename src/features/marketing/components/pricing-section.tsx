import type { SubscriptionTier } from '@/features/billing'
import type { AppLocale } from '@/lib/i18n/locales'

import { Check } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { PLAN_DEFINITIONS, SUBSCRIPTION_TIERS } from '@/features/billing'
import { buildSupportWhatsAppUrl } from '@/lib/config/support'
import { formatCurrency } from '@/lib/i18n/format'
import { toIntlLocale } from '@/lib/i18n/locales'
import { cn } from '@/lib/utils'

export interface PricingSectionProps {
  locale: AppLocale
}

export async function PricingSection({ locale }: PricingSectionProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })
  const numberFormatter = new Intl.NumberFormat(toIntlLocale(locale))

  function planLimitArgs(tier: SubscriptionTier) {
    const { limits } = PLAN_DEFINITIONS[tier].capabilities
    return {
      maxCategories: numberFormatter.format(limits.maxCategories),
      maxProducts: numberFormatter.format(limits.maxProducts),
    }
  }

  function planBullets(tier: SubscriptionTier): readonly string[] {
    const args = planLimitArgs(tier)
    return [
      t(`pricing.plans.${tier}.bullets.b1`),
      t('pricing.limitsBullet', args),
      t(`pricing.plans.${tier}.bullets.b2`),
      t(`pricing.plans.${tier}.bullets.b3`),
      t(`pricing.plans.${tier}.bullets.b4`),
    ]
  }

  const enterpriseWhatsAppHref = buildSupportWhatsAppUrl(t('pricing.enterpriseWhatsAppMessage'))
  const mostPopularLabel = t('pricing.mostPopular')
  const oneTimeSuffixLabel = t('pricing.oneTimeSuffix')
  const annualSuffixLabel = t('pricing.annualSuffix')
  const trialPriceLabel = t('pricing.trialPrice')
  const enterprisePriceLabel = t('pricing.enterprisePrice')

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
            {t('pricing.headline')}
          </h2>
          <p className="text-body-l text-secondary max-w-[600px] text-pretty">
            {t('pricing.subhead')}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-5">
          {SUBSCRIPTION_TIERS.map(tierId => {
            const plan = PLAN_DEFINITIONS[tierId]
            const isFeatured = plan.featured
            const resolvedBullets = planBullets(tierId)
            const planDescription = t(`pricing.plans.${tierId}.description`)
            const planCta = t(`pricing.plans.${tierId}.cta`)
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
                      {t(`pricing.plans.${tierId}.name`)}
                    </h3>
                    {isFeatured ? (
                      <span className="bg-card text-accent-text text-caption inline-flex h-[26px] shrink-0 items-center rounded-full px-2.5 font-semibold whitespace-nowrap">
                        {mostPopularLabel}
                      </span>
                    ) : null}
                  </div>

                  <PlanPrice
                    annualSuffix={annualSuffixLabel}
                    enterprisePrice={enterprisePriceLabel}
                    isFeatured={isFeatured}
                    oneTimeSuffix={oneTimeSuffixLabel}
                    plan={plan}
                    trialPrice={trialPriceLabel}
                  />

                  <p
                    className={
                      isFeatured
                        ? 'text-ui text-accent-subtle mt-3 text-pretty'
                        : 'text-ui text-secondary mt-3 text-pretty'
                    }
                  >
                    {planDescription}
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

                <PlanCta
                  enterpriseHref={enterpriseWhatsAppHref}
                  isFeatured={isFeatured}
                  label={planCta}
                  plan={plan}
                />
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

interface PlanPriceProps {
  annualSuffix: string
  enterprisePrice: string
  isFeatured: boolean
  oneTimeSuffix: string
  plan: (typeof PLAN_DEFINITIONS)[SubscriptionTier]
  trialPrice: string
}

function PlanPrice({
  annualSuffix,
  enterprisePrice,
  isFeatured,
  oneTimeSuffix,
  plan,
  trialPrice,
}: PlanPriceProps) {
  return (
    <div className="mt-4 flex flex-wrap items-baseline gap-x-1">
      {plan.priceIdr === null ? (
        <span className="font-heading text-h2 text-primary font-bold">
          {plan.billing === 'trial' ? trialPrice : enterprisePrice}
        </span>
      ) : (
        <>
          <span
            className={
              isFeatured
                ? 'font-heading text-h2 text-on-accent font-bold tabular-nums'
                : 'font-heading text-h2 text-primary font-bold tabular-nums'
            }
          >
            {formatCurrency(plan.priceIdr)}
          </span>
          <span className={isFeatured ? 'text-ui text-accent-subtle' : 'text-ui text-secondary'}>
            {plan.billing === 'annual' ? annualSuffix : oneTimeSuffix}
          </span>
        </>
      )}
    </div>
  )
}

interface PlanCtaProps {
  enterpriseHref: string
  isFeatured: boolean
  label: string
  plan: (typeof PLAN_DEFINITIONS)[SubscriptionTier]
}

function PlanCta({ enterpriseHref, isFeatured, label, plan }: PlanCtaProps) {
  if (!plan.selfServeCheckout && plan.billing !== 'trial') {
    return (
      <a
        className={buttonVariants({ className: 'mt-8 w-full', size: 'lg', variant: 'outline' })}
        href={enterpriseHref}
        rel="noopener noreferrer"
        target="_blank"
      >
        {label}
      </a>
    )
  }
  return (
    <NextLink
      href={plan.selfServeCheckout ? `/onboarding?plan=${plan.id}` : '/onboarding'}
      className={
        isFeatured
          ? cn(
              buttonVariants({ size: 'lg', variant: null }),
              'bg-card text-accent-text hover:bg-card-hover mt-8 w-full',
            )
          : buttonVariants({ className: 'mt-8 w-full', size: 'lg', variant: 'outline' })
      }
    >
      {label}
    </NextLink>
  )
}
