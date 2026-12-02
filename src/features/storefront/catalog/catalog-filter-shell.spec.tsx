import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import {
  mockFnbCategories,
  mockFnbProduct,
  mockSimpleProduct,
} from '../__fixtures__/storefront-fixtures'
import { StorefrontCartProvider, useCartItemCount } from '../cart'
import { StorefrontIntent } from '../intent'
import { CatalogFilterShell, FeaturedCategoryTrigger } from './index'

import '@/styles/globals.css'

function renderSlotCards() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div
        className="flex flex-col"
        data-catalog-card=""
        data-category-id="cat-fnb-1"
        data-product-id="prod-coffee-1"
        data-search-text="kopi susu gula aren espresso dengan susu segar"
      >
        <h3>Kopi Susu Gula Aren</h3>
      </div>
      <div
        className="flex flex-col"
        data-catalog-card=""
        data-category-id="cat-fnb-2"
        data-product-id="prod-snack-1"
        data-search-text="donat cokelat donat kentang empuk"
      >
        <h3>Donat Cokelat</h3>
      </div>
    </div>
  )
}

describe('CatalogFilterShell Browser Mode Tests', () => {
  it('filters pre-rendered catalog card slots by data-category-id and data-search-text and resets empty state', async () => {
    render(
      <CatalogFilterShell categories={mockFnbCategories}>{renderSlotCards()}</CatalogFilterShell>,
    )

    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()

    // Filter by category tab
    await page.getByRole('tab', { name: 'Makanan & Snack' }).click()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeVisible()

    // Reset back to All ("Semua")
    await page.getByRole('tab', { name: 'Semua' }).click()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()

    // Filter by search text
    const searchInput = page.getByRole('searchbox')
    await searchInput.fill('gula aren')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).not.toBeVisible()

    // Trigger empty state and reset
    await searchInput.fill('menu-tidak-ada')
    await expect.element(page.getByText('Produk Tidak Ditemukan')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeVisible()
    await page.getByRole('button', { name: 'Reset Filter' }).click()
    await expect.element(page.getByText('Produk Tidak Ditemukan')).not.toBeInTheDocument()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
  })

  it('keeps multiple independent CatalogFilterShell instances isolated and respects scopeCategoryId lock on custom events', async () => {
    render(
      <div>
        <section data-testid="main-shell" id="catalog">
          <FeaturedCategoryTrigger
            categoryId="cat-fnb-2"
            label="Featured Makanan"
            targetCatalogId="catalog"
          />
          <CatalogFilterShell categories={mockFnbCategories} instanceId="main">
            <div
              className="flex flex-col"
              data-catalog-card=""
              data-category-id="cat-fnb-1"
              data-product-id="main-coffee"
              data-search-text="kopi susu gula aren"
            >
              <span>Main Kopi Susu</span>
            </div>
            <div
              className="flex flex-col"
              data-catalog-card=""
              data-category-id="cat-fnb-2"
              data-product-id="main-donut"
              data-search-text="donat cokelat"
            >
              <span>Main Donat</span>
            </div>
          </CatalogFilterShell>
        </section>

        <section data-testid="scoped-shell">
          <CatalogFilterShell
            categories={mockFnbCategories}
            instanceId="scoped"
            scopeCategoryId="cat-fnb-1"
            searchPlaceholder="Cari kopi..."
          >
            <div
              className="flex flex-col"
              data-catalog-card=""
              data-category-id="cat-fnb-1"
              data-product-id="scoped-coffee"
              data-search-text="kopi tubruk"
            >
              <span>Scoped Kopi Tubruk</span>
            </div>
          </CatalogFilterShell>
        </section>
      </div>,
    )

    await expect.element(page.getByRole('searchbox', { name: 'Cari kopi...' })).toBeVisible()
    await expect.element(page.getByText('Main Kopi Susu')).toBeVisible()
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()

    await page.getByRole('button', { name: 'Featured Makanan' }).click()
    await expect.element(page.getByText('Main Donat')).toBeVisible()
    await expect.element(page.getByText('Main Kopi Susu')).not.toBeVisible()
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()

    window.dispatchEvent(new CustomEvent('growfin:catalog-search', { detail: { query: 'kopi' } }))
    await expect.element(page.getByText('Main Donat')).not.toBeVisible()
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()

    await page.getByRole('searchbox', { name: 'Cari kopi...' }).fill('tubruk')
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()
  })

  it('dispatches add/select events and adds directly when StorefrontCartProvider is present', async () => {
    const addSpy = vi.fn()
    const selectSpy = vi.fn()
    window.addEventListener('growfin:add-to-cart', addSpy)
    window.addEventListener('growfin:select-product', selectSpy)

    const simpleWithDates = {
      ...mockSimpleProduct,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    }
    const customWithDates = {
      ...mockFnbProduct,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    }

    function CartCountProbe() {
      const count = useCartItemCount()
      return <output data-testid="cart-count">{count}</output>
    }

    try {
      render(
        <div>
          <div data-testid="outside-provider">
            <StorefrontIntent.ActionTrigger
              addLabel="Add"
              customizeLabel="Choose Options"
              product={simpleWithDates}
            />
            <StorefrontIntent.ActionTrigger
              addLabel="Add"
              customizeLabel="Choose Options"
              product={customWithDates}
            />
          </div>

          <StorefrontCartProvider tenantId="tenant-leaf-test">
            <CartCountProbe />
            <StorefrontIntent.ActionTrigger
              addLabel="Tambah"
              customizeLabel="Pilih Opsi"
              product={simpleWithDates}
            />
          </StorefrontCartProvider>
        </div>,
      )

      await page.getByRole('button', { name: 'Add: Donat Cokelat' }).click()
      expect(addSpy).toHaveBeenCalledTimes(1)

      await page.getByRole('button', { name: 'Choose Options: Kopi Susu Gula Aren' }).click()
      expect(selectSpy).toHaveBeenCalledTimes(1)

      await page.getByRole('button', { name: 'Tambah: Donat Cokelat' }).click()
      await expect.element(page.getByTestId('cart-count')).toHaveTextContent('1')
    } finally {
      window.removeEventListener('growfin:add-to-cart', addSpy)
      window.removeEventListener('growfin:select-product', selectSpy)
    }
  })
})
