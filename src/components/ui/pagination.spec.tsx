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
  it('renders navigation landmark, active page outline, previous/next links, ellipsis, and FigCraft sizing', async () => {
    render(
      <div className="bg-page p-6">
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious href="#page-1" />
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
              <PaginationEllipsis />
            </PaginationItem>
            <PaginationItem>
              <PaginationNext href="#page-3" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>,
    )

    const nav = page.getByRole('navigation', { name: 'pagination' })
    const prevLink = page.getByRole('link', { name: 'Go to previous page' })
    const page1Link = page.getByRole('link', { name: '1' })
    const page2Link = page.getByRole('link', { name: '2' })
    const nextLink = page.getByRole('link', { name: 'Go to next page' })

    await expect.element(nav).toBeVisible()
    await expect.element(prevLink).toHaveAttribute('href', '#page-1')
    await expect.element(page1Link).not.toHaveAttribute('aria-current')
    await expect.element(page2Link).toHaveAttribute('aria-current', 'page')
    await expect.element(page2Link).toHaveClass('border-control', 'bg-card')
    await expect.element(nextLink).toHaveAttribute('href', '#page-3')

    expect(page2Link.element().getBoundingClientRect().height).toBe(40)
    expect(page2Link.element().getBoundingClientRect().width).toBe(40)
  })
})
