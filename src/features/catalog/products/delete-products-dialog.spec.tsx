import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { getMessagesForLocale } from '@/lib/i18n/messages'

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
  const messages = getMessagesForLocale(locale)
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
      success: true,
    })

    const { onDeleted, onOpenChange } = renderDialog({
      products: [{ id: 'prod-1', name: 'Kopi Susu Aren' }],
    })

    await expect.element(page.getByRole('dialog')).toBeVisible()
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

    expect(deleteProductAction).toHaveBeenCalledWith('prod-1')
    expect(bulkDeleteProductsAction).not.toHaveBeenCalled()
    expect(onDeleted).toHaveBeenCalledWith(['prod-1'])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('confirms bulk product deletion, renders exact warning copy with count, and calls bulkDeleteProductsAction', async () => {
    vi.mocked(bulkDeleteProductsAction).mockResolvedValueOnce({
      data: { deletedCount: 2 },
      success: true,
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

    expect(bulkDeleteProductsAction).toHaveBeenCalledWith(['prod-1', 'prod-2'])
    expect(deleteProductAction).not.toHaveBeenCalled()
    expect(onDeleted).toHaveBeenCalledWith(['prod-1', 'prod-2'])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('displays role=alert error when deletion fails and keeps dialog open', async () => {
    vi.mocked(deleteProductAction).mockResolvedValueOnce({
      error: 'Product or tenant not found',
      success: false,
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
})
