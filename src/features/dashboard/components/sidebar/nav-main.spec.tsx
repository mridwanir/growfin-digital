import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { SidebarProvider } from '@/components/ui/sidebar'

import { createTestDashboardSidebarLabels } from '../../__fixtures__/labels'
import { DashboardSidebar } from './dashboard-sidebar'
import { NavMain } from './nav-main'
import { NavUser } from './nav-user'

import '@/styles/globals.css'

let currentPathname = '/dashboard'
const signOutMock = vi.fn()
const routerRefreshMock = vi.fn()

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    signOut: (...args: unknown[]) => signOutMock(...args),
  },
}))

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({
    replace: vi.fn(),
  }),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: (...args: unknown[]) => routerRefreshMock(...args),
  }),
}))

describe('NavMain, NavUser, and DashboardSidebar navigation', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    currentPathname = '/dashboard'
    await page.viewport(1280, 720)
  })

  it('renders WORKSPACE and STOREFRONT groups, Soon badges on coming-soon links, zero numeric badge on Products, and Help & Docs in a new tab (en)', async () => {
    currentPathname = '/dashboard/products/new'

    await render(
      <SidebarProvider>
        <NavMain helpHref="/en/help" labels={createTestDashboardSidebarLabels('en').navMain} />
      </SidebarProvider>,
    )

    await expect.element(page.getByText('WORKSPACE', { exact: true })).toBeVisible()
    await expect.element(page.getByText('STOREFRONT', { exact: true })).toBeVisible()

    const overviewLink = page.getByRole('link', { name: 'Overview' })
    const ordersLink = page.getByRole('link', { name: /Orders/i })
    const productsLink = page.getByRole('link', { name: 'Products' })
    const customersLink = page.getByRole('link', { name: /Customers/i })
    const editorLink = page.getByRole('link', { name: 'Storefront Editor' })
    const campaignsLink = page.getByRole('link', { name: /Campaigns/i })
    const discountsLink = page.getByRole('link', { name: /Discounts/i })
    const settingsLink = page.getByRole('link', { name: 'Settings' })
    const helpLink = page.getByRole('link', { name: /Help & Docs.*opens in a new tab/i })

    await expect.element(overviewLink).toHaveAttribute('href', '/dashboard')
    await expect.element(ordersLink).toHaveAttribute('href', '/dashboard/orders')
    await expect.element(productsLink).toHaveAttribute('href', '/dashboard/products')
    await expect.element(customersLink).toHaveAttribute('href', '/dashboard/customers')
    await expect.element(editorLink).toHaveAttribute('href', '/dashboard/editor')
    await expect.element(campaignsLink).toHaveAttribute('href', '/dashboard/campaigns')
    await expect.element(discountsLink).toHaveAttribute('href', '/dashboard/discounts')
    await expect.element(settingsLink).toHaveAttribute('href', '/dashboard/settings')
    await expect.element(helpLink).toHaveAttribute('href', '/en/help')
    await expect.element(helpLink).toHaveAttribute('target', '_blank')
    await expect.element(helpLink).toHaveAttribute('rel', 'noopener noreferrer')

    // Products is marked active and carries no badge
    await expect.element(productsLink).toHaveAttribute('aria-current', 'page')
    expect(productsLink.element().textContent?.trim()).toBe('Products')
    expect(overviewLink.element().hasAttribute('aria-current')).toBe(false)

    // Coming-soon links display Soon pill labels
    for (const soonLink of [ordersLink, customersLink, campaignsLink, discountsLink]) {
      expect(soonLink.element().textContent).toContain('Soon')
    }
  })

  it('marks active coming-soon route with aria-current=page while keeping Soon indicator', async () => {
    currentPathname = '/dashboard/orders'

    await render(
      <SidebarProvider>
        <NavMain helpHref="/en/help" labels={createTestDashboardSidebarLabels('en').navMain} />
      </SidebarProvider>,
    )

    const ordersLink = page.getByRole('link', { name: /Orders/i })
    await expect.element(ordersLink).toHaveAttribute('aria-current', 'page')
    expect(ordersLink.element().textContent).toContain('Soon')
  })

  it('localizes sidebar groups, labels, Soon badges, and /help link in Indonesian (id)', async () => {
    currentPathname = '/dashboard'

    await render(
      <SidebarProvider>
        <NavMain helpHref="/help" labels={createTestDashboardSidebarLabels('id').navMain} />
      </SidebarProvider>,
    )

    await expect.element(page.getByText('RUANG KERJA', { exact: true })).toBeVisible()
    await expect.element(page.getByText('ETALASE', { exact: true })).toBeVisible()

    const overviewLink = page.getByRole('link', { name: 'Ringkasan' })
    await expect.element(overviewLink).toHaveAttribute('aria-current', 'page')

    const helpLink = page.getByRole('link', {
      name: /Bantuan & Dokumentasi.*membuka di tab baru/i,
    })
    await expect.element(helpLink).toHaveAttribute('href', '/help')
    await expect.element(helpLink).toHaveAttribute('target', '_blank')

    const ordersLink = page.getByRole('link', { name: /Pesanan/i })
    const badge = ordersLink.element().querySelector('[data-slot="badge"]')
    expect(badge?.textContent).toBe('Segera')
  })

  it('renders DashboardSidebar with LocaleSwitcher ID | EN in platform mode and localized NavUser', async () => {
    await render(
      <SidebarProvider>
        <DashboardSidebar
          baseDomain="meracikweb.id"
          currentLocale="en"
          labels={createTestDashboardSidebarLabels('en')}
          currentTenant={{
            id: 'tenant-1',
            name: 'Kopi Senja',
            packageTier: 'starter',
            slug: 'kopi-senja',
            status: 'draft',
          }}
          user={{
            name: null,
            email: 'owner@kopisenja.id',
          }}
        />
      </SidebarProvider>,
    )

    await expect.element(page.getByRole('group', { name: 'Select language' })).toBeVisible()
    const idButton = page.getByRole('button', { name: 'Switch to Indonesian' })
    const enButton = page.getByRole('button', { name: 'Switch to English' })
    await expect.element(idButton).toHaveAttribute('aria-pressed', 'false')
    await expect.element(enButton).toHaveAttribute('aria-pressed', 'true')
    await expect.element(page.getByText('Merchant')).toBeVisible()

    await userEvent.click(idButton)
    expect(routerRefreshMock).toHaveBeenCalledTimes(1)
  })

  it('renders localized NavUser logout menu item and calls authClient.signOut', async () => {
    signOutMock.mockResolvedValue({ data: null, error: null })
    await render(
      <SidebarProvider>
        <NavUser
          labels={createTestDashboardSidebarLabels('en').navUser}
          user={{
            name: 'Sari Dewi',
            email: 'owner@kopisenja.id',
          }}
        />
      </SidebarProvider>,
    )

    await userEvent.click(page.getByRole('button', { name: /Sari Dewi/i }))
    const signOutItem = page.getByRole('menuitem', { name: 'Sign out' })
    await expect.element(signOutItem).toBeVisible()
    await expect.element(signOutItem).toHaveAttribute('aria-label', 'Sign out')

    await userEvent.click(signOutItem)
    expect(signOutMock).toHaveBeenCalledTimes(1)
    expect(signOutMock).toHaveBeenCalledWith(
      expect.objectContaining({
        fetchOptions: expect.objectContaining({
          onSuccess: expect.any(Function),
        }),
      }),
    )
  })
})
