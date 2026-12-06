import type { AppLocale } from '@/lib/i18n/locales'

import { ArrowRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Image from 'next/image'
import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface FinalCtaProps {
  locale: AppLocale
}

export async function FinalCta({ locale }: FinalCtaProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })

  return (
    <section
      aria-labelledby="final-cta-heading"
      className="bg-page desktop:px-24 px-4 py-16 md:px-8"
    >
      <div className="max-w-content bg-accent-solid mx-auto grid min-h-[456px] grid-cols-1 items-center overflow-hidden rounded-xl lg:grid-cols-12">
        <div className="flex flex-col gap-7 p-8 sm:p-12 lg:col-span-6 lg:pl-16">
          <h2
            className="font-heading text-h2 lg:text-h1 text-on-accent font-bold text-balance"
            id="final-cta-heading"
          >
            {t('finalCta.headline')}
          </h2>
          <p className="text-lead text-accent-subtle max-w-[472px] text-pretty">
            {t('finalCta.subhead')}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <NextLink
              href="/onboarding"
              className={cn(
                buttonVariants({ size: 'xl', variant: null }),
                'bg-card text-accent-text hover:bg-card-hover',
              )}
            >
              {t('finalCta.primaryCta')}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </NextLink>
            <a
              href="#pricing"
              className={cn(
                buttonVariants({ size: 'xl', variant: null }),
                'bg-accent-solid-hover text-on-accent border-accent-border hover:bg-accent-text-active border',
              )}
            >
              {t('finalCta.secondaryCta')}
            </a>
          </div>
        </div>

        <div className="relative h-64 sm:h-80 lg:col-span-6 lg:h-[456px]">
          <Image
            alt={t('finalCta.imageAlt')}
            className="size-full object-cover object-top-left"
            height={1080}
            quality={90}
            sizes="(min-width: 1024px) 50vw, 100vw"
            src="/images/marketing/mockups/cta-storefront-editor-3d.png"
            width={1920}
          />
        </div>
      </div>
    </section>
  )
}
