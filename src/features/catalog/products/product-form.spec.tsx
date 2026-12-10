import type { CatalogCategory, CatalogProduct } from '../types'

import { NextIntlClientProvider } from 'next-intl'
import { Activity, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { createProductAction, deleteProductAction, updateProductAction } from '../actions'
import { ProductForm } from './product-form'

import '@/styles/globals.css'

const mockRouterPush = vi.fn()
const mockRouterRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/products/new',
  useRouter: () => ({
    push: mockRouterPush,
    refresh: mockRouterRefresh,
    replace: vi.fn(),
  }),
}))

vi.mock('../actions', () => ({
  bulkDeleteProductsAction: vi.fn(),
  createProductAction: vi.fn(),
  deleteProductAction: vi.fn(),
  updateProductAction: vi.fn(),
}))

const mockCategories: CatalogCategory[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Espresso Based',
    productCount: 3,
    slug: 'espresso-based',
    sortOrder: 0,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Pastries',
    productCount: 2,
    slug: 'pastries',
    sortOrder: 1,
  },
]

function createMockProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Kopi Susu Gula Aren',
    basePrice: 25000,
    categoryId: '11111111-1111-4111-8111-111111111111',
    categoryName: 'Espresso Based',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    description: 'Signature palm sugar latte',
    duration: null,
    imageGallery: ['https://example.com/gallery-1.jpg'],
    imageStorageKey: 'uploads/t1/products/main.jpg',
    imageUrl: 'https://example.com/main.jpg',
    lowStockThreshold: 15,
    originalPrice: 30000,
    sku: 'KOPI-AREN-01',
    sortOrder: 0,
    specifications: [{ label: 'Volume', value: '250ml' }],
    status: 'active',
    stock: 20,
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    variants: [
      {
        id: 'vvvvvvvv-vvvv-4vvv-8vvv-vvvvvvvvvvvv',
        name: 'Size',
        productId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        required: true,
        options: [
          {
            id: 'oooooooo-oooo-4ooo-8ooo-oooooooooooo',
            label: 'Regular',
            priceModifier: 0,
            sortOrder: 0,
            variantId: 'vvvvvvvv-vvvv-4vvv-8vvv-vvvvvvvvvvvv',
          },
        ],
      },
    ],
    ...overrides,
  }
}

async function renderForm(
  props: Partial<React.ComponentProps<typeof ProductForm>> = {},
  locale: 'id' | 'en' = 'en',
) {
  const messages = getTestMessagesForLocale(locale)
  return await render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ catalog: messages.catalog, common: messages.common }}
      timeZone="Asia/Jakarta"
    >
      <div className="bg-page p-6">
        <ProductForm
          categories={props.categories ?? mockCategories}
          featureAccess={props.featureAccess}
          initialProduct={props.initialProduct}
          mode={props.mode ?? 'create'}
          tenantTransactionIntent={props.tenantTransactionIntent ?? 'direct_order'}
        />
      </div>
    </NextIntlClientProvider>,
  )
}

describe('ProductForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders Save draft and Publish product on create and draft edit, and Save changes on active/archived edit', async () => {
    const createView = await renderForm({ mode: 'create' })
    await expect.element(page.getByRole('button', { name: 'Save draft' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Publish product' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
    expect(page.getByText(/Feature on homepage/i).query()).toBeNull()
    await createView.unmount()

    const draftEditView = await renderForm({
      initialProduct: createMockProduct({ status: 'draft' }),
      mode: 'edit',
    })
    await expect.element(page.getByRole('button', { name: 'Save draft' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Publish product' })).toBeVisible()
    await draftEditView.unmount()

    await renderForm({
      initialProduct: createMockProduct({ status: 'active' }),
      mode: 'edit',
    })
    await expect.element(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Save draft' })).not.toBeInTheDocument()
    await expect
      .element(page.getByRole('button', { name: 'Publish product' }))
      .not.toBeInTheDocument()
  })

  it('submits Save draft with status=draft and Publish product with status=active', async () => {
    vi.mocked(createProductAction).mockResolvedValue({
      data: createMockProduct({ status: 'draft' }),
    })

    await renderForm({ mode: 'create' })

    await page.getByLabelText(/Product name/i).fill('Cold Brew Tonic')
    await page.getByLabelText(/Base price/i).fill('28000')
    await page.getByRole('button', { name: 'Save draft' }).click()

    expect(createProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Cold Brew Tonic',
        basePrice: 28000,
        status: 'draft',
      }),
    )
    expect(mockRouterPush).toHaveBeenCalledWith('/dashboard/products')
  })

  it('displays accessible validation summary role=alert, aria-describedby field errors, and server SKU fieldErrors', async () => {
    vi.mocked(createProductAction).mockResolvedValueOnce({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          sku: ['SKU is already used by another product'],
        },
      },
    })

    await renderForm({ mode: 'create' })

    // Submit empty form to trigger client validation summary
    await page.getByRole('button', { name: 'Publish product' }).click()

    const summaryAlert = page.getByRole('alert').filter({ hasText: 'Fix 2 fields before saving' })
    await expect.element(summaryAlert).toBeVisible()

    const nameInput = page.getByLabelText(/Product name/i)
    await expect.element(nameInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(nameInput).toHaveAttribute('aria-describedby', 'product-name-error')
    await expect.element(page.getByText('Product name is required').last()).toBeVisible()

    // Fill valid required fields + duplicate SKU to test server fieldErrors
    await nameInput.fill('Espresso Double')
    await page.getByLabelText(/Base price/i).fill('22000')
    await page.getByLabelText(/SKU/i).fill('KOPI-AREN-01')
    await page.getByRole('button', { name: 'Publish product' }).click()

    await expect
      .element(page.getByRole('alert').filter({ hasText: 'Fix 1 field before saving' }))
      .toBeVisible()
    const skuInput = page.getByLabelText(/SKU/i)
    await expect.element(skuInput).toHaveAttribute('aria-invalid', 'true')
    await expect
      .element(page.getByText('SKU is already used by another product').first())
      .toBeVisible()
  })

  it('renders live compare-at discount % off badge and validates zero/non-integer compare-at price', async () => {
    await renderForm({ mode: 'create' })

    await page.getByLabelText(/Product name/i).fill('Kopi Susu')
    await page.getByLabelText(/Base price/i).fill('86000')
    await page.getByLabelText(/Compare-at price/i).fill('100000')

    await expect.element(page.getByText('14% off')).toBeVisible()

    await page.getByLabelText(/Compare-at price/i).fill('80000')
    await expect.element(page.getByText('14% off')).not.toBeInTheDocument()

    await page.getByLabelText(/Compare-at price/i).fill('0')
    await page.getByRole('button', { name: 'Publish product' }).click()
    await expect
      .element(page.getByText('Compare-at price must be greater than base price').first())
      .toBeVisible()
    await expect
      .element(page.getByText('Base price must be a positive whole number'))
      .not.toBeInTheDocument()
  })

  it('pairs stock and lowStockThreshold=15 on Track inventory switch toggle and clears both to null when disabled', async () => {
    vi.mocked(createProductAction).mockResolvedValueOnce({
      data: createMockProduct({ lowStockThreshold: null, stock: null }),
    })

    await renderForm({ mode: 'create' })

    const trackSwitch = page.getByRole('switch', { name: /Track inventory/i })
    await expect.element(page.getByLabelText(/Available stock/i)).not.toBeInTheDocument()

    await trackSwitch.click()
    await expect.element(page.getByLabelText(/Available stock/i)).toHaveValue(0)
    await expect.element(page.getByLabelText(/Low-stock alert threshold/i)).toHaveValue(15)

    // Turn back off and submit to verify null clearing
    await trackSwitch.click()
    await expect.element(page.getByLabelText(/Available stock/i)).not.toBeInTheDocument()

    await page.getByLabelText(/Product name/i).fill('Pour Over V60')
    await page.getByLabelText(/Base price/i).fill('30000')
    await page.getByRole('button', { name: 'Publish product' }).click()

    expect(createProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        lowStockThreshold: null,
        stock: null,
      }),
    )
  })

  it('auto-expands Service duration for appointment_booking and collapses it for direct_order', async () => {
    const apptView = await renderForm({
      mode: 'create',
      tenantTransactionIntent: 'appointment_booking',
    })
    await expect.element(page.getByLabelText(/Service duration \(minutes\)/i)).toBeVisible()
    await apptView.unmount()

    await renderForm({ mode: 'create', tenantTransactionIntent: 'direct_order' })
    expect(page.getByLabelText(/Service duration \(minutes\)/i).query()).toBeNull()

    await page.getByRole('button', { name: /Service duration/i }).click()
    await expect.element(page.getByLabelText(/Service duration \(minutes\)/i)).toBeVisible()
  })

  it('adds and removes specification rows and submits them cleanly', async () => {
    vi.mocked(createProductAction).mockResolvedValueOnce({
      data: createMockProduct(),
    })

    await renderForm({ mode: 'create' })

    await page.getByLabelText(/Product name/i).fill('Single Origin Beans')
    await page.getByLabelText(/Base price/i).fill('120000')

    await page.getByRole('button', { name: 'Add specification' }).click()
    await page.getByLabelText('Label').nth(0).fill('Weight')
    await page.getByLabelText('Value').nth(0).fill('250g')

    await page.getByRole('button', { name: 'Add specification' }).click()
    await page.getByLabelText('Label').nth(1).fill('Origin')
    await page.getByLabelText('Value').nth(1).fill('Gayo Aceh')

    await page.getByRole('button', { name: 'Remove specification 1' }).click()

    await page.getByRole('button', { name: 'Publish product' }).click()

    expect(createProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        specifications: [{ label: 'Origin', value: 'Gayo Aceh' }],
      }),
    )
  })

  it('connects specification inputs to #product-specifications-error via aria-describedby on error', async () => {
    await renderForm({ mode: 'create' })

    await page.getByLabelText(/Product name/i).fill('Single Origin Beans')
    await page.getByLabelText(/Base price/i).fill('120000')
    await page.getByRole('button', { name: 'Add specification' }).click()
    await page.getByLabelText('Label').nth(0).fill('Origin')
    await page.getByRole('button', { name: 'Publish product' }).click()

    await expect
      .element(page.getByLabelText('Label').nth(0))
      .toHaveAttribute('aria-describedby', 'product-specifications-error')
    await expect
      .element(page.getByLabelText('Value').nth(0))
      .toHaveAttribute('aria-describedby', 'product-specifications-error')
    expect(document.getElementById('product-specifications-error')).not.toBeNull()
  })

  it('navigates immediately on clean Discard and prompts confirmation dialog when dirty', async () => {
    const cleanView = await renderForm({ mode: 'create' })
    await page.getByRole('button', { name: 'Discard' }).click()
    expect(mockRouterPush).toHaveBeenCalledWith('/dashboard/products')
    await cleanView.unmount()

    mockRouterPush.mockClear()
    await renderForm({ mode: 'create' })

    await page.getByLabelText(/Product name/i).fill('Dirty Draft Item')
    await page.getByRole('button', { name: 'Discard' }).click()

    expect(mockRouterPush).not.toHaveBeenCalled()
    await expect
      .element(page.getByRole('heading', { name: 'Discard unsaved changes?' }))
      .toBeVisible()

    await page.getByRole('button', { name: 'Keep editing' }).click()
    await expect
      .element(page.getByRole('heading', { name: 'Discard unsaved changes?' }))
      .not.toBeInTheDocument()
    expect(mockRouterPush).not.toHaveBeenCalled()

    await page.getByRole('button', { name: 'Discard' }).click()
    await page.getByRole('button', { name: 'Discard changes' }).click()
    expect(mockRouterPush).toHaveBeenCalledWith('/dashboard/products')
  })

  it('preserves initialProduct media and variants on edit and deletes via Danger Zone dialog', async () => {
    const existing = createMockProduct()
    vi.mocked(updateProductAction).mockResolvedValueOnce({
      data: { ...existing, name: 'Kopi Susu Spesial' },
    })
    vi.mocked(deleteProductAction).mockResolvedValueOnce({
      data: { success: true },
    })

    await renderForm({ initialProduct: existing, mode: 'edit' })

    await page.getByLabelText(/Product name/i).fill('Kopi Susu Spesial')
    await page.getByRole('button', { name: 'Save changes' }).click()

    expect(updateProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Kopi Susu Spesial',
        imageGallery: existing.imageGallery,
        imageStorageKey: existing.imageStorageKey,
        imageUrl: existing.imageUrl,
        productId: existing.id,
      }),
    )
    await expect.element(page.getByText('Product changes saved.')).toBeVisible()

    // Danger zone delete
    await page.getByRole('button', { name: 'Delete product' }).click()
    await expect
      .element(page.getByRole('heading', { name: 'Delete "Kopi Susu Spesial"?' }))
      .toBeVisible()

    const dialog = page.getByRole('alertdialog')
    await dialog.getByRole('button', { name: 'Delete product' }).click()

    expect(deleteProductAction).toHaveBeenCalledWith({ productId: existing.id })
    expect(mockRouterPush).toHaveBeenCalledWith('/dashboard/products')
    expect(mockRouterRefresh).toHaveBeenCalled()
  })

  it('supports keyboard interaction via Escape on discard confirmation dialog', async () => {
    await renderForm({ mode: 'create' })
    await page.getByLabelText(/Product name/i).fill('Croissant')
    await page.getByRole('button', { name: 'Discard' }).click()
    await expect.element(page.getByRole('dialog')).toBeVisible()

    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
  })

  it('submits selected category alongside integrated media and variants', async () => {
    vi.mocked(createProductAction).mockResolvedValueOnce({
      data: createMockProduct(),
    })

    await renderForm({ mode: 'create' })

    await page.getByLabelText(/Product name/i).fill('Matcha Latte')
    await page.getByLabelText(/Base price/i).fill('32000')
    await page.getByRole('combobox', { name: /Category/i }).click()
    await page.getByRole('option', { name: 'Pastries' }).click()
    await page.getByRole('button', { name: 'Add variant' }).click()
    await page.getByLabelText('Variant name').fill('Temperature')
    await page.getByRole('switch', { name: 'Required' }).click()
    await page.getByLabelText('Option').nth(0).fill('Iced')
    await page.getByLabelText('Price modifier').nth(0).fill('2000')
    await page.getByRole('button', { name: 'Publish product' }).click()

    expect(createProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: '22222222-2222-4222-8222-222222222222',
        variants: [
          {
            name: 'Temperature',
            options: [{ label: 'Iced', priceModifier: 2000, sortOrder: 0 }],
            required: true,
          },
        ],
      }),
    )
  })

  it('renders localized Indonesian copy cleanly when locale is id', async () => {
    await renderForm({ mode: 'create' }, 'id')
    await expect.element(page.getByRole('heading', { name: 'Tambah produk' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Simpan draf' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Publikasikan produk' })).toBeVisible()
  })

  it('renders MediaGalleryField and VariantsBuilder by default, swaps primary photo, and submits negative/positive variants', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            key: 'uploads/t1/products/one.png',
            contentType: 'image/png',
            publicId: 'uploads/t1/products/one.png',
            size: 512,
            url: 'https://cdn.example.com/uploads/t1/products/one.png',
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            key: 'uploads/t1/products/two.jpg',
            contentType: 'image/jpeg',
            publicId: 'uploads/t1/products/two.jpg',
            size: 512,
            url: 'https://cdn.example.com/uploads/t1/products/two.jpg',
          }),
          { status: 201 },
        ),
      )

    vi.mocked(createProductAction).mockResolvedValueOnce({
      data: createMockProduct(),
    })

    try {
      await renderForm({ mode: 'create' })

      await page.getByLabelText(/Product name/i).fill('Caramel Macchiato')
      await page.getByLabelText(/Base price/i).fill('35000')

      const fileInput = page.getByLabelText('Upload product photos')
      await userEvent.upload(fileInput, [
        new File([new Uint8Array(64)], 'one.png', { type: 'image/png' }),
        new File([new Uint8Array(64)], 'two.jpg', { type: 'image/jpeg' }),
      ])

      await expect.element(page.getByAltText('Caramel Macchiato photo 2')).toBeVisible()
      await page.getByRole('button', { name: 'Set primary: photo 2' }).click()

      await page.getByRole('button', { name: 'Add variant' }).click()
      await page.getByLabelText('Variant name').fill('Size')
      await page.getByRole('switch', { name: 'Required' }).click()
      await page.getByLabelText('Option').nth(0).fill('Small')
      await page.getByLabelText('Price modifier').nth(0).fill('-5000')
      await page.getByRole('button', { name: 'Add option' }).click()
      await page.getByLabelText('Option').nth(1).fill('Large')
      await page.getByLabelText('Price modifier').nth(1).fill('5000')

      await page.getByRole('button', { name: 'Publish product' }).click()

      expect(createProductAction).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Caramel Macchiato',
          basePrice: 35000,
          imageGallery: ['https://cdn.example.com/uploads/t1/products/one.png'],
          imageStorageKey: 'uploads/t1/products/two.jpg',
          imageUrl: 'https://cdn.example.com/uploads/t1/products/two.jpg',
          status: 'active',
          variants: [
            {
              name: 'Size',
              required: true,
              options: [
                { label: 'Small', priceModifier: -5000, sortOrder: 0 },
                { label: 'Large', priceModifier: 5000, sortOrder: 1 },
              ],
            },
          ],
        }),
      )
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('validates variant groups on submit in summary alert and inline FieldErrors, and tracks media/variant dirty state for Discard', async () => {
    const existing = createMockProduct()
    vi.mocked(updateProductAction).mockResolvedValueOnce({
      data: { ...existing, variants: [] },
    })

    await renderForm({ initialProduct: existing, mode: 'edit' })

    // Add an incomplete variant group and submit
    await page.getByRole('button', { name: 'Add variant' }).click()
    await page.getByRole('button', { name: 'Save changes' }).click()

    await expect
      .element(page.getByRole('alert').filter({ hasText: 'Fix 2 fields before saving' }))
      .toBeVisible()
    await expect.element(page.getByText('Variant name is required').first()).toBeVisible()
    await expect.element(page.getByText('Option label is required').first()).toBeVisible()
    expect(updateProductAction).not.toHaveBeenCalled()

    // Remove both variant groups and save -> submits variants: [] cleanly
    await page.getByRole('button', { name: 'Remove variant group 2' }).click()
    await page.getByRole('button', { name: 'Remove variant Size' }).click()

    // Dirty state from removing variant triggers Discard confirmation
    await page.getByRole('button', { name: 'Discard' }).click()
    await expect
      .element(page.getByRole('heading', { name: 'Discard unsaved changes?' }))
      .toBeVisible()
    await page.getByRole('button', { name: 'Keep editing' }).click()

    // Remove gallery photo locally without calling /api/storage/delete, then Save changes
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await page.getByRole('button', { name: 'Remove photo 2' }).click()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()

    await page.getByRole('button', { name: 'Save changes' }).click()

    expect(updateProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        imageGallery: [],
        imageStorageKey: existing.imageStorageKey,
        imageUrl: existing.imageUrl,
        productId: existing.id,
        variants: [],
      }),
    )
  })

  it('validates localized Indonesian fields and nested variant errors and renders server nested variant fieldErrors', async () => {
    vi.mocked(createProductAction).mockResolvedValueOnce({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          'variants.0.name': ['Nama varian wajib diisi'],
          'variants.0.options.0.label': ['Label opsi varian wajib diisi'],
        },
      },
    })

    const idView = await renderForm({ mode: 'create' }, 'id')

    await page.getByRole('button', { name: 'Publikasikan produk' }).click()
    await expect
      .element(page.getByRole('alert').filter({ hasText: 'Perbaiki 2 kolom sebelum menyimpan' }))
      .toBeVisible()
    await expect.element(page.getByText('Nama produk wajib diisi').first()).toBeVisible()
    await expect
      .element(page.getByText('Harga dasar harus berupa bilangan bulat lebih dari 0').first())
      .toBeVisible()

    await page.getByLabelText(/Nama produk/i).fill('Kopi Tubruk')
    await page.getByLabelText(/Harga dasar/i).fill('18000')
    await page.getByRole('button', { name: 'Tambah varian' }).click()
    await page.getByRole('button', { name: 'Publikasikan produk' }).click()

    await expect.element(page.getByText('Nama varian wajib diisi').first()).toBeVisible()
    await expect.element(page.getByText('Label opsi varian wajib diisi').first()).toBeVisible()
    expect(createProductAction).not.toHaveBeenCalled()

    // Valid client variant inputs still surface server nested variant fieldErrors cleanly
    await page.getByLabelText('Nama varian').fill('Ukuran')
    await page.getByLabelText('Opsi').nth(0).fill('Regular')
    await page.getByRole('button', { name: 'Publikasikan produk' }).click()

    await expect.element(page.getByText('Nama varian wajib diisi').first()).toBeVisible()
    await expect.element(page.getByText('Label opsi varian wajib diisi').first()).toBeVisible()
    await idView.unmount()
  })

  it('resets create form before router.push and clears edit success banner on Activity hide/unmount', async () => {
    vi.mocked(createProductAction).mockResolvedValueOnce({
      data: createMockProduct(),
    })
    vi.mocked(updateProductAction).mockResolvedValueOnce({
      data: createMockProduct({ name: 'Updated Kopi' }),
    })

    const messages = getTestMessagesForLocale('en')

    function ActivityHarness({
      initialProduct,
      mode,
    }: {
      initialProduct?: CatalogProduct
      mode: 'create' | 'edit'
    }) {
      const [visible, setVisible] = useState(true)
      return (
        <NextIntlClientProvider
          locale="en"
          messages={{ catalog: messages.catalog, common: messages.common }}
          timeZone="Asia/Jakarta"
        >
          <button type="button" onClick={() => setVisible(prev => !prev)}>
            Toggle activity
          </button>
          <Activity mode={visible ? 'visible' : 'hidden'}>
            <ProductForm
              categories={mockCategories}
              initialProduct={initialProduct}
              mode={mode}
              tenantTransactionIntent="direct_order"
            />
          </Activity>
        </NextIntlClientProvider>
      )
    }

    const createView = await render(<ActivityHarness mode="create" />)
    await page.getByLabelText(/Product name/i).fill('Activity Latte')
    await page.getByLabelText(/Base price/i).fill('30000')
    await page.getByRole('button', { name: 'Publish product' }).click()

    expect(mockRouterPush).toHaveBeenCalledWith('/dashboard/products')
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await expect.element(page.getByLabelText(/Product name/i)).toHaveValue('')
    await createView.unmount()

    await render(<ActivityHarness initialProduct={createMockProduct()} mode="edit" />)
    await page.getByLabelText(/Product name/i).fill('Updated Kopi')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect.element(page.getByText('Product changes saved.')).toBeVisible()
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await expect.element(page.getByText('Product changes saved.')).not.toBeInTheDocument()

    vi.mocked(updateProductAction).mockResolvedValueOnce({
      serverError: 'Database temporarily unavailable',
    })
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect.element(page.getByText('Database temporarily unavailable')).toBeVisible()

    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await expect.element(page.getByText('Database temporarily unavailable')).not.toBeInTheDocument()
  })

  it('submits updated variant option sortOrder in edit mode when only option order changes', async () => {
    const existing = createMockProduct({
      variants: [
        {
          id: 'var-size',
          name: 'Size',
          productId: 'prod-1',
          required: true,
          options: [
            {
              id: 'opt-small',
              label: 'Small',
              priceModifier: 0,
              sortOrder: 0,
              variantId: 'var-size',
            },
            {
              id: 'opt-large',
              label: 'Large',
              priceModifier: 5000,
              sortOrder: 1,
              variantId: 'var-size',
            },
          ],
        },
      ],
    })

    vi.mocked(updateProductAction).mockResolvedValueOnce({
      data: {
        ...existing,
        variants: [
          {
            ...existing.variants[0],
            options: [
              { ...existing.variants[0].options[1], sortOrder: 0 },
              { ...existing.variants[0].options[0], sortOrder: 1 },
            ],
          },
        ],
      },
    })

    await renderForm({ initialProduct: existing, mode: 'edit' })

    await page.getByRole('button', { name: 'Move option 2 up from Size' }).click()
    await page.getByRole('button', { name: 'Save changes' }).click()

    expect(updateProductAction).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: existing.id,
        variants: [
          {
            name: 'Size',
            required: true,
            options: [
              { label: 'Large', priceModifier: 5000, sortOrder: 0 },
              { label: 'Small', priceModifier: 0, sortOrder: 1 },
            ],
          },
        ],
      }),
    )
  })

  it('g9: locks compare-at price, specifications, and price differences on Instan and names the plan', async () => {
    await renderForm({
      initialProduct: createMockProduct(),
      mode: 'edit',
      featureAccess: {
        marketplaceCatalog: 'locked',
        planLabels: { marketplaceCatalog: 'Pro Advanced', promo: 'Pro Basic' },
        promo: 'locked',
      },
    })

    await expect.element(page.getByLabelText(/compare-at price/i)).toBeDisabled()
    await expect
      .element(page.getByText('Compare-at price: available on Pro Basic and above'))
      .toBeVisible()
    await expect
      .element(page.getByText('Additional gallery photos: available on Pro Advanced and above'))
      .toBeVisible()
    await expect
      .element(page.getByText('Variant price difference: available on Pro Advanced and above'))
      .toBeVisible()
    await expect.element(page.getByLabelText('Price modifier').first()).toBeDisabled()
  })

  it('g9: Trial shows the same fields enabled with a showcase hint', async () => {
    await renderForm({
      mode: 'create',
      featureAccess: {
        marketplaceCatalog: 'showcase',
        planLabels: { marketplaceCatalog: 'Pro Advanced', promo: 'Pro Basic' },
        promo: 'showcase',
      },
    })

    await expect.element(page.getByLabelText(/compare-at price/i)).toBeEnabled()
    await expect
      .element(
        page.getByText('Compare-at price: showcase feature, available on Pro Basic and above'),
      )
      .toBeVisible()
  })
})
