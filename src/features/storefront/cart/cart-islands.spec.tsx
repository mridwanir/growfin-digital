import type { CartStore } from './index'

import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import {
  mockFnbProduct,
  mockSimpleProduct,
  mockStorefrontTenant,
} from '../__fixtures__/storefront-fixtures'
import {
  createCartStore,
  MobileCartBar,
  ProductCustomizationDialog,
  StorefrontCartDrawer,
  StorefrontCartProvider,
} from './index'

import '@/styles/globals.css'

describe('Storefront Client Islands Browser Mode Tests', () => {
  let cartStore: CartStore

  beforeEach(() => {
    cartStore = createCartStore('tenant-test')
    cartStore.getState().clearCart()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // =========================================================================
  // 1. ProductCustomizationDialog
  // =========================================================================

  describe('productCustomizationDialog', () => {
    it('does not render dialog when open is false or product is null', async () => {
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog
            open={false}
            product={mockFnbProduct}
            onOpenChange={vi.fn()}
          />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog open={true} product={null} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
    })

    it('renders product imagery, title, description, base price in IDR, and discount badge', async () => {
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog open={true} product={mockFnbProduct} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByRole('dialog')).toBeVisible()
      await expect.element(page.getByRole('heading', { name: 'Kopi Susu Gula Aren' })).toBeVisible()
      await expect
        .element(page.getByText('Espresso dengan susu segar dan gula aren asli'))
        .toBeVisible()
      await expect.element(page.getByText('Rp 20.000').first()).toBeVisible()
      await expect.element(page.getByText('Rp 25.000')).toBeVisible()
      await expect.element(page.getByText('-20%')).toBeVisible()
    })

    it('renders variant groups, option choices, and optional addons', async () => {
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog open={true} product={mockFnbProduct} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByText(/Ukuran/)).toBeVisible()
      await expect.element(page.getByRole('button', { name: /^Regular/i })).toBeVisible()
      await expect.element(page.getByRole('button', { name: /Large/i })).toBeVisible()

      await expect.element(page.getByText(/Suhu/)).toBeVisible()
      await expect.element(page.getByRole('button', { name: /^Dingin/i })).toBeVisible()
      await expect.element(page.getByRole('button', { name: /^Panas/i })).toBeVisible()

      await expect.element(page.getByRole('button', { name: /Ekstra Shot/i })).toBeVisible()
      await expect.element(page.getByRole('button', { name: /Jelly Karamel/i })).toBeVisible()
    })

    it('calculates live subtotal accurately with variant modifiers, addons, and quantity changes', async () => {
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog open={true} product={mockFnbProduct} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByText('Rp 20.000').last()).toBeVisible()

      // Select Large variant (+5000 -> 25000)
      await page.getByRole('button', { name: /Large/i }).click()
      await expect.element(page.getByText('Rp 25.000').last()).toBeVisible()

      // Toggle Ekstra Shot addon (+4000 -> 29000)
      await page.getByRole('button', { name: /Ekstra Shot/i }).click()
      await expect.element(page.getByText('Rp 29.000')).toBeVisible()

      // Increment quantity to 2 (29000 * 2 = 58000)
      await page.getByRole('button', { name: 'Tambah jumlah' }).click()
      await expect.element(page.getByText('Rp 58.000')).toBeVisible()

      // Decrement quantity back to 1 (58000 / 2 = 29000)
      await page.getByRole('button', { name: 'Kurangi jumlah' }).click()
      await expect.element(page.getByText('Rp 29.000')).toBeVisible()
    })

    it('customizes simple product without variants or addons', async () => {
      const onOpenChange = vi.fn()

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog
            open={true}
            product={mockSimpleProduct}
            onOpenChange={onOpenChange}
          />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByRole('heading', { name: 'Donat Cokelat' })).toBeVisible()
      await expect.element(page.getByText('Rp 12.000').last()).toBeVisible()

      // Increment to quantity 3 (12000 * 3 = 36000)
      await page.getByRole('button', { name: 'Tambah jumlah' }).click()
      await page.getByRole('button', { name: 'Tambah jumlah' }).click()
      await expect.element(page.getByText('Rp 36.000')).toBeVisible()

      // Submit
      await page.getByRole('button', { name: 'Tambahkan ke Keranjang' }).click()

      expect(onOpenChange).toHaveBeenCalledWith(false)
      expect(cartStore.getState().items[0]).toMatchObject({
        name: 'Donat Cokelat',
        basePrice: 12000,
        productId: 'prod-snack-1',
        quantity: 3,
        subtotal: 36000,
      })
    })

    it('dispatches addItem to store and closes dialog on submission with notes and variants', async () => {
      const onOpenChange = vi.fn()

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog
            open={true}
            product={mockFnbProduct}
            onOpenChange={onOpenChange}
          />
        </StorefrontCartProvider>,
      )

      await page.getByRole('button', { name: /Large/i }).click()
      await page.getByRole('button', { name: /Ekstra Shot/i }).click()
      await page.getByRole('button', { name: 'Tambah jumlah' }).click()

      const notesInput = page.getByPlaceholder('Contoh: Kurangi gula, sedikit es batu...')
      await notesInput.fill('Kurangi es batu')

      await page.getByRole('button', { name: 'Tambahkan ke Keranjang' }).click()

      expect(onOpenChange).toHaveBeenCalledWith(false)

      const items = cartStore.getState().items
      expect(items).toHaveLength(1)
      expect(items[0]).toMatchObject({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        notes: 'Kurangi es batu',
        productId: 'prod-coffee-1',
        quantity: 2,
        selectedAddons: ['Ekstra Shot'],
        subtotal: 58000,
        unitPrice: 29000,
        selectedVariants: {
          Suhu: 'Dingin',
          Ukuran: 'Large',
        },
      })
    })

    it('stacks identical configurations in store when submitting matching variants', async () => {
      // First item in store: Regular, Dingin, qty 1
      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: 'prod-coffee-1',
        quantity: 1,
        selectedAddons: [],
        selectedVariants: { Suhu: 'Dingin', Ukuran: 'Regular' },
        subtotal: 20000,
        unitPrice: 20000,
      })

      expect(cartStore.getState().items).toHaveLength(1)
      expect(cartStore.getState().items[0].quantity).toBe(1)

      const onOpenChange = vi.fn()
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog
            open={true}
            product={mockFnbProduct}
            onOpenChange={onOpenChange}
          />
        </StorefrontCartProvider>,
      )

      // Add identical config (Regular, Dingin, no addons) with quantity 2
      await page.getByRole('button', { name: 'Tambah jumlah' }).click()
      await page.getByRole('button', { name: 'Tambahkan ke Keranjang' }).click()

      const itemsAfterStack = cartStore.getState().items
      expect(itemsAfterStack).toHaveLength(1)
      expect(itemsAfterStack[0].quantity).toBe(3)
      expect(itemsAfterStack[0].subtotal).toBe(60000)
    })

    it('creates distinct line item in store when submitting different variants', async () => {
      // Existing item: Regular, Dingin, qty 1
      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: 'prod-coffee-1',
        quantity: 1,
        selectedAddons: [],
        selectedVariants: { Suhu: 'Dingin', Ukuran: 'Regular' },
        subtotal: 20000,
        unitPrice: 20000,
      })

      const onOpenChange = vi.fn()
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog
            open={true}
            product={mockFnbProduct}
            onOpenChange={onOpenChange}
          />
        </StorefrontCartProvider>,
      )

      // Select distinct config: Large, Dingin, Ekstra Shot
      await page.getByRole('button', { name: /Large/i }).click()
      await page.getByRole('button', { name: /Ekstra Shot/i }).click()
      await page.getByRole('button', { name: 'Tambahkan ke Keranjang' }).click()

      const itemsAfterDistinct = cartStore.getState().items
      expect(itemsAfterDistinct).toHaveLength(2)
      expect(itemsAfterDistinct[0].quantity).toBe(1)
      expect(itemsAfterDistinct[1].quantity).toBe(1)
      expect(itemsAfterDistinct[1].subtotal).toBe(29000)
    })

    it('closes dialog when clicking the close button', async () => {
      const onOpenChange = vi.fn()

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <ProductCustomizationDialog
            open={true}
            product={mockFnbProduct}
            onOpenChange={onOpenChange}
          />
        </StorefrontCartProvider>,
      )

      await page.getByRole('button', { name: 'Tutup dialog kustomisasi' }).click()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('uses Base UI Dialog with scrim, overscroll-contain, 44px close target, inset image outline, focus trap, Escape dismissal, and focus restoration', async () => {
      function StatefulDialogHarness() {
        const [open, setOpen] = useState(false)
        return (
          <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
            <button type="button" onClick={() => setOpen(true)}>
              Pilih Produk
            </button>
            <ProductCustomizationDialog
              open={open}
              product={mockFnbProduct}
              onOpenChange={setOpen}
            />
          </StorefrontCartProvider>
        )
      }

      await render(<StatefulDialogHarness />)

      const trigger = page.getByRole('button', { name: 'Pilih Produk' })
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

      const body = document.querySelector('[data-slot="dialog-body"]') as HTMLElement | null
      expect(body).not.toBeNull()
      expect(body?.className).toContain('overscroll-contain')
      expect(window.getComputedStyle(body!).overscrollBehavior).toBe('contain')

      const closeBtn = page.getByRole('button', { name: 'Tutup dialog kustomisasi' })
      await expect.element(closeBtn).toHaveAttribute('data-slot', 'customization-close-button')
      await vi.waitFor(() => {
        const afterStyle = window.getComputedStyle(closeBtn.element(), '::after')
        expect(Number.parseFloat(afterStyle.width)).toBe(44)
        expect(Number.parseFloat(afterStyle.height)).toBe(44)
      })

      const photoContainer = document.querySelector('[data-slot="customization-product-image"]')
      expect(photoContainer).not.toBeNull()
      expect(photoContainer?.className).toContain('outline-image-outline')
      expect(photoContainer?.className).toContain('-outline-offset-1')

      // Focus remains inside dialog while tabbing
      const dialogEl = dialog.element()
      expect(dialogEl.contains(document.activeElement)).toBe(true)
      for (let i = 0; i < 6; i++) {
        await userEvent.tab()
        expect(dialogEl.contains(document.activeElement)).toBe(true)
      }

      // Escape closes and restores focus to trigger
      await userEvent.keyboard('{Escape}')
      await expect.element(dialog).not.toBeInTheDocument()
      await expect.element(trigger).toHaveFocus()
    })
  })

  // =========================================================================
  // 2. StorefrontCartDrawer
  // =========================================================================

  describe('storefrontCartDrawer', () => {
    it('does not render drawer when open is false', async () => {
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <StorefrontCartDrawer open={false} tenant={mockStorefrontTenant} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
    })

    it('renders clean empty cart state when cart contains zero items', async () => {
      const onOpenChange = vi.fn()

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <StorefrontCartDrawer
            open={true}
            tenant={mockStorefrontTenant}
            onOpenChange={onOpenChange}
          />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByRole('dialog')).toBeVisible()
      await expect.element(page.getByText('Keranjang Belanja Kosong')).toBeVisible()
      await expect.element(page.getByText(/Belum ada produk di keranjang Anda/)).toBeVisible()

      await page.getByRole('button', { name: 'Mulai Belanja' }).click()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('renders line items with variants, addons, notes, quantity, and total amount', async () => {
      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        notes: 'Less sugar',
        productId: 'prod-coffee-1',
        quantity: 2,
        selectedAddons: ['Ekstra Shot'],
        selectedVariants: { Suhu: 'Dingin', Ukuran: 'Large' },
        subtotal: 58000,
        unitPrice: 29000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <StorefrontCartDrawer open={true} tenant={mockStorefrontTenant} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Ukuran: Large')).toBeVisible()
      await expect.element(page.getByText('Suhu: Dingin')).toBeVisible()
      await expect.element(page.getByText('Ekstra Shot')).toBeVisible()
      await expect.element(page.getByText('Less sugar')).toBeVisible()
      await expect.element(page.getByText('Rp 58.000').first()).toBeVisible()
      await expect.element(page.getByText('Rp 58.000').last()).toBeVisible()
      await expect.element(page.getByText('Total Pesanan')).toBeVisible()
    })

    it('line item steppers call updateQuantity and remove button calls removeItem', async () => {
      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: 'prod-coffee-1',
        quantity: 2,
        selectedAddons: [],
        selectedVariants: { Ukuran: 'Regular' },
        subtotal: 40000,
        unitPrice: 20000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <StorefrontCartDrawer open={true} tenant={mockStorefrontTenant} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      // Increment
      await page.getByRole('button', { name: 'Tambah kuantitas' }).click()
      expect(cartStore.getState().items[0].quantity).toBe(3)
      await expect.element(page.getByText('Rp 60.000').last()).toBeVisible()

      // Decrement
      await page.getByRole('button', { name: 'Kurangi kuantitas' }).click()
      expect(cartStore.getState().items[0].quantity).toBe(2)
      await expect.element(page.getByText('Rp 40.000').last()).toBeVisible()

      // Remove item
      await page.getByRole('button', { name: 'Hapus item' }).click()
      expect(cartStore.getState().items).toHaveLength(0)
      await expect.element(page.getByText('Keranjang Belanja Kosong')).toBeVisible()
    })

    it('displays validation errors on incomplete fields according to fulfillment mode', async () => {
      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: 'prod-coffee-1',
        quantity: 1,
        subtotal: 20000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <StorefrontCartDrawer open={true} tenant={mockStorefrontTenant} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      // In default DINE_IN mode with empty name and table number, submit checkout
      await page.getByRole('button', { name: 'Pesan via WhatsApp' }).click()

      await expect.element(page.getByText('Nama pemesan wajib diisi')).toBeVisible()
      await expect.element(page.getByText('Nomor meja wajib diisi')).toBeVisible()

      // Switch to DELIVERY mode
      await page.getByRole('button', { name: 'Delivery' }).click()
      await page.getByRole('button', { name: 'Pesan via WhatsApp' }).click()

      await expect.element(page.getByText('Nama pemesan wajib diisi')).toBeVisible()
      await expect.element(page.getByText('Alamat pengiriman lengkap wajib diisi')).toBeVisible()
    })

    it('compiles order and dispatches WhatsApp URL on valid checkout submission', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        notes: 'Dingin tanpa es',
        productId: 'prod-coffee-1',
        quantity: 2,
        selectedAddons: ['Ekstra Shot'],
        selectedVariants: { Ukuran: 'Large' },
        subtotal: 58000,
        unitPrice: 29000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <StorefrontCartDrawer open={true} tenant={mockStorefrontTenant} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await page.getByLabelText(/Nama Pemesan/i).fill('Ahmad Reza')
      await page.getByLabelText(/Nomor Meja/i).fill('Meja 12')

      await page.getByRole('button', { name: 'Pesan via WhatsApp' }).click()

      expect(windowOpenSpy).toHaveBeenCalledTimes(1)
      const calledUrl = windowOpenSpy.mock.calls[0][0] as string
      const calledTarget = windowOpenSpy.mock.calls[0][1] as string

      expect(calledTarget).toBe('_blank')
      expect(calledUrl).toContain('https://wa.me/6281234567890?text=')

      const decodedText = decodeURIComponent(calledUrl.split('?text=')[1])
      expect(decodedText).toContain('Halo Kopi Artisan Senopati, saya ingin memesan:')
      expect(decodedText).toContain('*Kopi Susu Gula Aren* (x2)')
      expect(decodedText).toContain('Ukuran: Large')
      expect(decodedText).toContain('Ekstra Shot')
      expect(decodedText).toContain('Dingin tanpa es')
      expect(decodedText).toContain('Total: Rp 58.000')
      expect(decodedText).toContain('Nama: Ahmad Reza')
      expect(decodedText).toContain('No. Meja: Meja 12')
    })

    it('includes pickup preferences in WhatsApp order summary when mode is TAKEAWAY', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

      cartStore.getState().addItem({
        name: 'Donat Cokelat',
        basePrice: 12000,
        productId: 'prod-snack-1',
        quantity: 2,
        subtotal: 24000,
        unitPrice: 12000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <StorefrontCartDrawer open={true} tenant={mockStorefrontTenant} onOpenChange={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await page.getByRole('button', { name: 'Takeaway' }).click()
      await page.getByLabelText(/Nama Pemesan/i).fill('Siti Nurhaliza')
      await page.getByLabelText(/Preferensi Pengambilan/i).fill('Ambil jam 15.00 sore')

      await page.getByRole('button', { name: 'Pesan via WhatsApp' }).click()

      expect(windowOpenSpy).toHaveBeenCalledTimes(1)
      const calledUrl = windowOpenSpy.mock.calls[0][0] as string
      const decodedText = decodeURIComponent(calledUrl.split('?text=')[1])
      expect(decodedText).toContain('- Metode: Takeaway (Bungkus)')
      expect(decodedText).toContain('- Preferensi: Ambil jam 15.00 sore')
    })

    it('uses Base UI Sheet with scrim, dividers, overscroll-contain, 44px close target, focus trap, Escape dismissal, and focus restoration', async () => {
      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: 'prod-coffee-1',
        quantity: 1,
        subtotal: 20000,
        unitPrice: 20000,
      })

      function StatefulDrawerHarness() {
        const [open, setOpen] = useState(false)
        return (
          <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
            <button type="button" onClick={() => setOpen(true)}>
              Buka Keranjang Uji
            </button>
            <StorefrontCartDrawer
              open={open}
              tenant={mockStorefrontTenant}
              onOpenChange={setOpen}
            />
          </StorefrontCartProvider>
        )
      }

      await render(<StatefulDrawerHarness />)

      const trigger = page.getByRole('button', { name: 'Buka Keranjang Uji' })
      await trigger.click()

      const drawer = page.getByRole('dialog')
      await expect.element(drawer).toBeVisible()
      await expect.element(drawer).toHaveAttribute('data-slot', 'cart-drawer')
      await expect.element(drawer).toHaveAttribute('data-side', 'right')
      await expect.element(drawer).toHaveClass('bg-raised', 'border-subtle', 'shadow-floating')

      const backdrop = document.querySelector('[data-slot="sheet-overlay"]')
      expect(backdrop).not.toBeNull()
      expect(backdrop?.className).toContain('bg-scrim')

      const header = document.querySelector('[data-slot="sheet-header"]')
      const footer = document.querySelector('[data-slot="sheet-footer"]')
      const body = document.querySelector('[data-slot="sheet-body"]') as HTMLElement | null
      expect(header?.className).toContain('border-b')
      expect(header?.className).toContain('border-separator')
      expect(footer?.className).toContain('border-t')
      expect(footer?.className).toContain('border-separator')
      expect(body?.className).toContain('overscroll-contain')
      expect(window.getComputedStyle(body!).overscrollBehavior).toBe('contain')

      const closeBtn = page.getByRole('button', { name: 'Tutup keranjang belanja' })
      await expect.element(closeBtn).toHaveAttribute('data-slot', 'cart-close-button')
      await vi.waitFor(() => {
        const afterStyle = window.getComputedStyle(closeBtn.element(), '::after')
        expect(Number.parseFloat(afterStyle.width)).toBe(44)
        expect(Number.parseFloat(afterStyle.height)).toBe(44)
      })

      const drawerEl = drawer.element()
      expect(drawerEl.contains(document.activeElement)).toBe(true)
      for (let i = 0; i < 6; i++) {
        await userEvent.tab()
        expect(drawerEl.contains(document.activeElement)).toBe(true)
      }

      await userEvent.keyboard('{Escape}')
      await expect.element(drawer).not.toBeInTheDocument()
      await expect.element(trigger).toHaveFocus()
    })
    it('renders CartDrawer with max-w-md (448px) overriding SheetContent default sm:max-w-sm (384px)', async () => {
      await page.viewport(1024, 768)
      try {
        render(
          <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
            <StorefrontCartDrawer
              open={true}
              tenant={mockStorefrontTenant}
              onOpenChange={vi.fn()}
            />
          </StorefrontCartProvider>,
        )

        const drawer = page.getByRole('dialog')
        await expect.element(drawer).toBeVisible()
        expect(window.getComputedStyle(drawer.element()).maxWidth).toBe('448px')
      } finally {
        await page.viewport(414, 896)
      }
    })
  })

  // =========================================================================
  // 3. MobileCartBar
  // =========================================================================

  describe('mobileCartBar', () => {
    it('does not render when cart item count is zero', async () => {
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <MobileCartBar onOpenCart={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect
        .element(page.getByRole('button', { name: /Buka keranjang belanja/i }))
        .not.toBeInTheDocument()
    })

    it('renders sticky bar with item count and formatted subtotal when cart has items', async () => {
      cartStore.getState().addItem({
        name: 'Donat Cokelat',
        basePrice: 15000,
        productId: 'prod-1',
        quantity: 3,
        subtotal: 45000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <MobileCartBar onOpenCart={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByText('3 produk')).toBeVisible()
      await expect.element(page.getByText('Rp 45.000')).toBeVisible()
      await expect.element(page.getByText('Lihat Keranjang')).toBeVisible()
    })

    it('triggers onOpenCart callback when user clicks the bar button', async () => {
      const onOpenCart = vi.fn()

      cartStore.getState().addItem({
        name: 'Item Test',
        basePrice: 20000,
        productId: 'prod-1',
        quantity: 1,
        subtotal: 20000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <MobileCartBar onOpenCart={onOpenCart} />
        </StorefrontCartProvider>,
      )

      await page.getByRole('button', { name: /Buka keranjang belanja/i }).click()
      expect(onOpenCart).toHaveBeenCalledTimes(1)
    })

    it('applies bottom safe-area inset clearance and MeracikWeb accent tokens', async () => {
      cartStore.getState().addItem({
        name: 'Item Test',
        basePrice: 20000,
        productId: 'prod-1',
        quantity: 1,
        subtotal: 20000,
      })

      await render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
          <MobileCartBar onOpenCart={vi.fn()} />
        </StorefrontCartProvider>,
      )

      const wrapper = document.querySelector('[data-slot="mobile-cart-bar"]')
      expect(wrapper).not.toBeNull()
      expect(wrapper?.className).toContain('pb-[calc(1rem+env(safe-area-inset-bottom))]')

      const button = document.querySelector('[data-slot="mobile-cart-open"]')
      expect(button?.className).toContain('bg-accent-solid')
      expect(button?.className).toContain('text-on-accent')
      expect(button?.className).not.toContain('bg-primary')
    })
  })

  describe('english Storefront Chrome props', () => {
    const enCustomizationLabels = {
      addonsOptional: 'Add-ons (Optional)',
      addToCart: 'Add to Cart',
      closeButtonLabel: 'Close customization dialog',
      decreaseQuantityLabel: 'Decrease quantity',
      galleryAlt: '{productName} gallery',
      increaseQuantityLabel: 'Increase quantity',
      notesOptional: 'Special Notes (Optional)',
      notesPlaceholder: 'Example: Less sugar, light ice...',
      subtotal: 'Subtotal',
    }

    const enCartLabels = {
      checkoutButton: 'Order via WhatsApp',
      closeButtonLabel: 'Close shopping cart',
      customerNameLabel: 'Customer Name',
      customerNamePlaceholder: 'Your name',
      decreaseQuantityLabel: 'Decrease quantity',
      deliveryAddressLabel: 'Delivery Address',
      deliveryAddressPlaceholder: 'Complete delivery address',
      emptyCta: 'Start Shopping',
      emptyDescription: 'Your cart is empty. Browse our catalog and add your favorite items!',
      emptyTitle: 'Your Cart is Empty',
      fulfillmentModeLabel: 'Fulfillment Mode',
      increaseQuantityLabel: 'Increase quantity',
      optionalBadge: '(optional)',
      orderTotalLabel: 'Order Total',
      pickupPreferencesLabel: 'Pickup Preferences',
      pickupPreferencesPlaceholder: 'Example: Pick up at 2:00 PM, no straw',
      removeItemLabel: 'Remove item',
      tableNumberLabel: 'Table Number',
      tableNumberPlaceholder: 'Example: Table 12',
      title: 'Shopping Cart',
      modes: {
        DELIVERY: 'Delivery',
        DINE_IN: 'Dine In',
        PICKUP: 'Pickup',
        TAKEAWAY: 'Takeaway',
      },
    }

    const enMobileCartBarLabels = {
      ariaLabel: 'Open shopping cart, {count} items, total {total}',
      itemCount: '{count} items',
      viewCart: 'View Cart',
    }

    const enValidationLabels = {
      addressMinLength: 'Complete delivery address is required',
      customerNameRequired: 'Customer name is required',
      tableNumberRequired: 'Table number is required',
    }

    const enWhatsappLabels = {
      addonsLabel: 'Add-ons: {addons}',
      addressLabel: '- Address: {address}',
      customerHeading: '*Customer Details:*',
      customerNameLabel: '- Name: {customerName}',
      greeting: 'Hello {tenantName}, I would like to order:',
      modeLabel: '- Fulfillment: {mode}',
      notesLabel: 'Notes: {notes}',
      preferencesLabel: '- Preferences: {preferences}',
      subtotalLabel: 'Subtotal: {subtotal}',
      tableNumberLabel: '- Table No.: {tableNumber}',
      totalLabel: '*Total: {total}*',
      variantsLabel: 'Options: {variants}',
      modes: {
        DELIVERY: 'Delivery',
        DINE_IN: 'Dine In',
        PICKUP: 'Pickup',
        TAKEAWAY: 'Takeaway',
      },
    }

    it('renders English labels in ProductCustomizationDialog', async () => {
      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test-en">
          <ProductCustomizationDialog
            labels={enCustomizationLabels}
            open={true}
            product={mockFnbProduct}
            onOpenChange={vi.fn()}
          />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByText('Add-ons (Optional)')).toBeVisible()
      await expect.element(page.getByText('Special Notes (Optional)')).toBeVisible()
      await expect.element(page.getByRole('button', { name: 'Add to Cart' })).toBeVisible()
      await expect
        .element(page.getByRole('button', { name: 'Close customization dialog' }))
        .toBeVisible()
    })

    it('renders English labels, validation errors, and WhatsApp order summary in StorefrontCartDrawer', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: 'prod-coffee-1',
        quantity: 1,
        subtotal: 20000,
        unitPrice: 20000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test-en">
          <StorefrontCartDrawer
            labels={enCartLabels}
            locale="en"
            open={true}
            tenant={mockStorefrontTenant}
            validationLabels={enValidationLabels}
            whatsappLabels={enWhatsappLabels}
            onOpenChange={vi.fn()}
          />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByText('Shopping Cart')).toBeVisible()
      await expect.element(page.getByText('Fulfillment Mode')).toBeVisible()
      await expect.element(page.getByText('Order Total')).toBeVisible()

      await page.getByRole('button', { name: 'Order via WhatsApp' }).click()
      await expect.element(page.getByText('Customer name is required')).toBeVisible()
      await expect.element(page.getByText('Table number is required')).toBeVisible()

      await page.getByLabelText(/Customer Name/i).fill('John Doe')
      await page.getByLabelText(/Table Number/i).fill('Table 7')
      await page.getByRole('button', { name: 'Order via WhatsApp' }).click()

      expect(windowOpenSpy).toHaveBeenCalledTimes(1)
      const calledUrl = windowOpenSpy.mock.calls[0][0] as string
      const decodedText = decodeURIComponent(calledUrl.split('?text=')[1])
      expect(decodedText).toContain('Hello Kopi Artisan Senopati, I would like to order:')
      expect(decodedText).toContain('*Customer Details:*')
      expect(decodedText).toContain('- Name: John Doe')
      expect(decodedText).toContain('- Table No.: Table 7')
    })

    it('renders English labels in MobileCartBar', async () => {
      cartStore.getState().addItem({
        name: 'Donat Cokelat',
        basePrice: 15000,
        productId: 'prod-1',
        quantity: 2,
        subtotal: 30000,
      })

      render(
        <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test-en">
          <MobileCartBar labels={enMobileCartBarLabels} onOpenCart={vi.fn()} />
        </StorefrontCartProvider>,
      )

      await expect.element(page.getByText('2 items')).toBeVisible()
      await expect.element(page.getByText('View Cart')).toBeVisible()
      await expect
        .element(
          page.getByRole('button', { name: /Open shopping cart, 2 items, total Rp 30\.000/i }),
        )
        .toBeVisible()
    })
  })
  describe('analytics tracking in cart islands', () => {
    it('does not emit checkout_start when StorefrontCartDrawer opens with an empty cart', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        render(
          <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
            <StorefrontCartDrawer
              open={true}
              tenant={{ ...mockStorefrontTenant, slug: 'kopi-senja' }}
              onOpenChange={vi.fn()}
            />
          </StorefrontCartProvider>,
        )

        await expect.element(page.getByRole('dialog')).toBeVisible()
        expect(fetchSpy).not.toHaveBeenCalled()
      } finally {
        window.history.pushState({}, '', originalPath)
        fetchSpy.mockRestore()
      }
    })

    it('emits checkout_start on non-empty open and checkout_complete with tenant transactionIntent without monetary or PII fields', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      vi.spyOn(window, 'open').mockImplementation(() => null)
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      cartStore.getState().addItem({
        name: 'Kopi Susu Gula Aren',
        basePrice: 20000,
        productId: '11111111-1111-4111-8111-111111111111',
        quantity: 2,
        subtotal: 40000,
        unitPrice: 20000,
      })

      try {
        render(
          <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
            <StorefrontCartDrawer
              initialCustomerName="Siti"
              initialFulfillmentMode="TAKEAWAY"
              open={true}
              onOpenChange={vi.fn()}
              tenant={{
                ...mockStorefrontTenant,
                slug: 'kopi-senja',
                transactionIntent: 'appointment_booking',
              }}
            />
          </StorefrontCartProvider>,
        )

        await expect.element(page.getByRole('dialog')).toBeVisible()
        expect(fetchSpy).toHaveBeenCalledTimes(1)
        expect(JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)).toEqual({
          event: 'checkout_start',
          metadata: undefined,
          slug: 'kopi-senja',
        })

        await page.getByRole('button', { name: 'Pesan via WhatsApp' }).click()

        expect(fetchSpy).toHaveBeenCalledTimes(2)
        const completePayload = JSON.parse(fetchSpy.mock.calls[1][1]?.body as string)
        expect(completePayload).toEqual({
          event: 'checkout_complete',
          slug: 'kopi-senja',
          metadata: {
            fulfillmentMode: 'TAKEAWAY',
            itemCount: 2,
            transactionIntent: 'appointment_booking',
            items: [
              {
                productId: '11111111-1111-4111-8111-111111111111',
                quantity: 2,
              },
            ],
          },
        })
        expect(completePayload.metadata.total).toBeUndefined()
        expect(completePayload.metadata.customerName).toBeUndefined()
      } finally {
        window.history.pushState({}, '', originalPath)
        fetchSpy.mockRestore()
      }
    })

    it('emits cart_add with tenantSlug when ProductCustomizationDialog submits', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        render(
          <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
            <ProductCustomizationDialog
              initialQuantity={3}
              open={true}
              product={mockFnbProduct}
              tenantSlug="kopi-senja"
              onOpenChange={vi.fn()}
            />
          </StorefrontCartProvider>,
        )

        await page.getByRole('button', { name: 'Tambahkan ke Keranjang' }).click()

        expect(fetchSpy).toHaveBeenCalledTimes(1)
        expect(JSON.parse(fetchSpy.mock.calls[0][1]?.body as string)).toEqual({
          event: 'cart_add',
          slug: 'kopi-senja',
          metadata: {
            categoryId: mockFnbProduct.categoryId,
            productId: mockFnbProduct.id,
            quantity: 3,
          },
        })
      } finally {
        window.history.pushState({}, '', originalPath)
        fetchSpy.mockRestore()
      }
    })

    it('suppresses cart analytics fetches on /preview/* paths', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/preview/kopi-senja')

      cartStore.getState().addItem({
        name: 'Donat Cokelat',
        basePrice: 12000,
        productId: '11111111-1111-4111-8111-111111111111',
        quantity: 1,
        subtotal: 12000,
        unitPrice: 12000,
      })

      try {
        render(
          <StorefrontCartProvider initialStore={cartStore} tenantId="tenant-test">
            <StorefrontCartDrawer
              open={true}
              tenant={{ ...mockStorefrontTenant, slug: 'kopi-senja' }}
              onOpenChange={vi.fn()}
            />
          </StorefrontCartProvider>,
        )

        await expect.element(page.getByRole('dialog')).toBeVisible()
        expect(fetchSpy).not.toHaveBeenCalled()
      } finally {
        window.history.pushState({}, '', originalPath)
        fetchSpy.mockRestore()
      }
    })
  })
})
