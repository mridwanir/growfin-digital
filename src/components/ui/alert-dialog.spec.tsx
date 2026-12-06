import { Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog'
import { Button } from './button'

import '@/styles/globals.css'

describe('AlertDialog', () => {
  it('opens with alertdialog role, FigCraft tokens, media slot, keyboard navigation, and focus restoration on cancel', async () => {
    const onConfirm = vi.fn()

    render(
      <div className="bg-page p-6">
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="destructive" />}>
            Hapus Produk
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogMedia>
                <Trash2Icon aria-hidden="true" />
              </AlertDialogMedia>
              <AlertDialogTitle>Hapus produk ini?</AlertDialogTitle>
              <AlertDialogDescription>
                Tindakan ini tidak dapat dibatalkan setelah dikonfirmasi.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter data-testid="alert-dialog-footer">
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={onConfirm}>
                Ya, Hapus
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>,
    )

    const trigger = page.getByRole('button', { name: 'Hapus Produk' })
    await expect.element(trigger).toBeVisible()
    await trigger.click()

    const dialog = page.getByRole('alertdialog')
    const footer = page.getByTestId('alert-dialog-footer')
    const cancelBtn = page.getByRole('button', { name: 'Batal' })
    const confirmBtn = page.getByRole('button', { name: 'Ya, Hapus' })

    await expect.element(dialog).toBeVisible()
    await expect
      .element(dialog)
      .toHaveClass('bg-raised', 'text-body', 'border-subtle', 'shadow-floating', 'rounded-lg')
    await expect.element(footer).toHaveClass('bg-sunken', 'border-separator', 'border-t')

    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]')
    expect(overlay).not.toBeNull()
    expect(overlay?.className).toContain('bg-scrim')

    await expect.element(cancelBtn).toHaveFocus()
    await userEvent.tab()
    await expect.element(confirmBtn).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()

    await trigger.click()
    await page.getByRole('button', { name: 'Ya, Hapus' }).click()
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('ignores backdrop clicks and retains focus on focusableWhenDisabled action controls during async transitions', async () => {
    function AsyncAlertDialogHarness() {
      const [open, setOpen] = useState(false)
      const [pending, setPending] = useState(false)

      return (
        <AlertDialog open={open} onOpenChange={nextOpen => !pending && setOpen(nextOpen)}>
          <AlertDialogTrigger render={<Button variant="destructive" />}>
            Open Delete
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirm deletion</AlertDialogTitle>
              <AlertDialogDescription>Action stays mounted while pending.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                focusableWhenDisabled
                disabled={pending}
                variant="destructive"
                onClick={() => setPending(true)}
              >
                {pending ? 'Deleting...' : 'Confirm'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )
    }

    render(<AsyncAlertDialogHarness />)

    const trigger = page.getByRole('button', { name: 'Open Delete' })
    await trigger.click()

    const dialog = page.getByRole('alertdialog')
    await expect.element(dialog).toBeVisible()

    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]') as HTMLElement
    expect(overlay).not.toBeNull()
    overlay.click()
    await expect.element(dialog).toBeVisible()

    const confirmBtn = page.getByRole('button', { name: 'Confirm' })
    await confirmBtn.click()
    await expect.element(page.getByRole('button', { name: 'Deleting...' })).toBeVisible()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.getAttribute('data-slot')).toBe('alert-dialog-action')
  })
})
