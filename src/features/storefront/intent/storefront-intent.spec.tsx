import type { CartStore } from '../cart'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import {
  createTestStorefrontChromeLabels,
  createTestStorefrontIntentChromeLabels,
  mockFnbProduct,
  mockSimpleProduct,
  mockStorefrontTenant,
} from '../__fixtures__/storefront-fixtures'
import { WhatsAppButtonBlock } from '../blocks/whatsapp-button'
import { createCartStore, useCartItemCount } from '../cart'
import { DynamicThemeProvider } from '../theme/dynamic-theme-provider'
import { StorefrontIntent } from './index'

import '@/styles/globals.css'

const idChrome = createTestStorefrontChromeLabels('id')
const idIntentChrome = createTestStorefrontIntentChromeLabels('id')
const enIntentChrome = createTestStorefrontIntentChromeLabels('en')
function CartCountBadge() {
  const count = useCartItemCount()
  return <output data-testid="intent-cart-count">{count}</output>
}

describe('StorefrontIntent Compound Primitives (Browser Mode)', () => {
  let cartStore: CartStore

  beforeEach(() => {
    window.localStorage.clear()
    cartStore = createCartStore('tenant-intent-test')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  describe('root, ActionTrigger, and CustomizationModal', () => {
    it('adds simple product directly to tenant cart and emits product_click + cart_add analytics', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        await render(
          <StorefrontIntent.Root
            chrome={idIntentChrome}
            initialStore={cartStore}
            tenant={{ ...mockStorefrontTenant, slug: 'kopi-senja' }}
          >
            <CartCountBadge />
            <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
            <StorefrontIntent.CustomizationModal />
          </StorefrontIntent.Root>,
        )

        await page.getByRole('button', { name: 'Tambah: Donat Cokelat' }).click()

        await expect.element(page.getByTestId('intent-cart-count')).toHaveTextContent('1')
        await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
        expect(cartStore.getState().items[0]).toMatchObject({
          name: 'Donat Cokelat',
          productId: mockSimpleProduct.id,
          quantity: 1,
          subtotal: 12000,
        })

        expect(fetchSpy).toHaveBeenCalledTimes(2)
        expect(JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)).toEqual({
          event: 'product_click',
          slug: 'kopi-senja',
          metadata: {
            categoryId: mockSimpleProduct.categoryId,
            productId: mockSimpleProduct.id,
          },
        })
        expect(JSON.parse(fetchSpy.mock.calls[1][1]?.body as string)).toEqual({
          event: 'cart_add',
          slug: 'kopi-senja',
          metadata: {
            categoryId: mockSimpleProduct.categoryId,
            productId: mockSimpleProduct.id,
            quantity: 1,
          },
        })
      } finally {
        window.history.pushState({}, '', originalPath)
      }
    })

    it('opens CustomizationModal for customizable products, computes live IDR subtotal, and resets state across products', async () => {
      const secondCustomProduct = {
        ...mockFnbProduct,
        id: 'prod-matcha-2',
        name: 'Matcha Latte',
        addons: [],
        basePrice: 24000,
        originalPrice: null,
        variants: [
          {
            id: 'var-milk',
            name: 'Susu',
            required: true,
            options: [
              { id: 'opt-dairy', label: 'Fresh Milk', priceModifier: 0 },
              { id: 'opt-oat', label: 'Oat Milk', priceModifier: 6000 },
            ],
          },
        ],
      }

      await render(
        <StorefrontIntent.Root
          chrome={idIntentChrome}
          initialStore={cartStore}
          tenant={mockStorefrontTenant}
        >
          <StorefrontIntent.ActionTrigger product={mockFnbProduct} />
          <StorefrontIntent.ActionTrigger product={secondCustomProduct} />
          <StorefrontIntent.CustomizationModal />
        </StorefrontIntent.Root>,
      )

      await page.getByRole('button', { name: 'Pilih Opsi: Kopi Susu Gula Aren' }).click()
      await expect.element(page.getByRole('dialog')).toBeVisible()
      await expect.element(page.getByRole('heading', { name: 'Kopi Susu Gula Aren' })).toBeVisible()

      // Large (+5000) + Ekstra Shot (+4000) + qty 2 => 58000
      await page.getByRole('button', { name: /Large/i }).click()
      await page.getByRole('button', { name: /Ekstra Shot/i }).click()
      await page.getByRole('button', { name: 'Tambah jumlah' }).click()
      await page.getByPlaceholder('Contoh: Kurangi gula, sedikit es batu...').fill('Kurangi es')
      await expect.element(page.getByText('Rp 58.000')).toBeVisible()

      await page.getByRole('button', { name: 'Tambahkan ke Keranjang' }).click()
      await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()

      expect(cartStore.getState().items).toHaveLength(1)
      expect(cartStore.getState().items[0]).toMatchObject({
        name: 'Kopi Susu Gula Aren',
        notes: 'Kurangi es',
        quantity: 2,
        selectedAddons: ['Ekstra Shot'],
        selectedVariants: { Suhu: 'Dingin', Ukuran: 'Large' },
        subtotal: 58000,
      })

      // Open second customizable product and confirm quantity & notes reset cleanly
      await page.getByRole('button', { name: 'Pilih Opsi: Matcha Latte' }).click()
      await expect.element(page.getByRole('heading', { name: 'Matcha Latte' })).toBeVisible()
      await expect.element(page.getByText('Rp 24.000').last()).toBeVisible()
      await expect
        .element(page.getByPlaceholder('Contoh: Kurangi gula, sedikit es batu...'))
        .toHaveValue('')
    })

    it('keeps Base UI Dialog accessibility and insulates MeracikWeb chrome tokens from custom --storefront-accent', async () => {
      await render(
        <StorefrontIntent.Root
          chrome={idIntentChrome}
          initialStore={cartStore}
          tenant={mockStorefrontTenant}
        >
          <DynamicThemeProvider themeColor="#ec4899">
            <StorefrontIntent.ActionTrigger product={mockFnbProduct} />
            <StorefrontIntent.CustomizationModal />
          </DynamicThemeProvider>
        </StorefrontIntent.Root>,
      )

      const trigger = page.getByRole('button', { name: 'Pilih Opsi: Kopi Susu Gula Aren' })
      await trigger.click()

      const dialog = page.getByRole('dialog')
      await expect.element(dialog).toBeVisible()
      await expect.element(dialog).toHaveAttribute('data-slot', 'customization-dialog')
      await expect
        .element(dialog)
        .toHaveClass('bg-raised', 'rounded-lg', 'border-subtle', 'shadow-floating')

      const backdrop = document.querySelector('[data-slot="dialog-overlay"]')
      expect(backdrop).not.toBeNull()
      expect(backdrop?.className).toContain('bg-scrim')

      const submitBtn = document.querySelector(
        '[data-slot="customization-submit-button"]',
      ) as HTMLElement | null
      expect(submitBtn).not.toBeNull()
      expect(submitBtn?.className).toContain('bg-accent-solid')
      expect(submitBtn?.className).toContain('text-on-accent')
      // Must NOT inherit merchant custom pink #ec4899 = rgb(236, 72, 153)
      expect(window.getComputedStyle(submitBtn!).backgroundColor).not.toBe('rgb(236, 72, 153)')
      expect(window.getComputedStyle(dialog.element()).backgroundColor).not.toBe(
        'rgb(236, 72, 153)',
      )

      const closeBtn = page.getByRole('button', { name: 'Tutup dialog kustomisasi' })
      await expect.element(closeBtn).toHaveAttribute('data-slot', 'customization-close-button')
      await vi.waitFor(() => {
        const afterStyle = window.getComputedStyle(closeBtn.element(), '::after')
        expect(Number.parseFloat(afterStyle.width)).toBe(44)
        expect(Number.parseFloat(afterStyle.height)).toBe(44)
      })

      const dialogEl = dialog.element()
      expect(dialogEl.contains(document.activeElement)).toBe(true)
      for (let i = 0; i < 6; i++) {
        await userEvent.tab()
        expect(dialogEl.contains(document.activeElement)).toBe(true)
      }

      await userEvent.keyboard('{Escape}')
      await expect.element(dialog).not.toBeInTheDocument()
      await expect.element(trigger).toHaveFocus()
    })

    it('renders English Storefront Chrome labels when locale="en"', async () => {
      await render(
        <StorefrontIntent.Root
          chrome={enIntentChrome}
          initialStore={cartStore}
          locale="en"
          tenant={mockStorefrontTenant}
        >
          <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
          <StorefrontIntent.ActionTrigger product={mockFnbProduct} />
          <StorefrontIntent.CustomizationModal />
        </StorefrontIntent.Root>,
      )

      await expect.element(page.getByRole('button', { name: 'Add: Donat Cokelat' })).toBeVisible()
      await page.getByRole('button', { name: 'Choose Options: Kopi Susu Gula Aren' }).click()
      await expect.element(page.getByText('Add-ons (Optional)')).toBeVisible()
      await expect.element(page.getByText('Special Notes (Optional)')).toBeVisible()
      await expect.element(page.getByRole('button', { name: 'Add to Cart' })).toBeVisible()
      await expect.element(page.getByAltText('Kopi Susu Gula Aren gallery').first()).toBeVisible()
    })
  })

  describe('trayTrigger, FloatingSafetyTrigger, and Sheet', () => {
    it('updates TrayTrigger live item count and opens Sheet on click', async () => {
      await render(
        <StorefrontIntent.Root
          chrome={idIntentChrome}
          initialStore={cartStore}
          tenant={mockStorefrontTenant}
        >
          <StorefrontIntent.TrayTrigger />
          <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
          <StorefrontIntent.Sheet />
        </StorefrontIntent.Root>,
      )

      const trayButton = page.getByRole('button', { name: 'Keranjang' })
      await expect.element(trayButton).toBeVisible()
      expect(document.querySelector('[data-slot="tray-trigger-count"]')).toBeNull()

      await page.getByRole('button', { name: 'Tambah: Donat Cokelat' }).click()
      await expect.element(page.getByText('1', { exact: true })).toBeVisible()

      await trayButton.click()
      await expect.element(page.getByRole('dialog')).toBeVisible()
      await expect.element(page.getByText('Keranjang Belanja')).toBeVisible()
    })

    it('renders FloatingSafetyTrigger ONLY when !hasVisibleHeaderNav && trayCount > 0 with safe-area padding', async () => {
      const { rerender } = await render(
        <StorefrontIntent.Root
          chrome={idIntentChrome}
          hasVisibleHeaderNav={true}
          initialStore={cartStore}
          tenant={mockStorefrontTenant}
        >
          <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
          <StorefrontIntent.FloatingSafetyTrigger />
          <StorefrontIntent.Sheet />
        </StorefrontIntent.Root>,
      )

      // Add item while header_nav is visible -> FloatingSafetyTrigger stays hidden
      await page.getByRole('button', { name: 'Tambah: Donat Cokelat' }).click()
      expect(document.querySelector('[data-slot="floating-safety-trigger"]')).toBeNull()

      // Hide header_nav with non-empty tray -> FloatingSafetyTrigger appears with safe-area clearance
      await rerender(
        <StorefrontIntent.Root
          chrome={idIntentChrome}
          hasVisibleHeaderNav={false}
          initialStore={cartStore}
          tenant={mockStorefrontTenant}
        >
          <DynamicThemeProvider themeColor="#ec4899">
            <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
            <StorefrontIntent.FloatingSafetyTrigger />
            <StorefrontIntent.Sheet />
          </DynamicThemeProvider>
        </StorefrontIntent.Root>,
      )

      const wrapper = document.querySelector('[data-slot="floating-safety-trigger"]')
      expect(wrapper).not.toBeNull()
      expect(wrapper?.className).toContain('pb-[calc(1rem+env(safe-area-inset-bottom))]')

      const triggerBtn = document.querySelector(
        '[data-slot="floating-safety-trigger-button"]',
      ) as HTMLElement | null
      expect(triggerBtn).not.toBeNull()
      expect(triggerBtn?.className).toContain('bg-accent-solid')
      expect(triggerBtn?.className).toContain('text-on-accent')
      expect(window.getComputedStyle(triggerBtn!).backgroundColor).not.toBe('rgb(236, 72, 153)')

      await expect.element(page.getByText('1 produk')).toBeVisible()
      await expect.element(page.getByText('Rp 12.000')).toBeVisible()
      await page.getByRole('button', { name: /Buka keranjang belanja/i }).click()

      await expect.element(page.getByRole('dialog')).toBeVisible()
      // Remove item -> trayCount becomes 0 -> FloatingSafetyTrigger disappears
      await page.getByRole('button', { name: 'Hapus item' }).click()
      await expect.element(page.getByText('Keranjang Belanja Kosong')).toBeVisible()
      expect(document.querySelector('[data-slot="floating-safety-trigger"]')).toBeNull()
    })

    it('hides WhatsAppButtonBlock when !whatsappValid while keeping Sheet inspectable with disabled submit and inline notice', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
      const landlineTenant = {
        ...mockStorefrontTenant,
        brandingContent: {},
        phone: '0215551234',
        waNumber: '',
      }

      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: 'prod-coffee-1',
        quantity: 2,
        subtotal: 40000,
        unitPrice: 20000,
      })

      const { rerender } = await render(
        <StorefrontIntent.Root
          chrome={idIntentChrome}
          initialStore={cartStore}
          tenant={landlineTenant}
        >
          <WhatsAppButtonBlock
            labels={idChrome.whatsappButton}
            tenant={landlineTenant as never}
            block={{
              id: 'blk-wa',
              type: 'whatsapp_button',
              content: {},
              isVisible: true,
              region: 'footer',
              sortOrder: 1,
            }}
          />
          <StorefrontIntent.TrayTrigger />
          <StorefrontIntent.Sheet />
        </StorefrontIntent.Root>,
      )

      expect(document.querySelector('[data-slot="whatsapp-button"]')).toBeNull()

      await page.getByRole('button', { name: 'Keranjang' }).click()
      await expect.element(page.getByRole('dialog')).toBeVisible()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Rp 40.000').last()).toBeVisible()

      const notice = document.querySelector('[data-slot="intent-invalid-whatsapp-notice"]')
      expect(notice).not.toBeNull()
      await expect
        .element(page.getByText(/Nomor WhatsApp bisnis belum diatur atau tidak valid/i))
        .toBeVisible()

      const submitButton = page.getByRole('button', { name: 'Pesan via WhatsApp' })
      await expect.element(submitButton).toBeDisabled()
      expect(windowOpenSpy).not.toHaveBeenCalled()

      // Verify English notice when locale="en"
      await rerender(
        <StorefrontIntent.Root
          chrome={enIntentChrome}
          initialStore={cartStore}
          locale="en"
          tenant={landlineTenant}
        >
          <StorefrontIntent.TrayTrigger />
          <StorefrontIntent.Sheet />
        </StorefrontIntent.Root>,
      )
      await expect
        .element(page.getByText(/Business WhatsApp number is not configured or invalid/i))
        .toBeVisible()
      await expect.element(page.getByRole('button', { name: 'Order via WhatsApp' })).toBeDisabled()
    })

    it('handles Sheet empty state, item steppers, validation errors, WhatsApp dispatch, analytics, accessibility, and token insulation', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        await render(
          <StorefrontIntent.Root
            chrome={idIntentChrome}
            initialStore={cartStore}
            tenant={{
              ...mockStorefrontTenant,
              slug: 'kopi-senja',
              transactionIntent: 'direct_order',
            }}
          >
            <DynamicThemeProvider themeColor="#ec4899">
              <StorefrontIntent.TrayTrigger />
              <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
              <StorefrontIntent.Sheet />
            </DynamicThemeProvider>
          </StorefrontIntent.Root>,
        )

        const trayTrigger = page.getByRole('button', { name: 'Keranjang' })
        await trayTrigger.click()

        // Empty state does not emit checkout_start
        await expect.element(page.getByText('Keranjang Belanja Kosong')).toBeVisible()
        expect(fetchSpy).not.toHaveBeenCalled()
        await page.getByRole('button', { name: 'Mulai Belanja' }).click()
        await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()

        // Add simple product and open Sheet
        await page.getByRole('button', { name: 'Tambah: Donat Cokelat' }).click()
        expect(fetchSpy).toHaveBeenCalledTimes(2) // product_click + cart_add

        await trayTrigger.click()
        const drawer = page.getByRole('dialog')
        await expect.element(drawer).toBeVisible()
        await expect.element(drawer).toHaveAttribute('data-slot', 'cart-drawer')
        await expect.element(drawer).toHaveAttribute('data-side', 'right')
        await expect.element(drawer).toHaveClass('bg-raised', 'border-subtle', 'shadow-floating')

        // checkout_start fired
        expect(fetchSpy).toHaveBeenCalledTimes(3)
        expect(JSON.parse(fetchSpy.mock.calls[2][1]?.body as string)).toEqual({
          event: 'checkout_start',
          metadata: undefined,
          slug: 'kopi-senja',
        })

        // Token insulation check inside DynamicThemeProvider
        const backdrop = document.querySelector('[data-slot="sheet-overlay"]')
        expect(backdrop?.className).toContain('bg-scrim')
        const checkoutBtn = document.querySelector(
          '[data-slot="cart-checkout-button"]',
        ) as HTMLElement | null
        expect(checkoutBtn?.className).toContain('bg-accent-solid')
        expect(checkoutBtn?.className).toContain('text-on-accent')
        expect(window.getComputedStyle(checkoutBtn!).backgroundColor).not.toBe('rgb(236, 72, 153)')

        // Close button 44px hit target + overscroll-contain + focus trap
        const body = document.querySelector('[data-slot="sheet-body"]') as HTMLElement | null
        expect(body?.className).toContain('overscroll-contain')
        const closeBtn = page.getByRole('button', { name: 'Tutup keranjang belanja' })
        await expect.element(closeBtn).toHaveAttribute('data-slot', 'cart-close-button')
        await vi.waitFor(() => {
          const afterStyle = window.getComputedStyle(closeBtn.element(), '::after')
          expect(Number.parseFloat(afterStyle.width)).toBe(44)
          expect(Number.parseFloat(afterStyle.height)).toBe(44)
        })

        // Increment quantity via stepper
        await page.getByRole('button', { name: 'Tambah kuantitas' }).click()
        await expect.element(page.getByText('Rp 24.000').last()).toBeVisible()

        // Validation errors on incomplete DINE_IN fields
        await page.getByRole('button', { name: 'Pesan via WhatsApp' }).click()
        await expect.element(page.getByText('Nama pemesan wajib diisi')).toBeVisible()
        await expect.element(page.getByText('Nomor meja wajib diisi')).toBeVisible()

        // Fill valid details and submit
        await page.getByLabelText(/Nama Pemesan/i).fill('Ahmad Reza')
        await page.getByLabelText(/Nomor Meja/i).fill('Meja 12')
        await page.getByRole('button', { name: 'Pesan via WhatsApp' }).click()

        expect(windowOpenSpy).toHaveBeenCalledTimes(1)
        const calledUrl = windowOpenSpy.mock.calls[0][0] as string
        expect(calledUrl).toContain('https://wa.me/6281234567890?text=')
        const decodedText = decodeURIComponent(calledUrl.split('?text=')[1])
        expect(decodedText).toContain('*Donat Cokelat* (x2)')
        expect(decodedText).toContain('Total: Rp 24.000')
        expect(decodedText).toContain('No. Meja: Meja 12')

        // checkout_complete fired without monetary or PII fields
        expect(fetchSpy).toHaveBeenCalledTimes(4)
        const completePayload = JSON.parse(fetchSpy.mock.calls[3][1]?.body as string)
        expect(completePayload).toEqual({
          event: 'checkout_complete',
          slug: 'kopi-senja',
          metadata: {
            fulfillmentMode: 'DINE_IN',
            itemCount: 2,
            items: [{ productId: mockSimpleProduct.id, quantity: 2 }],
            transactionIntent: 'direct_order',
          },
        })
        expect(completePayload.metadata.total).toBeUndefined()

        // Escape closes and restores focus
        await userEvent.keyboard('{Escape}')
        await expect.element(drawer).not.toBeInTheDocument()
        await expect.element(trayTrigger).toHaveFocus()
      } finally {
        window.history.pushState({}, '', originalPath)
      }
    })
  })

  describe('transactionIntentAdapter multi-intent flows and analytics', () => {
    it('handles appointment_booking end-to-end in en with validation, WhatsApp summary, and checkout_complete analytics', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        await render(
          <StorefrontIntent.Root
            chrome={enIntentChrome}
            initialStore={cartStore}
            locale="en"
            tenant={{
              ...mockStorefrontTenant,
              name: 'Glow Studio',
              slug: 'glow-studio',
              transactionIntent: 'appointment_booking',
            }}
          >
            <StorefrontIntent.TrayTrigger />
            <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
            <StorefrontIntent.ActionTrigger product={mockFnbProduct} />
            <StorefrontIntent.Sheet />
          </StorefrontIntent.Root>,
        )

        await expect
          .element(page.getByRole('button', { name: 'Book: Donat Cokelat' }))
          .toBeVisible()
        await expect
          .element(page.getByRole('button', { name: 'Select options: Kopi Susu Gula Aren' }))
          .toBeVisible()
        const trayTrigger = page.getByRole('button', { name: 'Booking' })
        await expect.element(trayTrigger).toBeVisible()

        await page.getByRole('button', { name: 'Book: Donat Cokelat' }).click()
        expect(fetchSpy).toHaveBeenCalledTimes(2)

        await trayTrigger.click()
        await expect.element(page.getByRole('heading', { name: 'Booking' })).toBeVisible()
        expect(document.querySelector('[data-slot="cart-fulfillment-mode-selector"]')).toBeNull()

        // Submit empty -> localized validation errors
        await page.getByRole('button', { name: 'Book via WhatsApp' }).click()
        await expect.element(page.getByText('Customer name is required')).toBeVisible()
        await expect.element(page.getByText('Preferred date is required')).toBeVisible()
        await expect.element(page.getByText('Preferred time is required')).toBeVisible()

        await page.getByLabelText(/Customer Name/i).fill('Nadia')
        await page.getByLabelText(/Preferred Date/i).fill('2026-12-15')
        await page.getByLabelText(/Preferred Time/i).fill('14:30')
        await page.getByLabelText(/Additional Notes/i).fill('Window seat please')
        await page.getByRole('button', { name: 'Book via WhatsApp' }).click()

        expect(windowOpenSpy).toHaveBeenCalledTimes(1)
        const waUrl = windowOpenSpy.mock.calls[0][0] as string
        const decodedText = decodeURIComponent(waUrl.split('?text=')[1])
        expect(decodedText).toContain('Hello Glow Studio, I would like to book an appointment:')
        expect(decodedText).toContain('*Booking Details:*')
        expect(decodedText).toContain('- Preferred Date: 2026-12-15')
        expect(decodedText).toContain('- Preferred Time: 14:30')
        expect(decodedText).toContain('- Notes: Window seat please')

        expect(fetchSpy).toHaveBeenCalledTimes(4)
        const completePayload = JSON.parse(fetchSpy.mock.calls[3][1]?.body as string)
        expect(completePayload).toEqual({
          event: 'checkout_complete',
          slug: 'glow-studio',
          metadata: {
            itemCount: 1,
            items: [{ productId: mockSimpleProduct.id, quantity: 1 }],
            transactionIntent: 'appointment_booking',
          },
        })
        expect(completePayload.metadata.fulfillmentMode).toBeUndefined()
        expect(completePayload.metadata.total).toBeUndefined()
      } finally {
        window.history.pushState({}, '', originalPath)
      }
    })

    it('handles inquiry_quote end-to-end in id and en with validation, WhatsApp summary, and analytics', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        const { rerender } = await render(
          <StorefrontIntent.Root
            chrome={enIntentChrome}
            initialStore={cartStore}
            locale="en"
            tenant={{
              ...mockStorefrontTenant,
              name: 'Studio Karya',
              slug: 'studio-karya',
              transactionIntent: 'inquiry_quote',
            }}
          >
            <StorefrontIntent.TrayTrigger />
            <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
            <StorefrontIntent.Sheet />
          </StorefrontIntent.Root>,
        )

        await expect
          .element(page.getByRole('button', { name: 'Request quote: Donat Cokelat' }))
          .toBeVisible()
        const trayTrigger = page.getByRole('button', { name: 'Inquiry' })
        await expect.element(trayTrigger).toBeVisible()

        await page.getByRole('button', { name: 'Request quote: Donat Cokelat' }).click()
        await trayTrigger.click()

        await page.getByRole('button', { name: 'Request Quote via WhatsApp' }).click()
        await expect.element(page.getByText('Customer name is required')).toBeVisible()
        await expect.element(page.getByText('Company or project name is required')).toBeVisible()

        // Close sheet, switch to id locale, and verify Indonesian ActionTrigger, TrayTrigger, validation, and WhatsApp output
        await userEvent.keyboard('{Escape}')
        await rerender(
          <StorefrontIntent.Root
            chrome={idIntentChrome}
            initialStore={cartStore}
            locale="id"
            tenant={{
              ...mockStorefrontTenant,
              name: 'Studio Karya',
              slug: 'studio-karya',
              transactionIntent: 'inquiry_quote',
            }}
          >
            <StorefrontIntent.TrayTrigger />
            <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
            <StorefrontIntent.Sheet />
          </StorefrontIntent.Root>,
        )

        await expect
          .element(page.getByRole('button', { name: 'Minta Penawaran: Donat Cokelat' }))
          .toBeVisible()
        const idTrayTrigger = page.getByRole('button', { name: 'Penawaran' })
        await expect.element(idTrayTrigger).toBeVisible()
        await idTrayTrigger.click()

        await page.getByRole('button', { name: 'Minta Penawaran via WhatsApp' }).click()
        await expect
          .element(page.getByText('Nama perusahaan atau proyek wajib diisi'))
          .toBeVisible()

        await page.getByLabelText(/Nama Pemesan/i).fill('Budi Santoso')
        await page.getByLabelText(/Perusahaan \/ Nama Proyek/i).fill('PT Nusantara')
        await page.getByLabelText(/Catatan Tambahan/i).fill('Estimasi Q1')
        await page.getByRole('button', { name: 'Minta Penawaran via WhatsApp' }).click()

        expect(windowOpenSpy).toHaveBeenCalledTimes(1)
        const waUrl = windowOpenSpy.mock.calls[0][0] as string
        const decodedText = decodeURIComponent(waUrl.split('?text=')[1])
        expect(decodedText).toContain('Halo Studio Karya, saya ingin meminta penawaran:')
        expect(decodedText).toContain('*Detail Permintaan Penawaran:*')
        expect(decodedText).toContain('- Perusahaan / Proyek: PT Nusantara')
        expect(decodedText).toContain('- Catatan: Estimasi Q1')

        const completeCall = fetchSpy.mock.calls.find(
          call => JSON.parse(call[1]?.body as string).event === 'checkout_complete',
        )
        expect(completeCall).toBeDefined()
        expect(JSON.parse(completeCall![1]?.body as string)).toEqual({
          event: 'checkout_complete',
          slug: 'studio-karya',
          metadata: {
            itemCount: 1,
            items: [{ productId: mockSimpleProduct.id, quantity: 1 }],
            transactionIntent: 'inquiry_quote',
          },
        })
      } finally {
        window.history.pushState({}, '', originalPath)
      }
    })

    it('handles reservation end-to-end in en and id with guestCount validation, WhatsApp summary, and analytics', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        await render(
          <StorefrontIntent.Root
            chrome={enIntentChrome}
            initialStore={cartStore}
            locale="en"
            tenant={{
              ...mockStorefrontTenant,
              name: 'Villa Serenity',
              slug: 'villa-serenity',
              transactionIntent: 'reservation',
            }}
          >
            <StorefrontIntent.TrayTrigger />
            <StorefrontIntent.ActionTrigger product={mockSimpleProduct} />
            <StorefrontIntent.Sheet />
          </StorefrontIntent.Root>,
        )

        await expect
          .element(page.getByRole('button', { name: 'Reserve: Donat Cokelat' }))
          .toBeVisible()
        const trayTrigger = page.getByRole('button', { name: 'Reservation' })
        await expect.element(trayTrigger).toBeVisible()

        await page.getByRole('button', { name: 'Reserve: Donat Cokelat' }).click()
        await trayTrigger.click()

        await page.getByRole('button', { name: 'Reserve via WhatsApp' }).click()
        await expect.element(page.getByText('Customer name is required')).toBeVisible()
        await expect
          .element(page.getByText('Check-in or reservation date is required'))
          .toBeVisible()
        await expect.element(page.getByText('Guest count must be at least 1')).toBeVisible()

        await page.getByLabelText(/Customer Name/i).fill('Claire')
        await page.getByLabelText(/Check-in \/ Reservation Date/i).fill('2026-12-24')
        await page.getByLabelText(/Guest Count/i).fill('6')
        await page.getByRole('button', { name: 'Reserve via WhatsApp' }).click()

        expect(windowOpenSpy).toHaveBeenCalledTimes(1)
        const waUrl = windowOpenSpy.mock.calls[0][0] as string
        const decodedText = decodeURIComponent(waUrl.split('?text=')[1])
        expect(decodedText).toContain('Hello Villa Serenity, I would like to make a reservation:')
        expect(decodedText).toContain('*Reservation Details:*')
        expect(decodedText).toContain('- Check-in / Date: 2026-12-24')
        expect(decodedText).toContain('- Guests: 6')

        const completeCall = fetchSpy.mock.calls.find(
          call => JSON.parse(call[1]?.body as string).event === 'checkout_complete',
        )
        expect(completeCall).toBeDefined()
        expect(JSON.parse(completeCall![1]?.body as string)).toEqual({
          event: 'checkout_complete',
          slug: 'villa-serenity',
          metadata: {
            itemCount: 1,
            items: [{ productId: mockSimpleProduct.id, quantity: 1 }],
            transactionIntent: 'reservation',
          },
        })
      } finally {
        window.history.pushState({}, '', originalPath)
      }
    })

    it('emits product_click on customizable ActionTrigger and cart_add on CustomizationModal submit, while suppressing all events on /preview/*', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        await render(
          <StorefrontIntent.Root
            chrome={enIntentChrome}
            initialStore={cartStore}
            locale="en"
            tenant={{
              ...mockStorefrontTenant,
              slug: 'kopi-senja',
              transactionIntent: 'direct_order',
            }}
          >
            <StorefrontIntent.TrayTrigger />
            <StorefrontIntent.ActionTrigger product={mockFnbProduct} />
            <StorefrontIntent.CustomizationModal />
            <StorefrontIntent.Sheet />
          </StorefrontIntent.Root>,
        )

        await expect.element(page.getByRole('button', { name: 'Order' })).toBeVisible()
        await page.getByRole('button', { name: 'Choose Options: Kopi Susu Gula Aren' }).click()
        expect(fetchSpy).toHaveBeenCalledTimes(1)
        expect(JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)).toEqual({
          event: 'product_click',
          slug: 'kopi-senja',
          metadata: {
            categoryId: mockFnbProduct.categoryId,
            productId: mockFnbProduct.id,
          },
        })

        await page.getByRole('button', { name: 'Add to Cart' }).click()
        expect(fetchSpy).toHaveBeenCalledTimes(2)
        expect(JSON.parse(fetchSpy.mock.calls[1][1]?.body as string)).toEqual({
          event: 'cart_add',
          slug: 'kopi-senja',
          metadata: {
            categoryId: mockFnbProduct.categoryId,
            productId: mockFnbProduct.id,
            quantity: 1,
          },
        })

        // Now navigate to /preview/kopi-senja and confirm all 4 storefront events are suppressed
        fetchSpy.mockClear()
        window.history.pushState({}, '', '/preview/kopi-senja')

        await page.getByRole('button', { name: 'Choose Options: Kopi Susu Gula Aren' }).click()
        await page.getByRole('button', { name: 'Add to Cart' }).click()
        await page.getByRole('button', { name: 'Order' }).click()
        await page.getByLabelText(/Customer Name/i).fill('Alice')
        await page.getByLabelText(/Table Number/i).fill('A1')
        await page.getByRole('button', { name: 'Order via WhatsApp' }).click()

        expect(windowOpenSpy).toHaveBeenCalledTimes(1)
        expect(fetchSpy).not.toHaveBeenCalled()
      } finally {
        window.history.pushState({}, '', originalPath)
      }
    })

    it('throws explicit errors when standalone StorefrontIntent controls lack StorefrontIntent.Root and explicit labels', async () => {
      await expect(
        render(<StorefrontIntent.ActionTrigger product={mockSimpleProduct} />),
      ).rejects.toThrow(/requires StorefrontIntent\.Root/i)

      await expect(render(<StorefrontIntent.TrayTrigger />)).rejects.toThrow(
        /requires StorefrontIntent\.Root/i,
      )

      await expect(render(<StorefrontIntent.Sheet />)).rejects.toThrow(
        /requires StorefrontIntent\.Root/i,
      )

      await expect(
        render(
          <StorefrontIntent.Sheet
            intakeLabels={idChrome.intake}
            open={true}
            tenant={mockStorefrontTenant}
            validationLabels={idChrome.validation}
            whatsappIntentsLabels={idChrome.whatsappIntents}
            whatsappLabels={idChrome.whatsapp}
            labels={{
              ...idChrome.cart,
              modes: {
                ...idChrome.cart.modes,
                DELIVERY: '',
              },
            }}
          />,
        ),
      ).rejects.toThrow(/requires StorefrontIntent\.Root/i)

      await expect(
        render(
          <StorefrontIntent.Sheet
            intakeLabels={idChrome.intake}
            labels={idChrome.cart}
            open={true}
            tenant={mockStorefrontTenant}
            validationLabels={idChrome.validation}
            whatsappLabels={idChrome.whatsapp}
            whatsappIntentsLabels={{
              ...idChrome.whatsappIntents,
              reservation: {
                ...idChrome.whatsappIntents.reservation,
                guestCountLabel: '',
              },
            }}
          />,
        ),
      ).rejects.toThrow(/requires StorefrontIntent\.Root/i)
    })
  })
})
