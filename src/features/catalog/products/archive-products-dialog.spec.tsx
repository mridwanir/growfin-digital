import { NextIntlClientProvider } from 'next-intl'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { Button } from '@/components/ui/button'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { archiveProductsAction } from '../actions'
import { ArchiveProductsDialog } from './archive-products-dialog'

import '@/styles/globals.css'

vi.mock('../actions', () => ({
  archiveProductsAction: vi.fn(),
}))

function renderDialog(
  props: Partial<React.ComponentProps<typeof ArchiveProductsDialog>> = {},
  locale: 'id' | 'en' = 'en',
) {
  const messages = getTestMessagesForLocale(locale)
  const onOpenChange = props.onOpenChange ?? vi.fn()
  const onArchived = props.onArchived ?? vi.fn()

  const result = render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ catalog: messages.catalog, common: messages.common }}
      timeZone="Asia/Jakarta"
    >
      <ArchiveProductsDialog
        open={props.open ?? true}
        products={props.products ?? [{ id: 'prod-1', name: 'Kopi Susu Aren' }]}
        onArchived={onArchived}
        onOpenChange={onOpenChange}
      />
    </NextIntlClientProvider>,
  )

  return { onArchived, onOpenChange, ...result }
}

describe('ArchiveProductsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('confirms single product archiving, lists product name, calls archiveProductsAction, and invokes onArchived', async () => {
    vi.mocked(archiveProductsAction).mockResolvedValueOnce({
      data: { updatedCount: 1 },
    })

    const { onArchived, onOpenChange } = renderDialog({
      products: [{ id: 'prod-1', name: 'Kopi Susu Aren' }],
    })

    await expect.element(page.getByRole('alertdialog')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Archive "Kopi Susu Aren"?' }))
      .toBeVisible()
    await expect
      .element(
        page.getByText(
          'This product will be hidden from your storefront and stop counting toward your plan limit. Its images and variants are kept, and you can restore it anytime.',
        ),
      )
      .toBeVisible()
    await expect.element(page.getByRole('listitem').getByText('Kopi Susu Aren')).toBeVisible()

    await page.getByRole('button', { name: 'Archive product' }).click()

    expect(archiveProductsAction).toHaveBeenCalledWith({ productIds: ['prod-1'] })
    expect(onArchived).toHaveBeenCalledWith(['prod-1'])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('confirms bulk product archiving, renders exact warning copy with count, and calls archiveProductsAction', async () => {
    vi.mocked(archiveProductsAction).mockResolvedValueOnce({
      data: { updatedCount: 2 },
    })

    const { onArchived, onOpenChange } = renderDialog({
      products: [
        { id: 'prod-1', name: 'Kopi Susu Aren' },
        { id: 'prod-2', name: 'Matcha Latte' },
      ],
    })

    await expect.element(page.getByRole('heading', { name: 'Archive 2 products?' })).toBeVisible()
    await expect
      .element(
        page.getByText(
          '2 selected products will be hidden from your storefront and stop counting toward your plan limit. Their images and variants are kept, and you can restore them anytime.',
        ),
      )
      .toBeVisible()
    await expect.element(page.getByText('Kopi Susu Aren')).toBeVisible()
    await expect.element(page.getByText('Matcha Latte')).toBeVisible()

    await page.getByRole('button', { name: 'Archive 2 products' }).click()

    expect(archiveProductsAction).toHaveBeenCalledWith({ productIds: ['prod-1', 'prod-2'] })
    expect(onArchived).toHaveBeenCalledWith(['prod-1', 'prod-2'])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('displays role=alert error when archiving fails and keeps dialog open', async () => {
    vi.mocked(archiveProductsAction).mockResolvedValueOnce({
      serverError: 'Product or tenant not found',
    })

    const { onArchived, onOpenChange } = renderDialog({
      products: [{ id: 'prod-1', name: 'Kopi Susu Aren' }],
    })

    await page.getByRole('button', { name: 'Archive product' }).click()

    await expect
      .element(page.getByRole('alert').getByText('Product or tenant not found'))
      .toBeVisible()
    expect(onArchived).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('ignores backdrop clicks, keeps action controls mounted across open transitions and pending failures, and restores focus on cancel', async () => {
    const deferred = Promise.withResolvers<{ serverError: string }>()
    vi.mocked(archiveProductsAction).mockReturnValueOnce(deferred.promise)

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
          <ArchiveProductsDialog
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

    // Pending archiving keeps action button mounted and focused (no drop to <body>)
    const confirmBtn = page.getByRole('button', { name: 'Archive product' })
    await confirmBtn.click()
    await expect.element(page.getByRole('button', { name: 'Archiving...' })).toBeVisible()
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
