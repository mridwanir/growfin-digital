import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { DashboardShell } from './dashboard-shell'

import '@/styles/globals.css'

vi.mock('@/lib/i18n/messages', async () => {
  const fixtures = await import('@/lib/i18n/__fixtures__/messages')
  return {
    createLocaleTranslator: fixtures.createTestLocaleTranslator,
    getMessagesForLocale: fixtures.getTestMessagesForLocale,
  }
})

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({
    replace: vi.fn(),
  }),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  }),
}))

const sampleTenant = {
  id: 'tenant-1',
  name: 'Kopi Senja',
  packageTier: 'starter',
  slug: 'kopi-senja',
  status: 'draft',
}

const sampleUser = {
  name: 'Owner',
  email: 'owner@kopisenja.id',
}

describe('DashboardShell component', () => {
  afterEach(async () => {
    await page.viewport(1280, 720)
  })

  it('sets 240px (15rem) sidebar width, localized skip link, main-content inset, and hides top header bar on desktop', async () => {
    await page.viewport(1280, 720)

    await render(
      <DashboardShell
        baseDomain="meracikweb.id"
        currentLocale="en"
        currentTenant={sampleTenant}
        user={sampleUser}
      >
        <div>Workspace Content</div>
      </DashboardShell>,
    )

    const skipLink = page.getByRole('link', { name: 'Skip to main content' })
    expect(skipLink.element().getAttribute('href')).toBe('#main-content')

    const wrapper = document.querySelector('[data-slot="sidebar-wrapper"]') as HTMLElement | null
    expect(wrapper?.style.getPropertyValue('--sidebar-width')).toBe('15rem')

    const sidebarContainer = document.querySelector(
      '[data-slot="sidebar-container"]',
    ) as HTMLElement | null
    expect(sidebarContainer).not.toBeNull()
    expect(window.getComputedStyle(sidebarContainer!).width).toBe('240px')

    const header = document.querySelector('header')
    expect(header).not.toBeNull()
    expect(header?.className).toContain('md:hidden')
    expect(header?.className).not.toContain('h-16')
    expect(window.getComputedStyle(header!).display).toBe('none')

    const main = document.getElementById('main-content')
    expect(main).not.toBeNull()
    expect(main?.className).toContain('p-6')
    expect(main?.className).toContain('lg:p-8')
    await expect.element(page.getByText('Workspace Content')).toBeVisible()
  })

  it('renders localized skip link in Indonesian', async () => {
    await page.viewport(1280, 720)

    await render(
      <DashboardShell
        baseDomain="meracikweb.id"
        currentLocale="id"
        currentTenant={sampleTenant}
        user={sampleUser}
      >
        <div>Konten Workspace</div>
      </DashboardShell>,
    )

    const skipLink = page.getByRole('link', { name: 'Langsung ke konten utama' })
    expect(skipLink.element().getAttribute('href')).toBe('#main-content')
  })

  it('renders compact md:hidden sticky mobile header with SidebarTrigger and tenant name on mobile', async () => {
    await page.viewport(375, 812)

    await render(
      <DashboardShell
        baseDomain="meracikweb.id"
        currentLocale="en"
        currentTenant={sampleTenant}
        user={sampleUser}
      >
        <div>Mobile Workspace</div>
      </DashboardShell>,
    )

    const mobileHeader = document.querySelector('header')
    expect(mobileHeader).not.toBeNull()
    expect(window.getComputedStyle(mobileHeader!).display).toBe('flex')
    expect(window.getComputedStyle(mobileHeader!).height).toBe('56px')

    const trigger = page.getByRole('button', { name: 'Open navigation menu' })
    await expect.element(trigger).toBeVisible()
    await expect.element(page.getByText('Kopi Senja')).toBeVisible()

    await userEvent.click(trigger)
    await expect.element(page.getByRole('link', { name: 'Overview' })).toBeVisible()
  })
})
