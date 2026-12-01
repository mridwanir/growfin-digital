import type { TenantAnalyticsMetrics } from '@/features/analytics'

import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { createEmptyAnalyticsMetrics } from '@/features/analytics'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import { DashboardOverview } from './dashboard-overview'

import '@/styles/globals.css'

const mockReplace = vi.fn()
const mockRefresh = vi.fn()
let currentPathname = '/dashboard'

vi.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({
    push: vi.fn(),
    refresh: mockRefresh,
    replace: mockReplace,
  }),
}))

function createSampleMetrics(
  overrides?: Partial<TenantAnalyticsMetrics['kpis']>,
): TenantAnalyticsMetrics {
  const base = createEmptyAnalyticsMetrics('30d')
  return {
    ...base,
    kpis: {
      ...base.kpis,
      checkoutStarts: 14,
      conversionRate: 12.5,
      conversionRateDelta: 2.5,
      conversionRatePrevious: 10,
      storefrontViews: 1240,
      storefrontViewsDeltaPercent: 18.4,
      storefrontViewsPrevious: 1047,
      uniqueDailyVisits: 64,
      uniqueDailyVisitsDeltaPercent: -5.9,
      uniqueDailyVisitsPrevious: 68,
      whatsappDispatches: 8,
      whatsappDispatchesDeltaPercent: 33.3,
      whatsappDispatchesPrevious: 6,
      ...overrides,
    },
  }
}

describe('DashboardOverview browser mode component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    currentPathname = '/dashboard'
  })

  it('renders localized greeting fallback vs userName, badges, and Preview Draft vs Open Storefront links', async () => {
    const draftScreen = await render(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createSampleMetrics()}
        productCount={4}
        range="30d"
        userName=""
        tenant={{
          id: 'tenant-draft',
          name: 'Kopi Senja',
          packageTier: null,
          slug: 'kopi-senja',
          status: 'draft',
        }}
      />,
    )

    await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Welcome back!')
    await expect.element(page.getByText('Draft').first()).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Storefront Editor' }))
      .toHaveAttribute('href', '/dashboard/editor')

    const previewLink = page.getByRole('link', { name: 'Preview Draft' })
    await expect.element(previewLink).toHaveAttribute('href', '/preview/kopi-senja')

    await draftScreen.unmount()

    const customDomainScreen = await render(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createSampleMetrics()}
        productCount={4}
        range="30d"
        userName="Sari Lestari"
        tenant={{
          id: 'tenant-live-custom',
          name: 'Kopi Senja',
          customDomain: 'kopisenja.id',
          packageTier: 'growth',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
    )

    await expect
      .element(page.getByRole('heading', { level: 1 }))
      .toHaveTextContent('Hello, Sari Lestari!')
    await expect.element(page.getByText('Live')).toBeVisible()
    await expect.element(page.getByText('Growth')).toBeVisible()

    const customOpenLink = page.getByRole('link', { name: 'Open Storefront' })
    await expect.element(customOpenLink).toHaveAttribute('href', 'https://kopisenja.id')
    await expect.element(customOpenLink).toHaveAttribute('target', '_blank')
    expect(customOpenLink.element().getAttribute('rel')).toContain('noopener')
    expect(customOpenLink.element().getAttribute('rel')).toContain('noreferrer')

    await customDomainScreen.unmount()

    await render(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="id"
        metrics={createSampleMetrics()}
        productCount={4}
        range="30d"
        userName="Sari Lestari"
        tenant={{
          id: 'tenant-live-sub',
          name: 'Kopi Senja',
          customDomain: null,
          packageTier: 'starter',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
    )

    await expect
      .element(page.getByRole('heading', { level: 1 }))
      .toHaveTextContent('Halo, Sari Lestari!')
    await expect
      .element(page.getByRole('link', { name: 'Buka Etalase' }))
      .toHaveAttribute('href', 'https://kopi-senja.meracikweb.id')
  })

  it('updates ?range= URL search param when selecting Today, Last 7 days, or Last 30 days', async () => {
    await render(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createSampleMetrics()}
        productCount={2}
        range="30d"
        userName="Sari"
        tenant={{
          id: 'tenant-range',
          name: 'Kopi Senja',
          packageTier: 'growth',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
    )

    const rangeTrigger = page.getByRole('combobox', { name: 'Date range' })
    await expect.element(rangeTrigger).toHaveTextContent('Last 30 days')

    await rangeTrigger.click()
    const sevenDaysOption = page.getByRole('option', { name: 'Last 7 days' })
    await expect.element(sevenDaysOption).toBeVisible()
    await userEvent.click(sevenDaysOption)

    expect(mockReplace).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/dashboard\?.*range=7d/),
      { scroll: false },
    )

    await rangeTrigger.click()
    const todayOption = page.getByRole('option', { name: 'Today' })
    await expect.element(todayOption).toBeVisible()
    await userEvent.click(todayOption)

    expect(mockReplace).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/dashboard\?.*range=today/),
      { scroll: false },
    )

    await rangeTrigger.click()
    const thirtyDaysOption = page.getByRole('option', { name: 'Last 30 days' })
    await expect.element(thirtyDaysOption).toBeVisible()
    await userEvent.click(thirtyDaysOption)

    expect(mockReplace).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/dashboard\?.*range=30d/),
      { scroll: false },
    )
  })

  it('shows unpaid draft launch banner with 3 checklist links and hides it for live paid tenants', async () => {
    const draftRender = await render(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createSampleMetrics()}
        productCount={2}
        range="30d"
        userName="Budi"
        tenant={{
          id: 'tenant-draft-banner',
          name: 'Warung Kopi',
          packageTier: null,
          slug: 'warung-kopi',
          status: 'draft',
        }}
      />,
    )

    await expect.element(page.getByText(/warung-kopi\.meracikweb\.id/)).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Customize in Storefront Editor' }))
      .toHaveAttribute('href', '/dashboard/editor')
    await expect
      .element(page.getByRole('link', { name: 'Review Products' }))
      .toHaveAttribute('href', '/dashboard/products')
    await expect
      .element(page.getByRole('link', { name: 'Choose Plan & Publish' }))
      .toHaveAttribute('href', '/dashboard/settings?tab=billing')

    await draftRender.unmount()

    await render(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createSampleMetrics()}
        productCount={2}
        range="30d"
        userName="Budi"
        tenant={{
          id: 'tenant-paid-live',
          name: 'Warung Kopi',
          packageTier: 'growth',
          slug: 'warung-kopi',
          status: 'published',
        }}
      />,
    )

    expect(page.getByRole('link', { name: 'Choose Plan & Publish' }).query()).toBeNull()
  })

  it('renders 4 behavioral KPI cards with Visitor Hash note, interactive tooltip, tabular-nums, period deltas, and zero revenue placeholders', async () => {
    await render(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createSampleMetrics()}
        productCount={3}
        range="30d"
        userName="Sari"
        tenant={{
          id: 'tenant-kpis',
          name: 'Kopi Senja',
          packageTier: 'growth',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
    )

    await expect.element(page.getByText('Storefront Views')).toBeVisible()
    await expect.element(page.getByText('1,240')).toBeVisible()
    await expect.element(page.getByText('+18.4% vs prior period')).toBeVisible()

    await expect.element(page.getByText('Unique Daily Visits')).toBeVisible()
    await expect.element(page.getByText('64')).toBeVisible()
    await expect.element(page.getByText('-5.9% vs prior period')).toBeVisible()
    await expect.element(page.getByText(/daily-rotating Visitor Hash/i)).toBeVisible()

    const infoButton = page.getByRole('button', { name: /Visitor Hash/i })
    await expect.element(infoButton).toBeVisible()
    expect(page.getByText(/Counted using a daily-rotating Visitor Hash/i).query()).toBeNull()
    await userEvent.hover(infoButton)
    await expect
      .element(page.getByText(/Counted using a daily-rotating Visitor Hash/i))
      .toBeVisible()
    await expect.element(page.getByText('WhatsApp Dispatches')).toBeVisible()
    await expect.element(page.getByText('14 checkout starts')).toBeVisible()
    await expect.element(page.getByText('+33.3% vs prior period')).toBeVisible()

    await expect.element(page.getByText('Conversion Rate')).toBeVisible()
    const conversionValue = page.getByText('12.5%')
    await expect.element(conversionValue).toBeVisible()
    expect(conversionValue.element().className).toContain('tabular-nums')
    await expect.element(page.getByText('+2.5% vs prior period')).toBeVisible()

    const bodyText = document.body.textContent ?? ''
    expect(bodyText).not.toContain('Total Revenue')
    expect(bodyText).not.toContain('Average Order Value')
    expect(bodyText).not.toContain('Items Sold')
    expect(bodyText).not.toMatch(/Rp\s*\d/)
  })

  it('preserves CatalogRetryBanner when productCount is 0', async () => {
    const messages = getMessagesForLocale('en')
    await render(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Jakarta"
        messages={{
          billing: messages.billing,
          common: messages.common,
          dashboard: messages.dashboard,
        }}
      >
        <DashboardOverview
          baseDomain="meracikweb.id"
          locale="en"
          metrics={createSampleMetrics()}
          productCount={0}
          range="30d"
          userName="Sari"
          tenant={{
            id: 'tenant-empty-catalog',
            name: 'Kopi Senja',
            packageTier: null,
            slug: 'kopi-senja',
            status: 'draft',
          }}
        />
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByText('Starter catalog is empty')).toBeVisible()
  })
})
