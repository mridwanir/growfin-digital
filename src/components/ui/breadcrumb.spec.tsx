import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from './breadcrumb'

import '@/styles/globals.css'

describe('Breadcrumb', () => {
  it('renders navigation landmark, links, ellipsis, current page, and FigCraft tokens', async () => {
    render(
      <div className="bg-page p-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#dashboard">Dashboard</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbEllipsis />
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<a href="#products" />}>Produk</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Kopi Susu</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>,
    )

    const nav = page.getByRole('navigation', { name: 'breadcrumb' })
    const dashLink = page.getByRole('link', { name: 'Dashboard' })
    const productsLink = page.getByRole('link', { name: 'Produk' })
    const currentPage = page.getByText('Kopi Susu')

    await expect.element(nav).toBeVisible()
    await expect.element(dashLink).toHaveAttribute('href', '#dashboard')
    await expect.element(productsLink).toHaveAttribute('href', '#products')
    await expect.element(currentPage).toHaveAttribute('aria-current', 'page')
    await expect.element(currentPage).toHaveAttribute('aria-disabled', 'true')
    await expect.element(currentPage).toHaveClass('text-primary')
  })
})
