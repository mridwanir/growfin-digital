import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { http, HttpResponse } from 'msw'
import { revalidatePath, revalidateTag, updateTag } from 'next/cache'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as verifyPostHandler } from '@/app/api/checkout/verify/route'
import { POST as notificationHandler } from '@/app/api/midtrans/notification/route'
import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { auth } from '@/lib/auth/server'
import { resend } from '@/lib/email/resend'
import { env } from '@/lib/env'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'
import { server } from '../setup'

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}))

function signMidtransNotification(orderId: string, statusCode: string, grossAmount: string) {
  return crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${env.MIDTRANS_SERVER_KEY}`)
    .digest('hex')
}

describe('Billing Activation Storefront Cache Tag Invalidation', () => {
  const activeFixtures: TestTenantFixture[] = []
  const createdUserIds: string[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'mock-email-id' },
      error: null,
      headers: null,
    })
  })

  afterEach(async () => {
    for (const fixture of activeFixtures) {
      await fixture.cleanup()
    }
    activeFixtures.length = 0
  })

  afterAll(async () => {
    for (const userId of createdUserIds) {
      await db.delete(user).where(eq(user.id, userId))
    }
  })

  it('invokes revalidateTag with immediate expiration for slug and customDomain on webhook activation and never calls updateTag', async () => {
    const customDomain = `billing-webhook-${Date.now()}.example`
    const fixture = await createTestTenant({
      name: 'Webhook Cache Store',
      category: 'Cafe & Coffee Shop',
      customDomain,
      packageTier: null,
      status: 'draft',
    })
    activeFixtures.push(fixture)

    const [payment] = await db
      .insert(subscriptionPayments)
      .values({
        amount: 999000,
        organizationId: fixture.tenantId,
        snapshotTier: 'growth',
        status: 'pending',
      })
      .returning()

    const statusCode = '200'
    const grossAmount = '999000.00'
    const signature = signMidtransNotification(payment.id, statusCode, grossAmount)

    const buildWebhookRequest = () =>
      new NextRequest('http://localhost:3000/api/midtrans/notification', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          gross_amount: grossAmount,
          order_id: payment.id,
          payment_type: 'qris',
          signature_key: signature,
          status_code: statusCode,
          transaction_id: `tx-cache-webhook-${Date.now()}`,
          transaction_status: 'settlement',
        }),
      })

    const res = await notificationHandler(buildWebhookRequest())
    expect(res.status).toBe(200)

    expect(revalidatePath).toHaveBeenCalledWith(`/site/${fixture.slug}`)
    expect(revalidatePath).toHaveBeenCalledWith(`/preview/${fixture.slug}`)
    expect(revalidatePath).toHaveBeenCalledWith(`/site/${customDomain}`)
    expect(revalidateTag).toHaveBeenCalledWith(`storefront-${fixture.slug}`, { expire: 0 })
    expect(revalidateTag).toHaveBeenCalledWith(`storefront-${customDomain}`, { expire: 0 })
    expect(revalidateTag).toHaveBeenCalledTimes(2)
    expect(updateTag).not.toHaveBeenCalled()

    vi.clearAllMocks()

    const duplicateRes = await notificationHandler(buildWebhookRequest())
    expect(duplicateRes.status).toBe(200)
    expect(revalidateTag).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('invokes revalidateTag with immediate expiration for slug only on checkout verify activation when customDomain is absent', async () => {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)
    await db.insert(user).values({
      id: userId,
      name: 'Verify Cache Merchant',
      email: `verify-cache-${Date.now()}@example.com`,
      emailVerified: true,
    })

    const fixture = await createTestTenant({
      name: 'Verify Cache Store',
      category: 'Cafe & Coffee Shop',
      customDomain: null,
      packageTier: null,
      status: 'draft',
      userId,
    })
    activeFixtures.push(fixture)

    const [payment] = await db
      .insert(subscriptionPayments)
      .values({
        amount: 299000,
        organizationId: fixture.tenantId,
        snapshotTier: 'starter',
        status: 'pending',
        userId,
      })
      .returning()

    server.use(
      http.get(
        /^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/,
        ({ params }) => {
          const orderId = (params.orderId ?? params[0]) as string
          return HttpResponse.json({
            fraud_status: 'accept',
            gross_amount: '299000.00',
            order_id: orderId,
            payment_type: 'gopay',
            status_code: '200',
            transaction_id: `tx-cache-verify-${Date.now()}`,
            transaction_status: 'settlement',
          })
        },
      ),
    )

    vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ activeOrganizationId: fixture.tenantId, userId }),
    )

    const res = await verifyPostHandler(
      new NextRequest('http://localhost:3000/api/checkout/verify', {
        body: JSON.stringify({ paymentId: payment.id }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )

    expect(res.status).toBe(200)
    expect(revalidatePath).toHaveBeenCalledWith(`/site/${fixture.slug}`)
    expect(revalidatePath).toHaveBeenCalledWith(`/preview/${fixture.slug}`)
    expect(revalidateTag).toHaveBeenCalledWith(`storefront-${fixture.slug}`, { expire: 0 })
    expect(revalidateTag).toHaveBeenCalledTimes(1)
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('swallows non-critical revalidateTag errors outside server request context without failing activation', async () => {
    const fixture = await createTestTenant({
      name: 'Revalidation Error Guard Store',
      category: 'Cafe & Coffee Shop',
      packageTier: null,
      status: 'draft',
    })
    activeFixtures.push(fixture)

    const [payment] = await db
      .insert(subscriptionPayments)
      .values({
        amount: 299000,
        organizationId: fixture.tenantId,
        snapshotTier: 'starter',
        status: 'pending',
      })
      .returning()

    vi.mocked(revalidateTag).mockImplementationOnce(() => {
      throw new Error('Route handler missing static generation store')
    })

    const statusCode = '200'
    const grossAmount = '299000.00'
    const signature = signMidtransNotification(payment.id, statusCode, grossAmount)

    const res = await notificationHandler(
      new NextRequest('http://localhost:3000/api/midtrans/notification', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          gross_amount: grossAmount,
          order_id: payment.id,
          payment_type: 'qris',
          signature_key: signature,
          status_code: statusCode,
          transaction_id: `tx-cache-guard-${Date.now()}`,
          transaction_status: 'settlement',
        }),
      }),
    )

    expect(res.status).toBe(200)
    const [updatedPayment] = await db
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.id, payment.id))
    expect(updatedPayment.status).toBe('paid')
  })
})
