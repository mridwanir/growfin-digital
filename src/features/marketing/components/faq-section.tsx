import type { AppLocale } from '@/lib/i18n/locales'

import { ArrowRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { buildFaqItems } from '../labels'
import { FaqAccordion } from './faq-accordion'

export interface FaqSectionProps {
  locale: AppLocale
}

export async function FaqSection({ locale }: FaqSectionProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })
  const items = buildFaqItems(t, 'landing')

  return (
    <section
      aria-labelledby="faq-heading"
      className="bg-page desktop:px-24 scroll-mt-24 px-4 py-24 md:px-8"
      id="faq"
    >
      <div className="max-w-content mx-auto grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="flex flex-col items-start gap-4 lg:sticky lg:top-28 lg:col-span-5 lg:self-start">
          <h2
            className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance"
            id="faq-heading"
          >
            {t('faq.headline')}
          </h2>
          <p className="text-body-l text-secondary text-pretty">{t('faq.subhead')}</p>
          <a className={cn(buttonVariants({ size: 'lg', variant: 'outline' }))} href="#pricing">
            {t('faq.cta')}
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </a>
        </div>

        <div className="lg:col-span-7">
          <FaqAccordion items={items} />
        </div>
      </div>
    </section>
  )
}
