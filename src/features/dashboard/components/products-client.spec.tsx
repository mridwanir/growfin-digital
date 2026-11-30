import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { ProductsClient } from './products-client'

import '@/styles/globals.css'

vi.mock('@/features/catalog/actions', () => ({
  createProductAction: vi.fn(),
  createProductCategoryAction: vi.fn(),
  deleteProductAction: vi.fn(),
  deleteProductCategoryAction: vi.fn(),
  updateProductAction: vi.fn(),
  updateProductCategoryAction: vi.fn(),
}))

describe('ProductsClient modal dialog', () => {
  it('opens Add Product modal via Base UI Dialog, dismisses on Escape, and restores focus to trigger', async () => {
    render(
      <div className="bg-page p-6">
        <ProductsClient initialCategories={[]} initialProducts={[]} tenantId="tenant-1" />
      </div>,
    )

    const addButton = page.getByRole('button', { name: 'Tambah Produk Baru' })
    await expect.element(addButton).toBeVisible()
    await addButton.click()

    const dialog = page.getByRole('dialog')
    await expect.element(dialog).toBeVisible()
    await expect
      .element(dialog)
      .toHaveClass('bg-raised', 'rounded-lg', 'border-subtle', 'shadow-floating')
    await expect.element(page.getByRole('heading', { name: 'Tambah Produk Baru' })).toBeVisible()

    const nameInput = page.getByLabelText(/Nama Produk/)
    await expect.element(nameInput).toBeVisible()

    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(addButton).toHaveFocus()
  })
})

describe('ProductsClient catalog quota badges and creation gating', () => {
  it('renders compact quota badges and enables create triggers below cap', async () => {
    render(
      <div className="bg-page p-6">
        <ProductsClient
          maxCategories={5}
          maxProducts={7}
          tenantId="tenant-1"
          initialCategories={[
            { id: 'cat-1', name: 'Kopi', slug: 'kopi', sortOrder: 0 },
            { id: 'cat-2', name: 'Teh', slug: 'teh', sortOrder: 1 },
          ]}
          initialProducts={[
            {
              id: 'prod-1',
              name: 'Es Kopi Susu',
              basePrice: 20000,
              categoryId: 'cat-1',
              description: null,
              sortOrder: 0,
              status: 'active',
              stock: null,
              variants: [],
            },
          ]}
        />
      </div>,
    )

    await expect.element(page.getByText('Kategori: 2 / 5')).toBeVisible()
    await expect.element(page.getByText('Produk: 1 / 7')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Tambah Produk Baru' })).toBeEnabled()
  })

  it('disables create triggers and shows upgrade links at capacity while keeping grandfathered edits/deletes enabled', async () => {
    const cappedCategories = Array.from({ length: 5 }, (_, idx) => ({
      id: `cat-${idx + 1}`,
      name: `Kategori ${idx + 1}`,
      slug: `kategori-${idx + 1}`,
      sortOrder: idx,
    }))

    const cappedProducts = Array.from({ length: 7 }, (_, idx) => ({
      id: `prod-${idx + 1}`,
      name: `Produk ${idx + 1}`,
      basePrice: 15000,
      categoryId: 'cat-1',
      description: null,
      sortOrder: idx,
      status: 'active' as const,
      stock: null,
      variants: [],
    }))

    render(
      <div className="bg-page p-6">
        <ProductsClient
          initialCategories={cappedCategories}
          initialProducts={cappedProducts}
          maxCategories={5}
          maxProducts={7}
          tenantId="tenant-1"
        />
      </div>,
    )

    await expect.element(page.getByText('Kategori: 5 / 5')).toBeVisible()
    await expect.element(page.getByText('Produk: 7 / 7')).toBeVisible()

    await expect.element(page.getByRole('button', { name: 'Tambah Kategori' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Tambah Produk Baru' })).toBeDisabled()

    const upgradeLinks = page.getByRole('link', { name: 'Tingkatkan paket' })
    await expect
      .element(upgradeLinks.first())
      .toHaveAttribute('href', '/dashboard/settings?tab=billing')

    // Grandfathered edits/deletes remain unrestricted
    await expect.element(page.getByRole('button', { name: 'Edit' }).first()).toBeEnabled()
    await expect
      .element(page.getByRole('button', { name: 'Edit Nama Kategori' }).first())
      .toBeEnabled()
  })
})
