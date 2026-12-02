import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { Button } from './button'
import { createToastManager, Toaster } from './toast'

import '@/styles/globals.css'

describe('Toast', () => {
  it('renders toast notifications via toastManager with FigCraft tokens, action button, and 44px close hit target', async () => {
    const manager = createToastManager()
    const onUndo = vi.fn()

    render(
      <div className="bg-page p-6">
        <Toaster toastManager={manager}>
          <Button
            onClick={() =>
              manager.add({
                type: 'success',
                description: 'Produk berhasil diarsipkan.',
                timeout: 0,
                title: 'Produk diarsipkan',
                actionProps: {
                  children: 'Urungkan',
                  onClick: onUndo,
                },
              })
            }
          >
            Tampilkan Notifikasi
          </Button>
        </Toaster>
      </div>,
    )

    const trigger = page.getByRole('button', { name: 'Tampilkan Notifikasi' })
    await expect.element(trigger).toBeVisible()
    await trigger.click()

    const title = page.getByText('Produk diarsipkan')
    const description = page.getByText('Produk berhasil diarsipkan.')
    const actionBtn = page.getByRole('button', { name: 'Urungkan' })
    const closeBtn = page.getByRole('button', { name: 'Close toast' })

    await expect.element(title).toBeVisible()
    await expect.element(description).toBeVisible()
    await expect.element(actionBtn).toBeVisible()
    await title.hover()
    await expect.element(closeBtn).toBeVisible()

    const toastEl = document.querySelector('[data-slot="toast"]')
    expect(toastEl).not.toBeNull()
    expect(toastEl?.className).toContain('bg-raised')
    expect(toastEl?.className).toContain('text-body')
    expect(toastEl?.className).toContain('border-subtle')
    expect(toastEl?.className).toContain('shadow-floating')

    const closeAfter = window.getComputedStyle(closeBtn.element(), '::after')
    expect(Number.parseFloat(closeAfter.width)).toBe(44)
    expect(Number.parseFloat(closeAfter.height)).toBe(44)

    await actionBtn.click()
    expect(onUndo).toHaveBeenCalledTimes(1)

    await closeBtn.click()
    await expect.element(title).not.toBeInTheDocument()
  })
})
