import type { CatalogCategory } from '../types'

import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import {
  createProductCategoryAction,
  deleteProductCategoryAction,
  reorderProductCategoriesAction,
  updateProductCategoryAction,
} from '../actions'
import { CategoriesManager } from './categories-manager'

import '@/styles/globals.css'

vi.mock('../actions', () => ({
  createProductCategoryAction: vi.fn(),
  deleteProductCategoryAction: vi.fn(),
  reorderProductCategoriesAction: vi.fn(),
  updateProductCategoryAction: vi.fn(),
}))

const MOCK_CATEGORIES: CatalogCategory[] = [
  {
    id: 'cat-1',
    name: 'Whole Bean Coffee',
    productCount: 3,
    slug: 'whole-bean-coffee',
    sortOrder: 0,
  },
  {
    id: 'cat-2',
    name: 'Cold Drinks',
    productCount: 5,
    slug: 'cold-drinks',
    sortOrder: 1,
  },
  {
    id: 'cat-3',
    name: 'Pastries',
    productCount: 0,
    slug: 'pastries',
    sortOrder: 2,
  },
]

function renderCategoriesManager(
  initialCategories: CatalogCategory[] = MOCK_CATEGORIES,
  maxCategories = 5,
  locale: 'en' | 'id' = 'en',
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
        <CategoriesManager initialCategories={initialCategories} maxCategories={maxCategories} />
      </div>
    </NextIntlClientProvider>,
  )
}

describe('CategoriesManager component suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders quota badge, plain slugs without /categories/ prefix or visibility switches, and gates creation at cap', async () => {
    await renderCategoriesManager(MOCK_CATEGORIES, 3)

    await expect.element(page.getByRole('heading', { name: 'Categories' })).toBeVisible()
    await expect.element(page.getByText('Categories: 3 / 3')).toBeVisible()

    const newCategoryButton = page.getByRole('button', { name: 'New category' })
    await expect.element(newCategoryButton).toBeDisabled()

    const upgradeLink = page.getByRole('link', { name: 'Upgrade plan' })
    await expect.element(upgradeLink).toBeVisible()
    await expect.element(upgradeLink).toHaveAttribute('href', '/dashboard/settings?tab=billing')

    const backLink = page.getByRole('link', { name: 'Back to products' })
    await expect.element(backLink).toHaveAttribute('href', '/dashboard/products')

    const categoriesTable = page.getByRole('table', { name: 'Product categories' })
    await expect.element(categoriesTable).toHaveAttribute('data-slot', 'table')
    for (const columnHeader of page.getByRole('columnheader').all()) {
      await expect.element(columnHeader).toHaveAttribute('scope', 'col')
    }
    await expect.element(page.getByText('whole-bean-coffee')).toBeVisible()
    await expect.element(page.getByText('/categories/')).not.toBeInTheDocument()
    await expect.element(page.getByRole('switch')).not.toBeInTheDocument()
  })

  it('filters categories client-side by name or slug and shows filtered empty state', async () => {
    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const searchInput = page.getByPlaceholder('Filter categories...')
    await searchInput.fill('cold-drinks')

    await expect.element(page.getByText('Cold Drinks')).toBeVisible()
    await expect.element(page.getByText('Whole Bean Coffee')).not.toBeInTheDocument()
    await expect.element(page.getByText('Pastries')).not.toBeInTheDocument()

    await searchInput.fill('nonexistent')
    await expect.element(page.getByText('No categories match "nonexistent"')).toBeVisible()

    await page.getByRole('button', { name: 'Clear filter' }).click()
    await expect.element(page.getByText('Whole Bean Coffee')).toBeVisible()
    await expect.element(page.getByText('Pastries')).toBeVisible()
  })

  it('supports accessible Move up/down reordering with boundary disabled states and error rollback', async () => {
    vi.mocked(reorderProductCategoriesAction).mockResolvedValueOnce({
      data: [
        { ...MOCK_CATEGORIES[1], sortOrder: 0 },
        { ...MOCK_CATEGORIES[0], sortOrder: 1 },
        { ...MOCK_CATEGORIES[2], sortOrder: 2 },
      ],
    })

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const moveFirstUp = page.getByRole('button', { name: 'Move Whole Bean Coffee up' })
    const moveFirstDown = page.getByRole('button', { name: 'Move Whole Bean Coffee down' })
    const moveLastDown = page.getByRole('button', { name: 'Move Pastries down' })

    await expect.element(moveFirstUp).toBeDisabled()
    await expect.element(moveFirstDown).toBeEnabled()
    await expect.element(moveLastDown).toBeDisabled()

    await moveFirstDown.click()

    expect(reorderProductCategoriesAction).toHaveBeenCalledWith({
      orderedIds: ['cat-2', 'cat-1', 'cat-3'],
    })
    await expect.element(page.getByRole('button', { name: 'Move Cold Drinks up' })).toBeDisabled()
    await expect
      .element(page.getByRole('button', { name: 'Move Whole Bean Coffee up' }))
      .toBeEnabled()

    vi.mocked(reorderProductCategoriesAction).mockResolvedValueOnce({
      serverError: 'Failed to reorder categories',
    })

    await page.getByRole('button', { name: 'Move Cold Drinks down' }).click()

    expect(reorderProductCategoriesAction).toHaveBeenLastCalledWith({
      orderedIds: ['cat-1', 'cat-2', 'cat-3'],
    })
    await expect.element(page.getByRole('alert')).toHaveTextContent('Failed to reorder categories')
    await expect.element(page.getByRole('button', { name: 'Move Cold Drinks up' })).toBeDisabled()
  })

  it('auto-syncs slug in CategoryFormDialog until manually edited, submits create/edit, and renders duplicate slug fieldErrors', async () => {
    vi.mocked(createProductCategoryAction).mockResolvedValueOnce({
      validationErrors: {
        fieldErrors: { slug: ['Category slug already exists'] },
        formErrors: [],
      },
    })

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    await page.getByRole('button', { name: 'New category' }).click()
    await expect.element(page.getByRole('dialog')).toBeVisible()

    const nameInput = page.getByLabelText('Category name')
    const slugInput = page.getByLabelText('Slug')

    await nameInput.fill('Iced Matcha')
    await expect.element(slugInput).toHaveValue('iced-matcha')

    await slugInput.fill('custom-matcha')
    await nameInput.fill('Iced Matcha Latte')
    await expect.element(slugInput).toHaveValue('custom-matcha')

    await page.getByRole('button', { name: 'Create category' }).click()

    expect(createProductCategoryAction).toHaveBeenCalledWith({
      name: 'Iced Matcha Latte',
      slug: 'custom-matcha',
      sortOrder: 3,
    })

    await expect.element(slugInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(page.getByText('Category slug already exists').first()).toBeVisible()

    vi.mocked(createProductCategoryAction).mockResolvedValueOnce({
      data: {
        id: 'cat-4',
        name: 'Iced Matcha Latte',
        productCount: 0,
        slug: 'iced-matcha-latte',
        sortOrder: 3,
      },
    })

    await slugInput.fill('iced-matcha-latte')
    await page.getByRole('button', { name: 'Create category' }).click()

    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
    await expect.element(page.getByText('Categories: 4 / 5')).toBeVisible()
    await expect.element(page.getByText('iced-matcha-latte')).toBeVisible()

    vi.mocked(updateProductCategoryAction).mockResolvedValueOnce({
      data: {
        id: 'cat-1',
        name: 'Single Origin Beans',
        productCount: 3,
        slug: 'whole-bean-coffee',
        sortOrder: 0,
      },
    })

    await page.getByRole('button', { name: 'Edit Whole Bean Coffee' }).click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await page.getByLabelText('Category name').fill('Single Origin Beans')
    await expect.element(page.getByLabelText('Slug')).toHaveValue('whole-bean-coffee')
    await page.getByRole('button', { name: 'Save changes' }).click()

    expect(updateProductCategoryAction).toHaveBeenCalledWith({
      name: 'Single Origin Beans',
      categoryId: 'cat-1',
      slug: 'whole-bean-coffee',
    })
    await expect.element(page.getByText('Single Origin Beans')).toBeVisible()
  })

  it('warns with exact productCount (0 vs N > 0) in DeleteCategoryDialog and removes category on confirm', async () => {
    vi.mocked(deleteProductCategoryAction).mockResolvedValue({
      data: { success: true },
    })

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const deletePastriesBtn = page.getByRole('button', { name: 'Delete Pastries' })
    await deletePastriesBtn.click()
    const alertDialog = page.getByRole('alertdialog')
    await expect.element(alertDialog).toBeVisible()
    await expect
      .element(page.getByText("Delete 'Pastries'? No products are assigned to this category."))
      .toBeVisible()

    // Backdrop click does not dismiss AlertDialog
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]') as HTMLElement
    expect(overlay).not.toBeNull()
    overlay.click()
    await expect.element(alertDialog).toBeVisible()

    await userEvent.keyboard('{Escape}')
    await expect.element(alertDialog).not.toBeInTheDocument()
    await expect.element(deletePastriesBtn).toHaveFocus()

    await page.getByRole('button', { name: 'Delete Whole Bean Coffee' }).click()
    await expect.element(page.getByRole('alertdialog')).toBeVisible()
    await expect
      .element(page.getByText("Delete 'Whole Bean Coffee'? 3 products will become Uncategorized."))
      .toBeVisible()

    await page.getByRole('button', { name: 'Delete category' }).click()

    expect(deleteProductCategoryAction).toHaveBeenCalledWith({ categoryId: 'cat-1' })
    await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument()
    await expect.element(page.getByText('Whole Bean Coffee')).not.toBeInTheDocument()
    await expect.element(page.getByText('Categories: 2 / 5')).toBeVisible()
  })

  it('keeps DeleteCategoryDialog action controls mounted and retains focus during pending errors', async () => {
    const deferred = Promise.withResolvers<{ serverError: string }>()
    vi.mocked(deleteProductCategoryAction).mockReturnValueOnce(deferred.promise)

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const deleteTrigger = page.getByRole('button', { name: 'Delete Pastries' })
    await deleteTrigger.click()
    await expect.element(page.getByRole('alertdialog')).toBeVisible()

    await page.getByRole('button', { name: 'Delete category' }).click()
    await expect.element(page.getByRole('button', { name: 'Deleting...' })).toBeVisible()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.getAttribute('data-slot')).toBe('alert-dialog-action')

    deferred.resolve({ serverError: 'Cannot delete right now' })
    await expect.element(page.getByRole('alert')).toHaveTextContent('Cannot delete right now')
    expect(document.activeElement).not.toBe(document.body)

    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument()
    await expect.element(deleteTrigger).toHaveFocus()
  })

  it('validates empty name and invalid slug on submit, focuses first invalid field, and disables reorder while filtering', async () => {
    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const searchInput = page.getByPlaceholder('Filter categories...')
    await searchInput.fill('Cold')
    await expect.element(page.getByText('Clear search filter to reorder categories.')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Move Cold Drinks up' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Move Cold Drinks down' })).toBeDisabled()

    await page.getByRole('button', { name: 'New category' }).click()
    const submitButton = page.getByRole('button', { name: 'Create category' })
    await expect.element(submitButton).toBeEnabled()
    await submitButton.click()

    const nameInput = page.getByLabelText('Category name')
    await expect.element(nameInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(nameInput).toHaveFocus()
    await expect.element(page.getByText('Category name is required')).toBeVisible()
    expect(createProductCategoryAction).not.toHaveBeenCalled()

    await nameInput.fill('Tea')
    const slugInput = page.getByLabelText('Slug')
    await slugInput.fill('Invalid Slug!')
    await submitButton.click()

    await expect.element(slugInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(slugInput).toHaveFocus()
    await expect
      .element(page.getByText('Slug may only contain lowercase letters, numbers, and hyphens'))
      .toBeVisible()
    expect(createProductCategoryAction).not.toHaveBeenCalled()
  })

  it('renders Indonesian locale strings and zero-category empty state accurately', async () => {
    await renderCategoriesManager([], 5, 'id')

    await expect.element(page.getByRole('heading', { name: 'Kategori' })).toBeVisible()
    await expect.element(page.getByText('Kategori: 0 / 5')).toBeVisible()
    await expect.element(page.getByText('Belum ada kategori')).toBeVisible()
  })

  it('renders Indonesian delete confirmation copy with product count', async () => {
    await renderCategoriesManager(MOCK_CATEGORIES, 5, 'id')

    await page.getByRole('button', { name: 'Hapus Whole Bean Coffee' }).click()
    await expect
      .element(page.getByText("Hapus 'Whole Bean Coffee'? 3 produk akan menjadi Tanpa Kategori."))
      .toBeVisible()
  })
})
