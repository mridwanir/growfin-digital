import type { RegisterablePlan } from '../utils'
import type { SubscriptionPlanTenant } from '@/features/billing'

import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { SELECTED_PLAN_STORAGE_KEY } from '../onboarding-draft'
import { ChoosePlanStep } from './choose-plan-step'

import '@/styles/globals.css'

const mockPush = vi.fn()
const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({
    push: mockPush,
    refresh: mockRefresh,
  })),
}))

function createDraftTenant(
  overrides: Partial<SubscriptionPlanTenant> = {},
): SubscriptionPlanTenant {
  return {
    name: 'Kopi Nusantara Roastery',
    customDomain: null,
    domainActiveUntil: null,
    packageTier: null,
    siteActiveUntil: null,
    slug: 'kopi-nusantara',
    status: 'draft',
    ...overrides,
  }
}

function renderChoosePlanStep(
  options: {
    baseDomain?: string
    initialPlan?: RegisterablePlan | null
    locale?: 'en' | 'id'
    tenant?: SubscriptionPlanTenant
    userEmail?: string | null
  } = {},
) {
  const locale = options.locale ?? 'en'
  const messages = getTestMessagesForLocale(locale)

  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Jakarta"
      messages={{
        auth: messages.auth,
        billing: messages.billing,
        common: messages.common,
      }}
    >
      <ChoosePlanStep
        baseDomain={options.baseDomain ?? 'meracikweb.id'}
        initialPlan={options.initialPlan ?? null}
        midtransClientKey="SB-Mid-client-test"
        midtransIsProduction={false}
        tenant={options.tenant ?? createDraftTenant()}
        userEmail={options.userEmail === undefined ? 'owner@kopinusantara.id' : options.userEmail}
        verifyPollIntervalMs={10}
      />
    </NextIntlClientProvider>,
  )
}

describe('ChoosePlanStep browser mode component', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
    document.cookie = `${SELECTED_PLAN_STORAGE_KEY}=; Path=/; Max-Age=0`
    delete window.snap
    await page.viewport(1440, 1024)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete window.snap
    document.querySelectorAll('script[data-midtrans-snap]').forEach(el => el.remove())
  })

  it('defaults to pro_advanced, supports ?plan= and sessionStorage pre-selection, switches tiers without checkout, and keeps Enterprise WhatsApp link', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const defaultRender = await renderChoosePlanStep({ locale: 'en' })
    await expect.element(page.getByText('Step 5 of 5 · Choose plan & pay')).toBeVisible()
    await expect
      .element(page.getByText('Choose a plan to publish kopi-nusantara.meracikweb.id'))
      .toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Selected · Pro Advanced' }))
      .toHaveAttribute('aria-pressed', 'true')
    await expect.element(page.getByText('Pro Advanced · Rp 2.490.000')).toBeVisible()

    const header = page.getByTestId('choose-plan-header')
    await expect
      .element(header.getByRole('link', { name: 'Back to Draft Preview' }))
      .toHaveAttribute('href', '/onboarding/preview')
    await expect
      .element(header.getByRole('link', { name: 'Skip to Dashboard' }))
      .toHaveAttribute('href', '/dashboard')

    const enterpriseLink = page.getByRole('link', { name: 'Contact sales' })
    await expect.element(enterpriseLink).toBeVisible()
    const waHref = enterpriseLink.element().getAttribute('href') ?? ''
    expect(waHref).toContain('https://wa.me/6289630352370')
    expect(decodeURIComponent(waHref)).toContain('kopi-nusantara')

    await defaultRender.unmount()

    const initialPlanRender = await renderChoosePlanStep({
      initialPlan: 'pro_basic',
      locale: 'en',
    })
    await expect
      .element(page.getByRole('button', { name: 'Selected · Pro Basic' }))
      .toHaveAttribute('aria-pressed', 'true')
    await expect.element(page.getByText('Pro Basic · Rp 999.000')).toBeVisible()
    expect(window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY)).toBe('pro_basic')

    await userEvent.click(page.getByRole('button', { name: 'Choose Instant Template' }))
    await expect
      .element(page.getByRole('button', { name: 'Selected · Instant Template' }))
      .toHaveAttribute('aria-pressed', 'true')
    await expect.element(page.getByText('Instant Template · Rp 299.000')).toBeVisible()
    expect(window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY)).toBe('instan')
    expect(fetchSpy).not.toHaveBeenCalled()

    await initialPlanRender.unmount()

    window.sessionStorage.setItem(SELECTED_PLAN_STORAGE_KEY, 'pro_basic')
    await renderChoosePlanStep({ initialPlan: null, locale: 'en' })
    await expect
      .element(page.getByRole('button', { name: 'Selected · Pro Basic' }))
      .toHaveAttribute('aria-pressed', 'true')
    await expect.element(page.getByText('Pro Basic · Rp 999.000')).toBeVisible()
  })

  it('completes Snap checkout settlement, clears stored plan, and shows Published Storefront confirmation with copy, visit, and dashboard actions', async () => {
    window.sessionStorage.setItem(SELECTED_PLAN_STORAGE_KEY, 'pro_basic')
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    })

    const checkoutBodies: Array<BodyInit | null | undefined> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/api/checkout') {
        checkoutBodies.push(init?.body)
        return new Response(
          JSON.stringify({
            amount: 999000,
            paymentId: 'pay-growth-1',
            redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-growth',
            token: 'snap-token-growth',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      if (url === '/api/checkout/verify') {
        return new Response(
          JSON.stringify({
            alreadyPaid: false,
            paymentId: 'pay-growth-1',
            status: 'paid',
            success: true,
            tier: 'pro_basic',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    window.snap = {
      pay: vi.fn((_token, callbacks) => {
        callbacks?.onSuccess?.()
      }),
    }

    await renderChoosePlanStep({ initialPlan: 'pro_basic', locale: 'en' })
    await userEvent.click(page.getByRole('button', { name: 'Pay & publish storefront' }))

    await vi.waitFor(
      async () => {
        await expect.element(page.getByText('Your storefront is live!')).toBeVisible()
      },
      { interval: 25, timeout: 1000 },
    )
    expect(checkoutBodies).toEqual([JSON.stringify({ packageTier: 'pro_basic' })])

    expect(window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY)).toBeNull()
    await expect.element(page.getByText('Published', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Pro Basic Plan · Active')).toBeVisible()
    await expect.element(page.getByText('https://kopi-nusantara.meracikweb.id')).toBeVisible()
    await expect
      .element(page.getByText('Storefront catalog and WhatsApp Order Summary are active'))
      .toBeVisible()
    await expect
      .element(page.getByText('1-year free .com domain ready in Settings → Custom Domain'))
      .toBeVisible()
    await expect
      .element(page.getByText('Invoice receipt sent to owner@kopinusantara.id'))
      .toBeVisible()

    await userEvent.click(page.getByRole('button', { name: 'Copy link' }))
    expect(writeTextMock).toHaveBeenCalledWith('https://kopi-nusantara.meracikweb.id')
    await expect.element(page.getByRole('button', { name: 'Copied' })).toBeVisible()

    await expect
      .element(page.getByRole('link', { name: 'Visit live storefront' }))
      .toHaveAttribute('href', 'https://kopi-nusantara.meracikweb.id')
    await expect
      .element(page.getByRole('link', { name: 'Open Dashboard' }))
      .toHaveAttribute('href', '/dashboard')
  })

  it('shows pending Virtual Account instructions with Open Dashboard link and surfaces inline error alerts on failures', async () => {
    let checkoutMode: 'pending' | 'error' = 'pending'
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/api/checkout') {
        if (checkoutMode === 'error') {
          return new Response(
            JSON.stringify({ error: 'Midtrans gateway temporarily unavailable' }),
            { headers: { 'Content-Type': 'application/json' }, status: 502 },
          )
        }
        return new Response(
          JSON.stringify({
            amount: 2460000,
            paymentId: 'pay-va-pending',
            redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-va',
            token: 'snap-token-va',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      if (url === '/api/checkout/verify') {
        return new Response(
          JSON.stringify({
            error: 'Payment status not accepted: pending',
            paymentId: 'pay-va-pending',
            status: 'pending',
            success: false,
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 400 },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    window.snap = {
      pay: vi.fn((_token, callbacks) => {
        callbacks?.onPending?.()
      }),
    }

    await renderChoosePlanStep({ locale: 'en' })
    await userEvent.click(page.getByRole('button', { name: 'Pay & publish storefront' }))

    await vi.waitFor(
      async () => {
        await expect.element(page.getByText('Waiting for payment confirmation')).toBeVisible()
      },
      { interval: 25, timeout: 1000 },
    )
    await expect
      .element(page.getByText(/Complete your payment using the Virtual Account/i))
      .toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Open Dashboard' }))
      .toHaveAttribute('href', '/dashboard')

    checkoutMode = 'error'
    await userEvent.click(page.getByRole('button', { name: 'Pay & publish storefront' }))

    await vi.waitFor(
      async () => {
        await expect.element(page.getByText('Payment could not be completed')).toBeVisible()
      },
      { interval: 25, timeout: 1000 },
    )
    await expect.element(page.getByText('Midtrans gateway temporarily unavailable')).toBeVisible()
  })

  it('supports Indonesian copy, switches Platform UI locale via ID | EN, and renders on mobile 390px without horizontal overflow', async () => {
    const idRender = await renderChoosePlanStep({ initialPlan: 'pro_basic', locale: 'id' })
    await expect.element(page.getByText('Langkah 5 dari 5 · Pilih paket & bayar')).toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Dipilih · Pro Basic' }))
      .toHaveAttribute('aria-pressed', 'true')
    await expect
      .element(page.getByRole('button', { name: 'Bayar & publikasikan etalase' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Kembali ke Pratinjau Draf' }))
      .toHaveAttribute('href', '/onboarding/preview')
    await expect
      .element(page.getByRole('link', { name: 'Lewati ke Dasbor' }))
      .toHaveAttribute('href', '/dashboard')

    await userEvent.click(page.getByRole('button', { name: 'Ganti ke English' }))
    expect(mockRefresh).toHaveBeenCalledTimes(1)

    await idRender.unmount()

    await page.viewport(390, 844)
    await renderChoosePlanStep({ initialPlan: 'pro_basic', locale: 'en' })

    const header = page.getByTestId('choose-plan-header')
    const checkoutBar = page.getByTestId('midtrans-checkout-bar')
    const payButton = checkoutBar.getByRole('button', { name: 'Pay & publish storefront' })

    await expect.element(header).toBeVisible()
    await expect.element(checkoutBar).toBeVisible()
    await expect.element(payButton).toBeVisible()

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    expect(header.element().getBoundingClientRect().right).toBeLessThanOrEqual(390)
    expect(payButton.element().getBoundingClientRect().right).toBeLessThanOrEqual(390)
  })
})
