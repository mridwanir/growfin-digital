import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { DataPagination } from './data-pagination'

import '@/styles/globals.css'

const ID_LABELS = {
  ariaLabel: 'Navigasi halaman produk',
  next: 'Berikutnya',
  pageOf: 'Halaman 2 dari 3',
  previous: 'Sebelumnya',
  summary: 'Menampilkan 21-40 dari 55',
}

const EN_LABELS = {
  ariaLabel: 'Product pagination',
  next: 'Next',
  pageOf: 'Page 1 of 3',
  previous: 'Previous',
  summary: 'Showing 1-20 of 55',
}

describe('DataPagination', () => {
  it('supports client button callbacks with localized labels, boundary disabling, and pending disabled state', async () => {
    const onPageChange = vi.fn()

    const firstRender = await render(
      <div className="bg-card p-6">
        <DataPagination
          currentPage={1}
          labels={EN_LABELS}
          totalPages={3}
          onPageChange={onPageChange}
        />
      </div>,
    )

    const nav = page.getByRole('navigation', { name: 'Product pagination' })
    const prevButton = page.getByRole('button', { name: 'Previous' })
    const nextButton = page.getByRole('button', { name: 'Next' })

    await expect.element(nav).toBeVisible()
    await expect.element(page.getByText('Showing 1-20 of 55')).toBeVisible()
    await expect.element(page.getByText('Page 1 of 3')).toBeVisible()
    await expect.element(prevButton).toBeDisabled()
    await expect.element(nextButton).toBeEnabled()

    await nextButton.click()
    expect(onPageChange).toHaveBeenCalledTimes(1)
    expect(onPageChange).toHaveBeenCalledWith(2)

    await firstRender.unmount()
    onPageChange.mockClear()

    const middleRender = await render(
      <div className="bg-card p-6">
        <DataPagination
          currentPage={2}
          labels={ID_LABELS}
          totalPages={3}
          onPageChange={onPageChange}
        />
      </div>,
    )

    await expect
      .element(page.getByRole('navigation', { name: 'Navigasi halaman produk' }))
      .toBeVisible()
    await expect.element(page.getByText('Menampilkan 21-40 dari 55')).toBeVisible()
    await expect.element(page.getByText('Halaman 2 dari 3')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Sebelumnya' })).toBeEnabled()
    await expect.element(page.getByRole('button', { name: 'Berikutnya' })).toBeEnabled()

    await page.getByRole('button', { name: 'Sebelumnya' }).click()
    expect(onPageChange).toHaveBeenCalledWith(1)

    await middleRender.unmount()

    await render(
      <div className="bg-card p-6">
        <DataPagination
          disabled
          currentPage={2}
          labels={ID_LABELS}
          totalPages={3}
          onPageChange={onPageChange}
        />
      </div>,
    )

    await expect.element(page.getByRole('button', { name: 'Sebelumnya' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Berikutnya' })).toBeDisabled()
  })

  it('supports URL Link navigation with boundary aria-disabled controls', async () => {
    const firstPageRender = await render(
      <div className="bg-card p-6">
        <DataPagination
          currentPage={1}
          getPageHref={targetPage => `/dashboard/orders?page=${targetPage}`}
          labels={EN_LABELS}
          totalPages={3}
        />
      </div>,
    )

    const disabledPrev = page.getByRole('link', { name: 'Previous' })
    const activeNext = page.getByRole('link', { name: 'Next' })

    await expect.element(disabledPrev).toHaveAttribute('aria-disabled', 'true')
    await expect.element(disabledPrev).not.toHaveAttribute('href')
    await expect.element(activeNext).toHaveAttribute('href', '/dashboard/orders?page=2')

    await firstPageRender.unmount()

    await render(
      <div className="bg-card p-6">
        <DataPagination
          currentPage={3}
          getPageHref={targetPage => `/dashboard/orders?page=${targetPage}`}
          totalPages={3}
          labels={{
            ...ID_LABELS,
            pageOf: 'Halaman 3 dari 3',
            summary: 'Menampilkan 41-55 dari 55',
          }}
        />
      </div>,
    )

    const activePrev = page.getByRole('link', { name: 'Sebelumnya' })
    const disabledNext = page.getByRole('link', { name: 'Berikutnya' })

    await expect.element(activePrev).toHaveAttribute('href', '/dashboard/orders?page=2')
    await expect.element(disabledNext).toHaveAttribute('aria-disabled', 'true')
    await expect.element(disabledNext).not.toHaveAttribute('href')
  })
})
