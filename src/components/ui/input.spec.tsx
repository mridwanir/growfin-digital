import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { Field, FieldDescription, FieldError, FieldLabel } from './field'
import { Input, InputGroup, InputPrefix } from './input'
import { InputOTP, InputOTPGroup, InputOTPSlot } from './input-otp'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'
import { Textarea } from './textarea'

import '@/styles/globals.css'

function getRenderedRgb(color: string, background?: string): [number, number, number] {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable')
  }

  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, 1, 1)
  }

  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)

  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

function getRelativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map(channel => {
    const s = channel / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function getContrastRatio(foreground: string, background: string): number {
  const l1 = getRelativeLuminance(getRenderedRgb(foreground, background))
  const l2 = getRelativeLuminance(getRenderedRgb(background))
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

describe('Input, InputGroup, InputPrefix, Textarea, Select, Field, and InputOTP', () => {
  it('renders Input at 44px height with 16px body text on mobile and desktop and >= 3.0:1 border contrast', async () => {
    await page.viewport(375, 812)
    try {
      render(
        <div className="bg-page flex flex-col gap-4 p-6" data-testid="page-wrap">
          <Input aria-label="Nama toko" data-testid="page-input" placeholder="Warung Kopi" />
          <div className="bg-card p-4" data-testid="card-wrap">
            <Input aria-label="Email" data-testid="card-input" placeholder="nama@email.com" />
          </div>
        </div>,
      )

      const pageWrap = page.getByTestId('page-wrap')
      const cardWrap = page.getByTestId('card-wrap')
      const pageInput = page.getByTestId('page-input')
      const cardInput = page.getByTestId('card-input')

      await expect.element(pageInput).toBeVisible()
      await expect.element(cardInput).toBeVisible()

      const pageBg = window.getComputedStyle(pageWrap.element()).backgroundColor
      const cardBg = window.getComputedStyle(cardWrap.element()).backgroundColor
      const pageInputStyle = window.getComputedStyle(pageInput.element())
      const cardInputStyle = window.getComputedStyle(cardInput.element())

      expect(pageInput.element().getBoundingClientRect().height).toBe(44)
      expect(pageInputStyle.fontSize).toBe('16px')
      expect(getContrastRatio(pageInputStyle.borderColor, pageBg)).toBeGreaterThanOrEqual(3.0)
      expect(getContrastRatio(cardInputStyle.borderColor, cardBg)).toBeGreaterThanOrEqual(3.0)
    } finally {
      await page.viewport(1280, 720)
    }
  })

  it('renders InputGroup with InputPrefix (+62, Rp, https://) and >= 3.0:1 border contrast on bg-page and bg-card', async () => {
    render(
      <div className="bg-page flex flex-col gap-4 p-6" data-testid="page-surface">
        <Field>
          <FieldLabel htmlFor="wa-number">Nomor WhatsApp</FieldLabel>
          <InputGroup data-testid="wa-group">
            <InputPrefix data-testid="wa-prefix">+62</InputPrefix>
            <Input id="wa-number" inputMode="tel" placeholder="8123456789" />
          </InputGroup>
        </Field>
        <div className="bg-card p-4" data-testid="card-surface">
          <Field>
            <FieldLabel htmlFor="price-input">Harga</FieldLabel>
            <InputGroup data-testid="price-group">
              <InputPrefix data-testid="price-prefix">Rp</InputPrefix>
              <Input id="price-input" inputMode="numeric" placeholder="25000" />
            </InputGroup>
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="url-input">Tautan</FieldLabel>
          <InputGroup data-testid="url-group">
            <InputPrefix>https://</InputPrefix>
            <Input id="url-input" placeholder="toko.meracik.id" />
          </InputGroup>
        </Field>
      </div>,
    )

    const pageSurface = page.getByTestId('page-surface')
    const cardSurface = page.getByTestId('card-surface')
    const waGroup = page.getByTestId('wa-group')
    const priceGroup = page.getByTestId('price-group')
    const waPrefix = page.getByTestId('wa-prefix')
    const pricePrefix = page.getByTestId('price-prefix')
    const waInput = page.getByLabelText('Nomor WhatsApp')

    await expect.element(waGroup).toBeVisible()
    await expect.element(priceGroup).toBeVisible()
    await expect.element(waPrefix).toHaveTextContent('+62')
    await expect.element(pricePrefix).toHaveTextContent('Rp')

    await waInput.fill('811223344')
    await expect.element(waInput).toHaveValue('811223344')

    const pageBg = window.getComputedStyle(pageSurface.element()).backgroundColor
    const cardBg = window.getComputedStyle(cardSurface.element()).backgroundColor
    const waGroupStyle = window.getComputedStyle(waGroup.element())
    const priceGroupStyle = window.getComputedStyle(priceGroup.element())
    const waPrefixStyle = window.getComputedStyle(waPrefix.element())

    expect(waGroup.element().getBoundingClientRect().height).toBe(44)
    expect(getContrastRatio(waGroupStyle.borderColor, pageBg)).toBeGreaterThanOrEqual(3.0)
    expect(getContrastRatio(priceGroupStyle.borderColor, cardBg)).toBeGreaterThanOrEqual(3.0)
    expect(
      getContrastRatio(waPrefixStyle.color, waPrefixStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it('renders Textarea, Select, FieldError, and InputOTP with Tier 2 tokens and 44px touch heights', async () => {
    render(
      <div className="bg-card flex flex-col gap-4 p-6" data-testid="form-surface">
        <Field data-invalid="true">
          <FieldLabel htmlFor="desc">Deskripsi</FieldLabel>
          <Textarea aria-invalid={true} id="desc" placeholder="Ceritakan usaha Anda" />
          <FieldDescription>Minimal 10 karakter</FieldDescription>
          <FieldError errors={[{ message: 'Deskripsi wajib diisi' }]} />
        </Field>

        <Select defaultValue="fnb" items={{ fnb: 'Kuliner', retail: 'Retail' }}>
          <SelectTrigger aria-label="Kategori" data-testid="select-trigger">
            <SelectValue placeholder="Pilih kategori" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="fnb">Kuliner</SelectItem>
            <SelectItem value="retail">Retail</SelectItem>
          </SelectContent>
        </Select>

        <InputOTP maxLength={4} value="1234">
          <InputOTPGroup>
            <InputOTPSlot data-testid="otp-slot-0" index={0} />
            <InputOTPSlot index={1} />
            <InputOTPSlot index={2} />
            <InputOTPSlot index={3} />
          </InputOTPGroup>
        </InputOTP>
      </div>,
    )

    const textarea = page.getByLabelText('Deskripsi')
    const alert = page.getByRole('alert')
    const selectTrigger = page.getByTestId('select-trigger')
    const otpSlot = page.getByTestId('otp-slot-0')

    await expect.element(textarea).toBeVisible()
    await expect.element(alert).toHaveTextContent('Deskripsi wajib diisi')
    await expect.element(selectTrigger).toBeVisible()
    await expect.element(otpSlot).toBeVisible()

    expect(window.getComputedStyle(textarea.element()).fontSize).toBe('16px')
    expect(selectTrigger.element().getBoundingClientRect().height).toBe(44)
    expect(window.getComputedStyle(selectTrigger.element()).fontSize).toBe('16px')
    expect(otpSlot.element().getBoundingClientRect().height).toBe(44)
    expect(otpSlot.element().getBoundingClientRect().width).toBe(44)

    await selectTrigger.click()
    const retailOption = page.getByRole('option', { name: 'Retail' })
    await expect.element(retailOption).toBeVisible()
    await userEvent.click(retailOption)
    await expect.element(selectTrigger).toHaveTextContent('Retail')
  })
})
