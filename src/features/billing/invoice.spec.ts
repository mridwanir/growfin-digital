import { afterEach, describe, expect, it, vi } from 'vitest'

import { resend } from '@/lib/email/resend'

import { sendInvoiceEmail } from './invoice'

vi.mock('server-only', () => ({}))

describe('sendInvoiceEmail (unit)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('dispatches formatted invoice email when toEmail is provided directly', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_direct_1' },
      error: null,
      headers: null,
    })
    const resolveUserEmail = vi.fn(async () => 'should-not-be-used@example.com')

    const result = await sendInvoiceEmail(
      {
        amount: 299000,
        businessName: 'Kopi Kenangan',
        orderId: 'ORD-001',
        packageTier: 'instant',
        paidAt: new Date('2026-11-30T05:30:00.000Z'),
        paymentMethod: 'QRIS',
        slug: 'kopi-kenangan',
        toEmail: 'owner@kopikenangan.id',
        userId: 'user_better_auth_123',
      },
      { resolveUserEmail },
    )

    expect(resolveUserEmail).not.toHaveBeenCalled()
    expect(sendSpy).toHaveBeenCalledOnce()

    const payload = sendSpy.mock.calls[0]?.[0]
    expect(payload).toBeDefined()
    expect(payload).toMatchObject({
      from: 'MeracikWeb Billing <noreply@growfin.my.id>',
      subject: '[Lunas] Bukti Pembayaran Website Kopi Kenangan (ORD-001)',
      to: 'owner@kopikenangan.id',
    })
    expect('html' in payload! ? payload.html : '').toContain('Rp 299.000')
    expect('html' in payload! ? payload.html : '').toContain('Paket Instan')
    expect('html' in payload! ? payload.html : '').toContain('QRIS')
    expect('html' in payload! ? payload.html : '').toContain('WIB')
    expect('html' in payload! ? payload.html : '').toContain('https://kopi-kenangan.')
    expect(result).toEqual({
      data: { id: 'email_direct_1' },
      error: null,
      headers: null,
    })
  })

  it('resolves recipient email via lookup adapter when toEmail is omitted', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_lookup_1' },
      error: null,
      headers: null,
    })
    const resolveUserEmail = vi.fn(async (userId: string) =>
      userId === 'user_better_auth_123' ? 'merchant@meracikweb.id' : null,
    )

    const result = await sendInvoiceEmail(
      {
        amount: 999000,
        businessName: 'Bakmi Jaya',
        orderId: 'ORD-002',
        packageTier: 'pro',
        slug: 'bakmi-jaya',
        userId: 'user_better_auth_123',
      },
      { resolveUserEmail },
    )

    expect(resolveUserEmail).toHaveBeenCalledWith('user_better_auth_123')
    expect(sendSpy).toHaveBeenCalledOnce()

    const payload = sendSpy.mock.calls[0]?.[0]
    expect(payload).toMatchObject({
      to: 'merchant@meracikweb.id',
    })
    expect('html' in payload! ? payload.html : '').toContain('Rp 999.000')
    expect('html' in payload! ? payload.html : '').toContain('Paket Pro')
    expect('html' in payload! ? payload.html : '').toContain('Online Payment')
    expect(result).toEqual({
      data: { id: 'email_lookup_1' },
      error: null,
      headers: null,
    })
  })

  it('maps pro_custom, enterprise, and unknown package tiers in email content', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_tier_1' },
      error: null,
      headers: null,
    })

    await sendInvoiceEmail({
      amount: 2490000,
      businessName: 'Custom Store',
      orderId: 'ORD-003',
      packageTier: 'pro_custom',
      slug: 'custom-store',
      toEmail: 'a@example.com',
    })
    await sendInvoiceEmail({
      amount: 15000000,
      businessName: 'Enterprise Store',
      orderId: 'ORD-004',
      packageTier: 'enterprise',
      slug: 'ent-store',
      toEmail: 'b@example.com',
    })
    await sendInvoiceEmail({
      amount: 299000,
      businessName: 'Fallback Store',
      orderId: 'ORD-005',
      packageTier: null,
      slug: 'fallback-store',
      toEmail: 'c@example.com',
    })

    expect(sendSpy).toHaveBeenCalledTimes(3)
    const html0 = 'html' in sendSpy.mock.calls[0]![0]! ? sendSpy.mock.calls[0]![0]!.html : ''
    const html1 = 'html' in sendSpy.mock.calls[1]![0]! ? sendSpy.mock.calls[1]![0]!.html : ''
    const html2 = 'html' in sendSpy.mock.calls[2]![0]! ? sendSpy.mock.calls[2]![0]!.html : ''
    expect(html0).toContain('Paket Pro Custom')
    expect(html1).toContain('Paket Enterprise')
    expect(html2).toContain('Langganan Website Growfin')
  })

  it('returns null without sending when recipient lookup returns null or throws', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send')
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const missingResult = await sendInvoiceEmail(
      {
        amount: 299000,
        businessName: 'Missing User Store',
        orderId: 'ORD-006',
        slug: 'missing-user',
        userId: 'user_missing',
      },
      { resolveUserEmail: async () => null },
    )

    const errorResult = await sendInvoiceEmail(
      {
        amount: 299000,
        businessName: 'Lookup Error Store',
        orderId: 'ORD-007',
        slug: 'error-user',
        userId: 'user_error',
      },
      {
        resolveUserEmail: async () => {
          throw new Error('DB connection failed')
        },
      },
    )

    const emptyResult = await sendInvoiceEmail({
      amount: 299000,
      businessName: 'No User Store',
      orderId: 'ORD-008',
      slug: 'no-user',
    })

    expect(missingResult).toBeNull()
    expect(errorResult).toBeNull()
    expect(emptyResult).toBeNull()
    expect(sendSpy).not.toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalled()
  })
})
