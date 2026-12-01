import { ArrowRight } from 'lucide-react'
import Image from 'next/image'
import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { DRAFT_PREVIEW_CAPABILITIES, PLAN_DEFINITIONS } from '@/features/billing'

export interface HeroLabels {
  headline: string
  imageAlt: string
  primaryCta: string
  secondaryCta: string
  subhead: string
  trustLine: string
}

export interface HeroSectionProps {
  labels: HeroLabels
}

export function HeroSection({ labels }: HeroSectionProps) {
  const resolvedTrustLine = labels.trustLine
    .replaceAll('{maxProducts}', String(DRAFT_PREVIEW_CAPABILITIES.maxProducts))
    .replaceAll('{starterPrice}', PLAN_DEFINITIONS.starter.priceDisplay)

  return (
    <section className="bg-page desktop:px-24 px-4 pt-16 pb-7 md:px-8">
      <div className="mx-auto flex max-w-[860px] flex-col items-center gap-5 text-center">
        <h1 className="font-heading text-primary lg:text-display text-4xl font-bold text-balance sm:text-5xl">
          {labels.headline}
        </h1>
        <p className="text-secondary sm:text-lead max-w-[760px] text-base text-pretty">
          {labels.subhead}
        </p>
        <div className="flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <NextLink
            href="/register"
            className={buttonVariants({
              className: 'w-full sm:w-auto',
              size: 'xl',
              variant: 'primary',
            })}
          >
            {labels.primaryCta}
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </NextLink>
          <a
            href="#themes"
            className={buttonVariants({
              className: 'w-full sm:w-auto',
              size: 'xl',
              variant: 'outline',
            })}
          >
            {labels.secondaryCta}
          </a>
        </div>
        <p className="text-caption text-secondary tabular-nums">{resolvedTrustLine}</p>
      </div>

      <div className="mx-auto mt-12 w-full max-w-[1320px]">
        <Image
          preload
          alt={labels.imageAlt}
          className="border-subtle shadow-floating h-auto w-full rounded-lg border"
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
