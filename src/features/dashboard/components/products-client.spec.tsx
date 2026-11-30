import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { ProductsClient } from './products-client'

import '@/styles/globals.css'

vi.mock('../actions', () => ({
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
