import type { TenantSettingsData } from '../settings-client'
import type { SubscriptionPaymentRecord } from './plan-billing-tab'

import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { PlanBillingTab } from './plan-billing-tab'

import '@/styles/globals.css'

const mockRouterRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/settings',
  useRouter: () => ({
    push: vi.fn(),
    refresh: mockRouterRefresh,
    replace: vi.fn(),
  }),
}))

function createMockTenant(overrides: Partial<TenantSettingsData> = {}): TenantSettingsData {
  return {
    id: 'tenant-1',
    name: 'Kopi Senopati',
    address: 'Jl. Senopati No. 42',
    businessType: 'fnb',
    category: 'Coffee Shop & Roastery',
    city: 'Jakarta Selatan',
    customDomain: null,
    defaultLocale: 'id',
    domainActiveUntil: null,
    operatingHours: null,
    packageTier: null,
    phone: '6281234567890',
    siteActiveUntil: null,
    slug: 'kopi-senopati',
    status: 'draft',
    transactionIntent: 'direct_order',
    ...overrides,
  }
}

function renderPlanBilling(
  props: {
    categoryCount?: number
    locale?: 'id' | 'en'
    midtransIsProduction?: boolean
    payments?: SubscriptionPaymentRecord[]
    productCount?: number
    tenant?: TenantSettingsData
    timeZone?: 'Asia/Jakarta' | 'Asia/Makassar' | 'Asia/Jayapura'
  } = {},
) {
  const locale = props.locale ?? 'en'
  const messages = getTestMessagesForLocale(locale)

  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone={props.timeZone ?? 'Asia/Jakarta'}
      messages={{
        billing: messages.billing,
        common: messages.common,
        dashboard: messages.dashboard,
      }}
    >
      <div className="bg-page p-6">
        <PlanBillingTab
          baseDomain="meracikweb.id"
          categoryCount={props.categoryCount ?? 0}
          midtransClientKey="SB-Mid-client-test-key"
          midtransIsProduction={props.midtransIsProduction ?? false}
          payments={props.payments ?? []}
          productCount={props.productCount ?? 0}
          tenant={props.tenant ?? createMockTenant()}
          verifyPollIntervalMs={10}
        />
      </div>
    </NextIntlClientProvider>,
  )
}

describe('PlanBillingTab component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete window.snap
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete window.snap
    document.querySelectorAll('script[data-midtrans-snap]').forEach(el => el.remove())
  })

  it('renders unpaid draft banner, catalog quota bars, 5-plan cards, and Enterprise WhatsApp CTA', async () => {
    renderPlanBilling({
      categoryCount: 2,
      locale: 'en',
      payments: [],
      productCount: 3,
      tenant: createMockTenant({ packageTier: null, status: 'draft' }),
    })

    await expect
      .element(page.getByText(/Choose a plan to publish kopi-senopati\.meracikweb\.id live\./i))
      .toBeVisible()
    await expect.element(page.getByText('Storefront in Draft Preview')).toBeVisible()
    await expect.element(page.getByText('Draft', { exact: true }).first()).toBeVisible()

    // Live quota bars
    await expect.element(page.getByText('3 / 7')).toBeVisible()
    await expect.element(page.getByText('2 / 5')).toBeVisible()
    const progressBars = page.getByRole('progressbar')
    expect(progressBars.elements()).toHaveLength(2)
    expect(progressBars.nth(0).element().getAttribute('aria-valuenow')).toBe('3')
    expect(progressBars.nth(0).element().getAttribute('aria-valuemax')).toBe('7')
    expect(progressBars.nth(1).element().getAttribute('aria-valuenow')).toBe('2')
    expect(progressBars.nth(1).element().getAttribute('aria-valuemax')).toBe('5')

    // five-plan grid pricing and featured Pro Advanced badge
    await expect.element(page.getByText('Rp 299.000')).toBeVisible()
    await expect.element(page.getByText('Rp 999.000')).toBeVisible()
    await expect.element(page.getByText('Rp 2.490.000')).toBeVisible()
    await expect.element(page.getByText('Most Popular')).toBeVisible()
    await expect.element(page.getByText("Let's Talk")).toBeVisible()

    await expect
      .element(page.getByRole('button', { name: 'Choose Instant Template' }))
      .toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Choose Pro Basic' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Choose Pro Advanced' })).toBeVisible()

    const contactSalesLink = page.getByRole('link', { name: 'Contact sales' })
    await expect.element(contactSalesLink).toBeVisible()
    const href = contactSalesLink.element().getAttribute('href') ?? ''
    expect(href).toContain('https://wa.me/6289630352370')
    expect(decodeURIComponent(href)).toContain('kopi-senopati')

    await expect.element(page.getByText('No subscription payments yet.')).toBeVisible()
  })

  it('displays full-price upgrades with no proration for active Instan and Pro Basic tenants', async () => {
    const starterRender = await renderPlanBilling({
      categoryCount: 4,
      locale: 'en',
      productCount: 12,
      tenant: createMockTenant({
        packageTier: 'instan',
        siteActiveUntil: null,
        status: 'published',
      }),
    })

    await expect.element(page.getByText('Live', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Forever').first()).toBeVisible()
    await expect.element(page.getByText('12 / 20')).toBeVisible()
    await expect.element(page.getByText('4 / 5')).toBeVisible()

    const currentStarterBtn = page.getByRole('button', { name: 'Current plan' })
    await expect.element(currentStarterBtn).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Upgrade for Rp 999.000' })).toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Upgrade for Rp 2.490.000' }))
      .toBeVisible()

    await starterRender.unmount()

    await renderPlanBilling({
      categoryCount: 10,
      locale: 'en',
      productCount: 40,
      tenant: createMockTenant({
        packageTier: 'pro_basic',
        siteActiveUntil: null,
        status: 'published',
      }),
    })

    await expect
      .element(page.getByRole('button', { name: 'Included in your plan' }).first())
      .toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Current plan' })).toBeDisabled()
    await expect
      .element(page.getByRole('button', { name: 'Upgrade for Rp 2.490.000' }))
      .toBeVisible()
  })

  it('shows Expired status, expired validity copy, and renewal alert when siteActiveUntil is in the past', async () => {
    renderPlanBilling({
      locale: 'en',
      tenant: createMockTenant({
        packageTier: 'pro_advanced',
        siteActiveUntil: new Date('2025-01-15T10:00:00.000Z'),
        status: 'published',
      }),
    })

    await expect.element(page.getByText('Expired', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Subscription plan expired')).toBeVisible()
    await expect
      .element(page.getByText(/Expired on (January 15, 2025|15 January 2025)/))
      .toBeVisible()
    expect(page.getByText(/Active until/).query()).toBeNull()
    // D-04: an expired Pro Advanced site can only renew; it cannot pick a cheaper plan
    await expect.element(page.getByRole('button', { name: 'Renew for Rp 2.490.000' })).toBeVisible()
    expect(page.getByRole('button', { name: 'Choose Instant Template' }).query()).toBeNull()
    expect(page.getByRole('button', { name: 'Choose Pro Basic' }).query()).toBeNull()
  })

  it('allows selecting a higher plan at full price for an active timed plan (siteActiveUntil future)', async () => {
    renderPlanBilling({
      locale: 'en',
      tenant: createMockTenant({
        packageTier: 'instan',
        siteActiveUntil: new Date('2027-12-31T10:00:00.000Z'),
        status: 'published',
      }),
    })

    await expect.element(page.getByText('Live', { exact: true })).toBeVisible()
    await expect
      .element(page.getByText(/Active until (December 31, 2027|31 December 2027)/))
      .toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Current plan' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Upgrade for Rp 999.000' })).toBeEnabled()
    await expect
      .element(page.getByRole('button', { name: 'Upgrade for Rp 2.490.000' }))
      .toBeEnabled()
  })

  it('runs POST /api/checkout -> window.snap.pay -> POST /api/checkout/verify -> router.refresh on settlement', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/api/checkout') {
        return new Response(
          JSON.stringify({
            amount: 700000,
            paymentId: 'pay-uuid-123',
            redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-1',
            token: 'snap-token-xyz',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      if (url === '/api/checkout/verify') {
        return new Response(
          JSON.stringify({
            alreadyPaid: false,
            paymentId: 'pay-uuid-123',
            status: 'paid',
            success: true,
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const payMock = vi.fn((_token: string, callbacks?: { onSuccess?: () => void }) => {
      callbacks?.onSuccess?.()
    })
    window.snap = { pay: payMock }

    renderPlanBilling({
      locale: 'en',
      tenant: createMockTenant({
        packageTier: 'instan',
        siteActiveUntil: null,
        status: 'published',
      }),
    })

    await page.getByRole('button', { name: 'Upgrade for Rp 999.000' }).click()

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/checkout',
        expect.objectContaining({
          body: JSON.stringify({ packageTier: 'pro_basic' }),
          method: 'POST',
        }),
      )
      expect(payMock).toHaveBeenCalledWith('snap-token-xyz', expect.any(Object))
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/checkout/verify',
        expect.objectContaining({
          body: JSON.stringify({ paymentId: 'pay-uuid-123' }),
          method: 'POST',
        }),
      )
      expect(mockRouterRefresh).toHaveBeenCalledTimes(1)
    })

    await expect
      .element(page.getByText('Payment succeeded and your subscription is now active.'))
      .toBeVisible()
  })

  it('polls /api/checkout/verify up to settlement when initially pending and stops immediately on success', async () => {
    let verifyCalls = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/api/checkout') {
        return new Response(
          JSON.stringify({
            amount: 299000,
            paymentId: 'pay-uuid-poll',
            redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-poll',
            token: 'snap-token-poll',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      if (url === '/api/checkout/verify') {
        verifyCalls += 1
        if (verifyCalls < 3) {
          return new Response(
            JSON.stringify({
              error: 'Payment status not accepted: pending',
              paymentId: 'pay-uuid-poll',
              status: 'pending',
              success: false,
            }),
            { headers: { 'Content-Type': 'application/json' }, status: 400 },
          )
        }
        return new Response(
          JSON.stringify({
            alreadyPaid: false,
            paymentId: 'pay-uuid-poll',
            status: 'paid',
            success: true,
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    window.snap = {
      pay: vi.fn((_token: string, callbacks?: { onSuccess?: () => void }) => {
        callbacks?.onSuccess?.()
      }),
    }

    renderPlanBilling({
      locale: 'en',
      tenant: createMockTenant({ packageTier: null, status: 'draft' }),
    })

    await page.getByRole('button', { name: 'Choose Instant Template' }).click()

    await vi.waitFor(() => {
      expect(verifyCalls).toBe(3)
      expect(mockRouterRefresh).toHaveBeenCalledTimes(1)
    })
    await expect
      .element(page.getByText('Payment succeeded and your subscription is now active.'))
      .toBeVisible()
  })

  it('stops polling immediately on non-retryable 400 error from /api/checkout/verify', async () => {
    let verifyCalls = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/api/checkout') {
        return new Response(
          JSON.stringify({
            amount: 299000,
            paymentId: 'pay-uuid-fail',
            redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-fail',
            token: 'snap-token-fail',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      if (url === '/api/checkout/verify') {
        verifyCalls += 1
        return new Response(
          JSON.stringify({
            error: 'Payment amount mismatch',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 400 },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    window.snap = {
      pay: vi.fn((_token: string, callbacks?: { onSuccess?: () => void }) => {
        callbacks?.onSuccess?.()
      }),
    }

    renderPlanBilling({
      locale: 'en',
      tenant: createMockTenant({ packageTier: null, status: 'draft' }),
    })

    await page.getByRole('button', { name: 'Choose Instant Template' }).click()

    await expect.element(page.getByText('Payment amount mismatch')).toBeVisible()
    expect(verifyCalls).toBe(1)
    expect(mockRouterRefresh).not.toHaveBeenCalled()
  })

  it('calls /api/checkout/verify on onPending and shows failure feedback on onError', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/api/checkout') {
        return new Response(
          JSON.stringify({
            amount: 299000,
            paymentId: 'pay-uuid-pending',
            redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-2',
            token: 'snap-token-pending',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response(
        JSON.stringify({
          error: 'Payment status not accepted: pending',
          paymentId: 'pay-uuid-pending',
          status: 'pending',
          success: false,
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 400 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    let triggerError: (() => void) | undefined
    window.snap = {
      pay: vi.fn((_token: string, callbacks?: { onError?: () => void; onPending?: () => void }) => {
        triggerError = () => callbacks?.onError?.()
        callbacks?.onPending?.()
      }),
    }

    renderPlanBilling({
      locale: 'en',
      tenant: createMockTenant({ packageTier: null, status: 'draft' }),
    })

    await page.getByRole('button', { name: 'Choose Instant Template' }).click()

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/checkout/verify',
        expect.objectContaining({
          body: JSON.stringify({ paymentId: 'pay-uuid-pending' }),
          method: 'POST',
        }),
      )
      expect(mockRouterRefresh).toHaveBeenCalledTimes(1)
    })

    await expect.element(page.getByText('Waiting for your payment to be completed.')).toBeVisible()

    triggerError?.()
    await expect
      .element(page.getByText('Failed to process payment. Please try again.'))
      .toBeVisible()
  })

  it('renders Subscription Payment history rows with WIB timestamp, IDR amounts, status badges, and gateway ref', async () => {
    renderPlanBilling({
      locale: 'en',
      payments: [
        {
          id: 'pay-2',
          amount: 700000,
          createdAt: new Date('2026-11-15T07:30:00.000Z'),
          paidAt: new Date('2026-11-15T07:35:00.000Z'),
          paymentGatewayRef: 'midtrans-tx-200',
          paymentKind: 'upgrade',
          paymentMethod: 'bank_transfer',
          snapshotTier: 'pro_basic',
          status: 'paid',
        },
        {
          id: 'pay-1',
          amount: 299000,
          createdAt: new Date('2026-11-01T03:00:00.000Z'),
          paidAt: null,
          paymentGatewayRef: 'midtrans-tx-100',
          paymentKind: 'activation',
          paymentMethod: 'gopay',
          snapshotTier: 'instan',
          status: 'pending',
        },
      ],
      tenant: createMockTenant({
        packageTier: 'pro_basic',
        siteActiveUntil: null,
        status: 'published',
      }),
    })

    await expect.element(page.getByText('Subscription Payment')).toBeVisible()
    const paymentTable = page.getByRole('table')
    await expect.element(paymentTable).toHaveAttribute('data-slot', 'table')
    for (const columnHeader of page.getByRole('columnheader').all()) {
      await expect.element(columnHeader).toHaveAttribute('scope', 'col')
    }
    await expect.element(page.getByRole('cell', { name: 'Rp 700.000' })).toBeVisible()
    await expect.element(page.getByRole('cell', { name: 'Rp 299.000' })).toBeVisible()
    await expect.element(page.getByText('midtrans-tx-100')).toBeVisible()
    await expect.element(page.getByText('Plan Upgrade')).toBeVisible()
    await expect.element(page.getByText('Plan Activation')).toBeVisible()
    await expect.element(page.getByText('Paid', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Pending', { exact: true })).toBeVisible()
    await expect.element(page.getByText(/14[:.]35 WIB/)).toBeVisible()
  })

  it('formats siteActiveUntil and payment history timestamps in the active Tenant Timezone (WITA and WIT)', async () => {
    const witaRender = await renderPlanBilling({
      locale: 'en',
      timeZone: 'Asia/Makassar',
      payments: [
        {
          id: 'pay-wita',
          amount: 299000,
          createdAt: new Date('2026-11-15T16:35:00.000Z'),
          paidAt: new Date('2026-11-15T16:35:00.000Z'),
          paymentGatewayRef: 'midtrans-wita-1',
          paymentKind: 'activation',
          paymentMethod: 'qris',
          snapshotTier: 'instan',
          status: 'paid',
        },
      ],
      tenant: createMockTenant({
        packageTier: 'instan',
        siteActiveUntil: new Date('2030-01-15T16:30:00.000Z'),
        status: 'published',
        timeZone: 'Asia/Makassar',
      }),
    })

    // 16:30 UTC is Jan 16 00:30 in WITA (Asia/Makassar) vs Jan 15 23:30 in WIB (Asia/Jakarta)
    await expect
      .element(page.getByText(/Active until (January 16, 2030|16 January 2030)/))
      .toBeVisible()
    // 16:35 UTC is Nov 16 00:35 WITA
    await expect
      .element(page.getByText(/16 Nov 2026.*00[:.]35 WITA|Nov 16, 2026.*00[:.]35 WITA/))
      .toBeVisible()

    await witaRender.unmount()

    await renderPlanBilling({
      locale: 'en',
      timeZone: 'Asia/Jayapura',
      payments: [
        {
          id: 'pay-wit',
          amount: 299000,
          createdAt: new Date('2026-11-15T15:35:00.000Z'),
          paidAt: new Date('2026-11-15T15:35:00.000Z'),
          paymentGatewayRef: 'midtrans-wit-1',
          paymentKind: 'activation',
          paymentMethod: 'qris',
          snapshotTier: 'instan',
          status: 'paid',
        },
      ],
      tenant: createMockTenant({
        packageTier: 'instan',
        siteActiveUntil: new Date('2030-01-15T15:30:00.000Z'),
        status: 'published',
        timeZone: 'Asia/Jayapura',
      }),
    })

    // 15:30 UTC is Jan 16 00:30 in WIT (Asia/Jayapura) vs Jan 15 22:30 in WIB
    await expect
      .element(page.getByText(/Active until (January 16, 2030|16 January 2030)/))
      .toBeVisible()
    await expect
      .element(page.getByText(/16 Nov 2026.*00[:.]35 WIT|Nov 16, 2026.*00[:.]35 WIT/))
      .toBeVisible()
  })

  it('dynamically injects production or sandbox Midtrans Snap script with client key when window.snap is absent', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          amount: 299000,
          paymentId: 'pay-uuid-script',
          redirectUrl: 'https://app.midtrans.com/snap/v2/vtweb/tok-prod',
          token: 'snap-token-prod',
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    renderPlanBilling({
      locale: 'en',
      midtransIsProduction: true,
      tenant: createMockTenant({ packageTier: null, status: 'draft' }),
    })

    await page.getByRole('button', { name: 'Choose Instant Template' }).click()

    await vi.waitFor(() => {
      const scriptEl = document.querySelector<HTMLScriptElement>(
        'script[data-midtrans-snap="true"]',
      )
      expect(scriptEl).not.toBeNull()
      expect(scriptEl?.getAttribute('src')).toBe('https://app.midtrans.com/snap/snap.js')
      expect(scriptEl?.getAttribute('data-client-key')).toBe('SB-Mid-client-test-key')
    })

    const payMock = vi.fn()
    window.snap = { pay: payMock }
    const injected = document.querySelector<HTMLScriptElement>('script[data-midtrans-snap="true"]')
    injected?.dispatchEvent(new Event('load'))

    await vi.waitFor(() => {
      expect(payMock).toHaveBeenCalledWith('snap-token-prod', expect.any(Object))
    })
  })
})
