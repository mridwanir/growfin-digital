import type { Tenant } from '@/db/schema/auth'
import type { StorefrontConfig } from '@/db/schema/storefront'

import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import {
  createTestStorefrontChromeLabels,
  createTestStorefrontIntentChromeLabels,
  mockFnbCategories,
  mockFnbProduct,
  mockSimpleProduct,
  mockStorefrontTenant,
} from '../__fixtures__/storefront-fixtures'
import { HeaderNavSearchTrigger } from '../blocks/header-nav-triggers'
import { StorefrontCartProvider, useCartItemCount } from '../cart'
import { RoastCraftRenderer } from '../engine'
import { StorefrontIntent } from '../intent'
import { ProductCatalogCategoryBar } from './category-bar'
import {
  CatalogFilterShell,
  FeaturedCategoryTrigger,
  StorefrontCatalogFilterProvider,
} from './index'

import '@/styles/globals.css'

const idChrome = createTestStorefrontChromeLabels({
  locale: 'id',
  tenantName: mockStorefrontTenant.name,
})
const enChrome = createTestStorefrontChromeLabels({
  locale: 'en',
  tenantName: mockStorefrontTenant.name,
})
const idIntentChrome = createTestStorefrontIntentChromeLabels('id')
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
      <CatalogFilterShell categories={mockFnbCategories} labels={idChrome.catalog}>
        {renderSlotCards()}
      </CatalogFilterShell>,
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

  it('clears search query via clear button, enforces 44px SearchInput hit target, and renders English labels', async () => {
    render(
      <CatalogFilterShell
        categories={mockFnbCategories}
        labels={{
          ...enChrome.catalog,
          allCategory: 'All',
          categoryFilterAriaLabel: 'Category Filter',
          clearSearch: 'Clear search',
          emptyAction: 'Reset Filters',
          emptyDescription: 'No products match your selected category or search query.',
          emptyTitle: 'No Products Found',
          searchPlaceholder: 'Search products...',
        }}
      >
        {renderSlotCards()}
      </CatalogFilterShell>,
    )

    await expect.element(page.getByRole('tablist', { name: 'Category Filter' })).toBeVisible()
    await expect.element(page.getByRole('tab', { name: 'All' })).toBeVisible()

    const searchInput = page.getByRole('searchbox', { name: 'Search products...' })
    await expect
      .element(searchInput)
      .toHaveClass(
        'h-11',
        'rounded-md',
        'text-base',
        'border-control',
        'bg-card',
        'text-primary',
        'focus-visible:outline-focus',
      )

    await searchInput.fill('Donat')
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeVisible()

    const clearBtn = page.getByRole('button', { name: 'Clear search' })
    await expect.element(clearBtn).toBeVisible()
    await vi.waitFor(() => {
      const afterStyle = window.getComputedStyle(clearBtn.element(), '::after')
      const rect = clearBtn.element().getBoundingClientRect()
      const hitWidth = Math.max(rect.width, Number.parseFloat(afterStyle.width) || 0)
      const hitHeight = Math.max(rect.height, Number.parseFloat(afterStyle.height) || 0)
      expect(hitWidth).toBeGreaterThanOrEqual(44)
      expect(hitHeight).toBeGreaterThanOrEqual(44)
    })

    await clearBtn.click()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()

    await searchInput.fill('NoSuchItemXYZ')
    await expect.element(page.getByText('No Products Found')).toBeVisible()
    await expect
      .element(page.getByText('No products match your selected category or search query.'))
      .toBeVisible()

    await page.getByRole('button', { name: 'Reset Filters' }).click()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
  })

  it('coordinates HeaderNavSearchTrigger, FeaturedCategoryTrigger, and unscoped CatalogFilterShell via StorefrontCatalogFilterProvider while isolating scopeCategoryId shells', async () => {
    render(
      <StorefrontCatalogFilterProvider>
        <HeaderNavSearchTrigger placeholder="Cari di header..." />
        <section data-testid="main-shell" id="catalog">
          <FeaturedCategoryTrigger
            categoryId="cat-fnb-2"
            label="Featured Makanan"
            targetCatalogId="catalog"
          />
          <CatalogFilterShell
            categories={mockFnbCategories}
            instanceId="main"
            labels={idChrome.catalog}
          >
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
            labels={idChrome.catalog}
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
      </StorefrontCatalogFilterProvider>,
    )

    const headerSearch = page.getByRole('searchbox', { name: 'Cari di header...' })
    const scopedSearch = page.getByRole('searchbox', { name: 'Cari kopi...' })

    await expect.element(headerSearch).toBeVisible()
    await expect.element(scopedSearch).toBeVisible()
    await expect.element(page.getByText('Main Kopi Susu')).toBeVisible()
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()

    // FeaturedCategoryTrigger updates shared activeCategory without affecting scoped shell
    await page.getByRole('button', { name: 'Featured Makanan' }).click()
    await expect.element(page.getByText('Main Donat')).toBeVisible()
    await expect.element(page.getByText('Main Kopi Susu')).not.toBeVisible()
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()

    // HeaderNavSearchTrigger updates shared searchQuery without affecting scoped shell
    await headerSearch.fill('kopi')
    await expect.element(page.getByText('Main Donat')).not.toBeVisible()
    await expect.element(page.getByText('Main Kopi Susu')).not.toBeVisible()
    await expect.element(page.getByText('Produk Tidak Ditemukan')).toBeVisible()
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()

    // Reset Filter resets both activeCategory and shared header search input
    await page.getByRole('button', { name: 'Reset Filter' }).click()
    await expect.element(headerSearch).toHaveValue('')
    await expect.element(page.getByText('Main Kopi Susu')).toBeVisible()
    await expect.element(page.getByText('Main Donat')).toBeVisible()

    // Scoped search operates independently
    await scopedSearch.fill('tubruk')
    await expect.element(page.getByText('Scoped Kopi Tubruk')).toBeVisible()
    await expect.element(headerSearch).toHaveValue('')
  })

  it('wires StorefrontCatalogFilterProvider inside RoastCraftRenderer across header search, featured categories, and catalog grid', async () => {
    await page.viewport(1280, 720)

    const tenant = {
      ...mockStorefrontTenant,
      customDomain: null,
      defaultLocale: 'id',
      operatingHours: { isOpen: true },
      packageTier: 'starter',
      slug: 'kopi-senja',
      status: 'published',
    } as unknown as Tenant

    const config: StorefrontConfig = {
      id: 'cfg-renderer-filter',
      organizationId: tenant.id,
      status: 'published',
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      sections: [
        {
          id: 'blk-header',
          type: 'header_nav',
          content: { showSearch: true, showTray: false },
          isVisible: true,
          region: 'header',
          sortOrder: 0,
        },
        {
          id: 'blk-featured',
          type: 'featured_categories',
          content: { title: 'Kategori Unggulan' },
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
        {
          id: 'blk-catalog',
          type: 'catalog_grid',
          content: { cols: 2, showCategoryBar: true, showSearch: true, title: 'Menu Kami' },
          isVisible: true,
          region: 'sections',
          sortOrder: 2,
        },
      ],
      theme: {
        fontFamily: 'font-sans',
        layoutId: 'roast-craft',
        themeColor: '#C6936B',
      },
    }

    render(
      <StorefrontIntent.Root chrome={idIntentChrome} tenant={tenant}>
        <RoastCraftRenderer
          categories={mockFnbCategories}
          chrome={idChrome}
          config={config}
          products={[mockFnbProduct, mockSimpleProduct]}
          tenant={tenant}
        >
          <StorefrontIntent.CustomizationModal />
        </RoastCraftRenderer>
      </StorefrontIntent.Root>,
    )

    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()

    await page.getByRole('button', { name: 'Makanan & Snack' }).first().click()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeVisible()

    const headerSearch = page.getByRole('banner').getByRole('searchbox')
    await headerSearch.fill('tidak-ada')
    await expect.element(page.getByText('Produk Tidak Ditemukan')).toBeVisible()

    await page.getByRole('button', { name: 'Reset Filter' }).click()
    await expect.element(headerSearch).toHaveValue('')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
  })

  it('operates StorefrontIntent.ActionTrigger via context without CustomEvent fallbacks', async () => {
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

    render(
      <div>
        <StorefrontIntent.Root chrome={idIntentChrome} tenant={mockStorefrontTenant}>
          <StorefrontIntent.ActionTrigger
            addLabel="Add"
            customizeLabel="Choose Options"
            product={customWithDates}
          />
          <StorefrontIntent.CustomizationModal />
        </StorefrontIntent.Root>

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

    await page.getByRole('button', { name: 'Choose Options: Kopi Susu Gula Aren' }).click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()

    await page.getByRole('button', { name: 'Tambah: Donat Cokelat' }).click()
    await expect.element(page.getByTestId('cart-count')).toHaveTextContent('1')
  })
})

describe('ProductCatalogCategoryBar keyboard navigation', () => {
  it('moves focus via Tab onto the active tab and traverses all tabs with ArrowRight and ArrowLeft while filtering immediately', async () => {
    render(
      <CatalogFilterShell
        categories={mockFnbCategories}
        labels={idChrome.catalog}
        showSearch={false}
      >
        {renderSlotCards()}
      </CatalogFilterShell>,
    )

    const tablist = page.getByRole('tablist', { name: 'Filter Kategori' })
    const allTab = page.getByRole('tab', { name: 'Semua' })
    const coffeeTab = page.getByRole('tab', { name: 'Kopi & Minuman' })
    const snackTab = page.getByRole('tab', { name: 'Makanan & Snack' })

    await expect.element(tablist).toBeVisible()
    await expect.element(allTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()

    await userEvent.tab()
    await expect.element(allTab).toHaveFocus()

    await userEvent.keyboard('{ArrowRight}')
    await expect.element(coffeeTab).toHaveFocus()
    await expect.element(coffeeTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(allTab).toHaveAttribute('aria-selected', 'false')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).not.toBeVisible()

    await userEvent.keyboard('{ArrowRight}')
    await expect.element(snackTab).toHaveFocus()
    await expect.element(snackTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeVisible()

    await userEvent.keyboard('{ArrowLeft}')
    await expect.element(coffeeTab).toHaveFocus()
    await expect.element(coffeeTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).not.toBeVisible()

    await userEvent.keyboard('{ArrowLeft}')
    await expect.element(allTab).toHaveFocus()
    await expect.element(allTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
  })

  it('jumps to first and last tabs with Home and End and wraps focus with loopFocus', async () => {
    render(
      <CatalogFilterShell
        categories={mockFnbCategories}
        labels={idChrome.catalog}
        showSearch={false}
      >
        {renderSlotCards()}
      </CatalogFilterShell>,
    )

    const allTab = page.getByRole('tab', { name: 'Semua' })
    const snackTab = page.getByRole('tab', { name: 'Makanan & Snack' })

    await userEvent.tab()
    await expect.element(allTab).toHaveFocus()

    // ArrowLeft from first tab wraps to last tab
    await userEvent.keyboard('{ArrowLeft}')
    await expect.element(snackTab).toHaveFocus()
    await expect.element(snackTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeVisible()

    // ArrowRight from last tab wraps to first tab
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(allTab).toHaveFocus()
    await expect.element(allTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()

    // End jumps to last tab and filters immediately
    await userEvent.keyboard('{End}')
    await expect.element(snackTab).toHaveFocus()
    await expect.element(snackTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeVisible()

    // Home jumps to first tab and filters immediately
    await userEvent.keyboard('{Home}')
    await expect.element(allTab).toHaveFocus()
    await expect.element(allTab).toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
  })

  it('returns Tab focus to the currently active tab after leaving and re-entering the tablist', async () => {
    render(
      <CatalogFilterShell categories={mockFnbCategories} labels={idChrome.catalog}>
        {renderSlotCards()}
      </CatalogFilterShell>,
    )

    const searchInput = page.getByRole('searchbox')
    const snackTab = page.getByRole('tab', { name: 'Makanan & Snack' })

    await snackTab.click()
    await expect.element(snackTab).toHaveAttribute('aria-selected', 'true')

    await searchInput.click()
    await expect.element(searchInput).toHaveFocus()

    await userEvent.tab()
    await expect.element(snackTab).toHaveFocus()
  })

  it.each(['pills', 'tabs', 'ghost'] as const)(
    'supports keyboard navigation and active selection for the %s variant',
    async variant => {
      render(
        <CatalogFilterShell
          categories={mockFnbCategories}
          labels={idChrome.catalog}
          showCategoryBar={false}
          showSearch={false}
        >
          <ProductCatalogCategoryBar ariaLabel={`Category ${variant}`} variant={variant} />
          {renderSlotCards()}
        </CatalogFilterShell>,
      )

      const tablist = page.getByRole('tablist', { name: `Category ${variant}` })
      const allTab = page.getByRole('tab', { name: 'Semua' })
      const coffeeTab = page.getByRole('tab', { name: 'Kopi & Minuman' })

      await expect.element(tablist).toBeVisible()
      await expect.element(allTab).toHaveAttribute('aria-selected', 'true')
      await expect.element(coffeeTab).toHaveAttribute('aria-selected', 'false')

      await userEvent.tab()
      await expect.element(allTab).toHaveFocus()

      await userEvent.keyboard('{ArrowRight}')
      await expect.element(coffeeTab).toHaveFocus()
      await expect.element(coffeeTab).toHaveAttribute('aria-selected', 'true')
      await expect.element(allTab).toHaveAttribute('aria-selected', 'false')
      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Donat Cokelat')).not.toBeVisible()
    },
  )
})
