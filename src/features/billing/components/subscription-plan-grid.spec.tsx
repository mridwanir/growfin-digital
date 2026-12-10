import type { SubscriptionPlanTenant } from '../index'

import { NextIntlClientProvider } from 'next-intl'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { SubscriptionPlanGrid } from '../index'

import '@/styles/globals.css'

function createDraftTenant(
  overrides: Partial<SubscriptionPlanTenant> = {},
): SubscriptionPlanTenant {
  return {
    name: 'Kopi Nusantara',
    customDomain: null,
    domainActiveUntil: null,
    packageTier: null,
    siteActiveUntil: null,
    slug: 'kopi-nusantara',
    status: 'draft',
    ...overrides,
  }
}

describe('SubscriptionPlanGrid component', () => {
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

  it('p1: renders five plans with names, prices, and billing types, and Enterprise has a WhatsApp link instead of checkout', async () => {
    const messages = getTestMessagesForLocale('en')

    render(
      <NextIntlClientProvider
        locale="en"
        messages={{ billing: messages.billing }}
        timeZone="Asia/Jakarta"
      >
        <div className="bg-page p-6">
          <SubscriptionPlanGrid tenant={createDraftTenant()} />
        </div>
      </NextIntlClientProvider>,
    )

    for (const name of ['Trial', 'Instant Template', 'Pro Basic', 'Pro Advanced', 'Enterprise']) {
      await expect.element(page.getByText(name, { exact: true })).toBeVisible()
    }
    await expect.element(page.getByText('Free', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Rp 299.000', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Rp 999.000', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Rp 2.490.000', { exact: true })).toBeVisible()
    await expect.element(page.getByText('/ year')).toBeVisible()
    await expect.element(page.getByText('Most Popular')).toBeVisible()
    await expect.element(page.getByText("Let's Talk")).toBeVisible()

    // A trial website is on the Trial plan and buys the other self-serve plans at full price.
    await expect.element(page.getByRole('button', { name: 'Current plan' })).toBeDisabled()
    await expect
      .element(page.getByRole('button', { name: 'Choose Instant Template' }))
      .toBeEnabled()
    await expect.element(page.getByRole('button', { name: 'Choose Pro Basic' })).toBeEnabled()
    await expect.element(page.getByRole('button', { name: 'Choose Pro Advanced' })).toBeEnabled()

    const contactSalesLink = page.getByRole('link', { name: 'Contact sales' })
    await expect.element(contactSalesLink).toBeVisible()
    const href = contactSalesLink.element().getAttribute('href') ?? ''
    expect(href).toContain('https://wa.me/6289630352370')
    expect(decodeURIComponent(href)).toContain('kopi-nusantara')
  })

  it('p6: Instan tenants see upgrades at the full target price with no proration', async () => {
    const messages = getTestMessagesForLocale('en')

    render(
      <NextIntlClientProvider
        locale="en"
        messages={{ billing: messages.billing }}
        timeZone="Asia/Jakarta"
      >
        <SubscriptionPlanGrid
          tenant={createDraftTenant({ packageTier: 'instan', status: 'published' })}
        />
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByRole('button', { name: 'Current plan' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Included in your plan' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Upgrade for Rp 999.000' })).toBeEnabled()
    await expect
      .element(page.getByRole('button', { name: 'Upgrade for Rp 2.490.000' }))
      .toBeEnabled()
  })

  it('p12: an expired Pro Advanced tenant can only renew and cannot pick a lower plan', async () => {
    const messages = getTestMessagesForLocale('en')

    render(
      <NextIntlClientProvider
        locale="en"
        messages={{ billing: messages.billing }}
        timeZone="Asia/Jakarta"
      >
        <SubscriptionPlanGrid
          tenant={createDraftTenant({
            packageTier: 'pro_advanced',
            siteActiveUntil: new Date('2020-01-01T00:00:00.000Z'),
            status: 'locked',
          })}
        />
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByRole('button', { name: 'Renew for Rp 2.490.000' })).toBeEnabled()
    expect(page.getByRole('button', { name: 'Choose Instant Template' }).elements()).toHaveLength(0)
    expect(page.getByRole('button', { name: 'Choose Pro Basic' }).elements()).toHaveLength(0)
  })

  it('supports selection mode with pre-highlighted ?plan= tier and updates selection without firing checkout', async () => {
    const messages = getTestMessagesForLocale('en')
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const onSelectSpy = vi.fn()

    function SelectableHarness() {
      const [selectedTier, setSelectedTier] = useState<
        'instan' | 'pro_basic' | 'pro_advanced' | null
      >('pro_basic')
      return (
        <SubscriptionPlanGrid
          actionMode="select"
          featuredAppearance="solid-accent"
          selectedBadgeLabel="Selected"
          selectedButtonLabel={planName => `Selected · ${planName}`}
          selectedTier={selectedTier}
          tenant={createDraftTenant()}
          onSelectTier={tier => {
            onSelectSpy(tier)
            setSelectedTier(tier)
          }}
        />
      )
    }

    render(
      <NextIntlClientProvider
        locale="en"
        messages={{ billing: messages.billing }}
        timeZone="Asia/Jakarta"
      >
        <div className="bg-page p-6">
          <SelectableHarness />
        </div>
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByText('Selected', { exact: true })).toBeVisible()
    const growthBtn = page.getByRole('button', { name: 'Selected · Pro Basic' })
    await expect.element(growthBtn).toBeVisible()
    expect(growthBtn.element().getAttribute('aria-pressed')).toBe('true')

    await page.getByRole('button', { name: 'Choose Pro Advanced' }).click()

    expect(onSelectSpy).toHaveBeenCalledWith('pro_advanced')
    expect(fetchSpy).not.toHaveBeenCalled()
    await expect
      .element(page.getByRole('button', { name: 'Selected · Pro Advanced' }))
      .toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Choose Pro Basic' })).toBeVisible()
  })

  it('runs standalone Snap checkout, verify polling, pending VA status, and callbacks', async () => {
    const messages = getTestMessagesForLocale('en')
    const onPaymentSuccess = vi.fn()
    const onPaymentPending = vi.fn()

    let mode: 'settle' | 'pending' = 'settle'
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === '/api/checkout') {
        return new Response(
          JSON.stringify({
            amount: 999000,
            paymentId: `pay-${mode}`,
            redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok',
            token: `snap-token-${mode}`,
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      if (url === '/api/checkout/verify') {
        if (mode === 'pending') {
          return new Response(
            JSON.stringify({
              error: 'Payment status not accepted: pending',
              paymentId: 'pay-pending',
              status: 'pending',
              success: false,
            }),
            { headers: { 'Content-Type': 'application/json' }, status: 400 },
          )
        }
        return new Response(
          JSON.stringify({
            alreadyPaid: false,
            paymentId: 'pay-settle',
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
      pay: vi.fn((_token, callbacks) => {
        if (mode === 'pending') {
          callbacks?.onPending?.()
        } else {
          callbacks?.onSuccess?.()
        }
      }),
    }

    render(
      <NextIntlClientProvider
        locale="en"
        messages={{ billing: messages.billing }}
        timeZone="Asia/Jakarta"
      >
        <div className="bg-page p-6">
          <SubscriptionPlanGrid
            showFeedback
            midtransClientKey="SB-Mid-client-test"
            midtransIsProduction={false}
            tenant={createDraftTenant()}
            verifyPollIntervalMs={10}
            onPaymentPending={onPaymentPending}
            onPaymentSuccess={onPaymentSuccess}
          />
        </div>
      </NextIntlClientProvider>,
    )

    await page.getByRole('button', { name: 'Choose Pro Basic' }).click()

    await vi.waitFor(
      () => {
        expect(onPaymentSuccess).toHaveBeenCalledWith({
          paymentId: 'pay-settle',
          tier: 'pro_basic',
        })
      },
      { interval: 25, timeout: 1000 },
    )
    await expect
      .element(page.getByText('Payment succeeded and your subscription is now active.'))
      .toBeVisible()

    mode = 'pending'
    await page.getByRole('button', { name: 'Choose Instant Template' }).click()

    await vi.waitFor(
      () => {
        expect(onPaymentPending).toHaveBeenCalledWith({
          paymentId: 'pay-pending',
          tier: 'instan',
        })
      },
      { interval: 25, timeout: 1000 },
    )
    await expect.element(page.getByText('Waiting for your payment to be completed.')).toBeVisible()
  })
})
