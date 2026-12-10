import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq, inArray } from 'drizzle-orm'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'
import { redirect } from 'next/navigation'
import crypto from 'node:crypto'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import TenantSettingsPage from '@/app/(dashboard)/(workspace)/dashboard/settings/page'
import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { categories, products } from '@/db/schema/catalog'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { getTenantSubscriptionPayments } from '@/features/billing/server'
import { auth } from '@/lib/auth/server'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({
    delete: vi.fn(),
    get: vi.fn(),
    getAll: vi.fn(() => []),
    has: vi.fn(() => false),
    set: vi.fn(),
  })),
}))

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/dashboard/settings'),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  permanentRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${url}`)
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  })),
}))

vi.mock('next-intl/server', () => ({
  getLocale: vi.fn(async () => 'en'),
  setRequestLocale: vi.fn(),
}))

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  children?: React.ReactNode
  locale: 'en' | 'id'
  timeZone: string
}>

describe('Billing queries and Settings Plan & Billing integration', () => {
  const activeFixtures: TestTenantFixture[] = []
  const createdUserIds: string[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getLocale).mockResolvedValue('en')
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    for (const fixture of activeFixtures) {
      await fixture.cleanup()
    }
    activeFixtures.length = 0
    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds))
      createdUserIds.length = 0
    }
  })

  it('getTenantSubscriptionPayments returns tenant-scoped rows ordered newest first', async () => {
    const tenantA = await createTestTenant({
      name: 'Warung Kopi A',
      packageTier: 'pro_basic',
      status: 'published',
    })
    const tenantB = await createTestTenant({
      name: 'Warung Kopi B',
      packageTier: 'instan',
      status: 'published',
    })
    activeFixtures.push(tenantA, tenantB)

    const olderDate = new Date('2026-11-01T10:00:00.000Z')
    const newerDate = new Date('2026-11-15T14:30:00.000Z')

    await db.insert(subscriptionPayments).values([
      {
        amount: 299000,
        createdAt: olderDate,
        fromTier: null,
        organizationId: tenantA.tenantId,
        paidAt: olderDate,
        paymentGatewayRef: 'midtrans-tx-older',
        paymentKind: 'activation',
        paymentMethod: 'gopay',
        snapshotTier: 'instan',
        status: 'paid',
        updatedAt: olderDate,
      },
      {
        amount: 700000,
        createdAt: newerDate,
        fromTier: 'instan',
        organizationId: tenantA.tenantId,
        paidAt: newerDate,
        paymentGatewayRef: 'midtrans-tx-newer',
        paymentKind: 'upgrade',
        paymentMethod: 'bank_transfer',
        snapshotTier: 'pro_basic',
        status: 'paid',
        updatedAt: newerDate,
      },
      {
        amount: 299000,
        createdAt: new Date('2026-11-20T09:00:00.000Z'),
        fromTier: null,
        organizationId: tenantB.tenantId,
        paymentGatewayRef: 'midtrans-tx-other-tenant',
        paymentKind: 'activation',
        paymentMethod: 'qris',
        snapshotTier: 'instan',
        status: 'pending',
      },
    ])

    const rows = await getTenantSubscriptionPayments(tenantA.tenantId)

    expect(rows).toHaveLength(2)
    expect(rows[0]?.paymentGatewayRef).toBe('midtrans-tx-newer')
    expect(rows[0]?.paymentKind).toBe('upgrade')
    expect(rows[0]?.fromTier).toBe('instan')
    expect(rows[0]?.snapshotTier).toBe('pro_basic')
    expect(rows[0]?.amount).toBe(700000)
    expect(rows[1]?.paymentGatewayRef).toBe('midtrans-tx-older')
    expect(rows[1]?.snapshotTier).toBe('instan')
  })

  it('renders TenantSettingsPage ?tab=billing for unpaid draft tenant with draft banner and live catalog counts', async () => {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)
    await db.insert(user).values({
      id: userId,
      name: 'Draft Merchant',
      email: `draft-merchant-${userId}@meracikweb.test`,
      emailVerified: true,
    })

    const draftFixture = await createTestTenant({
      name: 'Kopi Draf Senja',
      packageTier: null,
      slug: `kopi-draf-${Date.now().toString(36)}`,
      status: 'draft',
      userId,
    })
    activeFixtures.push(draftFixture)

    const [cat1, cat2] = await db
      .insert(categories)
      .values([
        { name: 'Minuman', organizationId: draftFixture.tenantId, slug: 'minuman', sortOrder: 0 },
        { name: 'Snack', organizationId: draftFixture.tenantId, slug: 'snack', sortOrder: 1 },
      ])
      .returning()

    await db.insert(products).values([
      {
        name: 'Espresso',
        basePrice: 20000,
        categoryId: cat1.id,
        organizationId: draftFixture.tenantId,
        sortOrder: 0,
      },
      {
        name: 'Latte',
        basePrice: 25000,
        categoryId: cat1.id,
        organizationId: draftFixture.tenantId,
        sortOrder: 1,
      },
      {
        name: 'Croissant',
        basePrice: 15000,
        categoryId: cat2.id,
        organizationId: draftFixture.tenantId,
        sortOrder: 2,
      },
    ])

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: draftFixture.tenantId, userId }),
    )

    const element = await TenantSettingsPage()

    expect(redirect).not.toHaveBeenCalled()
    const BillingAdapter = withNuqsTestingAdapter({ searchParams: { tab: 'billing' } })
    const html = renderToStaticMarkup(
      React.createElement(
        IntlProvider,
        { locale: 'en', timeZone: 'Asia/Jakarta' },
        React.createElement(BillingAdapter, null, element),
      ),
    )
    expect(html).toContain('Storefront in Draft Preview')
    expect(html).toContain(`${draftFixture.slug}.`)
    expect(html).toContain('Draft Preview')
    expect(html).toContain('3 / 7')
    expect(html).toContain('2 / 5')
    expect(html).toContain('Choose Instant Template')
    expect(html).toContain('Choose Pro Basic')
    expect(html).toContain('Choose Pro Advanced')
    expect(html).toContain('Contact sales')
  })

  it('renders TenantSettingsPage ?tab=billing for active Instan tenant with full-price upgrades and payment history', async () => {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)
    await db.insert(user).values({
      id: userId,
      name: 'Starter Merchant',
      email: `starter-merchant-${userId}@meracikweb.test`,
      emailVerified: true,
    })

    const starterFixture = await createTestTenant({
      name: 'Kopi Starter Jaya',
      packageTier: 'instan',
      siteActiveUntil: new Date(Date.now() + 200 * 24 * 60 * 60 * 1000),
      slug: `kopi-starter-${Date.now().toString(36)}`,
      status: 'published',
      userId,
    })
    activeFixtures.push(starterFixture)

    await db.insert(subscriptionPayments).values({
      amount: 299000,
      createdAt: new Date('2026-11-10T08:15:00.000Z'),
      fromTier: null,
      organizationId: starterFixture.tenantId,
      paidAt: new Date('2026-11-10T08:16:00.000Z'),
      paymentGatewayRef: 'midtrans-tx-starter-01',
      paymentKind: 'activation',
      paymentMethod: 'qris',
      snapshotTier: 'instan',
      status: 'paid',
      userId,
    })

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: starterFixture.tenantId, userId }),
    )

    const element = await TenantSettingsPage()

    expect(redirect).not.toHaveBeenCalled()
    const BillingAdapter = withNuqsTestingAdapter({ searchParams: { tab: 'billing' } })
    const html = renderToStaticMarkup(
      React.createElement(
        IntlProvider,
        { locale: 'en', timeZone: 'Asia/Jakarta' },
        React.createElement(BillingAdapter, null, element),
      ),
    )
    expect(html).toContain('Current plan')
    expect(html).toContain('Upgrade for Rp 999.000')
    expect(html).toContain('Upgrade for Rp 2.490.000')
    expect(html).toContain('15:16 WIB')
    expect(html).toContain('midtrans-tx-starter-01')
    expect(html).toContain('qris')
    expect(html).toContain('Paid')
    expect(html).not.toContain('Storefront in Draft Preview')

    // Cleanup inserted payment just in case (also covered by tenant-fixture cleanup)
    await db
      .delete(subscriptionPayments)
      .where(eq(subscriptionPayments.organizationId, starterFixture.tenantId))
  })
})
