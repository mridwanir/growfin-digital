import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { RadioGroup } from '@/components/ui/radio-group'

import { ChoiceCard, ChoiceCardWell } from './choice-card'

import '@/styles/globals.css'

describe('ChoiceCard', () => {
  it('supports RadioGroup with ChoiceCard, preserving role="radiogroup", role="radio", .toBeChecked(), label clicks, keyboard arrow navigation, concentric radii, and focus rings', async () => {
    function RadioDemo() {
      const [theme, setTheme] = useState('artisan')
      return (
        <div className="bg-page p-6">
          <RadioGroup
            aria-label="Pilih Tema"
            className="grid grid-cols-2 gap-3"
            value={theme}
            onValueChange={nextValue => setTheme(nextValue)}
          >
            <ChoiceCard
              data-testid="radio-card-artisan"
              description="Warm editorial layout"
              title="Artisan"
              value="artisan"
              variant="radio"
            >
              <ChoiceCardWell className="p-3" data-testid="radio-well-artisan">
                Preview A
              </ChoiceCardWell>
            </ChoiceCard>
            <ChoiceCard
              data-testid="radio-card-vibrant"
              description="High contrast storefront"
              title="Vibrant"
              value="vibrant"
              variant="radio"
            >
              <ChoiceCardWell className="p-3" data-testid="radio-well-vibrant">
                Preview B
              </ChoiceCardWell>
            </ChoiceCard>
          </RadioGroup>
        </div>
      )
    }

    render(<RadioDemo />)

    const radioGroup = page.getByRole('radiogroup', { name: 'Pilih Tema' })
    await expect.element(radioGroup).toBeVisible()

    const radioArtisan = page.getByRole('radio', { name: /Artisan/ })
    const radioVibrant = page.getByRole('radio', { name: /Vibrant/ })
    const cardArtisan = page.getByTestId('radio-card-artisan')
    const cardVibrant = page.getByTestId('radio-card-vibrant')
    const wellArtisan = page.getByTestId('radio-well-artisan')

    await expect.element(radioArtisan).toBeChecked()
    await expect.element(radioVibrant).not.toBeChecked()
    expect(cardArtisan.element().tagName).toBe('LABEL')

    // Concentric radii: outer rounded-lg (20px) + p-2 (8px) around inner rounded-md (12px)
    await expect.element(cardArtisan).toHaveClass('rounded-lg', 'p-2')
    await expect.element(wellArtisan).toHaveClass('rounded-md', 'bg-sunken')
    expect(window.getComputedStyle(cardArtisan.element()).borderRadius).toBe('20px')
    expect(window.getComputedStyle(wellArtisan.element()).borderRadius).toBe('12px')

    // Selected vs unselected card tokens
    const selectedStyle = window.getComputedStyle(cardArtisan.element())
    const unselectedStyle = window.getComputedStyle(cardVibrant.element())
    expect(selectedStyle.borderColor).not.toBe(unselectedStyle.borderColor)
    expect(selectedStyle.backgroundColor).not.toBe(unselectedStyle.backgroundColor)

    // Tab focus promotes outline-focus ring onto the ChoiceCard label
    await userEvent.tab()
    await expect.element(radioArtisan).toHaveFocus()
    const focusStyle = window.getComputedStyle(cardArtisan.element())
    expect(focusStyle.outlineStyle).toBe('solid')
    expect(focusStyle.outlineWidth).toBe('2px')

    // Arrow key navigation switches checked radio item
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(radioVibrant).toBeChecked()
    await expect.element(radioArtisan).not.toBeChecked()

    // Clicking option label selects the radio option
    await page.getByText('Warm editorial layout').click()
    await expect.element(radioArtisan).toBeChecked()
    await expect.element(radioVibrant).not.toBeChecked()
  })

  it('supports Checkbox ChoiceCard with role="checkbox", .toBeChecked(), label click, Space key toggle, disabled state, and focus ring', async () => {
    function CheckboxDemo() {
      const [skuChecked, setSkuChecked] = useState(true)
      const [stockChecked, setStockChecked] = useState(false)
      return (
        <div className="bg-page flex flex-col gap-2 p-6">
          <ChoiceCard
            checked={skuChecked}
            data-testid="checkbox-card-sku"
            description="SKU, base price, and compare-at price"
            title="SKU & pricing"
            variant="checkbox"
            onCheckedChange={setSkuChecked}
          />
          <ChoiceCard
            checked={stockChecked}
            data-testid="checkbox-card-stock"
            description="Stock quantity and variants"
            title="Inventory & variants"
            variant="checkbox"
            onCheckedChange={setStockChecked}
          />
          <ChoiceCard
            disabled
            checked={false}
            data-testid="checkbox-card-disabled"
            description="Unavailable column group"
            title="Locked columns"
            variant="checkbox"
          />
        </div>
      )
    }

    render(<CheckboxDemo />)

    const skuCheckbox = page.getByRole('checkbox', { name: /SKU & pricing/ })
    const stockCheckbox = page.getByRole('checkbox', { name: /Inventory & variants/ })
    const disabledCheckbox = page.getByRole('checkbox', { name: /Locked columns/ })
    const skuCard = page.getByTestId('checkbox-card-sku')
    const stockCard = page.getByTestId('checkbox-card-stock')

    await expect.element(skuCheckbox).toBeChecked()
    await expect.element(stockCheckbox).not.toBeChecked()
    await expect.element(disabledCheckbox).toHaveAttribute('aria-disabled', 'true')

    const checkedBg = window.getComputedStyle(skuCard.element()).backgroundColor
    const uncheckedBg = window.getComputedStyle(stockCard.element()).backgroundColor
    expect(checkedBg).not.toBe(uncheckedBg)

    await userEvent.tab()
    await expect.element(skuCheckbox).toHaveFocus()
    const focusStyle = window.getComputedStyle(skuCard.element())
    expect(focusStyle.outlineStyle).toBe('solid')
    expect(focusStyle.outlineWidth).toBe('2px')

    await userEvent.keyboard(' ')
    await expect.element(skuCheckbox).not.toBeChecked()

    await page.getByText('Inventory & variants').click()
    await expect.element(stockCheckbox).toBeChecked()
    await vi.waitFor(
      () => {
        expect(window.getComputedStyle(stockCard.element()).backgroundColor).toBe(checkedBg)
      },
      { interval: 25, timeout: 1000 },
    )
  })

  it('supports Toggle ChoiceCard with aria-pressed, ChoiceCardWell, selected styling, disabled state, and focus ring', async () => {
    function ToggleDemo() {
      const [pressed, setPressed] = useState(false)
      return (
        <div className="bg-page flex flex-col gap-3 p-6">
          <ChoiceCard
            data-testid="toggle-card"
            description="Visual preview layout"
            pressed={pressed}
            title="Modern Layout"
            variant="toggle"
            onPressedChange={setPressed}
          >
            <ChoiceCardWell className="w-full p-3" data-testid="toggle-well">
              <span>Preview</span>
            </ChoiceCardWell>
          </ChoiceCard>
          <ChoiceCard
            disabled
            data-testid="toggle-card-disabled"
            pressed={false}
            title="Locked Layout"
            variant="toggle"
          />
        </div>
      )
    }

    render(<ToggleDemo />)

    const card = page.getByRole('button', { name: /Modern Layout/ })
    const disabledCard = page.getByRole('button', { name: /Locked Layout/ })
    const well = page.getByTestId('toggle-well')

    await expect.element(card).toBeVisible()
    await expect.element(card).toHaveAttribute('aria-pressed', 'false')
    await expect.element(card).toHaveClass('rounded-lg', 'p-2', 'border-subtle', 'bg-card')
    await expect.element(well).toHaveClass('rounded-md', 'bg-sunken')
    await expect.element(disabledCard).toBeDisabled()

    const restStyle = window.getComputedStyle(card.element())
    const restBorderColor = restStyle.borderColor
    const restBg = restStyle.backgroundColor

    await userEvent.tab()
    await expect.element(card).toHaveFocus()
    const focusStyle = window.getComputedStyle(card.element())
    expect(focusStyle.outlineStyle).toBe('solid')
    expect(focusStyle.outlineWidth).toBe('2px')

    await card.click()
    await expect.element(card).toHaveAttribute('aria-pressed', 'true')
    await vi.waitFor(
      () => {
        const activeStyle = window.getComputedStyle(card.element())
        expect(activeStyle.borderColor).not.toBe(restBorderColor)
        expect(activeStyle.backgroundColor).not.toBe(restBg)
      },
      { interval: 25, timeout: 1000 },
    )
  })
})
