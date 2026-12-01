import { ArrowRight } from 'lucide-react'
import Image from 'next/image'
import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'

export interface FinalCtaLabels {
  headline: string
  imageAlt: string
  primaryCta: string
  secondaryCta: string
  subhead: string
}

export interface FinalCtaProps {
  labels: FinalCtaLabels
}

export function FinalCta({ labels }: FinalCtaProps) {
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
            {labels.headline}
          </h2>
          <p className="text-lead text-accent-subtle max-w-[472px] text-pretty">{labels.subhead}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <NextLink
              href="/register"
              className={buttonVariants({
                className: 'bg-card text-accent-text hover:bg-card-hover',
                size: 'xl',
                variant: 'ghost',
              })}
            >
              {labels.primaryCta}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </NextLink>
            <a
              href="#pricing"
              className={buttonVariants({
                size: 'xl',
                variant: 'ghost',
                className:
                  'bg-accent-solid-hover text-on-accent border-accent-border hover:bg-accent-text-active border',
              })}
            >
              {labels.secondaryCta}
            </a>
          </div>
        </div>

        <div className="relative h-64 sm:h-80 lg:col-span-6 lg:h-[456px]">
          <Image
            alt={labels.imageAlt}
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
