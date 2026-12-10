import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { organization } from '@/db/schema/auth'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { activateSubscriptionPayment } from '@/features/billing/server'
import { resend } from '@/lib/email/resend'

import { createTestTenant } from '../../fixtures/tenant-fixture'

const DAY_MS = 24 * 60 * 60 * 1000

describe('activateSubscriptionPayment rules (P3 to P9, P13)', () => {
  const fixtures: TestTenantFixture[] = []

  afterEach(async () => {
    vi.restoreAllMocks()
    for (const fixture of fixtures) {
      await fixture.cleanup()
    }
    fixtures.length = 0
  })

  async function pay(params: {
    amount: number
    fromTier?: 'trial' | 'instan' | 'pro_basic' | 'pro_advanced' | null
    kind: 'activation' | 'renewal' | 'upgrade'
    organizationId: string
    snapshotTier: 'instan' | 'pro_basic' | 'pro_advanced'
  }) {
    vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_rules' },
      error: null,
      headers: null,
    })
    const [payment] = await db
      .insert(subscriptionPayments)
      .values({
        amount: params.amount,
        fromTier: params.fromTier ?? null,
        organizationId: params.organizationId,
        paymentKind: params.kind,
        snapshotTier: params.snapshotTier,
        status: 'pending',
      })
      .returning()
    const result = await activateSubscriptionPayment({
      grossAmount: params.amount,
      paymentGatewayRef: `gw-${payment.id}`,
      paymentId: payment.id,
      paymentMethod: 'qris',
    })
    return { payment, result }
  }

  async function readTenant(id: string) {
    const [row] = await db.select().from(organization).where(eq(organization.id, id))
    return row
  }

  it('p3: trial to Pro Advanced activates, publishes, and sets both terms to about 365 days', async () => {
    const fixture = await createTestTenant({ packageTier: 'trial', status: 'draft' })
    fixtures.push(fixture)
    await pay({
      amount: 2_490_000,
      fromTier: 'trial',
      kind: 'activation',
      organizationId: fixture.tenantId,
      snapshotTier: 'pro_advanced',
    })
    const tenant = await readTenant(fixture.tenantId)
    expect(tenant.packageTier).toBe('pro_advanced')
    expect(tenant.status).toBe('published')
    for (const date of [tenant.siteActiveUntil, tenant.domainActiveUntil]) {
      const days = (date!.getTime() - Date.now()) / DAY_MS
      expect(days).toBeGreaterThan(364)
      expect(days).toBeLessThanOrEqual(366)
    }
  })

  it('p5: renewing Pro Advanced before expiry adds 365 days to the remaining term', async () => {
    const site = new Date(Date.now() + 100 * DAY_MS)
    const domain = new Date(Date.now() + 100 * DAY_MS)
    const fixture = await createTestTenant({
      domainActiveUntil: domain,
      packageTier: 'pro_advanced',
      siteActiveUntil: site,
      status: 'published',
    })
    fixtures.push(fixture)
    await pay({
      amount: 2_490_000,
      fromTier: 'pro_advanced',
      kind: 'renewal',
      organizationId: fixture.tenantId,
      snapshotTier: 'pro_advanced',
    })
    const tenant = await readTenant(fixture.tenantId)
    expect(tenant.packageTier).toBe('pro_advanced')
    expect(tenant.siteActiveUntil!.getTime()).toBe(site.getTime() + 365 * DAY_MS)
    expect(tenant.domainActiveUntil!.getTime()).toBe(domain.getTime() + 365 * DAY_MS)
  })

  it('p5: renewing an already expired Pro Advanced counts 365 days from payment time', async () => {
    const expired = new Date(Date.now() - 30 * DAY_MS)
    const fixture = await createTestTenant({
      domainActiveUntil: expired,
      packageTier: 'pro_advanced',
      siteActiveUntil: expired,
      status: 'locked',
    })
    fixtures.push(fixture)
    await pay({
      amount: 2_490_000,
      fromTier: 'pro_advanced',
      kind: 'renewal',
      organizationId: fixture.tenantId,
      snapshotTier: 'pro_advanced',
    })
    const tenant = await readTenant(fixture.tenantId)
    const days = (tenant.siteActiveUntil!.getTime() - Date.now()) / DAY_MS
    expect(days).toBeGreaterThan(364)
    expect(days).toBeLessThanOrEqual(366)
    expect(tenant.status).toBe('published')
  })

  it('p13: a late payment for a lower plan is recorded but never downgrades the tenant', async () => {
    const site = new Date(Date.now() + 200 * DAY_MS)
    const fixture = await createTestTenant({
      domainActiveUntil: site,
      packageTier: 'pro_advanced',
      siteActiveUntil: site,
      status: 'published',
    })
    fixtures.push(fixture)
    const { payment } = await pay({
      amount: 299_000,
      fromTier: 'trial',
      kind: 'activation',
      organizationId: fixture.tenantId,
      snapshotTier: 'instan',
    })
    const tenant = await readTenant(fixture.tenantId)
    expect(tenant.packageTier).toBe('pro_advanced')
    expect(tenant.siteActiveUntil!.getTime()).toBe(site.getTime())
    const [stored] = await db
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.id, payment.id))
    expect(stored.status).toBe('paid')
  })

  it('p8: two concurrent settlements of the same payment apply the term once', async () => {
    const fixture = await createTestTenant({ packageTier: 'trial', status: 'draft' })
    fixtures.push(fixture)
    vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_concurrent' },
      error: null,
      headers: null,
    })
    const [payment] = await db
      .insert(subscriptionPayments)
      .values({
        amount: 2_490_000,
        fromTier: 'trial',
        organizationId: fixture.tenantId,
        paymentKind: 'activation',
        snapshotTier: 'pro_advanced',
        status: 'pending',
      })
      .returning()

    const input = {
      grossAmount: 2_490_000,
      paymentGatewayRef: 'gw-concurrent',
      paymentId: payment.id,
      paymentMethod: 'qris',
    }
    const results = await Promise.all([
      activateSubscriptionPayment(input),
      activateSubscriptionPayment(input),
    ])
    expect(results.filter(result => !result.alreadyPaid)).toHaveLength(1)
    expect(results.filter(result => result.alreadyPaid)).toHaveLength(1)

    const tenant = await readTenant(fixture.tenantId)
    const days = (tenant.siteActiveUntil!.getTime() - Date.now()) / DAY_MS
    expect(days).toBeGreaterThan(364)
    expect(days).toBeLessThanOrEqual(366)
  })
})
