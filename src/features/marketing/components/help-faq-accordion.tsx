'use client'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

export interface HelpFaqItem {
  answer: string
  id: string
  question: string
}

export interface HelpFaqAccordionProps {
  items: readonly HelpFaqItem[]
}

export function HelpFaqAccordion({ items }: HelpFaqAccordionProps) {
  const defaultOpenId = items[0]?.id ?? 'help-faq-1'

  return (
    <Accordion className="flex flex-col gap-3" defaultValue={[defaultOpenId]} multiple={false}>
      {items.map(item => (
        <AccordionItem
          key={item.id}
          className="border-subtle bg-card shadow-raised rounded-lg border px-6 py-1 last:border-b"
          value={item.id}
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
