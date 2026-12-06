import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from './pagination'

import '@/styles/globals.css'

describe('Pagination', () => {
  it('renders localized navigation landmark, active page outline, previous/next links, and aligned ellipsis', async () => {
    await render(
      <div className="bg-page p-6">
        <Pagination aria-label="Navigasi halaman">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                aria-label="Ke halaman sebelumnya"
                href="#page-1"
                text="Sebelumnya"
              />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#page-1">1</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink isActive href="#page-2">
                2
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationEllipsis data-testid="pagination-ellipsis" label="Halaman lainnya" />
            </PaginationItem>
            <PaginationItem>
              <PaginationNext aria-label="Ke halaman berikutnya" href="#page-3" text="Berikutnya" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>,
    )

    const nav = page.getByRole('navigation', { name: 'Navigasi halaman' })
    const prevLink = page.getByRole('link', { name: 'Ke halaman sebelumnya' })
    const page1Link = page.getByRole('link', { name: '1' })
    const page2Link = page.getByRole('link', { name: '2' })
    const nextLink = page.getByRole('link', { name: 'Ke halaman berikutnya' })
    const ellipsis = page.getByTestId('pagination-ellipsis')

    await expect.element(nav).toBeVisible()
    await expect.element(prevLink).toHaveAttribute('href', '#page-1')
    await expect.element(page1Link).not.toHaveAttribute('aria-current')
    await expect.element(page2Link).toHaveAttribute('aria-current', 'page')
    await expect.element(page2Link).toHaveClass('border-control', 'bg-card')
    await expect.element(nextLink).toHaveAttribute('href', '#page-3')

    expect(page2Link.element().getBoundingClientRect().height).toBe(40)
    expect(page2Link.element().getBoundingClientRect().width).toBe(40)
    expect(ellipsis.element().getBoundingClientRect().height).toBe(40)
    expect(ellipsis.element().getBoundingClientRect().width).toBe(40)
  })

  it('omits hardcoded English defaults when text or label props are not provided', async () => {
    await render(
      <div className="bg-page p-6">
        <Pagination data-testid="bare-pagination">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious data-testid="bare-prev" href="#page-1" />
            </PaginationItem>
            <PaginationItem>
              <PaginationEllipsis data-testid="bare-ellipsis" />
            </PaginationItem>
            <PaginationItem>
              <PaginationNext data-testid="bare-next" href="#page-2" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>,
    )

    const navEl = page.getByTestId('bare-pagination').element()
    const prevEl = page.getByTestId('bare-prev').element()
    const nextEl = page.getByTestId('bare-next').element()
    const ellipsisEl = page.getByTestId('bare-ellipsis').element()

    expect(navEl.getAttribute('aria-label')).toBeNull()
    expect(prevEl.getAttribute('aria-label')).toBeNull()
    expect(nextEl.getAttribute('aria-label')).toBeNull()
    expect(prevEl.textContent).toBe('')
    expect(nextEl.textContent).toBe('')
    expect(ellipsisEl.textContent).toBe('')
  })
})
