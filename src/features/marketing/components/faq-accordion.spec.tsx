import type { FaqItem } from './faq-accordion'

import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { FaqAccordion } from './faq-accordion'

import '@/styles/globals.css'

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'faq-1',
    answer: 'Yes. You can build and preview your draft catalog for free before choosing a plan.',
    question: 'Can I preview my storefront before paying?',
  },
  {
    id: 'faq-2',
    answer: 'Yes. Customers submit structured WhatsApp order summaries straight to your number.',
    question: 'Do orders go directly to WhatsApp?',
  },
  {
    id: 'faq-3',
    answer: 'Growth and Scale plans include a custom .com or .id domain setup.',
    question: 'Can I connect a custom domain?',
  },
]
describe('Marketing FaqAccordion', () => {
  it('supports single-expand keyboard interaction with Enter and Space', async () => {
    await render(<FaqAccordion items={FAQ_ITEMS} />)

    const faq1 = page.getByRole('button', { name: FAQ_ITEMS[0].question })
    const faq2 = page.getByRole('button', { name: FAQ_ITEMS[1].question })
    const faq3 = page.getByRole('button', { name: FAQ_ITEMS[2].question })

    await expect.element(faq1).toHaveAttribute('aria-expanded', 'true')
    await expect.element(faq2).toHaveAttribute('aria-expanded', 'false')
    await expect.element(faq3).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByText(FAQ_ITEMS[0].answer)).toBeVisible()

    const faq2Element = faq2.element()
    if (!(faq2Element instanceof HTMLElement)) {
      throw new TypeError('Expected FAQ trigger to be an HTMLElement')
    }
    faq2Element.focus()
    await expect.element(faq2).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    await expect.element(faq2).toHaveAttribute('aria-expanded', 'true')
    await expect.element(faq1).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByText(FAQ_ITEMS[1].answer)).toBeVisible()
    await expect.element(page.getByText(FAQ_ITEMS[0].answer)).not.toBeInTheDocument()

    await userEvent.keyboard(' ')
    await expect.element(faq2).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByText(FAQ_ITEMS[1].answer)).not.toBeInTheDocument()
  })

  it('respects custom defaultOpenId when provided', async () => {
    await render(<FaqAccordion defaultOpenId="faq-3" items={FAQ_ITEMS} />)

    await expect
      .element(page.getByRole('button', { name: FAQ_ITEMS[0].question }))
      .toHaveAttribute('aria-expanded', 'false')
    await expect
      .element(page.getByRole('button', { name: FAQ_ITEMS[2].question }))
      .toHaveAttribute('aria-expanded', 'true')
    await expect.element(page.getByText(FAQ_ITEMS[2].answer)).toBeVisible()
  })
})
