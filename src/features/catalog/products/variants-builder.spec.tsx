import type { ProductVariantInput } from '../types'
import type { ActionResultLike } from '@/lib/safe-action-client'

import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { createProductAction } from '../actions'
import { toVariantDrafts, useProductForm } from './use-product-form'
import { VariantsBuilder } from './variants-builder'

import '@/styles/globals.css'

vi.mock('../actions', () => ({
  createProductAction: vi.fn(),
  updateProductAction: vi.fn(),
}))

function VariantsFormHarness({
  disabled = false,
  enableUnblurredRemovalControls = false,
  initialVariants = [],
}: {
  disabled?: boolean
  enableUnblurredRemovalControls?: boolean
  initialVariants?: ProductVariantInput[]
}) {
  const form = useProductForm({
    mode: 'create',
    initialValues: {
      name: 'Kopi Susu',
      basePrice: '25000',
      variants: toVariantDrafts(initialVariants),
    },
  })

  return (
    <form
      noValidate
      onSubmit={event => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <VariantsBuilder disabled={disabled} form={form} />
      {enableUnblurredRemovalControls && (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => void form.removeFieldValue('variants[0].options', 0)}
            onMouseDown={event => event.preventDefault()}
          >
            Remove first option keeping focus
          </button>
          <button
            type="button"
            onClick={() => void form.removeFieldValue('variants', 0)}
            onMouseDown={event => event.preventDefault()}
          >
            Remove first variant keeping focus
          </button>
        </div>
      )}
      <button className="mt-4" type="submit">
        Save variants
      </button>
    </form>
  )
}
async function renderVariants(
  props: React.ComponentProps<typeof VariantsFormHarness> = {},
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
        <VariantsFormHarness {...props} />
      </div>
    </NextIntlClientProvider>,
  )
}

describe('VariantsBuilder', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(createProductAction).mockResolvedValue({
      data: undefined,
      serverError: 'Mock stop',
    })
  })

  it('adds a variant group with one initial option row, omits per-option stock inputs, and strips client row keys on submit', async () => {
    await renderVariants()

    await expect.element(page.getByText('No variants yet')).toBeVisible()
    await page.getByRole('button', { name: 'Add variant' }).click()

    await expect.element(page.getByLabelText('Variant name')).toBeVisible()
    await expect.element(page.getByRole('switch', { name: 'Required' })).toBeVisible()
    await expect.element(page.getByLabelText('Option')).toBeVisible()
    await expect.element(page.getByLabelText('Price modifier')).toBeVisible()
    await expect.element(page.getByText('Rp')).toBeVisible()
    expect(page.getByLabelText(/stock/i).query()).toBeNull()

    await page.getByLabelText('Variant name').fill('Size')
    await page.getByLabelText('Option').fill('Regular')
    await page.getByRole('button', { name: 'Save variants' }).click()

    expect(createProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        variants: [
          {
            name: 'Size',
            options: [{ label: 'Regular', priceModifier: 0, sortOrder: 0 }],
            required: false,
          },
        ],
      }),
    )
  })

  it('supports negative, zero, and positive integer priceModifier values, Required toggle, and option/group removal', async () => {
    await renderVariants()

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

    // Delete middle option ("Regular")
    await page.getByRole('button', { name: 'Delete option 2 from Size' }).click()

    // Add second group then remove first group
    await page.getByRole('button', { name: 'Add variant' }).click()
    await page.getByLabelText('Variant name').nth(1).fill('Ice Level')
    await page.getByLabelText('Option').nth(2).fill('Normal Ice')
    await page.getByRole('button', { name: 'Remove variant Size' }).click()

    await page.getByRole('button', { name: 'Save variants' }).click()

    expect(createProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        variants: [
          {
            name: 'Ice Level',
            options: [{ label: 'Normal Ice', priceModifier: 0, sortOrder: 0 }],
            required: false,
          },
        ],
      }),
    )
  })

  it('preserves sibling in-progress Price modifier drafts when removing a variant or deleting an option and clears draft on blur', async () => {
    await renderVariants({
      enableUnblurredRemovalControls: true,
      initialVariants: [
        {
          name: 'Size',
          required: false,
          options: [
            { label: 'Small', priceModifier: 0, sortOrder: 0 },
            { label: 'Large', priceModifier: 5000, sortOrder: 1 },
          ],
        },
        {
          name: 'Sweetness',
          options: [{ label: 'Less Sugar', priceModifier: 0, sortOrder: 0 }],
          required: false,
        },
      ],
    })

    const sweetnessPriceInput = page.getByLabelText('Price modifier').nth(2)
    await userEvent.clear(sweetnessPriceInput)
    await userEvent.type(sweetnessPriceInput, '-')
    await expect.element(sweetnessPriceInput).toHaveValue('-')

    // Removing sibling option and variant without blurring Sweetness preserves raw '-' draft
    await page.getByRole('button', { name: 'Remove first option keeping focus' }).click()
    await expect.element(page.getByLabelText('Price modifier').nth(1)).toHaveValue('-')
    expect(page.getByRole('alert').query()).toBeNull()

    await page.getByRole('button', { name: 'Remove first variant keeping focus' }).click()
    await expect.element(page.getByLabelText('Price modifier').nth(0)).toHaveValue('-')
    expect(page.getByRole('alert').query()).toBeNull()
    // Blurring an incomplete '-' draft normalizes back to persisted integer '0'
    await page.getByLabelText('Variant name').click()
    await expect.element(page.getByLabelText('Price modifier').nth(0)).toHaveValue('0')

    // Clicking Delete/Remove UI buttons preserves sibling '-5000' value
    await userEvent.clear(page.getByLabelText('Price modifier').nth(0))
    await userEvent.type(page.getByLabelText('Price modifier').nth(0), '-5000')
    await page.getByRole('button', { name: 'Add variant' }).click()
    await page.getByLabelText('Variant name').nth(1).fill('Ice')
    await page.getByRole('button', { name: 'Add option' }).nth(1).click()
    await page.getByRole('button', { name: 'Delete option 1 from Ice' }).click()
    await expect.element(page.getByLabelText('Price modifier').nth(0)).toHaveValue('-5000')
    await page.getByRole('button', { name: 'Remove variant Ice' }).click()
    await expect.element(page.getByLabelText('Price modifier').nth(0)).toHaveValue('-5000')
  })

  it('does not flash premature errors on shifted untouched siblings when deleting an invalid first variant', async () => {
    await renderVariants({
      initialVariants: [
        {
          name: 'Size',
          options: [{ label: 'Small', priceModifier: 0, sortOrder: 0 }],
          required: false,
        },
        {
          name: '',
          options: [{ label: '', priceModifier: 0, sortOrder: 0 }],
          required: false,
        },
      ],
    })

    await page.getByLabelText('Variant name').nth(0).fill('Size Updated')
    await page.getByRole('button', { name: 'Remove variant Size Updated' }).click()

    await expect
      .element(page.getByLabelText('Variant name').nth(0))
      .not.toHaveAttribute('aria-invalid', 'true')
    expect(page.getByText('Variant name is required').query()).toBeNull()
    expect(page.getByText('Option label is required').query()).toBeNull()
  })
  it('surfaces inline client and server FieldError messages at exact nested variant and option paths', async () => {
    await renderVariants({
      initialVariants: [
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

    // Client validation on submit
    await page.getByRole('button', { name: 'Save variants' }).click()

    const variantNameInput = page.getByLabelText('Variant name').nth(0)
    await expect.element(variantNameInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(page.getByText('Variant name is required')).toBeVisible()

    const optionInput = page.getByLabelText('Option').nth(0)
    await expect.element(optionInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(page.getByText('Option label is required')).toBeVisible()

    await expect.element(page.getByText('Variant must have at least one option')).toBeVisible()
    expect(createProductAction).not.toHaveBeenCalled()

    // Fix client values, then verify server SafeActionResult dot-to-bracket error mapping
    await variantNameInput.fill('Size')
    await optionInput.fill('Regular')
    await page.getByRole('button', { name: 'Add option' }).nth(1).click()
    await page.getByLabelText('Option').nth(1).fill('Boba')

    const serverResult: ActionResultLike = {
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          'variants.0.name': ['Server variant name conflict'],
          'variants.0.options.0.label': ['Server option label conflict'],
          'variants.0.options.0.priceModifier': ['Server price modifier error'],
          'variants.1.options': ['Server options error'],
        },
      },
    }
    vi.mocked(createProductAction).mockResolvedValueOnce(serverResult as never)
    await page.getByRole('button', { name: 'Save variants' }).click()

    await expect.element(page.getByText('Server variant name conflict')).toBeVisible()
    await expect.element(page.getByText('Server option label conflict')).toBeVisible()
    await expect.element(page.getByText('Server price modifier error')).toBeVisible()
    await expect.element(page.getByText('Server options error')).toBeVisible()
    await expect.element(variantNameInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(optionInput).toHaveAttribute('aria-invalid', 'true')
    const priceInput = page.getByLabelText('Price modifier').nth(0)
    await expect.element(priceInput).toHaveAttribute('aria-invalid', 'true')
    expect(priceInput.element().closest('[data-slot="field"]')).toHaveAttribute(
      'data-invalid',
      'true',
    )
  })
  it('renders localized Indonesian copy cleanly when locale is id', async () => {
    await renderVariants({}, 'id')
    await expect.element(page.getByText('Belum ada varian')).toBeVisible()
    await page.getByRole('button', { name: 'Tambah varian' }).click()
    await expect.element(page.getByLabelText('Nama varian')).toBeVisible()
    await expect.element(page.getByLabelText('Selisih harga')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Geser opsi 1 ke atas' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Geser opsi 1 ke bawah' })).toBeDisabled()
  })

  it('reorders variant options with ArrowUp/ArrowDown via moveValue, preserves in-progress drafts and focus, announces moves, and submits updated sortOrder', async () => {
    await renderVariants({
      initialVariants: [
        {
          name: 'Size',
          required: true,
          options: [
            { label: 'Small', priceModifier: -2000, sortOrder: 0 },
            { label: 'Medium', priceModifier: 0, sortOrder: 1 },
            { label: 'Large', priceModifier: 5000, sortOrder: 2 },
          ],
        },
      ],
    })

    const moveFirstUp = page.getByRole('button', { name: 'Move option 1 up from Size' })
    const moveFirstDown = page.getByRole('button', { name: 'Move option 1 down from Size' })
    const moveThirdDown = page.getByRole('button', { name: 'Move option 3 down from Size' })

    await expect.element(moveFirstUp).toBeDisabled()
    await expect.element(moveFirstDown).toBeEnabled()
    await expect.element(moveThirdDown).toBeDisabled()

    const upRect = (await moveFirstUp.element()).getBoundingClientRect()
    const downRect = (await moveFirstDown.element()).getBoundingClientRect()
    expect(downRect.left - upRect.right).toBeGreaterThanOrEqual(12)

    // Type '-5000' in Medium before moving Large above it
    const mediumPriceInput = page.getByLabelText('Price modifier').nth(1)
    await userEvent.clear(mediumPriceInput)
    await userEvent.type(mediumPriceInput, '-5000')

    // Move option 3 (Large) up to option 2 (non-boundary) -> focus stays on Move option 2 up from Size
    await page.getByRole('button', { name: 'Move option 3 up from Size' }).click()
    await expect
      .element(page.getByRole('button', { name: 'Move option 2 up from Size' }))
      .toHaveFocus()
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Moved option 3 to position 2 of 3 in Size')

    // Moved Medium row (now index 2) preserves its priceModifier '-5000'
    await expect.element(page.getByLabelText('Price modifier').nth(2)).toHaveValue('-5000')
    // Pressing Enter moves Large from option 2 to option 1 (first boundary) and hands focus to Move option 1 down from Size
    await userEvent.keyboard('{Enter}')
    await expect
      .element(page.getByRole('button', { name: 'Move option 1 down from Size' }))
      .toHaveFocus()
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Moved option 2 to position 1 of 3 in Size')

    // Move option 2 (Small) down to option 3 (last boundary) -> hands focus to Move option 3 up from Size
    await page.getByRole('button', { name: 'Move option 2 down from Size' }).click()
    await expect
      .element(page.getByRole('button', { name: 'Move option 3 up from Size' }))
      .toHaveFocus()

    await page.getByRole('button', { name: 'Save variants' }).click()

    expect(createProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        variants: [
          {
            name: 'Size',
            required: true,
            options: [
              { label: 'Large', priceModifier: 5000, sortOrder: 0 },
              { label: 'Medium', priceModifier: -5000, sortOrder: 1 },
              { label: 'Small', priceModifier: -2000, sortOrder: 2 },
            ],
          },
        ],
      }),
    )
  })
})
