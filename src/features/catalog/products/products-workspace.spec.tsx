import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing'

import type { CatalogCategory, CatalogProduct } from '../types'

import { NextIntlClientProvider } from 'next-intl'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { bulkDeleteProductsAction, deleteProductAction } from '../actions'
import { ProductsWorkspace } from './products-workspace'

import '@/styles/globals.css'

const mockRouterPush = vi.fn()
const mockRouterRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/products',
  useRouter: () => ({
    push: mockRouterPush,
    refresh: mockRouterRefresh,
  }),
}))

vi.mock('../actions', () => ({
  bulkDeleteProductsAction: vi.fn(),
  bulkUpdateProductsAction: vi.fn(),
  deleteProductAction: vi.fn(),
  updateStockAction: vi.fn(),
}))

function createProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: overrides.id ?? '11111111-1111-4111-8111-111111111111',
    name: overrides.name ?? 'Es Kopi Susu',
    basePrice: overrides.basePrice ?? 25000,
    categoryId: overrides.categoryId !== undefined ? overrides.categoryId : 'cat-1',
    categoryName: overrides.categoryName !== undefined ? overrides.categoryName : 'Kopi',
    createdAt: overrides.createdAt ?? new Date('2026-10-01T10:00:00.000Z'),
    description: overrides.description ?? null,
    duration: overrides.duration ?? null,
    imageGallery: overrides.imageGallery ?? [],
    imageStorageKey: overrides.imageStorageKey ?? null,
    imageUrl: overrides.imageUrl ?? null,
    lowStockThreshold: overrides.lowStockThreshold !== undefined ? overrides.lowStockThreshold : 15,
    originalPrice: overrides.originalPrice ?? null,
    sku: overrides.sku !== undefined ? overrides.sku : 'EKS-001',
    sortOrder: overrides.sortOrder ?? 0,
    specifications: overrides.specifications ?? [],
    status: overrides.status ?? 'active',
    stock: overrides.stock !== undefined ? overrides.stock : 20,
    updatedAt: overrides.updatedAt ?? new Date('2026-10-01T10:00:00.000Z'),
    variants: overrides.variants ?? [],
  }
}

const SAMPLE_CATEGORIES: CatalogCategory[] = [
  {
    id: 'cat-1',
    name: 'Kopi',
    productCount: 2,
    slug: 'kopi',
    sortOrder: 0,
  },
  {
    id: 'cat-2',
    name: 'Pastry',
    productCount: 1,
    slug: 'pastry',
    sortOrder: 1,
  },
]

interface RenderWorkspaceNuqsOptions {
  onUrlUpdate?: OnUrlUpdateFunction
  searchParams?: string | Record<string, string> | URLSearchParams
}

function renderWorkspace(
  props: Partial<React.ComponentProps<typeof ProductsWorkspace>> = {},
  locale: 'en' | 'id' = 'en',
  nuqsOptions: RenderWorkspaceNuqsOptions = {},
) {
  const messages = getTestMessagesForLocale(locale)
  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Jakarta"
      messages={{
        catalog: messages.catalog,
        common: messages.common,
      }}
    >
      <div className="bg-page p-6">
        <ProductsWorkspace
          initialCategories={SAMPLE_CATEGORIES}
          initialProducts={[]}
          maxProducts={20}
          {...props}
        />
      </div>
    </NextIntlClientProvider>,
    {
      wrapper: withNuqsTestingAdapter({
        hasMemory: true,
        searchParams: nuqsOptions.searchParams,
        onUrlUpdate: nuqsOptions.onUrlUpdate,
      }),
    },
  )
}

describe('ProductsWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(async () => {
    await cleanup()
  })

  it('renders unfiltered KPI cards with locale-aware percentage formatting in id and en', async () => {
    // 29 active out of 36 total = 80.555...% -> 80,6% (id) vs 80.6% (en)
    const products: CatalogProduct[] = Array.from({ length: 36 }, (_, idx) =>
      createProduct({
        id: `prod-${idx + 1}`,
        name: `Product ${idx + 1}`,
        basePrice: 10000,
        lowStockThreshold: 15,
        sku: `SKU-${idx + 1}`,
        status: idx < 29 ? 'active' : idx < 34 ? 'draft' : 'archived',
        stock: idx === 0 ? 0 : idx === 1 ? 5 : 20,
      }),
    )

    const idRender = await renderWorkspace(
      {
        initialProducts: products,
        maxProducts: 100,
      },
      'id',
      { searchParams: { q: 'Product 1' } },
    )

    // KPIs remain unfiltered despite ?q=Product 1
    await expect.element(page.getByText('36', { exact: true }).first()).toBeVisible()
    await expect.element(page.getByText('80,6% dari katalog')).toBeVisible()
    await expect.element(page.getByText('5 draf · 2 diarsipkan')).toBeVisible()
    await expect.element(page.getByText('1 stok habis')).toBeVisible()
    await expect.element(page.getByText('Rp 6.850.000')).toBeVisible()

    await idRender.unmount()
    // English formatting
    await renderWorkspace(
      {
        initialProducts: products,
        maxProducts: 100,
      },
      'en',
      { searchParams: { q: 'Product 1' } },
    )

    await expect.element(page.getByText('80.6% of catalog')).toBeVisible()
    await expect.element(page.getByText('5 drafts · 2 archived')).toBeVisible()
    await expect.element(page.getByText('1 out of stock')).toBeVisible()
  })
  it('renders quota badge, enables Add product below cap, and disables with Upgrade plan link at cap', async () => {
    const oneProduct = [createProduct({ id: 'p-1', name: 'Kopi Tubruk', stock: null })]

    const belowCapRender = await renderWorkspace({
      initialProducts: oneProduct,
      maxProducts: 7,
    })

    await expect.element(page.getByText('Products: 1 / 7')).toBeVisible()
    await expect.element(page.getByText('Not tracked')).toBeVisible()
    const addLink = page.getByRole('link', { name: 'Add product' })
    await expect.element(addLink).toHaveAttribute('href', '/dashboard/products/new')

    await belowCapRender.unmount()
    await renderWorkspace({
      maxProducts: 2,
      initialProducts: [
        createProduct({ id: 'p-1', name: 'Kopi 1' }),
        createProduct({ id: 'p-2', name: 'Kopi 2' }),
      ],
    })

    await expect.element(page.getByText('Products: 2 / 2')).toBeVisible()
    const disabledAddButton = page.getByRole('button', { name: 'Add product' })
    await expect.element(disabledAddButton).toBeDisabled()
    const upgradeLink = page.getByRole('link', { name: 'Upgrade plan' })
    await expect.element(upgradeLink).toHaveAttribute('href', '/dashboard/settings?tab=billing')
  })

  it('supports shallow URL search with 300ms debounce, immediate clear flush, multi-select filters, sort, and page clamping', async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()
    const products: CatalogProduct[] = [
      ...Array.from({ length: 22 }, (_, idx) =>
        createProduct({
          id: `coffee-${idx + 1}`,
          name: `Coffee ${String(idx + 1).padStart(2, '0')}`,
          basePrice: (idx + 1) * 10000,
          categoryId: 'cat-1',
          categoryName: 'Kopi',
          sku: `COF-${idx + 1}`,
          sortOrder: idx,
          status: 'active',
          stock: 30,
        }),
      ),
      createProduct({
        id: 'pastry-1',
        name: 'Butter Croissant',
        basePrice: 35000,
        categoryId: null,
        categoryName: null,
        lowStockThreshold: 10,
        originalPrice: 50000,
        sku: 'PAS-001',
        sortOrder: 25,
        status: 'draft',
        stock: 0,
      }),
    ]

    await renderWorkspace(
      {
        initialProducts: products,
        maxProducts: 50,
      },
      'en',
      {
        searchParams: { page: '-4' },
        onUrlUpdate,
      },
    )

    // Negative page param clamps to page 1 showing 20 rows out of 23
    await expect.element(page.getByRole('table')).toHaveAttribute('data-slot', 'table')
    for (const columnHeader of page.getByRole('columnheader').all()) {
      await expect.element(columnHeader).toHaveAttribute('scope', 'col')
    }
    await expect.element(page.getByRole('navigation', { name: 'Product pagination' })).toBeVisible()
    await expect.element(page.getByText('Showing 1-20 of 23')).toBeVisible()
    await expect.element(page.getByText('Page 1 of 2')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await expect.element(page.getByRole('link', { name: 'Coffee 01' })).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Butter Croissant' }))
      .not.toBeInTheDocument()

    // Pagination Next -> Page 2 via shallow replace
    await page.getByRole('button', { name: 'Next' }).click()
    await expect.element(page.getByText('Showing 21-23 of 23')).toBeVisible()
    await expect.element(page.getByText('Page 2 of 2')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Next' })).toBeDisabled()
    await expect.element(page.getByRole('link', { name: 'Butter Croissant' })).toBeVisible()
    await expect.element(page.getByText('-30%')).toBeVisible()
    await vi.waitFor(() => {
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({ history: 'replace', shallow: true }),
          queryString: '?page=2',
        }),
      )
    })

    // Open Filters popover, select Active + Draft + Uncategorized + Out of stock, apply (resets page=1 and clears default)
    await page.getByRole('button', { name: /Filters/ }).click()
    await expect.element(page.getByRole('checkbox', { name: 'Low stock' })).toBeVisible()
    await expect.element(page.getByRole('checkbox', { name: 'Out of stock' })).toBeVisible()
    await expect.element(page.getByRole('checkbox', { name: 'Untracked' })).not.toBeInTheDocument()
    await page.getByRole('checkbox', { name: /Active/ }).click()
    await page.getByRole('checkbox', { name: /Draft/ }).click()
    await page.getByRole('checkbox', { name: 'Uncategorized' }).click()
    await page.getByRole('checkbox', { name: 'Out of stock' }).click()
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await expect.element(page.getByRole('button', { name: 'Filters (4)' })).toBeVisible()
    await expect.element(page.getByText('Status: Active')).toBeVisible()
    await expect.element(page.getByText('Status: Draft')).toBeVisible()
    await expect.element(page.getByText('Category: Uncategorized')).toBeVisible()
    await expect.element(page.getByText('Stock: Out of stock')).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Butter Croissant' })).toBeVisible()
    await expect.element(page.getByText('Showing 1-1 of 1')).toBeVisible()
    await vi.waitFor(() => {
      const lastEvent = onUrlUpdate.mock.calls.at(-1)?.[0]
      expect(lastEvent?.options).toMatchObject({ history: 'replace', shallow: true })
      expect(lastEvent?.searchParams.get('status')).toBe('active,draft')
      expect(lastEvent?.searchParams.get('category')).toBe('uncategorized')
      expect(lastEvent?.searchParams.get('stock')).toBe('out')
      expect(lastEvent?.searchParams.has('page')).toBe(false)
    })

    // Clear all filters omits defaults from URL (clearOnDefault)
    await page.getByRole('button', { name: 'Clear all' }).click()
    await expect.element(page.getByText('Showing 1-20 of 23')).toBeVisible()
    await vi.waitFor(() => {
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: '',
        }),
      )
    })

    // Search updates UI immediately and debounces URL update by 300ms
    const searchInput = page.getByRole('searchbox')
    await searchInput.click()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      onUrlUpdate.mockClear()
      await userEvent.keyboard('PAS-001')
      await expect.element(page.getByText('Search: PAS-001')).toBeVisible()
      await expect.element(page.getByRole('link', { name: 'Butter Croissant' })).toBeVisible()
      await vi.advanceTimersByTimeAsync(299)
      expect(onUrlUpdate).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(60)
      expect(onUrlUpdate).toHaveBeenCalledTimes(1)
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({ history: 'replace', shallow: true }),
          queryString: '?q=PAS-001',
        }),
      )

      // Clearing search flushes URL immediately without waiting 300ms debounce
      onUrlUpdate.mockClear()
      await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}{Backspace}')
      await vi.advanceTimersByTimeAsync(60)
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: '',
        }),
      )
    } finally {
      vi.useRealTimers()
    }
    await expect.element(page.getByText('Showing 1-20 of 23')).toBeVisible()

    // Sort Select
    await page.getByRole('combobox', { name: 'Sort' }).click()
    await page.getByRole('option', { name: 'Price: High to low' }).click()
    await vi.waitFor(() => {
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({ history: 'replace', shallow: true }),
          queryString: '?sort=price_desc',
        }),
      )
    })
  })

  it('distinguishes zero-product onboarding empty state from filtered no-match empty state', async () => {
    const emptyRender = await renderWorkspace({ initialProducts: [], maxProducts: 20 })
    await expect.element(page.getByText('No products yet')).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Add product' }).nth(1)).toBeVisible()
    await emptyRender.unmount()

    await renderWorkspace(
      {
        initialProducts: [createProduct({ id: 'p-1', name: 'Matcha Latte' })],
        maxProducts: 20,
      },
      'en',
      { searchParams: { q: 'NonExistent' } },
    )

    await expect.element(page.getByText('No products match "NonExistent"')).toBeVisible()
    await page.getByRole('button', { name: 'Clear search & filters' }).click()
    await expect.element(page.getByRole('link', { name: 'Matcha Latte' })).toBeVisible()
  })
  it('navigates on row click, isolates checkbox selection, and exposes accessible row Actions menu', async () => {
    const product = createProduct({
      id: 'prod-123',
      name: 'Kopi Aren',
      lowStockThreshold: 15,
      stock: 8,
    })

    await renderWorkspace({
      initialProducts: [product],
      maxProducts: 20,
    })

    // Row checkbox does not trigger row navigation
    await page.getByRole('checkbox', { name: 'Select Kopi Aren' }).click()
    expect(mockRouterPush).not.toHaveBeenCalled()
    await expect.element(page.getByText('1 selected')).toBeVisible()
    const selectedRow = page.getByRole('row', { name: /Kopi Aren/ })
    await expect.element(selectedRow).toHaveAttribute('data-state', 'selected')
    // Actions menu button has accessible label and does not trigger row navigation
    await page.getByRole('button', { name: 'Actions for Kopi Aren' }).click()
    expect(mockRouterPush).not.toHaveBeenCalled()

    await expect
      .element(page.getByRole('menuitem', { name: 'Edit' }))
      .toHaveAttribute('href', '/dashboard/products/prod-123/edit')
    await page.getByRole('menuitem', { name: 'Update stock' }).click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()

    await page.getByRole('button', { name: 'Actions for Kopi Aren' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    await expect.element(page.getByRole('alertdialog')).toBeVisible()
    await expect.element(page.getByText('Delete "Kopi Aren"?')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument()
    // Clicking non-interactive cell navigates to edit
    await page.getByText('8 in stock').click()
    expect(mockRouterPush).toHaveBeenCalledWith('/dashboard/products/prod-123/edit')
  })
  it('preserves untracked stock URL filter chip even though popover omits Untracked checkbox', async () => {
    await renderWorkspace(
      {
        maxProducts: 20,
        initialProducts: [
          createProduct({ id: 'p-1', name: 'Untracked Item', stock: null }),
          createProduct({ id: 'p-2', name: 'Tracked Item', stock: 10 }),
        ],
      },
      'en',
      { searchParams: { stock: 'untracked' } },
    )

    await expect.element(page.getByText('Stock: Untracked')).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Untracked Item' })).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Tracked Item' })).not.toBeInTheDocument()
  })

  it('opens BulkActionsBar, UpdateStockDialog, and ExportCatalogDialog from workspace triggers', async () => {
    const product = createProduct({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Kopi Tubruk',
      lowStockThreshold: 15,
      stock: 10,
    })

    await renderWorkspace({
      initialProducts: [product],
      maxProducts: 20,
    })

    // Select row -> BulkActionsBar actions appear
    await page.getByRole('checkbox', { name: 'Select Kopi Tubruk' }).click()
    await expect.element(page.getByText('1 selected')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Set status' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Set category' })).toBeVisible()

    // Bulk Update stock opens UpdateStockDialog
    await page.getByRole('button', { name: 'Update stock' }).click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await expect.element(page.getByText('10 units -> 10 units')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()

    // Export catalog opens ExportCatalogDialog
    await page.getByRole('button', { name: 'Export catalog' }).click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await expect.element(page.getByText('All 1 products')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens DeleteProductsDialog from BulkActionsBar and row Actions menu with warning copy', async () => {
    const mockDeleteSingle = vi.mocked(deleteProductAction)
    const mockBulkDelete = vi.mocked(bulkDeleteProductsAction)
    mockDeleteSingle.mockResolvedValue({ data: { success: true } })
    mockBulkDelete.mockResolvedValue({ data: { deletedCount: 2 } })

    const productA = createProduct({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Kopi Tubruk',
    })
    const productB = createProduct({
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Teh Tarik',
    })

    await renderWorkspace({
      initialProducts: [productA, productB],
      maxProducts: 20,
    })

    // Row Actions -> Delete opens single DeleteProductsDialog
    await page.getByRole('button', { name: 'Actions for Kopi Tubruk' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    await expect.element(page.getByRole('alertdialog')).toBeVisible()
    await expect.element(page.getByText('Delete "Kopi Tubruk"?')).toBeVisible()
    await expect
      .element(
        page.getByText(
          'This permanently removes this product and its variant options from your catalog and storefront.',
        ),
      )
      .toBeVisible()
    await page.getByRole('button', { name: 'Delete product' }).click()

    await vi.waitFor(() => {
      expect(mockDeleteSingle).toHaveBeenCalledWith({
        productId: '11111111-1111-4111-8111-111111111111',
      })
    })
    expect(mockRouterRefresh).toHaveBeenCalledTimes(1)

    // Bulk selection -> BulkActionsBar Delete opens bulk DeleteProductsDialog
    await page.getByRole('checkbox', { name: 'Select Kopi Tubruk' }).click()
    await page.getByRole('checkbox', { name: 'Select Teh Tarik' }).click()
    await page.getByRole('button', { name: 'Delete' }).click()

    await expect.element(page.getByRole('alertdialog')).toBeVisible()
    await expect
      .element(
        page.getByText(
          'This permanently removes 2 selected products and their variant options from your catalog and storefront.',
        ),
      )
      .toBeVisible()
    await page.getByRole('button', { name: 'Delete 2 products' }).click()

    await vi.waitFor(() => {
      expect(mockBulkDelete).toHaveBeenCalledWith({
        productIds: [
          '11111111-1111-4111-8111-111111111111',
          '22222222-2222-4222-8222-222222222222',
        ],
      })
    })
    expect(mockRouterRefresh).toHaveBeenCalledTimes(2)
    await expect.element(page.getByText('2 selected')).not.toBeInTheDocument()
  })
})
