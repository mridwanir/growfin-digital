'use client'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

export interface FaqItem {
  answer: string
  id: string
  question: string
}

export interface FaqAccordionProps {
  defaultOpenId?: string
  itemClassName?: string
  items: readonly FaqItem[]
}

export function FaqAccordion({ defaultOpenId, itemClassName, items }: FaqAccordionProps) {
  const resolvedDefaultOpenId = defaultOpenId ?? items[0]?.id ?? 'faq-1'

  return (
    <Accordion
      className="flex flex-col gap-3"
      defaultValue={[resolvedDefaultOpenId]}
      multiple={false}
    >
      {items.map(item => (
        <AccordionItem
          key={item.id}
          value={item.id}
          className={
            itemClassName ??
            'border-subtle bg-card shadow-raised rounded-lg border px-6 py-1 last:border-b'
          }
        >
          <AccordionTrigger className="font-heading text-base font-semibold hover:no-underline">
            {item.question}
          </AccordionTrigger>
          <AccordionContent className="text-secondary text-base leading-relaxed">
            {item.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
