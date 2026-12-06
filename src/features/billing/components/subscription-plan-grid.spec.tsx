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

  it('renders 4-tier pricing grid, upgrade differences for active lifetime plans, and Enterprise WhatsApp link', async () => {
    const messages = getTestMessagesForLocale('en')

    render(
      <NextIntlClientProvider
        locale="en"
        messages={{ billing: messages.billing }}
        timeZone="Asia/Jakarta"
      >
        <div className="bg-page p-6">
          <SubscriptionPlanGrid
            tenant={createDraftTenant({
              packageTier: 'starter',
              siteActiveUntil: null,
              status: 'published',
            })}
          />
        </div>
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByText('Rp 299.000')).toBeVisible()
    await expect.element(page.getByText('Rp 999.000')).toBeVisible()
    await expect.element(page.getByText('Rp 2.460.000')).toBeVisible()
    await expect.element(page.getByText('Most Popular')).toBeVisible()
    await expect.element(page.getByText("Let's Talk")).toBeVisible()

    await expect.element(page.getByRole('button', { name: 'Current plan' })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: 'Upgrade for Rp 700.000' })).toBeEnabled()
    await expect
      .element(page.getByRole('button', { name: 'Upgrade for Rp 2.161.000' }))
      .toBeEnabled()

    const contactSalesLink = page.getByRole('link', { name: 'Contact sales' })
    await expect.element(contactSalesLink).toBeVisible()
    const href = contactSalesLink.element().getAttribute('href') ?? ''
    expect(href).toContain('https://wa.me/6289630352370')
    expect(decodeURIComponent(href)).toContain('kopi-nusantara')
  })

  it('supports selection mode with pre-highlighted ?plan= tier and updates selection without firing checkout', async () => {
    const messages = getTestMessagesForLocale('en')
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const onSelectSpy = vi.fn()

    function SelectableHarness() {
      const [selectedTier, setSelectedTier] = useState<'starter' | 'growth' | 'scale' | null>(
        'growth',
      )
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
    const growthBtn = page.getByRole('button', { name: 'Selected · Growth' })
    await expect.element(growthBtn).toBeVisible()
    expect(growthBtn.element().getAttribute('aria-pressed')).toBe('true')

    await page.getByRole('button', { name: 'Choose Scale' }).click()

    expect(onSelectSpy).toHaveBeenCalledWith('scale')
    expect(fetchSpy).not.toHaveBeenCalled()
    await expect.element(page.getByRole('button', { name: 'Selected · Scale' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Choose Growth' })).toBeVisible()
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

    await page.getByRole('button', { name: 'Choose Growth' }).click()

    await vi.waitFor(
      () => {
        expect(onPaymentSuccess).toHaveBeenCalledWith({
          paymentId: 'pay-settle',
          tier: 'growth',
        })
      },
      { interval: 25, timeout: 1000 },
    )
    await expect
      .element(page.getByText('Payment succeeded and your subscription is now active.'))
      .toBeVisible()

    mode = 'pending'
    await page.getByRole('button', { name: 'Choose Starter' }).click()

    await vi.waitFor(
      () => {
        expect(onPaymentPending).toHaveBeenCalledWith({
          paymentId: 'pay-pending',
          tier: 'starter',
        })
      },
      { interval: 25, timeout: 1000 },
    )
    await expect.element(page.getByText('Waiting for your payment to be completed.')).toBeVisible()
  })
})
