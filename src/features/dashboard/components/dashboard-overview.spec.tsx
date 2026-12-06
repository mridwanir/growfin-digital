import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing'

import type { TenantAnalyticsMetrics } from '@/features/analytics'

import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { createEmptyAnalyticsMetrics } from '@/features/analytics'

import { DashboardOverview } from './dashboard-overview'

import '@/styles/globals.css'

vi.mock('@/lib/i18n/messages', async () => {
  const fixtures = await import('@/lib/i18n/__fixtures__/messages')
  return {
    createLocaleTranslator: fixtures.createTestLocaleTranslator,
    getMessagesForLocale: fixtures.getTestMessagesForLocale,
  }
})

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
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

function createRichAnalyticsMetrics(): TenantAnalyticsMetrics {
  return {
    range: '7d',
    activitySeries: [
      { bucketKey: '2026-11-28', bucketLabel: '2026-11-28', dispatches: 1, views: 30 },
      { bucketKey: '2026-11-29', bucketLabel: '2026-11-29', dispatches: 3, views: 55 },
      { bucketKey: '2026-11-30', bucketLabel: '2026-11-30', dispatches: 4, views: 115 },
    ],
    categoryInterest: {
      totalClicks: 50,
      items: [
        { name: 'Coffee', categoryId: 'cat-1', clicks: 25, sharePercent: 50 },
        {
          name: 'Uncategorized',
          categoryId: null,
          clicks: 15,
          isUncategorized: true,
          sharePercent: 30,
        },
        { name: 'Other', categoryId: null, clicks: 10, isOther: true, sharePercent: 20 },
      ],
    },
    checkoutFunnel: [
      { count: 200, dropPercent: null, step: 'storefront_views' },
      { count: 80, dropPercent: 60, step: 'product_clicks' },
      { count: 40, dropPercent: 50, step: 'tray_additions' },
      { count: 20, dropPercent: 50, step: 'checkout_starts' },
      { count: 8, dropPercent: 60, step: 'whatsapp_dispatches' },
    ],
    kpis: {
      checkoutStarts: 20,
      conversionRate: 8,
      conversionRateDelta: 2,
      conversionRatePrevious: 6,
      storefrontViews: 200,
      storefrontViewsDeltaPercent: 25,
      storefrontViewsPrevious: 160,
      uniqueDailyVisits: 100,
      uniqueDailyVisitsDeltaPercent: 10,
      uniqueDailyVisitsPrevious: 91,
      whatsappDispatches: 8,
      whatsappDispatchesDeltaPercent: 33.3,
      whatsappDispatchesPrevious: 6,
    },
    popularProducts: [
      {
        name: '=Es Kopi Awan',
        basePrice: 28000,
        categoryName: 'Coffee',
        clicks: 32,
        dispatches: 6,
        imageUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=80',
        productId: 'prod-1',
      },
      {
        name: 'Croissant Butter',
        basePrice: 18000,
        categoryName: null,
        clicks: 12,
        dispatches: 2,
        imageUrl: null,
        productId: 'prod-2',
      },
    ],
    trafficSources: {
      totalVisits: 200,
      items: [
        {
          channelKey: 'direct',
          deltaPercent: 25,
          isCanonicalGroup: true,
          label: 'Direct & Bookmarks',
          previousVisits: 80,
          sharePercent: 50,
          visits: 100,
        },
        {
          channelKey: 'social',
          deltaPercent: 10,
          isCanonicalGroup: true,
          label: 'Social Media',
          previousVisits: 45,
          sharePercent: 25,
          visits: 50,
        },
        {
          channelKey: 'promo.partner.id',
          deltaPercent: null,
          isCanonicalGroup: false,
          label: 'promo.partner.id',
          previousVisits: 0,
          sharePercent: 25,
          visits: 50,
        },
      ],
      topDriver: {
        channelKey: 'direct',
        deltaPercent: 25,
        isCanonicalGroup: true,
        label: 'Direct & Bookmarks',
        previousVisits: 80,
        sharePercent: 50,
        visits: 100,
      },
    },
  }
}
interface RenderOverviewNuqsOptions {
  onUrlUpdate?: OnUrlUpdateFunction
  searchParams?: string | Record<string, string> | URLSearchParams
}

function renderOverview(ui: React.ReactElement, nuqsOptions: RenderOverviewNuqsOptions = {}) {
  return render(ui, {
    wrapper: withNuqsTestingAdapter({
      hasMemory: true,
      searchParams: nuqsOptions.searchParams,
      onUrlUpdate: nuqsOptions.onUrlUpdate,
    }),
  })
}

describe('DashboardOverview browser mode component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(async () => {
    await cleanup()
    vi.restoreAllMocks()
  })

  it('renders localized greeting fallback vs userName without heading badges or Storefront Editor header action, and shows Preview Draft vs Open Storefront links', async () => {
    const draftScreen = await renderOverview(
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
    const heading = page.getByRole('heading', { level: 1 })
    await expect.element(heading).toHaveTextContent('Welcome back!')
    expect(page.getByText('Draft', { exact: true }).query()).toBeNull()
    expect(page.getByRole('link', { name: 'Storefront Editor' }).query()).toBeNull()
    const previewLink = page.getByRole('link', { name: 'Preview Draft' })
    await expect.element(previewLink).toHaveAttribute('href', '/preview/kopi-senja')

    await draftScreen.unmount()

    const customDomainScreen = await renderOverview(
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
    expect(page.getByText('Growth').query()).toBeNull()
    expect(page.getByRole('link', { name: 'Storefront Editor' }).query()).toBeNull()

    const customOpenLink = page.getByRole('link', { name: 'Open Storefront' })
    await expect.element(customOpenLink).toHaveAttribute('href', 'https://kopisenja.id')
    await expect.element(customOpenLink).toHaveAttribute('target', '_blank')
    expect(customOpenLink.element().getAttribute('rel')).toContain('noopener')
    expect(customOpenLink.element().getAttribute('rel')).toContain('noreferrer')

    await customDomainScreen.unmount()

    await renderOverview(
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

  it('updates ?range= URL search param with shallow: false, clears default 30d, shows transition pending state, and preserves keyboard focus', async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()
    await renderOverview(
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
      { onUrlUpdate },
    )

    const rangeTrigger = page.getByRole('combobox', { name: 'Date range' })
    await expect.element(rangeTrigger).toHaveTextContent('Last 30 days')
    await expect.element(rangeTrigger).toHaveAttribute('aria-busy', 'false')
    let sawPendingBusy = false
    const observer = new MutationObserver(() => {
      if (rangeTrigger.element().getAttribute('aria-busy') === 'true') {
        sawPendingBusy = true
      }
    })
    observer.observe(rangeTrigger.element(), {
      attributeFilter: ['aria-busy', 'data-pending'],
      attributes: true,
    })

    try {
      await rangeTrigger.click()
      const sevenDaysOption = page.getByRole('option', { name: 'Last 7 days' })
      await expect.element(sevenDaysOption).toBeVisible()
      await userEvent.click(sevenDaysOption)

      await expect.element(rangeTrigger).toHaveTextContent('Last 7 days')
      await expect.element(rangeTrigger).toHaveFocus()

      await vi.waitFor(() => {
        expect(onUrlUpdate).toHaveBeenLastCalledWith(
          expect.objectContaining({
            queryString: '?range=7d',
            options: expect.objectContaining({
              history: 'replace',
              shallow: false,
            }),
          }),
        )
      })
      expect(sawPendingBusy).toBe(true)
      await expect.element(rangeTrigger).toHaveAttribute('aria-busy', 'false')
    } finally {
      observer.disconnect()
    }
    await userEvent.keyboard('{Enter}')
    const todayOption = page.getByRole('option', { name: 'Today' })
    await expect.element(todayOption).toBeVisible()
    await userEvent.keyboard('{ArrowUp}{Enter}')
    await expect.element(rangeTrigger).toHaveTextContent('Today')
    await expect.element(rangeTrigger).toHaveFocus()

    await vi.waitFor(() => {
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: '?range=today',
          options: expect.objectContaining({
            history: 'replace',
            shallow: false,
          }),
        }),
      )
    })

    await rangeTrigger.click()
    const thirtyDaysOption = page.getByRole('option', { name: 'Last 30 days' })
    await expect.element(thirtyDaysOption).toBeVisible()
    await userEvent.click(thirtyDaysOption)

    await expect.element(rangeTrigger).toHaveTextContent('Last 30 days')
    await expect.element(rangeTrigger).toHaveFocus()

    await vi.waitFor(() => {
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: '',
          options: expect.objectContaining({
            history: 'replace',
            shallow: false,
          }),
        }),
      )
    })
  })

  it('shows unpaid draft launch banner with 3 checklist links and hides it for live paid tenants', async () => {
    const draftRender = await renderOverview(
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

    await expect
      .element(page.getByText(/Your storefront is in Draft Preview.*warung-kopi\.meracikweb\.id/))
      .toBeVisible()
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

    await renderOverview(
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

  it('renders 4 behavioral KPI cards with icon tiles, Bricolage values, range-aware deltas, pts conversion delta, and zero revenue placeholders', async () => {
    await renderOverview(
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

    await expect.element(page.getByText('Storefront Views').first()).toBeVisible()
    await expect.element(page.getByText('1,240')).toBeVisible()
    await expect.element(page.getByText('+18.4%')).toBeVisible()
    await expect.element(page.getByText('vs prior 30 days').first()).toBeVisible()

    await expect.element(page.getByText('Unique Daily Visits')).toBeVisible()
    await expect.element(page.getByText('64')).toBeVisible()
    await expect.element(page.getByText('-5.9%')).toBeVisible()

    const infoButton = page.getByRole('button', { name: /Visitor Hash/i })
    await expect.element(infoButton).toBeVisible()
    expect(page.getByText(/Counted using a daily-rotating Visitor Hash/i).query()).toBeNull()
    await userEvent.hover(infoButton)
    await expect
      .element(page.getByText(/Counted using a daily-rotating Visitor Hash/i))
      .toBeVisible()

    await expect.element(page.getByText('WhatsApp Dispatches').first()).toBeVisible()
    await expect.element(page.getByText('14 checkout starts')).toBeVisible()
    await expect.element(page.getByText('+33.3%')).toBeVisible()

    await expect.element(page.getByText('Conversion Rate')).toBeVisible()
    const conversionValue = page.getByText('12.5%')
    await expect.element(conversionValue).toBeVisible()
    await expect.element(page.getByText('+2.5 pts')).toBeVisible()
    await expect.element(page.getByText('visit-to-WhatsApp')).toBeVisible()

    const bodyText = document.body.textContent ?? ''
    expect(bodyText).not.toContain('Total Revenue')
    expect(bodyText).not.toContain('Average Order Value')
    expect(bodyText).not.toContain('Items Sold')
    expect(bodyText).not.toMatch(/Rp\s*\d/)
  })

  it('renders Storefront Activity, Category Interest, Traffic Sources, and 5-column Checkout Funnel without card subtitles', async () => {
    await renderOverview(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createRichAnalyticsMetrics()}
        productCount={5}
        range="7d"
        userName="Sari"
        tenant={{
          id: 'tenant-rich-charts',
          name: 'Kopi Senja',
          businessType: 'fnb',
          category: 'Coffee Shop & Roastery',
          city: 'Bandung',
          packageTier: 'growth',
          phone: '081234567890',
          slug: 'kopi-senja',
          status: 'published',
          transactionIntent: 'direct_order',
        }}
      />,
      { searchParams: { range: '7d' } },
    )
    // Storefront Activity
    await expect.element(page.getByText('Storefront Activity')).toBeVisible()
    const activitySvg = page.getByRole('img', {
      name: 'Storefront views and WhatsApp dispatches activity chart',
    })
    await expect.element(activitySvg).toBeVisible()
    await expect.element(page.getByText('Nov 28')).toBeVisible()
    await expect.element(page.getByText('Nov 30')).toBeVisible()

    // Category Interest
    await expect.element(page.getByText('Category Interest')).toBeVisible()
    await expect
      .element(page.getByRole('img', { name: 'Category interest donut chart' }))
      .toBeVisible()
    await expect.element(page.getByText('Total Clicks')).toBeVisible()
    await expect.element(page.getByText('50', { exact: true }).first()).toBeVisible()
    await expect.element(page.getByText('Uncategorized', { exact: true }).first()).toBeVisible()
    await expect.element(page.getByText('Other', { exact: true })).toBeVisible()

    // Traffic Sources (Design: header "{total} visits", no "Acquisition" eyebrow, bottom Top driver footer)
    await expect.element(page.getByText('Traffic Sources')).toBeVisible()
    await expect.element(page.getByText('200 visits')).toBeVisible()
    await expect
      .element(page.getByRole('img', { name: 'Traffic source distribution bar' }))
      .toBeVisible()
    await expect.element(page.getByText('Direct & Bookmarks')).toBeVisible()
    await expect.element(page.getByText('Social Media')).toBeVisible()
    await expect.element(page.getByText('promo.partner.id')).toBeVisible()
    await expect.element(page.getByText('Top driver')).toBeVisible()
    await expect.element(page.getByText('Direct & Bookmarks (50%)')).toBeVisible()
    await expect.element(page.getByText('+25% vs prior 7d')).toBeVisible()
    expect(page.getByText('Acquisition', { exact: true }).query()).toBeNull()

    // Checkout Funnel (5 vertical columns with Baseline on stage 1 and -X% drop on stages 2-5)
    await expect.element(page.getByText('Checkout Funnel')).toBeVisible()
    await expect.element(page.getByText('Product Clicks')).toBeVisible()
    await expect.element(page.getByText('Tray Additions')).toBeVisible()
    await expect.element(page.getByText('Checkout Starts')).toBeVisible()
    await expect.element(page.getByText('Baseline')).toBeVisible()
    await expect.element(page.getByText('-60% drop').first()).toBeVisible()
  })

  it('handles zero-activity charts and empty states safely without NaN SVG coordinates', async () => {
    const emptyToday = createEmptyAnalyticsMetrics('today')
    emptyToday.activitySeries = [
      { bucketKey: '00:00', bucketLabel: '00:00', dispatches: 0, views: 0 },
      { bucketKey: '12:00', bucketLabel: '12:00', dispatches: 0, views: 0 },
      { bucketKey: '23:00', bucketLabel: '23:00', dispatches: 0, views: 0 },
    ]

    await renderOverview(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={emptyToday}
        productCount={2}
        range="today"
        userName="Sari"
        tenant={{
          id: 'tenant-zero-activity',
          name: 'Kopi Senja',
          packageTier: 'starter',
          phone: '081234567890',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
      { searchParams: { range: 'today' } },
    )
    const activitySvg = page
      .getByRole('img', {
        name: 'Storefront views and WhatsApp dispatches activity chart',
      })
      .element()
    expect(activitySvg.innerHTML).not.toContain('NaN')
    const zeroActivityYLabels = Array.from(
      activitySvg.querySelectorAll('text[dominant-baseline="middle"]'),
    ).map(node => node.textContent)
    expect(zeroActivityYLabels).toEqual(['0', '1', '2'])
    await expect.element(page.getByText('00:00')).toBeVisible()
    await expect.element(page.getByText('23:00')).toBeVisible()

    await expect.element(page.getByText('No category clicks yet')).toBeVisible()
    await expect.element(page.getByText('No traffic sources recorded in this range.')).toBeVisible()
    await expect.element(page.getByText('No product activity yet')).toBeVisible()
    await expect
      .element(page.getByText(/Share your storefront URL https:\/\/kopi-senja\.meracikweb\.id/))
      .toBeVisible()
  })

  it('renders non-duplicate Y-axis ticks when maxObserved === 1', async () => {
    const singleEventMetrics = createEmptyAnalyticsMetrics('7d')
    singleEventMetrics.activitySeries = [
      { bucketKey: '2026-11-29', bucketLabel: '2026-11-29', dispatches: 0, views: 1 },
      { bucketKey: '2026-11-30', bucketLabel: '2026-11-30', dispatches: 0, views: 0 },
    ]

    await renderOverview(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={singleEventMetrics}
        productCount={2}
        range="7d"
        userName="Sari"
        tenant={{
          id: 'tenant-single-activity',
          name: 'Kopi Senja',
          packageTier: 'starter',
          phone: '081234567890',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
      { searchParams: { range: '7d' } },
    )
    const activitySvg = page
      .getByRole('img', {
        name: 'Storefront views and WhatsApp dispatches activity chart',
      })
      .element()
    const yLabels = Array.from(
      activitySvg.querySelectorAll('text[dominant-baseline="middle"]'),
    ).map(node => node.textContent)
    expect(yLabels).toEqual(['0', '1', '2'])
  })

  it('renders Storefront Profile & Readiness with valid WhatsApp vs missing/invalid WhatsApp warning alert', async () => {
    const validRender = await renderOverview(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createRichAnalyticsMetrics()}
        productCount={4}
        range="7d"
        userName="Sari"
        tenant={{
          id: 'tenant-ready',
          name: 'Kopi Senja',
          businessType: 'fnb',
          category: 'Coffee Shop & Roastery',
          city: 'Bandung',
          customDomain: 'kopisenja.id',
          packageTier: 'growth',
          phone: '081234567890',
          slug: 'kopi-senja',
          status: 'published',
          transactionIntent: 'direct_order',
        }}
      />,
      { searchParams: { range: '7d' } },
    )
    await expect.element(page.getByText('Storefront Profile & Readiness')).toBeVisible()
    await expect.element(page.getByText('Food & Beverage · Coffee Shop & Roastery')).toBeVisible()
    await expect.element(page.getByText('https://kopisenja.id')).toBeVisible()
    await expect.element(page.getByText('Direct order')).toBeVisible()
    await expect.element(page.getByText('Ready (+62)')).toBeVisible()
    await expect.element(page.getByText('Bandung')).toBeVisible()
    const editSettingsLink = page.getByRole('link', { name: 'Edit in Settings' })
    await expect.element(editSettingsLink).toHaveAttribute('href', '/dashboard/settings')
    expect(page.getByRole('button', { name: 'Edit in Settings' }).query()).toBeNull()
    expect(page.getByText('WhatsApp mobile number missing or invalid').query()).toBeNull()

    await validRender.unmount()

    await renderOverview(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createRichAnalyticsMetrics()}
        productCount={4}
        range="7d"
        userName="Sari"
        tenant={{
          id: 'tenant-invalid-wa',
          name: 'Kopi Senja',
          packageTier: 'starter',
          phone: '12345',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
      { searchParams: { range: '7d' } },
    )
    await expect.element(page.getByText('WhatsApp mobile number missing or invalid')).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Configure WhatsApp in Settings' }))
      .toHaveAttribute('href', '/dashboard/settings?tab=general')
  })

  it('renders Most Popular Products table with thumbnail, fallback icon, IDR basePrice, clicks, WhatsApp counts, and All products accent link', async () => {
    await renderOverview(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createRichAnalyticsMetrics()}
        productCount={4}
        range="7d"
        userName="Sari"
        tenant={{
          id: 'tenant-products',
          name: 'Kopi Senja',
          packageTier: 'growth',
          phone: '081234567890',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
      { searchParams: { range: '7d' } },
    )
    await expect.element(page.getByText('Most Popular Products')).toBeVisible()
    const allProductsLink = page.getByRole('link', { name: 'All products' })
    await expect.element(allProductsLink).toHaveAttribute('href', '/dashboard/products')
    expect(page.getByRole('button', { name: 'All products' }).query()).toBeNull()
    const popularTable = page.getByRole('table')
    await expect.element(popularTable).toHaveAttribute('data-slot', 'table')
    const productHeader = page.getByRole('columnheader', { name: 'PRODUCT' })
    const priceHeader = page.getByRole('columnheader', { name: 'PRICE' })
    const clicksHeader = page.getByRole('columnheader', { name: 'CLICKS' })
    const whatsappHeader = page.getByRole('columnheader', { name: 'WHATSAPP' })
    await expect.element(productHeader).toHaveAttribute('scope', 'col')
    await expect.element(priceHeader).toHaveAttribute('scope', 'col')
    await expect.element(clicksHeader).toHaveAttribute('scope', 'col')
    await expect.element(whatsappHeader).toHaveAttribute('scope', 'col')
    const thumbnail = page.getByRole('img', { name: '=Es Kopi Awan' })
    await expect.element(thumbnail).toBeVisible()
    await expect.element(page.getByText('Rp 28.000')).toBeVisible()
    await expect.element(page.getByText('Rp 18.000')).toBeVisible()
    await expect.element(page.getByText('32')).toBeVisible()
    await expect.element(page.getByText('Croissant Butter')).toBeVisible()
  })

  it('triggers Export CSV with UTF-8 BOM, formula-safe cells, and localized headers for the active range', async () => {
    let capturedBlob: Blob | null = null
    let capturedFilename = ''

    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(object => {
      capturedBlob = object as Blob
      return 'blob:overview-export-test'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedFilename = this.download
      })

    await renderOverview(
      <DashboardOverview
        baseDomain="meracikweb.id"
        locale="en"
        metrics={createRichAnalyticsMetrics()}
        productCount={4}
        range="7d"
        userName="Sari"
        tenant={{
          id: 'tenant-csv',
          name: 'Kopi Senja',
          packageTier: 'growth',
          phone: '081234567890',
          slug: 'kopi-senja',
          status: 'published',
        }}
      />,
      { searchParams: { range: '7d' } },
    )
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T20:00:00.000Z'))

    try {
      const exportButton = page.getByRole('button', { name: 'Export CSV' })
      await expect.element(exportButton).toBeVisible()
      await userEvent.click(exportButton)

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1)
      expect(anchorClickSpy).toHaveBeenCalledTimes(1)
      expect(capturedFilename).toBe('overview-kopi-senja-7d-2026-12-02.csv')
      expect(capturedBlob).toBeInstanceOf(Blob)

      const blob = capturedBlob!
      expect(blob.type).toBe('text/csv;charset=utf-8')
      const bomBytes = new Uint8Array(await blob.slice(0, 3).arrayBuffer())
      expect(Array.from(bomBytes)).toEqual([0xef, 0xbb, 0xbf])

      const csvContent = await blob.text()
      expect(csvContent).toContain('Range,Last 7 days')
      expect(csvContent).toContain("'=Es Kopi Awan,Coffee,28000,32,6")
      expect(csvContent).not.toContain('Total Revenue')
    } finally {
      vi.useRealTimers()
    }
  })

  it('preserves CatalogRetryBanner when productCount is 0', async () => {
    await renderOverview(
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
      />,
    )
    await expect.element(page.getByText('Starter catalog is empty')).toBeVisible()
  })
})
