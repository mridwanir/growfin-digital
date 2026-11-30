import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  SelectableCard,
  SelectableCardWell,
} from './card'

import '@/styles/globals.css'

describe('Card and SelectableCard', () => {
  it('renders Card subcomponents with MeracikWeb tokens and allows border-control override', async () => {
    render(
      <div className="bg-page p-6">
        <Card className="border-control border" data-testid="card">
          <CardHeader>
            <CardTitle>Ringkasan Toko</CardTitle>
            <CardDescription>Performa minggu ini</CardDescription>
          </CardHeader>
          <CardContent>
            <p>120 kunjungan</p>
          </CardContent>
          <CardFooter data-testid="card-footer">
            <span>Diperbarui hari ini</span>
          </CardFooter>
        </Card>
      </div>,
    )

    const card = page.getByTestId('card')
    const footer = page.getByTestId('card-footer')
    const title = page.getByText('Ringkasan Toko')
    const description = page.getByText('Performa minggu ini')

    await expect.element(card).toBeVisible()
    await expect
      .element(card)
      .toHaveClass('rounded-lg', 'bg-card', 'overflow-hidden', 'shadow-raised')
    await expect
      .element(title)
      .toHaveClass('font-heading', 'text-base', 'font-semibold', 'text-primary')
    await expect.element(description).toHaveClass('text-sm', 'text-secondary')
    await expect.element(footer).toHaveClass('bg-sunken', 'border-t', 'border-separator')

    expect(window.getComputedStyle(card.element()).borderRadius).toBe('20px')
  })

  it('supports SelectableCard as toggle button with aria-pressed, selected styling, and focus ring', async () => {
    function ToggleDemo() {
      const [selected, setSelected] = useState(false)
      return (
        <div className="bg-page p-6">
          <SelectableCard
            data-testid="toggle-card"
            selected={selected}
            onClick={() => setSelected(prev => !prev)}
          >
            <SelectableCardWell className="p-3" data-testid="toggle-well">
              <span>Preview</span>
            </SelectableCardWell>
            <span>Modern Layout</span>
          </SelectableCard>
        </div>
      )
    }

    render(<ToggleDemo />)

    const card = page.getByRole('button', { name: /Modern Layout/ })
    const well = page.getByTestId('toggle-well')

    await expect.element(card).toBeVisible()
    await expect.element(card).toHaveAttribute('aria-pressed', 'false')
    await expect.element(card).toHaveClass('rounded-lg', 'p-2', 'border-subtle', 'bg-card')
    await expect.element(well).toHaveClass('rounded-md', 'bg-sunken')

    await userEvent.tab()
    await expect.element(card).toHaveFocus()
    const focusStyle = window.getComputedStyle(card.element())
    expect(focusStyle.outlineStyle).toBe('solid')
    expect(focusStyle.outlineWidth).toBe('2px')

    await card.click()
    await expect.element(card).toHaveAttribute('aria-pressed', 'true')
    await expect.element(card).toHaveClass('border-2', 'border-accent-solid', 'bg-accent-subtle')
  })

  it('supports SelectableCard as native label wrapping radio inputs without clickable divs', async () => {
    render(
      <fieldset className="bg-page flex gap-3 p-6">
        <legend>Pilih Tema</legend>
        <SelectableCard as="label" data-testid="radio-card-a">
          <input defaultChecked className="sr-only" name="theme" type="radio" value="a" />
          <SelectableCardWell className="p-3">Preview A</SelectableCardWell>
          <span>Artisan</span>
        </SelectableCard>
        <SelectableCard as="label" data-testid="radio-card-b">
          <input className="sr-only" name="theme" type="radio" value="b" />
          <SelectableCardWell className="p-3">Preview B</SelectableCardWell>
          <span>Vibrant</span>
        </SelectableCard>
      </fieldset>,
    )

    const cardA = page.getByTestId('radio-card-a')
    const cardB = page.getByTestId('radio-card-b')
    const radioA = page.getByRole('radio', { name: /Artisan/ })
    const radioB = page.getByRole('radio', { name: /Vibrant/ })
    await expect.element(cardA).toBeVisible()
    expect(cardA.element().tagName).toBe('LABEL')
    await expect.element(radioA).toBeChecked()
    await expect.element(radioB).not.toBeChecked()

    const checkedBorderWidth = window.getComputedStyle(cardA.element()).borderTopWidth
    expect(checkedBorderWidth).toBe('2px')

    await cardB.click()
    await expect.element(radioB).toBeChecked()
    expect(window.getComputedStyle(cardB.element()).borderTopWidth).toBe('2px')
  })
})
