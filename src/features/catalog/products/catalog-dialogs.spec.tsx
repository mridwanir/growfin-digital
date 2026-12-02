import type { CatalogCategory, CatalogProduct } from '../types'

import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getMessagesForLocale } from '@/lib/i18n/messages'

import { bulkUpdateProductsAction, updateStockAction } from '../actions'
import { BulkActionsBar } from './bulk-actions-bar'
import { ExportCatalogDialog } from './export-catalog-dialog'
import { UpdateStockDialog } from './update-stock-dialog'

import '@/styles/globals.css'

const mockRouterRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/products',
  useRouter: () => ({
    push: vi.fn(),
    refresh: mockRouterRefresh,
    replace: vi.fn(),
  }),
}))

vi.mock('../actions', () => ({
  bulkDeleteProductsAction: vi.fn(),
  bulkUpdateProductsAction: vi.fn(),
  deleteProductAction: vi.fn(),
  updateStockAction: vi.fn(),
}))

const PRODUCT_ID_1 = '11111111-1111-4111-8111-111111111111'
const PRODUCT_ID_2 = '22222222-2222-4222-8222-222222222222'
const CATEGORY_ID_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function makeProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: PRODUCT_ID_1,
    name: 'Aceh Gayo Beans',
    basePrice: 35000,
    categoryId: CATEGORY_ID_1,
    categoryName: 'Whole Bean',
    createdAt: new Date('2026-11-01T10:00:00.000Z'),
    description: 'Single origin beans',
    duration: null,
    imageGallery: [],
    imageStorageKey: null,
    imageUrl: null,
    lowStockThreshold: 15,
    originalPrice: null,
    sku: 'GAYO-250',
    sortOrder: 0,
    specifications: [],
    status: 'active',
    stock: 142,
    updatedAt: new Date('2026-11-01T10:00:00.000Z'),
    variants: [
      {
        id: 'var-1',
        name: 'Size',
        productId: PRODUCT_ID_1,
        required: true,
        options: [
          { id: 'opt-1', label: 'Regular', priceModifier: 0, sortOrder: 0, variantId: 'var-1' },
          { id: 'opt-2', label: 'Large', priceModifier: 5000, sortOrder: 1, variantId: 'var-1' },
        ],
      },
    ],
    ...overrides,
  }
}

const SAMPLE_CATEGORIES: CatalogCategory[] = [
  {
    id: CATEGORY_ID_1,
    name: 'Whole Bean',
    productCount: 2,
    slug: 'whole-bean',
    sortOrder: 0,
  },
]

function renderWithIntl(ui: React.ReactNode, locale: 'en' | 'id' = 'en') {
  return render(
    <NextIntlClientProvider locale={locale} messages={getMessagesForLocale(locale)}>
      {ui}
    </NextIntlClientProvider>,
  )
}

describe('BulkActionsBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(async () => {
    await cleanup()
  })

  it('renders when products are selected and applies Set status and Set category (including Uncategorized)', async () => {
    const mockBulkUpdate = vi.mocked(bulkUpdateProductsAction)
    mockBulkUpdate.mockResolvedValue({ data: { updatedCount: 2 }, success: true })

    const onClearSelection = vi.fn()
    const onOpenUpdateStock = vi.fn()
    const onOpenDelete = vi.fn()
    const onUpdated = vi.fn()

    const products = [
      makeProduct({ id: PRODUCT_ID_1, name: 'Aceh Gayo Beans' }),
      makeProduct({ id: PRODUCT_ID_2, name: 'Toraja Kalosi' }),
    ]

    renderWithIntl(
      <BulkActionsBar
        categories={SAMPLE_CATEGORIES}
        selectedProducts={products}
        onClearSelection={onClearSelection}
        onOpenDelete={onOpenDelete}
        onOpenUpdateStock={onOpenUpdateStock}
        onUpdated={onUpdated}
      />,
    )

    await expect.element(page.getByText('2 selected')).toBeVisible()

    // Set status -> Draft
    await page.getByRole('button', { name: 'Set status' }).click()
    await page.getByRole('menuitem', { name: 'Draft' }).click()

    await vi.waitFor(() => {
      expect(mockBulkUpdate).toHaveBeenCalledWith({
        operation: { type: 'status', status: 'draft' },
        productIds: [PRODUCT_ID_1, PRODUCT_ID_2],
      })
    })
    expect(onClearSelection).toHaveBeenCalledTimes(1)
    expect(mockRouterRefresh).toHaveBeenCalledTimes(1)
    expect(onUpdated).toHaveBeenCalledTimes(1)

    // Set category -> Uncategorized
    await page.getByRole('button', { name: 'Set category' }).click()
    await page.getByRole('menuitem', { name: 'Uncategorized' }).click()

    await vi.waitFor(() => {
      expect(mockBulkUpdate).toHaveBeenCalledWith({
        operation: { type: 'category', categoryId: null },
        productIds: [PRODUCT_ID_1, PRODUCT_ID_2],
      })
    })

    // Update stock & Delete triggers
    await page.getByRole('button', { name: 'Update stock' }).click()
    expect(onOpenUpdateStock).toHaveBeenCalledWith(products)

    await page.getByRole('button', { name: 'Delete' }).click()
    expect(onOpenDelete).toHaveBeenCalledWith(products)
  })

  it('displays an alert error and preserves selection when bulk update fails', async () => {
    const mockBulkUpdate = vi.mocked(bulkUpdateProductsAction)
    mockBulkUpdate.mockResolvedValue({ error: 'Database unavailable', success: false })
    const onClearSelection = vi.fn()

    renderWithIntl(
      <BulkActionsBar
        categories={SAMPLE_CATEGORIES}
        selectedProducts={[makeProduct()]}
        onClearSelection={onClearSelection}
        onOpenDelete={vi.fn()}
        onOpenUpdateStock={vi.fn()}
      />,
    )

    await page.getByRole('button', { name: 'Set status' }).click()
    await page.getByRole('menuitem', { name: 'Archived' }).click()

    await expect.element(page.getByRole('alert')).toHaveTextContent('Database unavailable')
    expect(onClearSelection).not.toHaveBeenCalled()
  })

  it('assigns a specific category and supports Clear selection button', async () => {
    const mockBulkUpdate = vi.mocked(bulkUpdateProductsAction)
    mockBulkUpdate.mockResolvedValue({ data: { updatedCount: 1 }, success: true })
    const onClearSelection = vi.fn()

    renderWithIntl(
      <BulkActionsBar
        categories={SAMPLE_CATEGORIES}
        selectedProducts={[makeProduct()]}
        onClearSelection={onClearSelection}
        onOpenDelete={vi.fn()}
        onOpenUpdateStock={vi.fn()}
      />,
    )

    await page.getByRole('button', { name: 'Set category' }).click()
    await page.getByRole('menuitem', { name: 'Whole Bean' }).click()

    await vi.waitFor(() => {
      expect(mockBulkUpdate).toHaveBeenCalledWith({
        operation: { type: 'category', categoryId: CATEGORY_ID_1 },
        productIds: [PRODUCT_ID_1],
      })
    })
    expect(onClearSelection).toHaveBeenCalledTimes(1)

    await page.getByRole('button', { name: 'Clear' }).click()
    expect(onClearSelection).toHaveBeenCalledTimes(2)
  })
})

describe('UpdateStockDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(async () => {
    await cleanup()
  })

  it('shows live before/after preview for Set exact, Add stock, and Subtract clamped at zero', async () => {
    const mockUpdateStock = vi.mocked(updateStockAction)
    mockUpdateStock.mockResolvedValue({ data: { updatedCount: 1 }, success: true })
    const onOpenChange = vi.fn()
    const onUpdated = vi.fn()

    renderWithIntl(
      <UpdateStockDialog
        open
        products={[makeProduct({ name: 'Espresso Blend', stock: 142 })]}
        onOpenChange={onOpenChange}
        onUpdated={onUpdated}
      />,
    )

    // Default Set exact pre-filled with 142 -> 142 units -> 142 units
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await expect.element(page.getByText('142 units -> 142 units')).toBeVisible()

    // Switch to Add stock and type 50 -> 142 units -> 192 units
    await page.getByText('Add stock').click()
    const qtyInput = page.getByLabelText('Quantity')
    await qtyInput.fill('50')
    await expect.element(page.getByText('142 units -> 192 units')).toBeVisible()

    // Switch to Subtract and type 500 -> clamped at 0: 142 units -> 0 units
    await page.getByText('Subtract').click()
    await qtyInput.fill('500')
    await expect.element(page.getByText('142 units -> 0 units')).toBeVisible()

    // Negative quantity triggers inline FieldError on submit
    await qtyInput.fill('-5')
    await page.getByRole('button', { name: 'Save stock' }).click()
    await expect.element(page.getByText('Enter a whole number of 0 or more.')).toBeVisible()
    expect(mockUpdateStock).not.toHaveBeenCalled()

    // Valid submit
    await page.getByText('Add stock').click()
    await qtyInput.fill('50')
    await page.getByRole('button', { name: 'Save stock' }).click()

    await vi.waitFor(() => {
      expect(mockUpdateStock).toHaveBeenCalledWith({
        mode: 'add',
        productIds: [PRODUCT_ID_1],
        quantity: 50,
      })
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(mockRouterRefresh).toHaveBeenCalledTimes(1)
    expect(onUpdated).toHaveBeenCalledTimes(1)
  })

  it('supports bulk preview across multiple selected products', async () => {
    renderWithIntl(
      <UpdateStockDialog
        open
        onOpenChange={vi.fn()}
        products={[
          makeProduct({ id: PRODUCT_ID_1, name: 'Product A', stock: 10 }),
          makeProduct({ id: PRODUCT_ID_2, name: 'Product B', stock: 3 }),
        ]}
      />,
    )

    await expect
      .element(page.getByText('Adjust available inventory for 2 selected products.'))
      .toBeVisible()
    await page.getByText('Subtract').click()
    await page.getByLabelText('Quantity').fill('5')

    await expect.element(page.getByText('10 units -> 5 units')).toBeVisible()
    await expect.element(page.getByText('3 units -> 0 units')).toBeVisible()
  })

  it('displays server alert on failure and renders Indonesian locale copy', async () => {
    const mockUpdateStock = vi.mocked(updateStockAction)
    mockUpdateStock.mockResolvedValue({ error: 'Gagal memperbarui stok produk', success: false })
    const onOpenChange = vi.fn()

    renderWithIntl(
      <UpdateStockDialog
        open
        products={[makeProduct({ name: 'Kopi Susu', stock: 12 })]}
        onOpenChange={onOpenChange}
      />,
      'id',
    )

    await expect.element(page.getByText('Perbarui stok')).toBeVisible()
    await expect.element(page.getByText('12 unit -> 12 unit')).toBeVisible()

    await page.getByRole('button', { name: 'Simpan stok' }).click()
    await expect.element(page.getByRole('alert')).toHaveTextContent('Gagal memperbarui stok produk')
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })
})

describe('ExportCatalogDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(async () => {
    vi.useRealTimers()
    await cleanup()
  })

  it('exports All, Low stock only, or Filtered products with formula-safe UTF-8 BOM CSV and selectable column groups', async () => {
    const lowStockProduct = makeProduct({
      id: PRODUCT_ID_1,
      name: '=HYPERLINK("http://evil")',
      lowStockThreshold: 15,
      sku: '+BAD-SKU',
      stock: 5,
    })
    const healthyProduct = makeProduct({
      id: PRODUCT_ID_2,
      name: 'House Blend',
      lowStockThreshold: 15,
      sku: 'HB-01',
      stock: 50,
    })

    const onExportDownload = vi.fn()
    const onOpenChange = vi.fn()

    renderWithIntl(
      <ExportCatalogDialog
        open
        filteredProducts={[healthyProduct]}
        products={[lowStockProduct, healthyProduct]}
        onExportDownload={onExportDownload}
        onOpenChange={onOpenChange}
      />,
    )

    await expect.element(page.getByText('All 2 products')).toBeVisible()
    await expect.element(page.getByText('Low stock only (1)')).toBeVisible()
    await expect.element(page.getByText('Current filtered results (1)')).toBeVisible()
    await expect.element(page.getByText('CSV (UTF-8)')).toBeVisible()

    // Select Low stock only and uncheck Inventory & variants + Category & status
    await page.getByText('Low stock only (1)').click()
    await page.getByLabelText('Inventory & variants').click()
    await page.getByLabelText('Category & status').click()

    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T20:00:00.000Z'))

    await page.getByRole('button', { name: 'Download CSV' }).click()

    expect(onExportDownload).toHaveBeenCalledTimes(1)
    const [csvContent, filename] = onExportDownload.mock.calls[0] as [string, string]
    expect(filename).toBe('meracikweb-catalog-2026-12-02.csv')
    expect(csvContent.startsWith('\uFEFF')).toBe(true)

    const lines = csvContent.slice(1).split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe('Name,SKU,Base Price (IDR),Compare-at Price (IDR)')
    expect(lines[1]).toContain(`"'=HYPERLINK(""http://evil"")"`)
    expect(lines[1]).toContain(`'+BAD-SKU`)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('hides Low stock only option when no products have low stock', async () => {
    renderWithIntl(
      <ExportCatalogDialog
        open
        filteredProducts={[]}
        products={[makeProduct({ lowStockThreshold: 15, stock: 50 })]}
        onOpenChange={vi.fn()}
      />,
    )

    await expect.element(page.getByText(/Low stock only/)).not.toBeInTheDocument()
    await expect.element(page.getByRole('radio', { name: /All 1 products/ })).toBeChecked()

    // Keyboard tab can still move cleanly without getting stuck
    await userEvent.tab()
  })

  it('exports Current filtered results scope when selected', async () => {
    const filtered = makeProduct({ id: PRODUCT_ID_2, name: 'Matcha Powder', sku: 'MP-01' })
    const other = makeProduct({ id: PRODUCT_ID_1, name: 'Espresso', sku: 'ESP-01' })
    const onExportDownload = vi.fn()

    renderWithIntl(
      <ExportCatalogDialog
        open
        filteredProducts={[filtered]}
        products={[other, filtered]}
        onExportDownload={onExportDownload}
        onOpenChange={vi.fn()}
      />,
    )

    await page.getByText('Current filtered results (1)').click()
    await page.getByRole('button', { name: 'Download CSV' }).click()

    expect(onExportDownload).toHaveBeenCalledTimes(1)
    const [csvContent] = onExportDownload.mock.calls[0] as [string, string]
    const lines = csvContent.slice(1).split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('Matcha Powder')
    expect(lines[1]).not.toContain('Espresso')
  })
})
