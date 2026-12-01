import type { FaqItem } from './faq-accordion'

import { ArrowRight } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { FaqAccordion } from './faq-accordion'

export type FaqItemKey = 'faq-1' | 'faq-2' | 'faq-3' | 'faq-4' | 'faq-5'

export interface FaqItemLabels {
  answer: string
  question: string
}

export interface FaqSectionLabels {
  cta: string
  headline: string
  items: Record<FaqItemKey, FaqItemLabels>
  subhead: string
}

export interface FaqSectionProps {
  labels: FaqSectionLabels
}

const FAQ_ITEM_KEYS: readonly FaqItemKey[] = ['faq-1', 'faq-2', 'faq-3', 'faq-4', 'faq-5']

export function FaqSection({ labels }: FaqSectionProps) {
  const items: readonly FaqItem[] = FAQ_ITEM_KEYS.map(id => ({
    id,
    answer: labels.items[id].answer,
    question: labels.items[id].question,
  }))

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
            {labels.headline}
          </h2>
          <p className="text-body-l text-secondary text-pretty">{labels.subhead}</p>
          <a className={cn(buttonVariants({ size: 'lg', variant: 'outline' }))} href="#pricing">
            {labels.cta}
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
