import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { organization, user } from '@/db/schema/auth'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { activateSubscriptionPayment, sendInvoiceEmail } from '@/features/billing/server'
import { resend } from '@/lib/email/resend'

import { createTestTenant } from '../../fixtures/tenant-fixture'

describe('sendInvoiceEmail (integration)', () => {
  const activeFixtures: TestTenantFixture[] = []
  const insertedUserIds: string[] = []

  afterEach(async () => {
    vi.restoreAllMocks()
    for (const fixture of activeFixtures) {
      await fixture.cleanup()
    }
    activeFixtures.length = 0
    for (const userId of insertedUserIds) {
      await db.delete(user).where(eq(user.id, userId))
    }
    insertedUserIds.length = 0
  })
  it('resolves recipient email from public.user using a Better Auth text ID', async () => {
    const userId = 'user_better_auth_123'
    const email = `merchant-${crypto.randomUUID()}@example.com`

    await db.insert(user).values({
      id: userId,
      name: 'Merchant Better Auth',
      email,
      emailVerified: true,
    })
    insertedUserIds.push(userId)

    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_integration_1' },
      error: null,
      headers: null,
    })

    const result = await sendInvoiceEmail({
      amount: 299000,
      businessName: 'Warung Maju',
      orderId: 'ORD-BA-123',
      packageTier: 'instan',
      paidAt: new Date('2026-11-30T07:00:00.000Z'),
      paymentMethod: 'BCA VA',
      slug: 'warung-maju',
      userId,
    })

    expect(sendSpy).toHaveBeenCalledOnce()
    expect(sendSpy.mock.calls[0]?.[1]).toEqual({ idempotencyKey: 'invoice/ORD-BA-123' })
    const sentPayload = sendSpy.mock.calls[0]?.[0]
    expect(sentPayload).toMatchObject({
      from: 'MeracikWeb <noreply@meracikweb.id>',
      subject: '[Lunas] Bukti Pembayaran Website Warung Maju (ORD-BA-123)',
      to: email,
    })
    expect('html' in sentPayload! ? sentPayload.html : '').toContain('Rp 299.000')
    expect('html' in sentPayload! ? sentPayload.html : '').toContain('Paket Template Instan')
    expect(result).toEqual({
      data: { id: 'email_integration_1' },
      error: null,
      headers: null,
    })
  })

  it('returns null gracefully without sending when user does not exist in public.user', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send')
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    const result = await sendInvoiceEmail({
      amount: 999000,
      businessName: 'Ghost Store',
      orderId: 'ORD-MISSING-404',
      packageTier: 'pro_basic',
      slug: 'ghost-store',
      userId: 'user_missing_non_uuid_999',
    })

    expect(result).toBeNull()
    expect(sendSpy).not.toHaveBeenCalled()
  })

  it('sends localized English invoice email when locale is en', async () => {
    const userId = `user_en_${crypto.randomUUID()}`
    const email = `merchant-en-${crypto.randomUUID()}@example.com`

    await db.insert(user).values({
      id: userId,
      name: 'English Merchant',
      email,
      emailVerified: true,
    })
    insertedUserIds.push(userId)

    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_integration_en_1' },
      error: null,
      headers: null,
    })

    const result = await sendInvoiceEmail({
      amount: 999000,
      businessName: 'Roast Craft',
      locale: 'en',
      orderId: 'ORD-EN-123',
      packageTier: 'pro_basic',
      paidAt: new Date('2026-03-15T17:30:00.000Z'),
      paymentMethod: 'QRIS',
      slug: 'roast-craft',
      userId,
    })

    expect(sendSpy).toHaveBeenCalledOnce()
    expect(sendSpy.mock.calls[0]?.[1]).toEqual({ idempotencyKey: 'invoice/ORD-EN-123' })
    const sentPayload = sendSpy.mock.calls[0]?.[0]
    expect(sentPayload).toMatchObject({
      from: 'MeracikWeb <noreply@meracikweb.id>',
      subject: '[Paid] Payment Receipt for Roast Craft (ORD-EN-123)',
      to: email,
    })
    const html = 'html' in sentPayload! ? (sentPayload.html ?? '') : ''
    expect(html).toContain('Pro Basic Tier')
    expect(html).toContain('Rp 999.000')
    expect(html).toContain('March 16, 2026')
    expect(html).toContain('00:30 WIB')
    expect(result).toEqual({
      data: { id: 'email_integration_en_1' },
      error: null,
      headers: null,
    })
  })

  it('handles Resend rejection and error responses non-fatally by returning null', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(resend.emails, 'send').mockRejectedValueOnce(new Error('Resend API unavailable'))

    const rejectedResult = await sendInvoiceEmail({
      amount: 299000,
      businessName: 'Resend Down Store',
      locale: 'id',
      orderId: 'ORD-ERR-1',
      packageTier: 'instan',
      slug: 'resend-down',
      toEmail: 'owner@example.com',
    })

    expect(rejectedResult).toBeNull()
    expect(errorSpy).toHaveBeenCalled()

    vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
      data: null,
      error: { name: 'validation_error', message: 'Invalid API key', statusCode: 403 },
      headers: null,
    })

    const apiErrorResult = await sendInvoiceEmail({
      amount: 299000,
      businessName: 'Resend Error Store',
      locale: 'en',
      orderId: 'ORD-ERR-2',
      packageTier: 'instan',
      slug: 'resend-error',
      toEmail: 'owner@example.com',
    })

    expect(apiErrorResult).toBeNull()
  })

  it('rejects invalid non-DNS-label tenant slugs non-fatally without calling Resend', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const sendSpy = vi.spyOn(resend.emails, 'send')

    const result = await sendInvoiceEmail({
      amount: 299000,
      businessName: 'Injected Slug Store',
      locale: 'id',
      orderId: 'ORD-SLUG-ERR-1',
      packageTier: 'instan',
      slug: 'evil.com#@',
      toEmail: 'owner@example.com',
    })

    expect(result).toBeNull()
    expect(sendSpy).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalled()
  })

  it('dispatches invoice email in Tenant.defaultLocale during activateSubscriptionPayment without failing activation on email error', async () => {
    for (const locale of ['en', 'id'] as const) {
      const userId = `user_activate_${locale}_${crypto.randomUUID()}`
      const email = `merchant-${locale}-${crypto.randomUUID()}@example.com`

      await db.insert(user).values({
        id: userId,
        name: `Merchant ${locale.toUpperCase()}`,
        email,
        emailVerified: true,
      })
      insertedUserIds.push(userId)

      const fixture = await createTestTenant({
        name: `Tenant ${locale.toUpperCase()}`,
        defaultLocale: locale,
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
          paymentKind: 'activation',
          snapshotTier: 'instan',
          status: 'pending',
          userId,
        })
        .returning()

      const sendSpy = vi.spyOn(resend.emails, 'send')
      sendSpy.mockClear()
      sendSpy.mockResolvedValueOnce({
        data: { id: `email_activate_${locale}` },
        error: null,
        headers: null,
      })

      const activation = await activateSubscriptionPayment({
        grossAmount: 299000,
        paymentGatewayRef: `gw_${locale}`,
        paymentId: payment.id,
        paymentMethod: 'qris',
      })

      expect(activation.alreadyPaid).toBe(false)
      expect(activation.tenant.status).toBe('published')
      expect(activation.tenant.packageTier).toBe('instan')
      expect(sendSpy).toHaveBeenCalledOnce()
      expect(sendSpy.mock.calls[0]?.[1]).toEqual({ idempotencyKey: `invoice/${payment.id}` })

      const sentPayload = sendSpy.mock.calls[0]?.[0]
      expect(sentPayload?.to).toBe(email)
      const expectedSubject =
        locale === 'en'
          ? `[Paid] Payment Receipt for Tenant EN (${payment.id})`
          : `[Lunas] Bukti Pembayaran Website Tenant ID (${payment.id})`
      const expectedTierLabel = locale === 'en' ? 'Instant Template Tier' : 'Paket Template Instan'
      expect(sentPayload?.subject).toBe(expectedSubject)
      expect('html' in sentPayload! ? sentPayload.html : '').toContain(expectedTierLabel)
    }

    // Also verify activation succeeds when Resend rejects
    const userId = `user_activate_fail_${crypto.randomUUID()}`
    await db.insert(user).values({
      id: userId,
      name: 'Merchant Fail Safe',
      email: `failsafe-${crypto.randomUUID()}@example.com`,
      emailVerified: true,
    })
    insertedUserIds.push(userId)

    const fixture = await createTestTenant({
      name: 'Fail Safe Store',
      defaultLocale: 'en',
      packageTier: null,
      status: 'draft',
      userId,
    })
    activeFixtures.push(fixture)

    const [payment] = await db
      .insert(subscriptionPayments)
      .values({
        amount: 999000,
        organizationId: fixture.tenantId,
        paymentKind: 'activation',
        snapshotTier: 'pro_basic',
        status: 'pending',
        userId,
      })
      .returning()

    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(resend.emails, 'send').mockRejectedValueOnce(new Error('SMTP timeout'))

    const activation = await activateSubscriptionPayment({
      grossAmount: 999000,
      paymentId: payment.id,
      paymentMethod: 'bca_va',
    })

    expect(activation.payment.status).toBe('paid')
    const [persistedTenant] = await db
      .select()
      .from(organization)
      .where(eq(organization.id, fixture.tenantId))
    expect(persistedTenant?.status).toBe('published')
    expect(persistedTenant?.packageTier).toBe('pro_basic')
  })
})
