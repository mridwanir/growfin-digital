import { afterEach, describe, expect, it, vi } from 'vitest'

import { sendPasswordResetEmail, sendVerificationEmail } from './auth'
import { resend } from './resend'

vi.mock('server-only', () => ({}))

describe('Auth transactional email helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders and sends Indonesian verification email by default', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
      data: { id: 'verify_id_1' },
      error: null,
      headers: null,
    })

    await sendVerificationEmail({
      actionUrl: 'https://meracikweb.id/api/auth/verify-email?token=abc&next=/dashboard',
      locale: 'id',
      to: 'merchant@example.com',
    })

    expect(sendSpy).toHaveBeenCalledOnce()
    const payload = sendSpy.mock.calls[0]?.[0]
    expect(payload).toMatchObject({
      subject: 'Verifikasi alamat email Anda - MeracikWeb',
      to: 'merchant@example.com',
    })
    const html = 'html' in payload! ? (payload.html ?? '') : ''
    expect(html).toContain('Verifikasi Email')
    expect(html).toContain(
      'https://meracikweb.id/api/auth/verify-email?token=abc&amp;next=/dashboard',
    )
    expect(html).toContain('lang="id"')
  })

  it('renders and sends English password reset email when locale is en', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
      data: { id: 'reset_en_1' },
      error: null,
      headers: null,
    })

    await sendPasswordResetEmail({
      actionUrl: 'https://meracikweb.id/reset-password?token=xyz',
      locale: 'en',
      to: 'merchant@example.com',
    })

    expect(sendSpy).toHaveBeenCalledOnce()
    const payload = sendSpy.mock.calls[0]?.[0]
    expect(payload).toMatchObject({
      subject: 'Reset your password - MeracikWeb',
      to: 'merchant@example.com',
    })
    const html = 'html' in payload! ? (payload.html ?? '') : ''
    expect(html).toContain('Reset Password')
    expect(html).toContain('https://meracikweb.id/reset-password?token=xyz')
    expect(html).toContain('lang="en"')
  })

  it('rejects javascript: and data: action URLs before calling Resend', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send')

    await expect(
      sendVerificationEmail({
        actionUrl: 'javascript:alert(1)',
        locale: 'en',
        to: 'merchant@example.com',
      }),
    ).rejects.toThrow()

    await expect(
      sendPasswordResetEmail({
        actionUrl: 'data:text/html,<script>alert(1)</script>',
        locale: 'id',
        to: 'merchant@example.com',
      }),
    ).rejects.toThrow()

    expect(sendSpy).not.toHaveBeenCalled()
  })

  it('propagates Resend { data: null, error } failures instead of dropping them', async () => {
    vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
      data: null,
      error: { name: 'rate_limit_exceeded', message: 'Resend quota exceeded', statusCode: 429 },
      headers: null,
    })

    await expect(
      sendVerificationEmail({
        actionUrl: 'https://meracikweb.id/verify?token=1',
        locale: 'en',
        to: 'merchant@example.com',
      }),
    ).rejects.toThrow('Resend quota exceeded')
  })
})
