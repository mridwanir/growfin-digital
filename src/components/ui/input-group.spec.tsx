import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { getContrastRatio } from '../../../tests/fixtures/contrast'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from './input-group'

import '@/styles/globals.css'

describe('InputGroup', () => {
  it('focuses child input when clicking text addon, and activates InputGroupButton without focusing input', async () => {
    const onAction = vi.fn()

    render(
      <div className="bg-page flex flex-col gap-4 p-6" data-testid="surface">
        <InputGroup data-testid="slug-group">
          <InputGroupAddon align="inline-start" data-testid="prefix-addon">
            <InputGroupText>+62</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput aria-label="Nomor WhatsApp" placeholder="8123456789" />
          <InputGroupAddon align="inline-end" data-testid="button-addon">
            <InputGroupButton onClick={onAction}>Cek</InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </div>,
    )

    const group = page.getByTestId('slug-group')
    const prefixAddon = page.getByTestId('prefix-addon')
    const input = page.getByLabelText('Nomor WhatsApp')
    const actionBtn = page.getByRole('button', { name: 'Cek' })

    await expect.element(group).toBeVisible()
    expect(group.element().getBoundingClientRect().height).toBe(44)
    expect(window.getComputedStyle(input.element()).fontSize).toBe('16px')

    const surfaceBg = window.getComputedStyle(page.getByTestId('surface').element()).backgroundColor
    const groupStyle = window.getComputedStyle(group.element())
    const prefixStyle = window.getComputedStyle(prefixAddon.element())
    expect(getContrastRatio(groupStyle.borderColor, surfaceBg)).toBeGreaterThanOrEqual(3.0)
    expect(getContrastRatio(prefixStyle.color, prefixStyle.backgroundColor)).toBeGreaterThanOrEqual(
      4.5,
    )

    await prefixAddon.click()
    await expect.element(input).toHaveFocus()

    await actionBtn.click()
    expect(onAction).toHaveBeenCalledTimes(1)
    await expect.element(input).not.toHaveFocus()
  })

  it('supports InputGroupTextarea and block addons with 16px text and aria-invalid border token', async () => {
    render(
      <div className="bg-card p-6">
        <InputGroup data-testid="textarea-group">
          <InputGroupAddon align="block-start">
            <InputGroupText>Catatan</InputGroupText>
          </InputGroupAddon>
          <InputGroupTextarea aria-invalid={true} aria-label="Catatan" placeholder="Tulis pesan" />
          <InputGroupAddon align="block-end">
            <InputGroupText>0/100</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
      </div>,
    )

    const textarea = page.getByLabelText('Catatan')
    const group = page.getByTestId('textarea-group')

    await expect.element(textarea).toBeVisible()
    expect(window.getComputedStyle(textarea.element()).fontSize).toBe('16px')
    await expect
      .element(group)
      .toHaveClass('has-[[data-slot][aria-invalid=true]]:border-danger-solid')
  })
})
