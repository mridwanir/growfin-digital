import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { Button } from './button'
import { createToastManager, Toaster } from './toast'

import '@/styles/globals.css'

describe('Toast', () => {
  it('renders toast notifications via toastManager with FigCraft tokens, action button, and 44px close hit target', async () => {
    const manager = createToastManager()
    const onUndo = vi.fn()
    const messages = getTestMessagesForLocale('id')

    render(
      <div className="bg-page p-6">
        <Toaster
          closeLabel={messages.common.toast.closeLabel}
          toastManager={manager}
          viewportLabel={messages.common.toast.viewportLabel}
        >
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

    const viewport = page.getByRole('region', { name: messages.common.toast.viewportLabel })
    await expect.element(viewport).toBeInTheDocument()

    const title = page.getByText('Produk diarsipkan')
    const description = page.getByText('Produk berhasil diarsipkan.')
    const actionBtn = page.getByRole('button', { name: 'Urungkan' })
    const closeBtn = page.getByRole('button', { name: messages.common.toast.closeLabel })

    await expect.element(title).toBeVisible()
    await expect.element(description).toBeVisible()
    await expect.element(actionBtn).toBeVisible()

    // ToastClose must stay accessible without aria-hidden even before hover/expansion
    expect(closeBtn.element().getAttribute('aria-hidden')).toBeNull()

    await title.hover()
    await expect.element(closeBtn).toBeVisible()

    const toastEl = document.querySelector('[data-slot="toast"]')
    expect(toastEl).not.toBeNull()
    expect(toastEl?.getAttribute('tabindex')).toBe('-1')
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

  it('sets tabIndex=-1 on high-priority ToastRoot and avoids aria-hidden-focus violations with localized English labels', async () => {
    const manager = createToastManager()
    const messages = getTestMessagesForLocale('en')

    render(
      <div className="bg-page p-6">
        <Toaster
          closeLabel={messages.common.toast.closeLabel}
          toastManager={manager}
          viewportLabel={messages.common.toast.viewportLabel}
        >
          <Button
            onClick={() =>
              manager.add({
                type: 'error',
                description: 'Could not save changes.',
                priority: 'high',
                timeout: 0,
                title: 'Save failed',
              })
            }
          >
            Trigger High Priority
          </Button>
        </Toaster>
      </div>,
    )

    await page.getByRole('button', { name: 'Trigger High Priority' }).click()

    const viewport = page.getByRole('region', { name: messages.common.toast.viewportLabel })
    await expect.element(viewport).toBeInTheDocument()

    const closeBtn = page.getByRole('button', { name: messages.common.toast.closeLabel })
    await expect.element(closeBtn).toBeInTheDocument()
    expect(closeBtn.element().getAttribute('aria-hidden')).toBeNull()

    const toastEl = document.querySelector('[data-slot="toast"]')
    expect(toastEl).not.toBeNull()
    expect(toastEl?.getAttribute('tabindex')).toBe('-1')
    expect(toastEl?.getAttribute('aria-hidden')).toBeNull()

    // No focusable elements inside aria-hidden="true"
    const hiddenFocusables = document.querySelectorAll(
      '[aria-hidden="true"] button, [aria-hidden="true"] a[href], [aria-hidden="true"] input, [aria-hidden="true"] [tabindex]:not([tabindex="-1"])',
    )
    expect(hiddenFocusables).toHaveLength(0)
  })
})
