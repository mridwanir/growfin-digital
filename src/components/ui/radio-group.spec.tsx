import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getContrastRatio } from '../../../tests/fixtures/contrast'
import { Field, FieldLabel } from './field'
import { RadioGroup, RadioGroupItem } from './radio-group'

import '@/styles/globals.css'

describe('RadioGroup', () => {
  it('supports radiogroup role, arrow-key navigation, selection state, and FigCraft contrast', async () => {
    const onValueChange = vi.fn()

    render(
      <div className="bg-card p-6" data-testid="surface">
        <RadioGroup
          aria-label="Metode pembayaran"
          defaultValue="qris"
          onValueChange={onValueChange}
        >
          <Field orientation="horizontal">
            <RadioGroupItem id="pay-qris" value="qris" />
            <FieldLabel htmlFor="pay-qris">QRIS</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <RadioGroupItem id="pay-va" value="va" />
            <FieldLabel htmlFor="pay-va">Virtual Account</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <RadioGroupItem disabled id="pay-cod" value="cod" />
            <FieldLabel htmlFor="pay-cod">COD</FieldLabel>
          </Field>
        </RadioGroup>
      </div>,
    )

    const group = page.getByRole('radiogroup', { name: 'Metode pembayaran' })
    const qrisRadio = page.getByRole('radio', { name: 'QRIS' })
    const vaRadio = page.getByRole('radio', { name: 'Virtual Account' })
    const codRadio = page.getByRole('radio', { name: 'COD' })

    await expect.element(group).toBeVisible()
    await expect.element(qrisRadio).toBeChecked()
    await expect.element(vaRadio).not.toBeChecked()
    await expect.element(codRadio).toBeDisabled()

    const cardBg = window.getComputedStyle(page.getByTestId('surface').element()).backgroundColor
    const uncheckedBorder = window.getComputedStyle(vaRadio.element()).borderColor
    expect(getContrastRatio(uncheckedBorder, cardBg)).toBeGreaterThanOrEqual(3.0)

    await qrisRadio.click()
    await expect.element(qrisRadio).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(vaRadio).toBeChecked()
    expect(onValueChange).toHaveBeenCalledWith('va', expect.anything())
  })
})
