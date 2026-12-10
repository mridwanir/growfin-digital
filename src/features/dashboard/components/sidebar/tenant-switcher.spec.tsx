import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { SidebarProvider } from '@/components/ui/sidebar'

import { createTestDashboardSidebarLabels } from '../../__fixtures__/labels'
import { DashboardSidebar } from './dashboard-sidebar'
import { TenantSwitcher } from './tenant-switcher'

import '@/styles/globals.css'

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

describe('TenantSwitcher and DashboardSidebar brand lockup', () => {
  beforeEach(async () => {
    await page.viewport(1280, 720)
  })

  afterEach(async () => {
    await page.viewport(1280, 720)
  })

  it('shows tenant name, subdomain host, and Draft status pill, then opens read-only popover with Preview Draft', async () => {
    await render(
      <SidebarProvider>
        <TenantSwitcher
          baseDomain="meracikweb.id"
          labels={createTestDashboardSidebarLabels('en').tenantSwitcher}
          currentTenant={{
            id: 'tenant-1',
            name: 'Kopi Senja',
            packageTier: 'instan',
            slug: 'kopi-senja',
            status: 'draft',
          }}
        />
      </SidebarProvider>,
    )

    const trigger = page.getByRole('button', { name: /Kopi Senja/i })
    await expect.element(trigger).toBeVisible()
    await expect.element(page.getByText('kopi-senja.meracikweb.id')).toBeVisible()
    expect(trigger.element().className).toContain('bg-card')
    expect(trigger.element().className).toContain('border-subtle')
    expect(trigger.element().querySelector('[data-slot="badge"]')).toBeNull()
    expect(trigger.element().querySelector('svg.lucide-chevron-down')).not.toBeNull()
    expect(trigger.element().querySelector('svg.lucide-chevrons-up-down')).toBeNull()

    await userEvent.click(trigger)

    await expect.element(page.getByText('Active Business')).toBeVisible()
    await expect.element(page.getByText('Draft')).toBeVisible()
    await expect.element(page.getByText('Subscription Tier')).toBeVisible()
    await expect.element(page.getByText('Instant Template')).toBeVisible()
    await expect.element(page.getByText('https://kopi-senja.meracikweb.id')).toBeVisible()

    const settingsLink = page.getByRole('link', { name: 'Business Settings' })
    await expect.element(settingsLink).toHaveAttribute('href', '/dashboard/settings?tab=general')

    const previewLink = page.getByRole('link', { name: 'Preview Draft' })
    await expect.element(previewLink).toHaveAttribute('href', '/preview/kopi-senja')

    expect(document.body.textContent).not.toContain('Switch Tenant')
    expect(document.body.textContent).not.toContain('Buat Toko Baru')
  })

  it('prefers customDomain and shows Live indicator with Open Storefront link when published', async () => {
    await render(
      <SidebarProvider>
        <TenantSwitcher
          baseDomain="meracikweb.id"
          labels={createTestDashboardSidebarLabels('en').tenantSwitcher}
          currentTenant={{
            id: 'tenant-2',
            name: 'Kopi Senja Custom',
            customDomain: 'kopisenja.id',
            packageTier: 'pro_basic',
            slug: 'kopi-senja',
            status: 'published',
          }}
        />
      </SidebarProvider>,
    )

    const trigger = page.getByRole('button', { name: /Kopi Senja Custom/i })
    await expect.element(page.getByText('kopisenja.id')).toBeVisible()
    expect(page.getByText('Live').query()).toBeNull()

    await userEvent.click(trigger)

    await expect.element(page.getByText('Live')).toBeVisible()
    await expect.element(page.getByText('Pro Basic')).toBeVisible()
    await expect.element(page.getByText('https://kopisenja.id')).toBeVisible()

    const openLink = page.getByRole('link', { name: 'Open Storefront' })
    await expect.element(openLink).toHaveAttribute('href', 'https://kopisenja.id')
    await expect.element(openLink).toHaveAttribute('target', '_blank')
  })

  it('falls back to slug.baseDomain when customDomain is expired', async () => {
    await render(
      <SidebarProvider>
        <TenantSwitcher
          baseDomain="meracikweb.id"
          labels={createTestDashboardSidebarLabels('en').tenantSwitcher}
          currentTenant={{
            id: 'tenant-expired-domain',
            name: 'Kopi Senja Expired Domain',
            customDomain: 'kopisenja.id',
            domainActiveUntil: new Date('2020-01-01T00:00:00.000Z'),
            packageTier: 'pro_basic',
            siteActiveUntil: new Date('2099-01-01T00:00:00.000Z'),
            slug: 'kopi-senja',
            status: 'published',
          }}
        />
      </SidebarProvider>,
    )

    const trigger = page.getByRole('button', { name: /Kopi Senja Expired Domain/i })
    await expect.element(page.getByText('kopi-senja.meracikweb.id')).toBeVisible()
    expect(page.getByText('kopisenja.id').query()).toBeNull()
    expect(page.getByText('Live').query()).toBeNull()

    await userEvent.click(trigger)
    await expect.element(page.getByText('Live')).toBeVisible()
    await expect.element(page.getByText('https://kopi-senja.meracikweb.id')).toBeVisible()
    const openLink = page.getByRole('link', { name: 'Open Storefront' })
    await expect.element(openLink).toHaveAttribute('href', 'https://kopi-senja.meracikweb.id')
  })

  it('shows Expired status and Preview Draft link when subscription plan is expired', async () => {
    await render(
      <SidebarProvider>
        <TenantSwitcher
          baseDomain="meracikweb.id"
          labels={createTestDashboardSidebarLabels('en').tenantSwitcher}
          currentTenant={{
            id: 'tenant-expired-plan',
            name: 'Kopi Senja Expired Plan',
            customDomain: 'kopisenja.id',
            domainActiveUntil: new Date('2099-01-01T00:00:00.000Z'),
            packageTier: 'pro_basic',
            siteActiveUntil: new Date('2020-01-01T00:00:00.000Z'),
            slug: 'kopi-senja',
            status: 'published',
          }}
        />
      </SidebarProvider>,
    )

    const trigger = page.getByRole('button', { name: /Kopi Senja Expired Plan/i })
    expect(page.getByText('Expired').query()).toBeNull()

    await userEvent.click(trigger)
    await expect.element(page.getByText('Expired')).toBeVisible()
    const previewLink = page.getByRole('link', { name: 'Preview Draft' })
    await expect.element(previewLink).toHaveAttribute('href', '/preview/kopi-senja')
    expect(page.getByRole('link', { name: 'Open Storefront' }).query()).toBeNull()
  })

  it('renders Indonesian localized labels when locale is id', async () => {
    await render(
      <SidebarProvider>
        <TenantSwitcher
          labels={createTestDashboardSidebarLabels('id').tenantSwitcher}
          currentTenant={{
            id: 'tenant-3',
            name: 'Batik Nusantara',
            packageTier: 'instan',
            slug: 'batik-nusantara',
            status: 'draft',
          }}
        />
      </SidebarProvider>,
    )

    const trigger = page.getByRole('button', { name: /Batik Nusantara/i })
    expect(page.getByText('Draf').query()).toBeNull()
    await userEvent.click(trigger)

    await expect.element(page.getByText('Draf')).toBeVisible()
    await expect.element(page.getByText('Bisnis Aktif')).toBeVisible()
    await expect.element(page.getByText('Paket Langganan')).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Pengaturan Bisnis' })).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Pratinjau Draf' })).toBeVisible()
  })

  it('renders BrandMark and MeracikWordmark link to /dashboard above TenantSwitcher in DashboardSidebar', async () => {
    await render(
      <SidebarProvider>
        <DashboardSidebar
          baseDomain="meracikweb.id"
          currentLocale="en"
          labels={createTestDashboardSidebarLabels('en')}
          currentTenant={{
            id: 'tenant-1',
            name: 'Kopi Senja',
            packageTier: 'instan',
            slug: 'kopi-senja',
            status: 'draft',
          }}
          user={{
            name: 'Owner',
            email: 'owner@kopisenja.id',
          }}
        />
      </SidebarProvider>,
    )

    const brandLink = page.getByRole('link', { name: /MeracikWeb/i })
    await expect.element(brandLink).toBeVisible()
    await expect.element(brandLink).toHaveAttribute('href', '/dashboard')
    await expect.element(page.getByText('kopi-senja.meracikweb.id')).toBeVisible()

    const brandSvg = brandLink.element().querySelector('svg[viewBox="0 0 56 35"]')
    expect(brandSvg).not.toBeNull()
  })
})
