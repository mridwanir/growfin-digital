import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { sendInvoiceEmail } from '@/features/billing/server'
import { resend } from '@/lib/email/resend'

describe('sendInvoiceEmail (integration)', () => {
  const insertedUserIds: string[] = []

  afterEach(async () => {
    vi.restoreAllMocks()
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
      packageTier: 'instant',
      paidAt: new Date('2026-11-30T07:00:00.000Z'),
      paymentMethod: 'BCA VA',
      slug: 'warung-maju',
      userId,
    })

    expect(sendSpy).toHaveBeenCalledOnce()
    const sentPayload = sendSpy.mock.calls[0]?.[0]
    expect(sentPayload).toMatchObject({
      from: 'MeracikWeb Billing <noreply@growfin.my.id>',
      subject: '[Lunas] Bukti Pembayaran Website Warung Maju (ORD-BA-123)',
      to: email,
    })
    expect('html' in sentPayload! ? sentPayload.html : '').toContain('Rp 299.000')
    expect('html' in sentPayload! ? sentPayload.html : '').toContain('Paket Instan')
    expect(result).toEqual({
      data: { id: 'email_integration_1' },
      error: null,
      headers: null,
    })
  })

  it('returns null gracefully without sending when user does not exist in public.user', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send')
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const result = await sendInvoiceEmail({
      amount: 999000,
      businessName: 'Ghost Store',
      orderId: 'ORD-MISSING-404',
      packageTier: 'pro',
      slug: 'ghost-store',
      userId: 'user_missing_non_uuid_999',
    })

    expect(result).toBeNull()
    expect(sendSpy).not.toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalledWith(
      '[Invoice Email] No recipient email found for order:',
      'ORD-MISSING-404',
    )
  })
})
