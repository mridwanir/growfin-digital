import type { ProductVariantInput } from '../types'

import { NextIntlClientProvider } from 'next-intl'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { VariantsBuilder } from './variants-builder'

import '@/styles/globals.css'

function ControlledVariantsHarness({
  disabled = false,
  fieldErrors,
  initialValue = [],
  onChangeSpy,
}: {
  disabled?: boolean
  fieldErrors?: Record<string, string[] | undefined>
  initialValue?: ProductVariantInput[]
  onChangeSpy?: (next: ProductVariantInput[]) => void
}) {
  const [value, setValue] = useState<ProductVariantInput[]>(initialValue)
  return (
    <VariantsBuilder
      disabled={disabled}
      fieldErrors={fieldErrors}
      value={value}
      onChange={next => {
        setValue(next)
        onChangeSpy?.(next)
      }}
    />
  )
}

async function renderVariants(
  props: React.ComponentProps<typeof ControlledVariantsHarness> = {},
  locale: 'id' | 'en' = 'en',
) {
  const messages = getTestMessagesForLocale(locale)
  return await render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ catalog: messages.catalog, common: messages.common }}
      timeZone="Asia/Jakarta"
    >
      <div className="bg-page p-6">
        <ControlledVariantsHarness {...props} />
      </div>
    </NextIntlClientProvider>,
  )
}

describe('VariantsBuilder', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('adds a variant group with one initial option row and omits per-option stock inputs', async () => {
    const onChangeSpy = vi.fn()
    await renderVariants({ onChangeSpy })

    await expect.element(page.getByText('No variants yet')).toBeVisible()
    await page.getByRole('button', { name: 'Add variant' }).click()

    await expect.element(page.getByLabelText('Variant name')).toBeVisible()
    await expect.element(page.getByRole('switch', { name: 'Required' })).toBeVisible()
    await expect.element(page.getByLabelText('Option')).toBeVisible()
    await expect.element(page.getByLabelText('Price modifier')).toBeVisible()
    await expect.element(page.getByText('Rp')).toBeVisible()
    expect(page.getByLabelText(/stock/i).query()).toBeNull()

    expect(onChangeSpy).toHaveBeenLastCalledWith([
      {
        name: '',
        options: [{ label: '', priceModifier: 0, sortOrder: 0 }],
        required: false,
      },
    ])
  })

  it('supports negative, zero, and positive integer priceModifier values, Required toggle, and option/group removal', async () => {
    const onChangeSpy = vi.fn()
    await renderVariants({ onChangeSpy })

    await page.getByRole('button', { name: 'Add variant' }).click()

    await page.getByLabelText('Variant name').fill('Size')
    await page.getByRole('switch', { name: 'Required' }).click()

    // Option 1: Small (-5000) typed keystroke-by-keystroke to verify minus sign stability
    await page.getByLabelText('Option').nth(0).fill('Small')
    const firstPriceInput = page.getByLabelText('Price modifier').nth(0)
    await userEvent.clear(firstPriceInput)
    await userEvent.type(firstPriceInput, '-5000')

    // Option 2: Regular (0)
    await page.getByRole('button', { name: 'Add option' }).click()
    await page.getByLabelText('Option').nth(1).fill('Regular')

    // Option 3: Large (+5000)
    await page.getByRole('button', { name: 'Add option' }).click()
    await page.getByLabelText('Option').nth(2).fill('Large')
    await page.getByLabelText('Price modifier').nth(2).fill('5000')

    expect(onChangeSpy).toHaveBeenLastCalledWith([
      {
        name: 'Size',
        required: true,
        options: [
          { label: 'Small', priceModifier: -5000, sortOrder: 0 },
          { label: 'Regular', priceModifier: 0, sortOrder: 1 },
          { label: 'Large', priceModifier: 5000, sortOrder: 2 },
        ],
      },
    ])

    // Delete middle option ("Regular")
    await page.getByRole('button', { name: 'Delete option 2 from Size' }).click()
    expect(onChangeSpy).toHaveBeenLastCalledWith([
      {
        name: 'Size',
        required: true,
        options: [
          { label: 'Small', priceModifier: -5000, sortOrder: 0 },
          { label: 'Large', priceModifier: 5000, sortOrder: 1 },
        ],
      },
    ])

    // Add second group then remove first group
    await page.getByRole('button', { name: 'Add variant' }).click()
    await page.getByLabelText('Variant name').nth(1).fill('Ice Level')
    await page.getByRole('button', { name: 'Remove variant Size' }).click()

    expect(onChangeSpy).toHaveBeenLastCalledWith([
      {
        name: 'Ice Level',
        options: [{ label: '', priceModifier: 0, sortOrder: 0 }],
        required: false,
      },
    ])
  })

  it('surfaces inline FieldError messages for blank variant name, blank option label, and zero options', async () => {
    await renderVariants({
      fieldErrors: {
        variants: [
          'Variant name is required',
          'Option label is required',
          'Variant must have at least one option',
        ],
      },
      initialValue: [
        {
          name: '',
          options: [{ label: '', priceModifier: 0, sortOrder: 0 }],
          required: false,
        },
        {
          name: 'Topping',
          options: [],
          required: false,
        },
      ],
    })

    const variantNameInput = page.getByLabelText('Variant name').nth(0)
    await expect.element(variantNameInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(page.getByText('Variant name is required')).toBeVisible()

    const optionInput = page.getByLabelText('Option').nth(0)
    await expect.element(optionInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(page.getByText('Option label is required')).toBeVisible()

    await expect.element(page.getByText('Variant must have at least one option')).toBeVisible()
  })

  it('renders localized Indonesian copy cleanly when locale is id', async () => {
    await renderVariants({}, 'id')
    await expect.element(page.getByText('Belum ada varian')).toBeVisible()
    await page.getByRole('button', { name: 'Tambah varian' }).click()
    await expect.element(page.getByLabelText('Nama varian')).toBeVisible()
    await expect.element(page.getByLabelText('Selisih harga')).toBeVisible()
  })
})
