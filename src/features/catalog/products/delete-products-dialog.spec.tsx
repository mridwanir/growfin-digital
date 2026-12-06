import { NextIntlClientProvider } from 'next-intl'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { Button } from '@/components/ui/button'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { bulkDeleteProductsAction, deleteProductAction } from '../actions'
import { DeleteProductsDialog } from './delete-products-dialog'

import '@/styles/globals.css'

vi.mock('../actions', () => ({
  bulkDeleteProductsAction: vi.fn(),
  deleteProductAction: vi.fn(),
}))

function renderDialog(
  props: Partial<React.ComponentProps<typeof DeleteProductsDialog>> = {},
  locale: 'id' | 'en' = 'en',
) {
  const messages = getTestMessagesForLocale(locale)
  const onOpenChange = props.onOpenChange ?? vi.fn()
  const onDeleted = props.onDeleted ?? vi.fn()

  const result = render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ catalog: messages.catalog, common: messages.common }}
      timeZone="Asia/Jakarta"
    >
      <DeleteProductsDialog
        open={props.open ?? true}
        products={props.products ?? [{ id: 'prod-1', name: 'Kopi Susu Aren' }]}
        onDeleted={onDeleted}
        onOpenChange={onOpenChange}
      />
    </NextIntlClientProvider>,
  )

  return { onDeleted, onOpenChange, ...result }
}

describe('DeleteProductsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('confirms single product deletion, lists product name, calls deleteProductAction, and invokes onDeleted', async () => {
    vi.mocked(deleteProductAction).mockResolvedValueOnce({
      data: { success: true },
    })

    const { onDeleted, onOpenChange } = renderDialog({
      products: [{ id: 'prod-1', name: 'Kopi Susu Aren' }],
    })

    await expect.element(page.getByRole('alertdialog')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Delete "Kopi Susu Aren"?' }))
      .toBeVisible()
    await expect
      .element(
        page.getByText(
          'This permanently removes this product and its variant options from your catalog and storefront.',
        ),
      )
      .toBeVisible()
    await expect.element(page.getByRole('listitem').getByText('Kopi Susu Aren')).toBeVisible()

    await page.getByRole('button', { name: 'Delete product' }).click()

    expect(deleteProductAction).toHaveBeenCalledWith({ productId: 'prod-1' })
    expect(bulkDeleteProductsAction).not.toHaveBeenCalled()
    expect(onDeleted).toHaveBeenCalledWith(['prod-1'])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('confirms bulk product deletion, renders exact warning copy with count, and calls bulkDeleteProductsAction', async () => {
    vi.mocked(bulkDeleteProductsAction).mockResolvedValueOnce({
      data: { deletedCount: 2 },
    })

    const { onDeleted, onOpenChange } = renderDialog({
      products: [
        { id: 'prod-1', name: 'Kopi Susu Aren' },
        { id: 'prod-2', name: 'Matcha Latte' },
      ],
    })

    await expect.element(page.getByRole('heading', { name: 'Delete 2 products?' })).toBeVisible()
    await expect
      .element(
        page.getByText(
          'This permanently removes 2 selected products and their variant options from your catalog and storefront.',
        ),
      )
      .toBeVisible()
    await expect.element(page.getByText('Kopi Susu Aren')).toBeVisible()
    await expect.element(page.getByText('Matcha Latte')).toBeVisible()

    await page.getByRole('button', { name: 'Delete 2 products' }).click()

    expect(bulkDeleteProductsAction).toHaveBeenCalledWith({ productIds: ['prod-1', 'prod-2'] })
    expect(deleteProductAction).not.toHaveBeenCalled()
    expect(onDeleted).toHaveBeenCalledWith(['prod-1', 'prod-2'])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('displays role=alert error when deletion fails and keeps dialog open', async () => {
    vi.mocked(deleteProductAction).mockResolvedValueOnce({
      serverError: 'Product or tenant not found',
    })

    const { onDeleted, onOpenChange } = renderDialog({
      products: [{ id: 'prod-1', name: 'Kopi Susu Aren' }],
    })

    await page.getByRole('button', { name: 'Delete product' }).click()

    await expect
      .element(page.getByRole('alert').getByText('Product or tenant not found'))
      .toBeVisible()
    expect(onDeleted).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('ignores backdrop clicks, keeps action controls mounted across open transitions and pending failures, and restores focus on cancel', async () => {
    const deferred = Promise.withResolvers<{ serverError: string }>()
    vi.mocked(deleteProductAction).mockReturnValueOnce(deferred.promise)

    function ControlledHarness() {
      const [open, setOpen] = useState(false)
      const [products, setProducts] = useState<Array<{ id: string; name: string }>>([])
      const messages = getTestMessagesForLocale('en')

      return (
        <NextIntlClientProvider
          locale="en"
          messages={{ catalog: messages.catalog, common: messages.common }}
          timeZone="Asia/Jakarta"
        >
          <Button
            onClick={() => {
              setProducts([{ id: 'prod-1', name: 'Kopi Susu Aren' }])
              setOpen(true)
            }}
          >
            Open Delete Dialog
          </Button>
          <DeleteProductsDialog
            open={open}
            products={products}
            onOpenChange={nextOpen => {
              setOpen(nextOpen)
              if (!nextOpen) {
                setProducts([])
              }
            }}
          />
        </NextIntlClientProvider>
      )
    }

    render(<ControlledHarness />)

    const trigger = page.getByRole('button', { name: 'Open Delete Dialog' })
    await trigger.click()

    const alertDialog = page.getByRole('alertdialog')
    await expect.element(alertDialog).toBeVisible()

    // Backdrop click must not close AlertDialog
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]') as HTMLElement
    expect(overlay).not.toBeNull()
    overlay.click()
    await expect.element(alertDialog).toBeVisible()

    // Pending deletion keeps action button mounted and focused (no drop to <body>)
    const confirmBtn = page.getByRole('button', { name: 'Delete product' })
    await confirmBtn.click()
    await expect.element(page.getByRole('button', { name: 'Deleting...' })).toBeVisible()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.getAttribute('data-slot')).toBe('alert-dialog-action')

    deferred.resolve({ serverError: 'Delete failed' })
    await expect.element(page.getByRole('alert').getByText('Delete failed')).toBeVisible()
    expect(document.activeElement).not.toBe(document.body)

    // Escape closes and restores focus to trigger even when products resets to []
    await userEvent.keyboard('{Escape}')
    await expect.element(alertDialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  })
})
