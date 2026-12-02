import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { Button } from './button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet'

import '@/styles/globals.css'

describe('Dialog and Sheet', () => {
  it('opens Dialog with scrim backdrop, dividers, overscroll-contain body, 44px close target, focus trap, Escape dismissal, and focus restoration', async () => {
    render(
      <div className="bg-page p-6">
        <Dialog>
          <DialogTrigger render={<Button variant="default" />}>Buka Dialog</DialogTrigger>
          <DialogContent closeLabel="Tutup dialog" data-testid="dialog-content">
            <DialogHeader data-testid="dialog-header">
              <DialogTitle>Edit Produk</DialogTitle>
              <DialogDescription>Perbarui detail produk Anda.</DialogDescription>
            </DialogHeader>
            <DialogBody data-testid="dialog-body">
              <label className="flex flex-col gap-1">
                <span>Nama Produk</span>
                <input className="border-control rounded-md border px-3 py-2" type="text" />
              </label>
            </DialogBody>
            <DialogFooter data-testid="dialog-footer">
              <Button variant="default">Simpan</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>,
    )

    const trigger = page.getByRole('button', { name: 'Buka Dialog' })
    await expect.element(trigger).toBeVisible()
    await trigger.click()

    const dialog = page.getByRole('dialog')
    const header = page.getByTestId('dialog-header')
    const body = page.getByTestId('dialog-body')
    const footer = page.getByTestId('dialog-footer')
    const closeBtn = page.getByRole('button', { name: 'Tutup dialog' })

    await expect.element(dialog).toBeVisible()
    await expect
      .element(dialog)
      .toHaveClass('bg-raised', 'rounded-lg', 'border-subtle', 'shadow-floating')
    await expect.element(header).toHaveClass('border-b', 'border-separator')
    await expect.element(footer).toHaveClass('border-t', 'border-separator')
    await expect.element(body).toHaveClass('overscroll-contain')

    const backdrop = document.querySelector('[data-slot="dialog-overlay"]')
    expect(backdrop).not.toBeNull()
    expect(backdrop?.className).toContain('bg-scrim')

    expect(window.getComputedStyle(body.element()).overscrollBehavior).toBe('contain')

    await vi.waitFor(() => {
      const closeRect = closeBtn.element().getBoundingClientRect()
      expect(closeRect.width).toBe(36)
      expect(closeRect.height).toBe(36)
    })
    const closeAfter = window.getComputedStyle(closeBtn.element(), '::after')
    expect(Number.parseFloat(closeAfter.width)).toBe(44)
    expect(Number.parseFloat(closeAfter.height)).toBe(44)

    // Focus stays inside dialog across Tab cycling
    const input = page.getByLabelText('Nama Produk')
    const saveBtn = page.getByRole('button', { name: 'Simpan' })
    await expect.element(input).toHaveFocus()
    await userEvent.tab()
    await expect.element(saveBtn).toHaveFocus()
    await userEvent.tab()
    await expect.element(closeBtn).toHaveFocus()
    await userEvent.tab()
    await expect.element(input).toHaveFocus()

    // Escape closes and restores focus to trigger
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  })

  it('opens Sheet with scrim backdrop, dividers, overscroll-contain body, 44px close target, Escape dismissal, and focus restoration', async () => {
    render(
      <div className="bg-page p-6">
        <Sheet>
          <SheetTrigger render={<Button variant="outline" />}>Buka Keranjang</SheetTrigger>
          <SheetContent closeLabel="Tutup keranjang" data-testid="sheet-content">
            <SheetHeader data-testid="sheet-header">
              <SheetTitle>Keranjang Belanja</SheetTitle>
              <SheetDescription>Ringkasan pesanan Anda.</SheetDescription>
            </SheetHeader>
            <SheetBody data-testid="sheet-body">
              <p>Kopi Susu x1</p>
            </SheetBody>
            <SheetFooter data-testid="sheet-footer">
              <Button variant="default">Checkout</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>,
    )

    const trigger = page.getByRole('button', { name: 'Buka Keranjang' })
    await trigger.click()

    const dialog = page.getByRole('dialog')
    const header = page.getByTestId('sheet-header')
    const body = page.getByTestId('sheet-body')
    const footer = page.getByTestId('sheet-footer')
    const closeBtn = page.getByRole('button', { name: 'Tutup keranjang' })

    await expect.element(dialog).toBeVisible()
    await expect.element(dialog).toHaveClass('bg-raised', 'border-subtle', 'shadow-floating')
    await expect.element(header).toHaveClass('border-b', 'border-separator')
    await expect.element(footer).toHaveClass('border-t', 'border-separator')
    await expect.element(body).toHaveClass('overscroll-contain')

    const backdrop = document.querySelector('[data-slot="sheet-overlay"]')
    expect(backdrop).not.toBeNull()
    expect(backdrop?.className).toContain('bg-scrim')

    expect(window.getComputedStyle(body.element()).overscrollBehavior).toBe('contain')

    const closeRect = closeBtn.element().getBoundingClientRect()
    expect(closeRect.width).toBe(36)
    expect(closeRect.height).toBe(36)
    const closeAfter = window.getComputedStyle(closeBtn.element(), '::after')
    expect(Number.parseFloat(closeAfter.width)).toBe(44)
    expect(Number.parseFloat(closeAfter.height)).toBe(44)

    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  })
})
