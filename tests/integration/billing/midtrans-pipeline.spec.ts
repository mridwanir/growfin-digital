import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import SitePage from '@/app/(storefront)/site/[slug]/page'
import { POST as checkoutHandler } from '@/app/api/checkout/route'
import {
  GET as verifyGetHandler,
  maxDuration as verifyMaxDuration,
  POST as verifyPostHandler,
} from '@/app/api/checkout/verify/route'
import { POST as notificationHandler } from '@/app/api/midtrans/notification/route'
import { db } from '@/db'
import { organization as tenants } from '@/db/schema/auth'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { auth } from '@/lib/auth/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resetRateLimitFallbackForTests } from '@/lib/rate-limit'
import { resetRedisClientForTests } from '@/lib/redis'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'
import { server } from '../setup'

vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))
describe('Midtrans Payment Pipeline and Tenant Activation (Issue 09)', () => {
  const activeFixtures: TestTenantFixture[] = []
  const serverKey = env.MIDTRANS_SERVER_KEY

  const generateSignature = (orderId: string, statusCode: string, grossAmount: string) => {
    return crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex')
  }

  beforeEach(() => {
    vi.restoreAllMocks()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
    for (const fixture of activeFixtures) {
      await fixture.cleanup()
    }
    activeFixtures.length = 0
  })

  describe('1. Checkout Token Generation (/api/checkout)', () => {
    it('returns 401 when user is unauthenticated', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      const req = new NextRequest('http://localhost:3000/api/checkout', {
        body: JSON.stringify({ packageTier: 'instan' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const res = await checkoutHandler(req)
      expect(res.status).toBe(401)
      const data = await res.json()
      expect(data).toEqual({ error: 'Unauthorized' })
    })

    it('returns 403 when authenticated user has no tenant', async () => {
      const userId = crypto.randomUUID()
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId }))

      const req = new NextRequest('http://localhost:3000/api/checkout', {
        body: JSON.stringify({ packageTier: 'instan' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const res = await checkoutHandler(req)
      expect(res.status).toBe(403)
      const data = await res.json()
      expect(data).toEqual({ error: 'Tenant not found or forbidden' })
    })

    it('returns 400 when request body is malformed JSON', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Bad JSON Checkout',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )

      const req = new NextRequest('http://localhost:3000/api/checkout', {
        body: '{invalid-json',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const res = await checkoutHandler(req)
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: 'Invalid JSON request body' })
    })

    it('returns 400 with fieldErrors and inserts zero rows when client supplies amount, slug, userId, or legacy package_tier', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Anti Tamper Strict',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      for (const payload of [
        { amount: 100, packageTier: 'instan' },
        { packageTier: 'instan', slug: fixture.tenant.slug },
        { packageTier: 'instan', slug: 'other-tenant-slug' },
        { packageTier: 'instan', userId: 'attacker-id' },
        { packageTier: 'instan', user_id: 'attacker-id' },
        { package_tier: 'instan' },
      ]) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const req = new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify(payload),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
        const res = await checkoutHandler(req)
        expect(res.status).toBe(400)
        const data = await res.json()
        expect(data.error).toBeDefined()
        expect(data.fieldErrors).toBeDefined()
      }

      const tenantPayments = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.organizationId, fixture.tenant.id))
      expect(tenantPayments).toHaveLength(0)
    })

    it('returns 400 with fieldErrors when packageTier is missing, legacy, unknown, or enterprise', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Tier Validation',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      for (const payload of [
        {},
        { packageTier: 'unknown-tier' },
        { packageTier: 'enterprise' },
        { packageTier: 'trial' },
        { packageTier: 'starter' },
        { packageTier: 'growth' },
        { packageTier: 'scale' },
        { packageTier: 'pro-basic' },
        { packageTier: 'pro-advanced' },
      ]) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const req = new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify(payload),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
        const res = await checkoutHandler(req)
        expect(res.status).toBe(400)
        const data = await res.json()
        expect(data.error).toBeDefined()
        expect(data.fieldErrors).toBeDefined()
      }

      const tenantPayments = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.organizationId, fixture.tenant.id))
      expect(tenantPayments).toHaveLength(0)
    })

    it('returns 400 and inserts zero rows on same-tier or downgrade checkout attempts', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Growth Downgrade Guard',
        category: 'Cafe & Coffee Shop',
        packageTier: 'pro_basic',
        siteActiveUntil: null,
        status: 'published',
        userId,
      })
      activeFixtures.push(fixture)

      for (const packageTier of ['pro_basic', 'instan'] as const) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const req = new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify({ packageTier }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
        const res = await checkoutHandler(req)
        expect(res.status).toBe(400)
        const data = await res.json()
        expect(data.error).toBeDefined()
      }

      const tenantPayments = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.organizationId, fixture.tenant.id))
      expect(tenantPayments).toHaveLength(0)
    })

    it('inserts pending activation subscription_payments rows and returns Snap payload for draft tenants', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Kopi Test',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      const capturedSnapPayloads: Array<{
        transaction_details?: { gross_amount?: number; order_id?: string }
      }> = []
      server.use(
        http.post(
          /^https:\/\/app\.(?:sandbox\.)?midtrans\.com\/snap\/v1\/transactions$/,
          async ({ request }) => {
            const body = (await request.json()) as {
              transaction_details?: { gross_amount?: number; order_id?: string }
            }
            capturedSnapPayloads.push(body)
            return HttpResponse.json({
              redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-mock-12345',
              token: 'snap-token-mock-12345',
            })
          },
        ),
      )

      for (const [packageTier, expectedAmount] of [
        ['instan', 299000],
        ['pro_basic', 999000],
        ['pro_advanced', 2490000],
      ] as const) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const res = await checkoutHandler(
          new NextRequest('http://localhost:3000/api/checkout', {
            body: JSON.stringify({ packageTier }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res.status).toBe(200)
        const data = await res.json()

        expect(data).toEqual({
          amount: expectedAmount,
          paymentId: expect.any(String),
          redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-mock-12345',
          token: 'snap-token-mock-12345',
        })
        expect(capturedSnapPayloads.at(-1)?.transaction_details).toEqual({
          gross_amount: expectedAmount,
          order_id: data.paymentId,
        })

        const [savedPayment] = await db
          .select()
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.id, data.paymentId))

        expect(savedPayment).toBeDefined()
        expect(savedPayment.status).toBe('pending')
        expect(savedPayment.organizationId).toBe(fixture.tenant.id)
        expect(savedPayment.userId).toBe(userId)
        expect(savedPayment.amount).toBe(expectedAmount)
        expect(savedPayment.fromTier).toBe('trial')
        expect(savedPayment.paymentKind).toBe('activation')
        expect(savedPayment.snapshotTier).toBe(packageTier)
      }
    })

    it('charges the full target price (no proration) for upgrades, for both timed and untimed current plans', async () => {
      const starterUserId = crypto.randomUUID()
      const starterFixture = await createTestTenant({
        name: 'Toko Starter Lifetime',
        category: 'Cafe & Coffee Shop',
        packageTier: 'instan',
        siteActiveUntil: null,
        status: 'published',
        userId: starterUserId,
      })
      activeFixtures.push(starterFixture)

      for (const [targetTier, expectedDelta] of [
        ['pro_basic', 999000],
        ['pro_advanced', 2490000],
      ] as const) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({
            activeOrganizationId: starterFixture.tenant.id,
            userId: starterUserId,
          }),
        )
        const res = await checkoutHandler(
          new NextRequest('http://localhost:3000/api/checkout', {
            body: JSON.stringify({ packageTier: targetTier }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res.status).toBe(200)
        const data = await res.json()
        expect(data.amount).toBe(expectedDelta)
        expect(data.paymentId).toBeDefined()

        const [savedPayment] = await db
          .select()
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.id, data.paymentId))
        expect(savedPayment.amount).toBe(expectedDelta)
        expect(savedPayment.fromTier).toBe('instan')
        expect(savedPayment.paymentKind).toBe('upgrade')
        expect(savedPayment.snapshotTier).toBe(targetTier)
      }

      const growthUserId = crypto.randomUUID()
      const growthFixture = await createTestTenant({
        name: 'Toko Growth Lifetime',
        category: 'Cafe & Coffee Shop',
        packageTier: 'pro_basic',
        siteActiveUntil: null,
        status: 'published',
        userId: growthUserId,
      })
      activeFixtures.push(growthFixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: growthFixture.tenant.id,
          userId: growthUserId,
        }),
      )
      const growthUpgradeRes = await checkoutHandler(
        new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify({ packageTier: 'pro_advanced' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(growthUpgradeRes.status).toBe(200)
      const growthUpgradeData = await growthUpgradeRes.json()
      expect(growthUpgradeData.amount).toBe(2490000)
      const [growthUpgradePayment] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, growthUpgradeData.paymentId))
      expect(growthUpgradePayment.fromTier).toBe('pro_basic')
      expect(growthUpgradePayment.paymentKind).toBe('upgrade')
      expect(growthUpgradePayment.snapshotTier).toBe('pro_advanced')

      const timedUserId = crypto.randomUUID()
      const timedFixture = await createTestTenant({
        name: 'Toko Timed Promo',
        category: 'Cafe & Coffee Shop',
        packageTier: 'instan',
        siteActiveUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        status: 'published',
        userId: timedUserId,
      })
      activeFixtures.push(timedFixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: timedFixture.tenant.id,
          userId: timedUserId,
        }),
      )
      const timedRes = await checkoutHandler(
        new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify({ packageTier: 'pro_basic' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(timedRes.status).toBe(200)
      const timedData = await timedRes.json()
      expect(timedData.amount).toBe(999000)
      const [timedPayment] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, timedData.paymentId))
      expect(timedPayment.fromTier).toBe('instan')
      expect(timedPayment.paymentKind).toBe('upgrade')
      expect(timedPayment.snapshotTier).toBe('pro_basic')
    })

    it('enforces maxRetries: 0 on Snap POST, marks pending row failed on 4xx, and preserves pending on 5xx and timeout with sanitized 502/504 responses', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Snap Resilience',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      try {
        // 1. Definitive 4xx -> marks row failed, returns sanitized 502, 1 attempt
        let snapCalls4xx = 0
        server.use(
          http.post(/^https:\/\/app\.(?:sandbox\.)?midtrans\.com\/snap\/v1\/transactions$/, () => {
            snapCalls4xx += 1
            return HttpResponse.json(
              { error_messages: ['secret-internal-midtrans-validation-detail'] },
              { status: 400 },
            )
          }),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const res4xx = await checkoutHandler(
          new NextRequest('http://localhost:3000/api/checkout', {
            body: JSON.stringify({ packageTier: 'instan' }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res4xx.status).toBe(502)
        const data4xx = (await res4xx.json()) as { error: string }
        expect(data4xx.error).not.toContain('secret-internal-midtrans-validation-detail')
        expect(snapCalls4xx).toBe(1)

        // 2. 5xx -> preserves pending row, returns sanitized 502, 1 attempt (maxRetries: 0)
        let snapCalls5xx = 0
        server.use(
          http.post(/^https:\/\/app\.(?:sandbox\.)?midtrans\.com\/snap\/v1\/transactions$/, () => {
            snapCalls5xx += 1
            return HttpResponse.json({ error_messages: ['raw-503-upstream'] }, { status: 503 })
          }),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const res5xx = await checkoutHandler(
          new NextRequest('http://localhost:3000/api/checkout', {
            body: JSON.stringify({ packageTier: 'instan' }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res5xx.status).toBe(502)
        const data5xx = (await res5xx.json()) as { error: string }
        expect(data5xx.error).not.toContain('raw-503-upstream')
        expect(snapCalls5xx).toBe(1)
        // 3. Timeout -> preserves pending row, returns sanitized 504, 1 attempt (maxRetries: 0)
        let snapCallsTimeout = 0
        const origAbortTimeout = AbortSignal.timeout.bind(AbortSignal)
        const timeoutSpy = vi
          .spyOn(AbortSignal, 'timeout')
          .mockImplementation(() => origAbortTimeout(20))
        try {
          server.use(
            http.post(
              /^https:\/\/app\.(?:sandbox\.)?midtrans\.com\/snap\/v1\/transactions$/,
              async () => {
                snapCallsTimeout += 1
                await delay(200)
                return HttpResponse.json({
                  redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/late',
                  token: 'late',
                })
              },
            ),
          )
          vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
            createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
          )
          const resTimeout = await checkoutHandler(
            new NextRequest('http://localhost:3000/api/checkout', {
              body: JSON.stringify({ packageTier: 'instan' }),
              headers: { 'Content-Type': 'application/json' },
              method: 'POST',
            }),
          )
          expect(resTimeout.status).toBe(504)
          const dataTimeout = (await resTimeout.json()) as { error: string }
          expect(dataTimeout.error).not.toContain('DOMException')
          expect(snapCallsTimeout).toBe(1)
        } finally {
          timeoutSpy.mockRestore()
        }

        const payments = await db
          .select()
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.organizationId, fixture.tenant.id))
        expect(payments).toHaveLength(3)
        expect(payments.filter(p => p.status === 'failed')).toHaveLength(1)
        expect(payments.filter(p => p.status === 'pending')).toHaveLength(2)
      } finally {
        errSpy.mockRestore()
      }
    })

    it('enforces 10 req / 60s per-tenant slidingWindow via Upstash REST with Retry-After on 429 and fails open on Redis outage', async () => {
      const UPSTASH_URL = 'https://mock-checkout-redis.upstash.io'
      const UPSTASH_TOKEN = 'mock-checkout-token'
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)

      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Rate Limit Checkout',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      const counters = new Map<string, number>()
      server.use(
        http.post(`${UPSTASH_URL}/pipeline`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(`Bearer ${UPSTASH_TOKEN}`)
          const commands = (await request.json()) as Array<Array<string | number>>
          const results = commands.map(cmd => {
            const key = String(cmd[3] ?? 'default')
            const limit = Number(cmd[5] ?? 10)
            const next = (counters.get(key) ?? 0) + 1
            counters.set(key, next)
            return { result: [limit - next, limit] }
          })
          return HttpResponse.json(results)
        }),
      )

      for (let i = 0; i < 10; i++) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const res = await checkoutHandler(
          new NextRequest('http://localhost:3000/api/checkout', {
            body: JSON.stringify({ packageTier: 'instan' }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res.status).toBe(200)
      }

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )
      const blockedRes = await checkoutHandler(
        new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify({ packageTier: 'instan' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(blockedRes.status).toBe(429)
      expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
      expect(await blockedRes.json()).toEqual({ error: 'Too Many Requests' })

      // Fail open on Redis 500 and timeout
      let upstashErrorCalls = 0
      server.use(
        http.post(`${UPSTASH_URL}/*`, () => {
          upstashErrorCalls += 1
          return HttpResponse.json({ error: 'Redis down' }, { status: 500 })
        }),
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )
      const res500 = await checkoutHandler(
        new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify({ packageTier: 'instan' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res500.status).toBe(200)
      expect(upstashErrorCalls).toBeGreaterThanOrEqual(1)

      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          await delay(1_250)
          return HttpResponse.json([{ result: [9, 10] }])
        }),
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )
      const resTimeout = await checkoutHandler(
        new NextRequest('http://localhost:3000/api/checkout', {
          body: JSON.stringify({ packageTier: 'instan' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(resTimeout.status).toBe(200)
    })
  })

  describe('2. Midtrans Webhook Notification (/api/midtrans/notification)', () => {
    it('returns 400 when webhook body is malformed JSON', async () => {
      const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
        body: '{invalid-json',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const res = await notificationHandler(req)
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: 'Invalid JSON request body' })
    })

    it('returns 400 when required fields are missing', async () => {
      const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
        body: JSON.stringify({ order_id: 'some-id' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const res = await notificationHandler(req)
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.error).toBeDefined()
      expect(data.fieldErrors).toBeDefined()
      expect(data.fieldErrors.status_code).toBeDefined()
    })

    it('returns 401 when signature is invalid or tampered', async () => {
      const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          gross_amount: '299000.00',
          order_id: 'any-order-id',
          signature_key: 'invalid-tampered-sha512-signature',
          status_code: '200',
          transaction_status: 'settlement',
        }),
      })

      const res = await notificationHandler(req)
      expect(res.status).toBe(401)
      const data = await res.json()
      expect(data.error).toBe('Invalid signature')
    })

    it('returns 400 with fieldErrors when order_id is not a valid UUID on a signed notification', async () => {
      const orderId = 'not-a-uuid'
      const statusCode = '200'
      const grossAmount = '299000.00'
      const signature = generateSignature(orderId, statusCode, grossAmount)

      const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          gross_amount: grossAmount,
          order_id: orderId,
          signature_key: signature,
          status_code: statusCode,
          transaction_status: 'settlement',
        }),
      })

      const res = await notificationHandler(req)
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data.error).toBe('Invalid payment ID format')
      expect(data.fieldErrors).toBeDefined()
      expect(data.fieldErrors.order_id).toBeDefined()
    })

    it('returns 404 when payment does not exist in database', async () => {
      const paymentId = '00000000-0000-4000-8000-000000000000'
      const statusCode = '200'
      const grossAmount = '299000.00'
      const signature = generateSignature(paymentId, statusCode, grossAmount)

      const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          gross_amount: grossAmount,
          order_id: paymentId,
          payment_type: 'qris',
          signature_key: signature,
          status_code: statusCode,
          transaction_id: 'midtrans-trx-123',
          transaction_status: 'settlement',
        }),
      })

      const res = await notificationHandler(req)
      expect(res.status).toBe(404)
    })

    it('activates instan (lifetime site), pro_basic (lifetime site, +1 year domain), and pro_advanced (+1 year site and domain)', async () => {
      const activateAndFetchTenant = async (
        tier: 'instan' | 'pro_basic' | 'pro_advanced',
        amount: number,
      ) => {
        const fixture = await createTestTenant({
          name: `Warung ${tier}`,
          category: 'Cafe & Coffee Shop',
          packageTier: null,
          status: 'draft',
        })
        activeFixtures.push(fixture)
        const testTenant = fixture.tenant

        const [testPayment] = await db
          .insert(subscriptionPayments)
          .values({
            amount,
            organizationId: testTenant.id,
            paymentKind: 'activation',
            snapshotTier: tier,
            status: 'pending',
          })
          .returning()

        const statusCode = '200'
        const grossAmount = `${amount}.00`
        const signature = generateSignature(testPayment.id, statusCode, grossAmount)

        const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
          body: JSON.stringify({
            gross_amount: grossAmount,
            order_id: testPayment.id,
            payment_type: 'qris',
            signature_key: signature,
            status_code: statusCode,
            transaction_id: `midtrans-gateway-ref-${tier}`,
            transaction_status: 'settlement',
          }),
        })

        const res = await notificationHandler(req)
        expect(res.status).toBe(200)

        const [updatedPayment] = await db
          .select()
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.id, testPayment.id))

        expect(updatedPayment.status).toBe('paid')
        expect(updatedPayment.paidAt).not.toBeNull()
        expect(updatedPayment.paymentMethod).toBe('qris')
        expect(updatedPayment.paymentGatewayRef).toBe(`midtrans-gateway-ref-${tier}`)

        const [updatedTenant] = await db.select().from(tenants).where(eq(tenants.id, testTenant.id))

        expect(updatedTenant.status).toBe('published')
        expect(updatedTenant.packageTier).toBe(tier)
        // Pro Advanced is annual; Instan and Pro Basic keep the website forever.
        expect(updatedTenant.siteActiveUntil === null).toBe(tier !== 'pro_advanced')

        return updatedTenant
      }

      const starterTenant = await activateAndFetchTenant('instan', 299000)
      expect(starterTenant.domainActiveUntil).toBeNull()

      for (const [tier, amount] of [
        ['pro_basic', 999000],
        ['pro_advanced', 2490000],
      ] as const) {
        const upgradedTenant = await activateAndFetchTenant(tier, amount)
        expect(upgradedTenant.domainActiveUntil).not.toBeNull()
        const diffDays =
          (new Date(upgradedTenant.domainActiveUntil!).getTime() - Date.now()) /
          (1000 * 60 * 60 * 24)
        expect(diffDays).toBeGreaterThan(364)
        expect(diffDays).toBeLessThanOrEqual(366)
      }
    })

    it('preserves existing active domainActiveUntil on growth -> scale upgrade and grants +1 year on starter -> growth', async () => {
      const existingDomainExpiry = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000)
      const growthFixture = await createTestTenant({
        name: 'Toko Growth Upgrade',
        category: 'Cafe & Coffee Shop',
        customDomain: 'growth-upgrade.com',
        domainActiveUntil: existingDomainExpiry,
        packageTier: 'pro_basic',
        siteActiveUntil: null,
        status: 'published',
      })
      activeFixtures.push(growthFixture)

      const [growthUpgradePayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 1461000,
          fromTier: 'pro_basic',
          organizationId: growthFixture.tenant.id,
          paymentKind: 'upgrade',
          snapshotTier: 'pro_advanced',
          status: 'pending',
        })
        .returning()

      const growthSignature = generateSignature(growthUpgradePayment.id, '200', '1461000.00')
      const growthRes = await notificationHandler(
        new NextRequest('http://localhost:3000/api/midtrans/notification', {
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
          body: JSON.stringify({
            gross_amount: '1461000.00',
            order_id: growthUpgradePayment.id,
            payment_type: 'bank_transfer',
            signature_key: growthSignature,
            status_code: '200',
            transaction_id: 'midtrans-growth-scale-1',
            transaction_status: 'settlement',
          }),
        }),
      )
      expect(growthRes.status).toBe(200)

      const [upgradedGrowthTenant] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, growthFixture.tenant.id))
      expect(upgradedGrowthTenant.packageTier).toBe('pro_advanced')
      expect(upgradedGrowthTenant.siteActiveUntil).not.toBeNull()
      // Pro Advanced adds 365 days on top of the still-running domain term; remaining days are kept.
      expect(upgradedGrowthTenant.domainActiveUntil?.toISOString()).toBe(
        new Date(existingDomainExpiry.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      )

      const starterFixture = await createTestTenant({
        name: 'Toko Starter Upgrade',
        category: 'Cafe & Coffee Shop',
        domainActiveUntil: null,
        packageTier: 'instan',
        siteActiveUntil: null,
        status: 'published',
      })
      activeFixtures.push(starterFixture)

      const [starterUpgradePayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 700000,
          fromTier: 'instan',
          organizationId: starterFixture.tenant.id,
          paymentKind: 'upgrade',
          snapshotTier: 'pro_basic',
          status: 'pending',
        })
        .returning()

      const starterSignature = generateSignature(starterUpgradePayment.id, '200', '700000.00')
      const starterRes = await notificationHandler(
        new NextRequest('http://localhost:3000/api/midtrans/notification', {
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
          body: JSON.stringify({
            gross_amount: '700000.00',
            order_id: starterUpgradePayment.id,
            payment_type: 'qris',
            signature_key: starterSignature,
            status_code: '200',
            transaction_id: 'midtrans-starter-growth-1',
            transaction_status: 'settlement',
          }),
        }),
      )
      expect(starterRes.status).toBe(200)

      const [upgradedStarterTenant] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, starterFixture.tenant.id))
      expect(upgradedStarterTenant.packageTier).toBe('pro_basic')
      expect(upgradedStarterTenant.siteActiveUntil).toBeNull()
      expect(upgradedStarterTenant.domainActiveUntil).not.toBeNull()
      const diffDays =
        (new Date(upgradedStarterTenant.domainActiveUntil!).getTime() - Date.now()) /
        (1000 * 60 * 60 * 24)
      expect(diffDays).toBeGreaterThan(364)
      expect(diffDays).toBeLessThanOrEqual(366)
    })

    it('is idempotent: duplicate settlement notifications do not error or corrupt state', async () => {
      const fixture = await createTestTenant({
        name: 'Warung Idempotent',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const [testPayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 999000,
          organizationId: testTenant.id,
          snapshotTier: 'pro_basic',
          status: 'pending',
        })
        .returning()

      const statusCode = '200'
      const grossAmount = '999000.00'
      const signature = generateSignature(testPayment.id, statusCode, grossAmount)

      const createPayload = () =>
        new NextRequest('http://localhost:3000/api/midtrans/notification', {
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
          body: JSON.stringify({
            gross_amount: grossAmount,
            order_id: testPayment.id,
            payment_type: 'bank_transfer',
            signature_key: signature,
            status_code: statusCode,
            transaction_id: 'midtrans-dup-ref',
            transaction_status: 'settlement',
          }),
        })

      // First webhook call
      const res1 = await notificationHandler(createPayload())
      expect(res1.status).toBe(200)

      const [paymentAfterFirst] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, testPayment.id))
      const [tenantAfterFirst] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, testTenant.id))

      // Second webhook call (duplicate)
      const res2 = await notificationHandler(createPayload())
      expect(res2.status).toBe(200)

      const [paymentAfterSecond] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, testPayment.id))
      const [tenantAfterSecond] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, testTenant.id))

      expect(paymentAfterSecond.status).toBe('paid')
      expect(tenantAfterSecond.status).toBe('published')
      expect(tenantAfterSecond.siteActiveUntil).toBeNull()
      expect(paymentAfterSecond.paidAt?.toISOString()).toBe(paymentAfterFirst.paidAt?.toISOString())
      expect(tenantAfterSecond.domainActiveUntil?.toISOString()).toBe(
        tenantAfterFirst.domainActiveUntil?.toISOString(),
      )
    })
    it('marks payment expired or failed without publishing tenant on expire and cancel statuses', async () => {
      for (const [transactionStatus, expectedStatus] of [
        ['expire', 'expired'],
        ['cancel', 'failed'],
        ['deny', 'failed'],
      ] as const) {
        const fixture = await createTestTenant({
          name: `Warung ${transactionStatus}`,
          category: 'Cafe & Coffee Shop',
          packageTier: null,
          status: 'draft',
        })
        activeFixtures.push(fixture)
        const testTenant = fixture.tenant

        const [testPayment] = await db
          .insert(subscriptionPayments)
          .values({
            amount: 299000,
            organizationId: testTenant.id,
            snapshotTier: 'instan',
            status: 'pending',
          })
          .returning()

        const statusCode = '200'
        const grossAmount = '299000.00'
        const signature = generateSignature(testPayment.id, statusCode, grossAmount)

        const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
          body: JSON.stringify({
            gross_amount: grossAmount,
            order_id: testPayment.id,
            signature_key: signature,
            status_code: statusCode,
            transaction_id: `midtrans-${transactionStatus}-ref`,
            transaction_status: transactionStatus,
          }),
        })

        const res = await notificationHandler(req)
        expect(res.status).toBe(200)

        const [updatedPayment] = await db
          .select()
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.id, testPayment.id))
        const [updatedTenant] = await db.select().from(tenants).where(eq(tenants.id, testTenant.id))

        expect(updatedPayment.status).toBe(expectedStatus)
        expect(updatedTenant.status).toBe('draft')
        expect(updatedTenant.packageTier).toBeNull()
      }
    })

    it('aborts activation and rolls back cleanly when settled gross_amount does not match order amount', async () => {
      const fixture = await createTestTenant({
        name: 'Warung Tamper Webhook',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const [testOrder] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 299000,
          organizationId: testTenant.id,
          snapshotTier: 'instan',
          status: 'pending',
        })
        .returning()

      const statusCode = '200'
      const tamperedGrossAmount = '1000.00'
      const signature = generateSignature(testOrder.id, statusCode, tamperedGrossAmount)

      const req = new NextRequest('http://localhost:3000/api/midtrans/notification', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          gross_amount: tamperedGrossAmount,
          order_id: testOrder.id,
          payment_type: 'qris',
          signature_key: signature,
          status_code: statusCode,
          transaction_id: 'midtrans-tampered-ref',
          transaction_status: 'settlement',
        }),
      })

      const errorLogSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      let res: Response
      try {
        res = await notificationHandler(req)
      } finally {
        errorLogSpy.mockRestore()
      }
      expect(res.status).toBe(400)
      const data = await res.json()
      expect(data).toEqual({ error: 'Payment amount mismatch' })
      const [unchangedOrder] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, testOrder.id))
      const [unchangedTenant] = await db.select().from(tenants).where(eq(tenants.id, testTenant.id))

      expect(unchangedOrder.status).toBe('pending')
      expect(unchangedOrder.paidAt).toBeNull()
      expect(unchangedTenant.status).toBe('draft')
      expect(unchangedTenant.packageTier).toBeNull()
    })

    it('delivers signed webhook notifications without IP rate limiting even when Upstash Redis is configured', async () => {
      const UPSTASH_URL = 'https://mock-webhook-redis.upstash.io'
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'mock-webhook-token')

      let upstashCalled = false
      server.use(
        http.post(`${UPSTASH_URL}/*`, () => {
          upstashCalled = true
          return HttpResponse.json([{ result: [-1, 10] }])
        }),
      )

      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Webhook Unthrottled',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      const [testOrder] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 299_000,
          organizationId: fixture.tenant.id,
          snapshotTier: 'instan',
          status: 'pending',
        })
        .returning()

      const statusCode = '200'
      const grossAmount = '299000.00'
      const signature = generateSignature(testOrder.id, statusCode, grossAmount)

      for (let i = 0; i < 35; i++) {
        const res = await notificationHandler(
          new NextRequest('http://localhost:3000/api/midtrans/notification', {
            method: 'POST',
            body: JSON.stringify({
              gross_amount: grossAmount,
              order_id: testOrder.id,
              payment_type: 'qris',
              signature_key: signature,
              status_code: statusCode,
              transaction_id: 'midtrans-unthrottled-ref',
              transaction_status: 'settlement',
            }),
            headers: {
              'Content-Type': 'application/json',
              'x-real-ip': '203.0.113.200',
            },
          }),
        )
        expect(res.status).toBe(200)
      }

      expect(upstashCalled).toBe(false)
    })
  })

  describe('3. Checkout Settlement Polling and Verification (/api/checkout/verify)', () => {
    it('returns 401 on GET and POST when unauthenticated', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
      const getRes = await verifyGetHandler(
        new NextRequest(
          'http://localhost:3000/api/checkout/verify?payment_id=00000000-0000-4000-8000-000000000000',
        ),
      )
      expect(getRes.status).toBe(401)
      expect(await getRes.json()).toEqual({ error: 'Unauthorized' })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
      const postRes = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: '00000000-0000-4000-8000-000000000000' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(postRes.status).toBe(401)
      expect(await postRes.json()).toEqual({ error: 'Unauthorized' })
    })

    it('returns 403 on GET and POST when authenticated user has no tenant', async () => {
      const userId = crypto.randomUUID()
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId }))
      const getRes = await verifyGetHandler(
        new NextRequest(
          'http://localhost:3000/api/checkout/verify?payment_id=00000000-0000-4000-8000-000000000000',
        ),
      )
      expect(getRes.status).toBe(403)
      expect(await getRes.json()).toEqual({ error: 'Tenant not found or forbidden' })

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createMerchantSession({ userId }))
      const postRes = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: '00000000-0000-4000-8000-000000000000' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(postRes.status).toBe(403)
      expect(await postRes.json()).toEqual({ error: 'Tenant not found or forbidden' })
    })

    it('returns 400 with fieldErrors on GET when payment_id is missing or invalid UUID', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Verify Query Validation',
        category: 'Cafe & Coffee Shop',
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      for (const query of ['', '?payment_id=not-a-uuid', '?order_id=not-a-uuid']) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const res = await verifyGetHandler(
          new NextRequest(`http://localhost:3000/api/checkout/verify${query}`),
        )
        expect(res.status).toBe(400)
        const data = await res.json()
        expect(data.error).toBeDefined()
        expect(data.fieldErrors).toBeDefined()
      }
    })

    it('returns 400 on POST when JSON is malformed, paymentId is invalid, or extra keys are passed', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Verify Post Validation',
        category: 'Cafe & Coffee Shop',
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )
      const badJsonRes = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: '{bad-json',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(badJsonRes.status).toBe(400)
      expect(await badJsonRes.json()).toEqual({ error: 'Invalid JSON request body' })

      for (const payload of [
        {},
        { paymentId: 'not-a-uuid' },
        { order_id: '00000000-0000-4000-8000-000000000000' },
        { extraField: 'unexpected', paymentId: '00000000-0000-4000-8000-000000000000' },
        { paymentId: '00000000-0000-4000-8000-000000000000', slug: 'some-slug' },
        {
          payment_method: 'qris',
          paymentId: '00000000-0000-4000-8000-000000000000',
        },
      ]) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const res = await verifyPostHandler(
          new NextRequest('http://localhost:3000/api/checkout/verify', {
            body: JSON.stringify(payload),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res.status).toBe(400)
        const data = await res.json()
        expect(data.error).toBeDefined()
        expect(data.fieldErrors).toBeDefined()
      }
    })

    it('returns 404 when polled payment does not exist', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Missing Payment',
        category: 'Cafe & Coffee Shop',
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )

      const req = new NextRequest(
        'http://localhost:3000/api/checkout/verify?payment_id=00000000-0000-4000-8000-000000000000',
      )
      const res = await verifyGetHandler(req)
      expect(res.status).toBe(404)
    })

    it('returns 404 on GET and POST when payment belongs to another tenant', async () => {
      const ownerUserId = crypto.randomUUID()
      const otherUserId = crypto.randomUUID()
      const ownerFixture = await createTestTenant({
        name: 'Owner Store',
        category: 'Cafe & Coffee Shop',
        status: 'draft',
        userId: ownerUserId,
      })
      const otherFixture = await createTestTenant({
        name: 'Other Store',
        category: 'Cafe & Coffee Shop',
        status: 'draft',
        userId: otherUserId,
      })
      activeFixtures.push(ownerFixture, otherFixture)

      const [ownerPayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 299000,
          organizationId: ownerFixture.tenant.id,
          snapshotTier: 'instan',
          status: 'pending',
        })
        .returning()

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: otherFixture.tenant.id,
          userId: otherUserId,
        }),
      )
      const getRes = await verifyGetHandler(
        new NextRequest(`http://localhost:3000/api/checkout/verify?payment_id=${ownerPayment.id}`),
      )
      expect(getRes.status).toBe(404)

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: otherFixture.tenant.id,
          userId: otherUserId,
        }),
      )
      const postRes = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: ownerPayment.id }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(postRes.status).toBe(404)
    })

    it('returns payment status via GET polling using ?payment_id= and ?order_id= query alias', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Polling Test',
        category: 'Cafe & Coffee Shop',
        packageTier: 'pro_basic',
        status: 'published',
        userId,
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const [paidPayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 999000,
          organizationId: testTenant.id,
          paidAt: new Date(),
          paymentGatewayRef: 'midtrans-paid-ref-1',
          paymentMethod: 'qris',
          snapshotTier: 'pro_basic',
          status: 'paid',
        })
        .returning()

      const [pendingPayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 1461000,
          fromTier: 'pro_basic',
          organizationId: testTenant.id,
          paymentKind: 'upgrade',
          snapshotTier: 'pro_advanced',
          status: 'pending',
        })
        .returning()

      for (const queryParam of [`payment_id=${paidPayment.id}`, `order_id=${paidPayment.id}`]) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
        )
        const res = await verifyGetHandler(
          new NextRequest(`http://localhost:3000/api/checkout/verify?${queryParam}`),
        )
        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({
          alreadyPaid: true,
          paymentGatewayRef: 'midtrans-paid-ref-1',
          paymentId: paidPayment.id,
          paymentMethod: 'qris',
          status: 'paid',
          success: true,
          tier: 'pro_basic',
        })
      }

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
      )
      const pendingRes = await verifyGetHandler(
        new NextRequest(
          `http://localhost:3000/api/checkout/verify?payment_id=${pendingPayment.id}`,
        ),
      )
      expect(pendingRes.status).toBe(200)
      expect(await pendingRes.json()).toEqual({
        alreadyPaid: false,
        paymentGatewayRef: null,
        paymentId: pendingPayment.id,
        paymentMethod: null,
        status: 'pending',
        success: false,
        tier: 'pro_advanced',
      })
    })

    it('returns 400 and rolls back when Midtrans status gross_amount mismatches or is missing', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Post Verify Mismatch',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const [testPayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 299000,
          organizationId: testTenant.id,
          snapshotTier: 'instan',
          status: 'pending',
        })
        .returning()

      server.use(
        http.get(
          /^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/,
          ({ params }) => {
            const orderId = (params.orderId ?? params[0]) as string
            return HttpResponse.json({
              fraud_status: 'accept',
              gross_amount: '1000.00',
              order_id: orderId,
              payment_type: 'gopay',
              status_code: '200',
              transaction_id: 'midtrans-tampered-verify',
              transaction_status: 'settlement',
            })
          },
        ),
      )

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
      )
      const mismatchRes = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: testPayment.id }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(mismatchRes.status).toBe(400)
      expect(await mismatchRes.json()).toEqual({ error: 'Payment amount mismatch' })

      const [paymentAfterMismatch] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, testPayment.id))
      const [tenantAfterMismatch] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, testTenant.id))
      expect(paymentAfterMismatch.status).toBe('pending')
      expect(tenantAfterMismatch.status).toBe('draft')
      expect(tenantAfterMismatch.packageTier).toBeNull()

      server.use(
        http.get(
          /^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/,
          ({ params }) => {
            const orderId = (params.orderId ?? params[0]) as string
            return HttpResponse.json({
              fraud_status: 'accept',
              order_id: orderId,
              payment_type: 'gopay',
              status_code: '200',
              transaction_id: 'midtrans-missing-amount',
              transaction_status: 'settlement',
            })
          },
        ),
      )

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
      )
      const missingRes = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: testPayment.id }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(missingRes.status).toBe(400)
      expect(await missingRes.json()).toEqual({ error: 'Payment amount mismatch' })

      const [paymentAfterMissing] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, testPayment.id))
      expect(paymentAfterMissing.status).toBe('pending')
    })

    it('verifies pending payment via POST, querying Midtrans status and activating lifetime tenant', async () => {
      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Post Verify',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const [testPayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 299000,
          organizationId: testTenant.id,
          snapshotTier: 'instan',
          status: 'pending',
        })
        .returning()

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
      )
      const req = new NextRequest('http://localhost:3000/api/checkout/verify', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          paymentId: testPayment.id,
        }),
      })

      const res = await verifyPostHandler(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body).toMatchObject({
        alreadyPaid: false,
        paymentId: testPayment.id,
        paymentMethod: 'gopay',
        status: 'paid',
        success: true,
        tenantId: testTenant.id,
        tenantSlug: testTenant.slug,
        tier: 'instan',
      })

      const [updatedPayment] = await db
        .select()
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.id, testPayment.id))
      const [updatedTenant] = await db.select().from(tenants).where(eq(tenants.id, testTenant.id))

      expect(updatedPayment.status).toBe('paid')
      expect(updatedPayment.paymentMethod).toBe('gopay')
      expect(updatedTenant.status).toBe('published')
      expect(updatedTenant.packageTier).toBe('instan')
      expect(updatedTenant.siteActiveUntil).toBeNull()
    })

    it('exports maxDuration = 30, retries Status GET up to maxRetries: 2, and handles 404, 407, 5xx, and timeouts safely', async () => {
      expect(verifyMaxDuration).toBe(30)

      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Verify Resilience',
        category: 'Cafe & Coffee Shop',
        packageTier: null,
        status: 'draft',
        userId,
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const [pendingPayment] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 299000,
          organizationId: testTenant.id,
          snapshotTier: 'instan',
          status: 'pending',
        })
        .returning()

      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const randSpy = vi.spyOn(Math, 'random').mockReturnValue(0)
      try {
        // 1. Status 404 (uninitiated in Midtrans) -> keeps pending and returns non-paid pending state
        server.use(
          http.get(/^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/, () => {
            return HttpResponse.json({
              status_code: '404',
              status_message: "Transaction doesn't exist.",
            })
          }),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
        )
        const res404 = await verifyPostHandler(
          new NextRequest('http://localhost:3000/api/checkout/verify', {
            body: JSON.stringify({ paymentId: pendingPayment.id }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res404.status).toBe(400)
        expect(await res404.json()).toMatchObject({
          paymentId: pendingPayment.id,
          status: 'pending',
          success: false,
        })

        // 2. Status 5xx (exhausts maxRetries: 2 = 3 attempts) -> returns sanitized 502
        let attempts503 = 0
        server.use(
          http.get(/^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/, () => {
            attempts503 += 1
            return HttpResponse.json({ status_message: 'raw-midtrans-503' }, { status: 503 })
          }),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
        )
        const res502 = await verifyPostHandler(
          new NextRequest('http://localhost:3000/api/checkout/verify', {
            body: JSON.stringify({ paymentId: pendingPayment.id }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res502.status).toBe(502)
        const body502 = (await res502.json()) as { error: string }
        expect(body502.error).not.toContain('raw-midtrans-503')
        expect(attempts503).toBe(3)
        // 3. Status timeout -> returns sanitized 504
        const origAbortTimeout = AbortSignal.timeout.bind(AbortSignal)
        const timeoutSpy = vi
          .spyOn(AbortSignal, 'timeout')
          .mockImplementation(() => origAbortTimeout(20))
        try {
          server.use(
            http.get(
              /^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/,
              async () => {
                await delay(200)
                return HttpResponse.json({
                  order_id: pendingPayment.id,
                  status_code: '200',
                  transaction_status: 'settlement',
                })
              },
            ),
          )
          vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
            createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
          )
          const res504 = await verifyPostHandler(
            new NextRequest('http://localhost:3000/api/checkout/verify', {
              body: JSON.stringify({ paymentId: pendingPayment.id }),
              headers: { 'Content-Type': 'application/json' },
              method: 'POST',
            }),
          )
          expect(res504.status).toBe(504)
        } finally {
          timeoutSpy.mockRestore()
        }
        // 4. Status 407 (expired) -> marks payment row expired and returns expired state
        server.use(
          http.get(/^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/, () => {
            return HttpResponse.json({
              status_code: '407',
              status_message: 'Transaction has expired',
            })
          }),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
        )
        const res407 = await verifyPostHandler(
          new NextRequest('http://localhost:3000/api/checkout/verify', {
            body: JSON.stringify({ paymentId: pendingPayment.id }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res407.status).toBe(400)
        expect(await res407.json()).toMatchObject({
          paymentId: pendingPayment.id,
          status: 'expired',
          success: false,
        })
        const [expiredPayment] = await db
          .select()
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.id, pendingPayment.id))
        expect(expiredPayment.status).toBe('expired')

        // 5. Status GET recovers after 2x 503 retries and activates a pending payment
        const [retryPayment] = await db
          .insert(subscriptionPayments)
          .values({
            amount: 299000,
            organizationId: testTenant.id,
            snapshotTier: 'instan',
            status: 'pending',
          })
          .returning()

        let recoveryAttempts = 0
        server.use(
          http.get(
            /^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/,
            ({ params }) => {
              recoveryAttempts += 1
              if (recoveryAttempts <= 2) {
                return HttpResponse.json({ status_message: 'busy' }, { status: 503 })
              }
              const orderId = (params.orderId ?? params[0]) as string
              return HttpResponse.json({
                fraud_status: 'accept',
                gross_amount: '299000.00',
                order_id: orderId,
                payment_type: 'gopay',
                status_code: '200',
                transaction_id: 'midtrans-recovered-tx',
                transaction_status: 'settlement',
              })
            },
          ),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
        )
        const resRecovered = await verifyPostHandler(
          new NextRequest('http://localhost:3000/api/checkout/verify', {
            body: JSON.stringify({ paymentId: retryPayment.id }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(resRecovered.status).toBe(200)
        expect(await resRecovered.json()).toMatchObject({
          paymentId: retryPayment.id,
          status: 'paid',
          success: true,
        })
        expect(recoveryAttempts).toBe(3)
      } finally {
        randSpy.mockRestore()
        errSpy.mockRestore()
      }
    })

    it('enforces 30 req / 60s per-tenant slidingWindow on POST via Upstash REST with Retry-After on 429 and fails open on Redis outage', async () => {
      const UPSTASH_URL = 'https://mock-verify-redis.upstash.io'
      const UPSTASH_TOKEN = 'mock-verify-token'
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)

      const userId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Toko Rate Limit Verify',
        category: 'Cafe & Coffee Shop',
        packageTier: 'instan',
        status: 'published',
        userId,
      })
      activeFixtures.push(fixture)

      const [paidOrder] = await db
        .insert(subscriptionPayments)
        .values({
          amount: 299_000,
          organizationId: fixture.tenant.id,
          paidAt: new Date(),
          paymentGatewayRef: 'midtrans-verify-rl-1',
          paymentMethod: 'qris',
          snapshotTier: 'instan',
          status: 'paid',
        })
        .returning()

      const counters = new Map<string, number>()
      server.use(
        http.post(`${UPSTASH_URL}/pipeline`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(`Bearer ${UPSTASH_TOKEN}`)
          const commands = (await request.json()) as Array<Array<string | number>>
          const results = commands.map(cmd => {
            const key = String(cmd[3] ?? 'default')
            const limit = Number(cmd[5] ?? 30)
            const next = (counters.get(key) ?? 0) + 1
            counters.set(key, next)
            return { result: [limit - next, limit] }
          })
          return HttpResponse.json(results)
        }),
      )

      for (let i = 0; i < 30; i++) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
        )
        const res = await verifyPostHandler(
          new NextRequest('http://localhost:3000/api/checkout/verify', {
            body: JSON.stringify({ paymentId: paidOrder.id }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(res.status).toBe(200)
      }

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )
      const blockedRes = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: paidOrder.id }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(blockedRes.status).toBe(429)
      expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
      expect(await blockedRes.json()).toEqual({ error: 'Too Many Requests' })

      // Fail open on Redis 500 and timeout
      let upstashErrorCalls = 0
      server.use(
        http.post(`${UPSTASH_URL}/*`, () => {
          upstashErrorCalls += 1
          return HttpResponse.json({ error: 'Redis down' }, { status: 500 })
        }),
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )
      const res500 = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: paidOrder.id }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res500.status).toBe(200)
      expect(upstashErrorCalls).toBeGreaterThanOrEqual(1)

      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          await delay(1_250)
          return HttpResponse.json([{ result: [29, 30] }])
        }),
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ activeOrganizationId: fixture.tenant.id, userId }),
      )
      const resTimeout = await verifyPostHandler(
        new NextRequest('http://localhost:3000/api/checkout/verify', {
          body: JSON.stringify({ paymentId: paidOrder.id }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(resTimeout.status).toBe(200)
    })
  })

  describe('4. Storefront Rendering for Paid, Published Websites', () => {
    it('renders published lifetime tenant (siteActiveUntil: null) without trial lockouts or expired banners', async () => {
      const fixture = await createTestTenant({
        name: 'Resto Sukses Lifetime',
        category: 'Cafe & Coffee Shop',
        packageTier: 'instan',
        siteActiveUntil: null,
        status: 'published',
        theme: {
          fbType: 'DINE_IN',
          layoutId: 'roast-craft',
        },
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const renderedPage = await SitePage({
        params: Promise.resolve({ slug: testTenant.slug }),
      })

      const markup = renderToStaticMarkup(renderedPage)
      expect(markup).toContain('Resto Sukses Lifetime')
      expect(markup).not.toContain('Masa Pembaruan Layanan')
    })

    it('renders ExpiredSiteScreen on SitePage when paid website siteActiveUntil has passed', async () => {
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000)
      const fixture = await createTestTenant({
        name: 'Resto Kadaluarsa',
        category: 'Cafe & Coffee Shop',
        packageTier: 'instan',
        siteActiveUntil: pastDate,
        status: 'published',
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant

      const renderedPage = await SitePage({
        params: Promise.resolve({ slug: testTenant.slug }),
      })

      const markup = renderToStaticMarkup(renderedPage)
      expect(markup).toContain('Resto Kadaluarsa')
      expect(markup).toContain('Masa Pembaruan Layanan')
    })

    it('redirects custom domain when domainActiveUntil has passed while keeping <slug>.meracikweb.id live', async () => {
      const pastDomainDate = new Date(Date.now() - 24 * 60 * 60 * 1000)
      const customDomain = `expired-${crypto.randomUUID().slice(0, 8)}.com`
      const fixture = await createTestTenant({
        name: 'Resto Domain Kadaluarsa',
        category: 'Cafe & Coffee Shop',
        customDomain,
        domainActiveUntil: pastDomainDate,
        packageTier: 'pro_basic',
        siteActiveUntil: null,
        status: 'published',
      })
      activeFixtures.push(fixture)
      const testTenant = fixture.tenant
      const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN

      await expect(
        SitePage({
          params: Promise.resolve({ slug: customDomain }),
        }),
      ).rejects.toThrow(`NEXT_REDIRECT:https://${testTenant.slug}.${baseDomain}`)

      const subdomainPage = await SitePage({
        params: Promise.resolve({ slug: testTenant.slug }),
      })
      const markup = renderToStaticMarkup(subdomainPage)
      expect(markup).toContain('Resto Domain Kadaluarsa')
      expect(markup).not.toContain('Masa Pembaruan Layanan')
    })

    it('transitions draft tenant from checkout through settlement verification to published status with domainActiveUntil for growth/scale and renders /site/[slug] live', async () => {
      for (const [tier, expectedAmount] of [
        ['pro_basic', 999000],
        ['pro_advanced', 2490000],
      ] as const) {
        const userId = crypto.randomUUID()
        const fixture = await createTestTenant({
          name: `Draft Launch ${tier}`,
          category: 'Cafe & Coffee Shop',
          packageTier: null,
          siteActiveUntil: null,
          status: 'draft',
          userId,
        })
        activeFixtures.push(fixture)
        const testTenant = fixture.tenant

        await expect(
          SitePage({
            params: Promise.resolve({ slug: testTenant.slug }),
          }),
        ).rejects.toThrow('NEXT_NOT_FOUND')

        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
        )
        const checkoutRes = await checkoutHandler(
          new NextRequest('http://localhost:3000/api/checkout', {
            body: JSON.stringify({ packageTier: tier }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(checkoutRes.status).toBe(200)
        const checkoutData = (await checkoutRes.json()) as {
          amount: number
          paymentId: string
          token: string
        }
        expect(checkoutData.amount).toBe(expectedAmount)

        server.use(
          http.get(
            /^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/,
            ({ params }) => {
              const orderId = (params.orderId ?? params[0]) as string
              return HttpResponse.json({
                fraud_status: 'accept',
                gross_amount: `${expectedAmount}.00`,
                order_id: orderId,
                payment_type: 'qris',
                signature_key: 'mock-signature-key',
                status_code: '200',
                status_message: 'Success, transaction found',
                transaction_id: `midtrans-launch-${tier}`,
                transaction_status: 'settlement',
                transaction_time: '2026-12-06 10:00:00',
              })
            },
          ),
        )

        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ activeOrganizationId: testTenant.id, userId }),
        )
        const verifyRes = await verifyPostHandler(
          new NextRequest('http://localhost:3000/api/checkout/verify', {
            body: JSON.stringify({ paymentId: checkoutData.paymentId }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        expect(verifyRes.status).toBe(200)
        expect(await verifyRes.json()).toMatchObject({
          paymentId: checkoutData.paymentId,
          status: 'paid',
          success: true,
          tenantSlug: testTenant.slug,
          tier,
        })

        const [activatedTenant] = await db
          .select()
          .from(tenants)
          .where(eq(tenants.id, testTenant.id))
        expect(activatedTenant.status).toBe('published')
        expect(activatedTenant.packageTier).toBe(tier)
        // Pro Advanced is annual; Instan and Pro Basic keep the website forever.
        expect(activatedTenant.siteActiveUntil === null).toBe(tier !== 'pro_advanced')
        expect(activatedTenant.domainActiveUntil).not.toBeNull()
        const domainDays =
          (new Date(activatedTenant.domainActiveUntil!).getTime() - Date.now()) /
          (1000 * 60 * 60 * 24)
        expect(domainDays).toBeGreaterThan(364)
        expect(domainDays).toBeLessThanOrEqual(366)

        const renderedPage = await SitePage({
          params: Promise.resolve({ slug: testTenant.slug }),
        })
        const markup = renderToStaticMarkup(renderedPage)
        expect(markup).toContain(`Draft Launch ${tier}`)
        expect(markup).not.toContain('Masa Pembaruan Layanan')
      }
    })
  })
})
