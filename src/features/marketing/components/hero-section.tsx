import type { AppLocale } from '@/lib/i18n/locales'

import { ArrowRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Image from 'next/image'
import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { PLAN_DEFINITIONS } from '@/features/billing'
import { formatCurrency } from '@/lib/i18n/format'
import { toIntlLocale } from '@/lib/i18n/locales'
import { cn } from '@/lib/utils'

export interface HeroSectionProps {
  locale: AppLocale
}

export async function HeroSection({ locale }: HeroSectionProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })
  const numberFormatter = new Intl.NumberFormat(toIntlLocale(locale))
  const trustLine = t('hero.trustLine', {
    instanPrice: formatCurrency(PLAN_DEFINITIONS.instan.priceIdr ?? 0),
    maxProducts: numberFormatter.format(PLAN_DEFINITIONS.trial.capabilities.limits.maxProducts),
  })

  return (
    <section className="bg-page desktop:px-24 px-4 pt-16 pb-7 md:px-8">
      <div className="mx-auto flex max-w-[860px] flex-col items-center gap-5 text-center">
        <h1 className="font-heading text-primary lg:text-display text-4xl font-bold text-balance sm:text-5xl">
          {t('hero.headline')}
        </h1>
        <p className="text-secondary sm:text-lead max-w-[760px] text-base text-pretty">
          {t('hero.subhead')}
        </p>
        <div className="flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <NextLink
            href="/onboarding"
            className={buttonVariants({
              className: 'w-full sm:w-auto',
              size: 'xl',
              variant: 'default',
            })}
          >
            {t('hero.primaryCta')}
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </NextLink>
          <a
            href="#themes"
            className={cn(
              buttonVariants({
                className: 'w-full sm:w-auto',
                size: 'xl',
                variant: 'outline',
              }),
            )}
          >
            {t('hero.secondaryCta')}
          </a>
        </div>
        <p className="text-caption text-secondary tabular-nums">{trustLine}</p>
      </div>

      <div className="mx-auto mt-12 w-full max-w-[1320px]">
        <Image
          preload
          alt={t('hero.imageAlt')}
          className="h-auto w-full"
          height={1080}
          quality={90}
          sizes="(min-width: 1280px) 1320px, 100vw"
          src="/images/marketing/mockups/hero-dashboard-preview.png"
          width={1920}
        />
      </div>
    </section>
  )
}
