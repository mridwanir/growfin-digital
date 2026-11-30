import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './accordion'

import '@/styles/globals.css'

describe('Accordion', () => {
  it('supports single-expand by default, keyboard navigation, and focus ring', async () => {
    render(
      <div className="bg-card p-6">
        <Accordion defaultValue={['item-1']}>
          <AccordionItem data-testid="acc-item-1" value="item-1">
            <AccordionTrigger>Apa itu MeracikWeb?</AccordionTrigger>
            <AccordionContent>Platform pembuatan toko online instan untuk UMKM.</AccordionContent>
          </AccordionItem>
          <AccordionItem data-testid="acc-item-2" value="item-2">
            <AccordionTrigger>Bagaimana cara pembayaran?</AccordionTrigger>
            <AccordionContent>Mendukung QRIS, transfer bank, dan WhatsApp.</AccordionContent>
          </AccordionItem>
          <AccordionItem data-testid="acc-item-3" value="item-3">
            <AccordionTrigger>Apakah ada paket gratis?</AccordionTrigger>
            <AccordionContent>Ya, tersedia paket demo gratis tanpa batas waktu.</AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>,
    )

    const trigger1 = page.getByRole('button', { name: 'Apa itu MeracikWeb?' })
    const trigger2 = page.getByRole('button', { name: 'Bagaimana cara pembayaran?' })
    const trigger3 = page.getByRole('button', { name: 'Apakah ada paket gratis?' })
    const panel1 = page.getByText('Platform pembuatan toko online instan untuk UMKM.')
    const panel2 = page.getByText('Mendukung QRIS, transfer bank, dan WhatsApp.')

    await expect.element(trigger1).toHaveAttribute('aria-expanded', 'true')
    await expect.element(trigger2).toHaveAttribute('aria-expanded', 'false')
    await expect.element(panel1).toBeVisible()
    await expect.element(page.getByTestId('acc-item-1')).toHaveClass('border-separator')

    // Tab focuses trigger 1 with focus-visible outline
    await userEvent.tab()
    await expect.element(trigger1).toHaveFocus()
    const focusStyle = window.getComputedStyle(trigger1.element())
    expect(focusStyle.outlineStyle).toBe('solid')
    expect(focusStyle.outlineWidth).toBe('2px')

    // Tab moves to trigger 2, Tab to trigger 3, Shift+Tab back to trigger 2
    await userEvent.tab()
    await expect.element(trigger2).toHaveFocus()
    await userEvent.tab()
    await expect.element(trigger3).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect.element(trigger2).toHaveFocus()

    // Enter expands item 2 and collapses item 1 (single-expand default)
    await userEvent.keyboard('{Enter}')
    await expect.element(trigger2).toHaveAttribute('aria-expanded', 'true')
    await expect.element(trigger1).toHaveAttribute('aria-expanded', 'false')
    await expect.element(panel2).toBeVisible()
    await expect.element(panel1).not.toBeInTheDocument()

    // Space collapses item 2
    await userEvent.keyboard(' ')
    await expect.element(trigger2).toHaveAttribute('aria-expanded', 'false')
    await expect.element(panel2).not.toBeInTheDocument()
  })
})
