import type { CatalogCategory } from '../types'

import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { toast, Toaster } from '@/components/ui/toast'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import {
  archiveProductCategoryAction,
  createProductCategoryAction,
  reorderProductCategoriesAction,
  updateProductCategoryAction,
} from '../actions'
import { CategoriesManager } from './categories-manager'

import '@/styles/globals.css'

vi.mock('../actions', () => ({
  archiveProductCategoryAction: vi.fn(),
  createProductCategoryAction: vi.fn(),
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
      <Toaster
        closeLabel={messages.common.toast.closeLabel}
        viewportLabel={messages.common.toast.viewportLabel}
      >
        <div className="bg-page p-6">
          <CategoriesManager initialCategories={initialCategories} maxCategories={maxCategories} />
        </div>
      </Toaster>
    </NextIntlClientProvider>,
  )
}

describe('CategoriesManager component suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    toast.close()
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

  it('omits HTML5 draggable rows and decorative grip icons while keeping non-overlapping 44x44 mobile touch targets', async () => {
    await page.viewport(375, 812)
    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    expect(document.querySelectorAll('tr[draggable="true"]')).toHaveLength(0)
    expect(document.querySelectorAll('svg.lucide-grip-vertical')).toHaveLength(0)

    const moveUpBtn = page.getByRole('button', { name: 'Move Cold Drinks up' }).element()
    const moveDownBtn = page.getByRole('button', { name: 'Move Cold Drinks down' }).element()

    const upAfter = window.getComputedStyle(moveUpBtn, '::after')
    const downAfter = window.getComputedStyle(moveDownBtn, '::after')
    expect(Number.parseFloat(upAfter.width)).toBe(44)
    expect(Number.parseFloat(upAfter.height)).toBe(44)
    expect(Number.parseFloat(downAfter.width)).toBe(44)
    expect(Number.parseFloat(downAfter.height)).toBe(44)

    const upRect = moveUpBtn.getBoundingClientRect()
    const downRect = moveDownBtn.getBoundingClientRect()
    // 32px visible buttons + gap-3 (12px) => 6px + 6px = 12px overhang edge-to-edge without overlap
    expect(downRect.left - upRect.right).toBeGreaterThanOrEqual(12)
    await page.viewport(1280, 720)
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

    await expect.poll(() => vi.mocked(reorderProductCategoriesAction).mock.calls.length).toBe(1)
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

    await expect.poll(() => vi.mocked(reorderProductCategoriesAction).mock.calls.length).toBe(2)
    expect(reorderProductCategoriesAction).toHaveBeenLastCalledWith({
      orderedIds: ['cat-1', 'cat-2', 'cat-3'],
    })
    await expect.element(page.getByRole('alert')).toHaveTextContent('Failed to reorder categories')
    await expect.element(page.getByRole('button', { name: 'Move Cold Drinks up' })).toBeDisabled()
  })

  it('retains keyboard focus on ArrowUp/ArrowDown across async saving and list boundaries via aria-disabled', async () => {
    const deferred = Promise.withResolvers<{ data: CatalogCategory[] }>()
    vi.mocked(reorderProductCategoriesAction).mockReturnValueOnce(deferred.promise)

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const moveFirstUp = page.getByRole('button', { name: 'Move Whole Bean Coffee up' })
    await expect.element(moveFirstUp).toHaveAttribute('aria-disabled', 'true')
    expect(moveFirstUp.element().hasAttribute('disabled')).toBe(false)

    const moveColdUp = page.getByRole('button', { name: 'Move Cold Drinks up' })
    moveColdUp.element().focus()
    await expect.element(moveColdUp).toHaveFocus()

    await userEvent.keyboard('{Enter}')

    // Focus must remain on the button while async save is pending and after hitting top boundary
    await expect.element(moveColdUp).toHaveAttribute('aria-disabled', 'true')
    expect(moveColdUp.element().hasAttribute('disabled')).toBe(false)
    expect(document.activeElement).toBe(moveColdUp.element())

    // Guarded Enter at boundary must not trigger another reorder
    await userEvent.keyboard('{Enter}')

    deferred.resolve({
      data: [
        { ...MOCK_CATEGORIES[1], sortOrder: 0 },
        { ...MOCK_CATEGORIES[0], sortOrder: 1 },
        { ...MOCK_CATEGORIES[2], sortOrder: 2 },
      ],
    })

    await expect.poll(() => vi.mocked(reorderProductCategoriesAction).mock.calls.length).toBe(1)
    expect(reorderProductCategoriesAction).toHaveBeenCalledWith({
      orderedIds: ['cat-2', 'cat-1', 'cat-3'],
    })
    expect(document.activeElement).toBe(moveColdUp.element())
  })

  it('batches rapid reorder steps into one action call with role=status announcements and Toaster confirmation', async () => {
    vi.mocked(reorderProductCategoriesAction).mockResolvedValueOnce({
      data: [
        { ...MOCK_CATEGORIES[1], sortOrder: 0 },
        { ...MOCK_CATEGORIES[2], sortOrder: 1 },
        { ...MOCK_CATEGORIES[0], sortOrder: 2 },
      ],
    })

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const moveFirstDown = page.getByRole('button', { name: 'Move Whole Bean Coffee down' })
    moveFirstDown.element().focus()
    await expect.element(moveFirstDown).toHaveFocus()

    await userEvent.keyboard('{Enter}')
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Moved Whole Bean Coffee to position 2 of 3')

    await userEvent.keyboard('{Enter}')
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Moved Whole Bean Coffee to position 3 of 3')
    await expect.element(moveFirstDown).toHaveAttribute('aria-disabled', 'true')
    expect(document.activeElement).toBe(moveFirstDown.element())

    await expect.poll(() => vi.mocked(reorderProductCategoriesAction).mock.calls.length).toBe(1)
    expect(reorderProductCategoriesAction).toHaveBeenCalledTimes(1)
    expect(reorderProductCategoriesAction).toHaveBeenCalledWith({
      orderedIds: ['cat-2', 'cat-3', 'cat-1'],
    })

    await expect.element(page.getByRole('status')).toHaveTextContent('Category order updated')
    const toastViewport = page.getByRole('region', {
      name: getTestMessagesForLocale('en').common.toast.viewportLabel,
    })
    await expect.element(toastViewport.getByText('Category order updated')).toBeVisible()
  })

  it('omits Move to top and Move to bottom menu on free-tier category lists', async () => {
    await renderCategoriesManager(MOCK_CATEGORIES, 5)
    await expect
      .element(page.getByRole('button', { name: 'More reorder actions for Pastries' }))
      .not.toBeInTheDocument()
  })

  it('exposes accessible Move to top and Move to bottom row actions on paid-tier lists alongside ArrowUp/ArrowDown', async () => {
    vi.mocked(reorderProductCategoriesAction)
      .mockResolvedValueOnce({
        data: [
          { ...MOCK_CATEGORIES[2], sortOrder: 0 },
          { ...MOCK_CATEGORIES[0], sortOrder: 1 },
          { ...MOCK_CATEGORIES[1], sortOrder: 2 },
        ],
      })
      .mockResolvedValueOnce({
        data: [
          { ...MOCK_CATEGORIES[0], sortOrder: 0 },
          { ...MOCK_CATEGORIES[1], sortOrder: 1 },
          { ...MOCK_CATEGORIES[2], sortOrder: 2 },
        ],
      })

    await renderCategoriesManager(MOCK_CATEGORIES, 20)
    const firstRowMenu = page.getByRole('button', {
      name: 'More reorder actions for Whole Bean Coffee',
    })
    await firstRowMenu.click()
    await expect
      .element(page.getByRole('menuitem', { name: 'Move to top' }))
      .toHaveAttribute('aria-disabled', 'true')
    await expect
      .element(page.getByRole('menuitem', { name: 'Move to bottom' }))
      .not.toHaveAttribute('aria-disabled', 'true')
    await userEvent.keyboard('{Escape}')

    const lastRowMenu = page.getByRole('button', { name: 'More reorder actions for Pastries' })
    await lastRowMenu.click()
    await expect
      .element(page.getByRole('menuitem', { name: 'Move to bottom' }))
      .toHaveAttribute('aria-disabled', 'true')
    await page.getByRole('menuitem', { name: 'Move to top' }).click()

    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Moved Pastries to position 1 of 3')
    await expect.poll(() => vi.mocked(reorderProductCategoriesAction).mock.calls.length).toBe(1)
    expect(reorderProductCategoriesAction).toHaveBeenLastCalledWith({
      orderedIds: ['cat-3', 'cat-1', 'cat-2'],
    })

    const toastViewport = page.getByRole('region', {
      name: getTestMessagesForLocale('en').common.toast.viewportLabel,
    })
    await expect.element(toastViewport.getByText('Category order updated')).toBeVisible()

    await page.getByRole('button', { name: 'More reorder actions for Pastries' }).click()
    await page.getByRole('menuitem', { name: 'Move to bottom' }).click()

    await expect.poll(() => vi.mocked(reorderProductCategoriesAction).mock.calls.length).toBe(2)
    expect(reorderProductCategoriesAction).toHaveBeenLastCalledWith({
      orderedIds: ['cat-1', 'cat-2', 'cat-3'],
    })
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

  it('warns with exact productCount (0 vs N > 0) in ArchiveCategoryDialog and removes category on confirm', async () => {
    vi.mocked(archiveProductCategoryAction).mockResolvedValue({
      data: { success: true },
    })

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const deletePastriesBtn = page.getByRole('button', { name: 'Archive Pastries' })
    await deletePastriesBtn.click()
    const alertDialog = page.getByRole('alertdialog')
    await expect.element(alertDialog).toBeVisible()
    await expect
      .element(page.getByText("Archive 'Pastries'? No products are assigned to this category."))
      .toBeVisible()

    // Backdrop click does not dismiss AlertDialog
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]') as HTMLElement
    expect(overlay).not.toBeNull()
    overlay.click()
    await expect.element(alertDialog).toBeVisible()

    await userEvent.keyboard('{Escape}')
    await expect.element(alertDialog).not.toBeInTheDocument()
    await expect.element(deletePastriesBtn).toHaveFocus()

    await page.getByRole('button', { name: 'Archive Whole Bean Coffee' }).click()
    await expect.element(page.getByRole('alertdialog')).toBeVisible()
    await expect
      .element(
        page.getByText(
          "Archive 'Whole Bean Coffee'? 3 products will show on your storefront without this category until you restore it.",
        ),
      )
      .toBeVisible()

    await page.getByRole('button', { name: 'Archive category' }).click()

    expect(archiveProductCategoryAction).toHaveBeenCalledWith({ categoryId: 'cat-1' })
    await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument()
    // The category leaves the active list and moves to the archived section (K6).
    await expect
      .element(page.getByRole('button', { name: 'Archive Whole Bean Coffee' }))
      .not.toBeInTheDocument()
    await expect.element(page.getByRole('heading', { name: 'Archived categories' })).toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Restore Whole Bean Coffee' }))
      .toBeVisible()
    await expect.element(page.getByText('Categories: 2 / 5')).toBeVisible()
  })

  it('keeps ArchiveCategoryDialog action controls mounted and retains focus during pending errors', async () => {
    const deferred = Promise.withResolvers<{ serverError: string }>()
    vi.mocked(archiveProductCategoryAction).mockReturnValueOnce(deferred.promise)

    await renderCategoriesManager(MOCK_CATEGORIES, 5)

    const deleteTrigger = page.getByRole('button', { name: 'Archive Pastries' })
    await deleteTrigger.click()
    await expect.element(page.getByRole('alertdialog')).toBeVisible()

    await page.getByRole('button', { name: 'Archive category' }).click()
    await expect.element(page.getByRole('button', { name: 'Archiving...' })).toBeVisible()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.getAttribute('data-slot')).toBe('alert-dialog-action')

    deferred.resolve({ serverError: 'Cannot archive right now' })
    await expect.element(page.getByRole('alert')).toHaveTextContent('Cannot archive right now')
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

  it('renders Indonesian archive confirmation copy with product count', async () => {
    await renderCategoriesManager(MOCK_CATEGORIES, 5, 'id')

    await page.getByRole('button', { name: 'Arsipkan Whole Bean Coffee' }).click()
    await expect
      .element(
        page.getByText(
          "Arsipkan 'Whole Bean Coffee'? 3 produk akan tampil di etalase tanpa kategori ini sampai Anda memulihkannya.",
        ),
      )
      .toBeVisible()
  })

  it('renders Indonesian Move to top/bottom menu copy on paid-tier category lists', async () => {
    await renderCategoriesManager(MOCK_CATEGORIES, 20, 'id')

    await page.getByRole('button', { name: 'Aksi urutan lainnya untuk Pastries' }).click()
    await expect
      .element(page.getByRole('menuitem', { name: 'Pindah ke paling atas' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('menuitem', { name: 'Pindah ke paling bawah' }))
      .toBeVisible()
  })
})
