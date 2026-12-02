import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import {
  mockFnbCategories,
  mockFnbProduct,
  mockRetailProduct,
  mockSimpleProduct,
} from '../__fixtures__/storefront-fixtures'
import { ProductCatalog } from './index'

import '@/styles/globals.css'

describe('ProductCatalog Compound Components Browser Mode Tests', () => {
  const fnbProducts = [mockFnbProduct, mockSimpleProduct]

  // =========================================================================
  // 1. Root, Category Bar, and Grid Filtering
  // =========================================================================

  describe('category tab filtering', () => {
    it('renders all products when "Semua" tab is active by default', async () => {
      render(
        <ProductCatalog.Root categories={mockFnbCategories} products={fnbProducts}>
          <ProductCatalog.CategoryBar />
          <ProductCatalog.Grid />
        </ProductCatalog.Root>,
      )

      await expect.element(page.getByRole('tab', { name: 'Semua' })).toBeVisible()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    })

    it('filters products when clicking category tabs', async () => {
      render(
        <ProductCatalog.Root categories={mockFnbCategories} products={fnbProducts}>
          <ProductCatalog.CategoryBar />
          <ProductCatalog.Grid />
        </ProductCatalog.Root>,
      )

      // Click "Makanan & Snack" tab
      await page.getByRole('tab', { name: 'Makanan & Snack' }).click()

      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeInTheDocument()

      // Click "Kopi & Minuman" tab
      await page.getByRole('tab', { name: 'Kopi & Minuman' }).click()

      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Donat Cokelat')).not.toBeInTheDocument()

      // Click "Semua" tab
      await page.getByRole('tab', { name: 'Semua' }).click()

      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    })

    it('excludes draft and archived products while rendering active products', async () => {
      const mixedStatusProducts = [
        { ...mockFnbProduct, status: 'active' as const },
        { ...mockSimpleProduct, id: 'prod-draft', name: 'Draft Donut', status: 'draft' as const },
        {
          ...mockRetailProduct,
          id: 'prod-archived',
          name: 'Archived Tee',
          categoryId: 'cat-fnb-2',
          status: 'archived' as const,
        },
      ]

      render(
        <ProductCatalog.Root categories={mockFnbCategories} products={mixedStatusProducts}>
          <ProductCatalog.Grid />
        </ProductCatalog.Root>,
      )

      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Draft Donut')).not.toBeInTheDocument()
      await expect.element(page.getByText('Archived Tee')).not.toBeInTheDocument()
    })
  })

  // =========================================================================
  // 2. Search Input with Real Typing & Clear Events
  // =========================================================================

  describe('search input filtering', () => {
    it('filters products by name typing into searchbox', async () => {
      render(
        <ProductCatalog.Root categories={mockFnbCategories} products={fnbProducts}>
          <ProductCatalog.SearchInput />
          <ProductCatalog.Grid />
        </ProductCatalog.Root>,
      )

      const searchInput = page.getByRole('searchbox')
      await searchInput.fill('Donat')

      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeInTheDocument()
    })

    it('filters products by description substring', async () => {
      render(
        <ProductCatalog.Root categories={mockFnbCategories} products={fnbProducts}>
          <ProductCatalog.SearchInput />
          <ProductCatalog.Grid />
        </ProductCatalog.Root>,
      )

      const searchInput = page.getByRole('searchbox')
      await searchInput.fill('susu segar')

      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Donat Cokelat')).not.toBeInTheDocument()
    })

    it('clears search query and restores all products when clicking clear button', async () => {
      render(
        <ProductCatalog.Root categories={mockFnbCategories} products={fnbProducts}>
          <ProductCatalog.SearchInput />
          <ProductCatalog.Grid />
        </ProductCatalog.Root>,
      )

      const searchInput = page.getByRole('searchbox')
      await searchInput.fill('Donat')

      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeInTheDocument()

      await page.getByRole('button', { name: 'Hapus pencarian' }).click()

      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    })
  })

  // =========================================================================
  // 3. Empty State & Reset Filter
  // =========================================================================

  describe('empty state and reset', () => {
    it('displays empty state when search query matches no products and resets on button click', async () => {
      render(
        <ProductCatalog.Root categories={mockFnbCategories} products={fnbProducts}>
          <ProductCatalog.SearchInput />
          <ProductCatalog.Grid />
          <ProductCatalog.Empty />
        </ProductCatalog.Root>,
      )

      const searchInput = page.getByRole('searchbox')
      await searchInput.fill('ProdukGaib123')

      await expect.element(page.getByText('Produk Tidak Ditemukan')).toBeVisible()
      await expect
        .element(
          page.getByText(
            'Tidak ada produk yang sesuai dengan filter atau kata kunci pencarian Anda.',
          ),
        )
        .toBeVisible()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).not.toBeInTheDocument()
      await expect.element(page.getByText('Donat Cokelat')).not.toBeInTheDocument()

      await page.getByRole('button', { name: 'Reset Filter' }).click()

      await expect.element(page.getByText('Produk Tidak Ditemukan')).not.toBeInTheDocument()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
    })
  })

  // =========================================================================
  // 4. Product Card Presentation Logic: Pricing & Badges
  // =========================================================================

  describe('product card presentation', () => {
    it('displays formatted IDR price, strikethrough original price, and discount badge', async () => {
      render(<ProductCatalog.Card product={mockFnbProduct} />)

      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
      await expect.element(page.getByText('Rp 20.000')).toBeVisible()
      await expect.element(page.getByText('Rp 25.000')).toBeVisible()
      await expect.element(page.getByText('-20%')).toBeVisible()
    })

    it('does not display discount badge when product has no original price', async () => {
      render(<ProductCatalog.Card product={mockSimpleProduct} />)

      await expect.element(page.getByText('Donat Cokelat')).toBeVisible()
      await expect.element(page.getByText('Rp 12.000')).toBeVisible()
      await expect.element(page.getByText(/%/)).not.toBeInTheDocument()
    })
  })

  // =========================================================================
  // 5. Card Action Button Seams: Direct Add vs Customization Dialog
  // =========================================================================

  describe('card action button seams', () => {
    it('dispatches onAddToCart callback for simple products without variants', async () => {
      const onAddToCart = vi.fn()
      const onSelect = vi.fn()

      render(
        <ProductCatalog.Card
          product={mockSimpleProduct}
          onAddToCart={onAddToCart}
          onSelect={onSelect}
        />,
      )

      await page.getByRole('button', { name: /Tambah: Donat Cokelat/i }).click()

      expect(onAddToCart).toHaveBeenCalledTimes(1)
      expect(onAddToCart).toHaveBeenCalledWith(mockSimpleProduct)
      expect(onSelect).not.toHaveBeenCalled()
    })

    it('dispatches onSelect callback for customizable products with variants', async () => {
      const onAddToCart = vi.fn()
      const onSelect = vi.fn()

      render(
        <ProductCatalog.Card
          product={mockFnbProduct}
          onAddToCart={onAddToCart}
          onSelect={onSelect}
        />,
      )

      await page.getByRole('button', { name: /Pilih Opsi: Kopi Susu Gula Aren/i }).click()

      expect(onSelect).toHaveBeenCalledTimes(1)
      expect(onSelect).toHaveBeenCalledWith(mockFnbProduct)
      expect(onAddToCart).not.toHaveBeenCalled()
    })
  })

  // =========================================================================
  // 6. Retail Archetype Preset
  // =========================================================================

  describe('retail archetype preset', () => {
    it('renders retail product with discount badge and triggers add to cart', async () => {
      const onAddToCart = vi.fn()

      render(<ProductCatalog.Card product={mockRetailProduct} onAddToCart={onAddToCart} />)

      await expect.element(page.getByText('Overdose Boxy Tee')).toBeVisible()
      await expect.element(page.getByText('Rp 185.000')).toBeVisible()
      await expect.element(page.getByText('Rp 220.000')).toBeVisible()
      await expect.element(page.getByText('-16%')).toBeVisible()

      await page.getByRole('button', { name: /Tambah: Overdose Boxy Tee/i }).click()
      expect(onAddToCart).toHaveBeenCalledWith(mockRetailProduct)
    })

    it('applies outline-image-outline on product photo container only when imageUrl is present', async () => {
      const { container } = await render(
        <div>
          <ProductCatalog.Card product={mockFnbProduct} />
          <ProductCatalog.Card product={{ ...mockSimpleProduct, imageUrl: null }} />
        </div>,
      )

      const mediaContainers = container.querySelectorAll('[data-slot="catalog-card-media"]')
      expect(mediaContainers).toHaveLength(2)
      expect(mediaContainers[0].className).toContain('outline-1')
      expect(mediaContainers[0].className).toContain('outline-image-outline')
      expect(mediaContainers[0].className).toContain('-outline-offset-1')
      expect(mediaContainers[1].className).not.toContain('outline-image-outline')
    })

    it('renders SearchInput with 44px height, 16px base text, MeracikWeb tokens, and 44px clear button hit target', async () => {
      await render(
        <ProductCatalog.Root categories={mockFnbCategories} products={fnbProducts}>
          <ProductCatalog.SearchInput />
          <ProductCatalog.Grid />
        </ProductCatalog.Root>,
      )

      const searchInput = page.getByRole('searchbox')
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

      const clearBtn = page.getByRole('button', { name: 'Hapus pencarian' })
      await expect.element(clearBtn).toBeVisible()
      await vi.waitFor(() => {
        const afterStyle = window.getComputedStyle(clearBtn.element(), '::after')
        const rect = clearBtn.element().getBoundingClientRect()
        const hitWidth = Math.max(rect.width, Number.parseFloat(afterStyle.width) || 0)
        const hitHeight = Math.max(rect.height, Number.parseFloat(afterStyle.height) || 0)
        expect(hitWidth).toBeGreaterThanOrEqual(44)
        expect(hitHeight).toBeGreaterThanOrEqual(44)
      })
    })
  })

  describe('english Storefront Chrome props', () => {
    it('renders English labels across CategoryBar, SearchInput, Grid/Card, and Empty state', async () => {
      render(
        <ProductCatalog.Root
          allCategoryLabel="All"
          categories={mockFnbCategories}
          products={fnbProducts}
        >
          <ProductCatalog.SearchInput
            clearSearchLabel="Clear search"
            placeholder="Search products..."
          />
          <ProductCatalog.CategoryBar ariaLabel="Category Filter" />
          <ProductCatalog.Grid addLabel="Add" customizeLabel="Choose Options" />
          <ProductCatalog.Empty
            actionLabel="Reset Filters"
            description="No products match your selected category or search query."
            title="No Products Found"
          />
        </ProductCatalog.Root>,
      )

      await expect.element(page.getByRole('tablist', { name: 'Category Filter' })).toBeVisible()
      await expect.element(page.getByRole('tab', { name: 'All' })).toBeVisible()
      await expect.element(page.getByPlaceholder('Search products...')).toBeVisible()
      await expect
        .element(page.getByRole('button', { name: 'Choose Options: Kopi Susu Gula Aren' }))
        .toBeVisible()
      await expect.element(page.getByRole('button', { name: 'Add: Donat Cokelat' })).toBeVisible()

      const searchInput = page.getByRole('searchbox')
      await searchInput.fill('NoSuchItemXYZ')

      await expect.element(page.getByRole('button', { name: 'Clear search' })).toBeVisible()
      await expect.element(page.getByText('No Products Found')).toBeVisible()
      await expect
        .element(page.getByText('No products match your selected category or search query.'))
        .toBeVisible()

      await page.getByRole('button', { name: 'Reset Filters' }).click()
      await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
    })
  })
  describe('analytics tracking with tenantSlug and preview suppression', () => {
    it('emits both product_click and cart_add on direct add, and product_click on customize select', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/')

      try {
        render(
          <ProductCatalog.Root
            categories={mockFnbCategories}
            products={fnbProducts}
            tenantSlug="kopi-senja"
          >
            <ProductCatalog.Grid />
          </ProductCatalog.Root>,
        )

        await page.getByRole('button', { name: /Tambah: Donat Cokelat/i }).click()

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

        await page.getByRole('button', { name: /Pilih Opsi: Kopi Susu Gula Aren/i }).click()

        expect(fetchSpy).toHaveBeenCalledTimes(3)
        expect(JSON.parse(fetchSpy.mock.calls[2][1]?.body as string)).toEqual({
          event: 'product_click',
          slug: 'kopi-senja',
          metadata: {
            categoryId: mockFnbProduct.categoryId,
            productId: mockFnbProduct.id,
          },
        })
      } finally {
        window.history.pushState({}, '', originalPath)
        fetchSpy.mockRestore()
      }
    })

    it('suppresses analytics fetches on /preview/* paths even when tenantSlug is provided', async () => {
      const fetchSpy = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }))
      const originalPath = window.location.pathname
      window.history.pushState({}, '', '/preview/kopi-senja')

      try {
        render(
          <ProductCatalog.Root
            categories={mockFnbCategories}
            products={fnbProducts}
            tenantSlug="kopi-senja"
          >
            <ProductCatalog.Grid />
          </ProductCatalog.Root>,
        )

        await page.getByRole('button', { name: /Tambah: Donat Cokelat/i }).click()
        await page.getByRole('button', { name: /Pilih Opsi: Kopi Susu Gula Aren/i }).click()

        expect(fetchSpy).not.toHaveBeenCalled()
      } finally {
        window.history.pushState({}, '', originalPath)
        fetchSpy.mockRestore()
      }
    })
  })
})
