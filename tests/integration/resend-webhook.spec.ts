import { describe, expect, it, vi } from 'vitest'

import { resend, sendMagicLinkEmail, sendOtpEmail } from '@/lib/email/resend'

describe('Resend Email Delivery', () => {
  describe('sendOtpEmail', () => {
    it('sends an Indonesian OTP email by default with MeracikWeb branding and env.EMAIL_FROM', async () => {
      const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'email_123' },
        error: null,
        headers: null,
      })

      const result = await sendOtpEmail({
        code: '123456',
        email: 'merchant@meracikweb.id',
      })

      expect(result).toEqual({ id: 'email_123' })
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: expect.stringContaining('123456'),
          subject: 'Kode verifikasi Anda: 123456 - MeracikWeb',
          to: 'merchant@meracikweb.id',
        }),
      )
      const payload = sendSpy.mock.calls[0]?.[0]
      expect('html' in payload! ? payload.html : '').toContain('MeracikWeb')
    })

    it('sends an English OTP email when locale is en', async () => {
      const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'email_124' },
        error: null,
        headers: null,
      })

      await sendOtpEmail({
        appName: 'MeracikWeb',
        code: '654321',
        email: 'merchant@meracikweb.id',
        locale: 'en',
      })

      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: expect.stringContaining('654321'),
          subject: 'Your verification code: 654321 - MeracikWeb',
          to: 'merchant@meracikweb.id',
        }),
      )
    })
  })

  describe('sendMagicLinkEmail', () => {
    it('sends an Indonesian magic-link email by default with MeracikWeb branding', async () => {
      const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'email_456' },
        error: null,
        headers: null,
      })

      const result = await sendMagicLinkEmail({
        email: 'merchant@meracikweb.id',
        linkUrl: 'https://meracikweb.id/api/auth/verify?token=xyz123',
      })

      expect(result).toEqual({ id: 'email_456' })
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: expect.stringContaining('https://meracikweb.id/api/auth/verify?token=xyz123'),
          subject: 'Tautan masuk untuk MeracikWeb',
          to: 'merchant@meracikweb.id',
        }),
      )
      const payload = sendSpy.mock.calls[0]?.[0]
      expect('html' in payload! ? payload.html : '').toContain('Masuk ke MeracikWeb')
    })

    it('sends an English magic-link email when locale is en', async () => {
      const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'email_457' },
        error: null,
        headers: null,
      })

      await sendMagicLinkEmail({
        appName: 'MeracikWeb',
        email: 'merchant@meracikweb.id',
        linkUrl: 'https://meracikweb.id/api/auth/verify?token=abc999',
        locale: 'en',
      })

      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: expect.stringContaining('https://meracikweb.id/api/auth/verify?token=abc999'),
          subject: 'Sign-in link for MeracikWeb',
          to: 'merchant@meracikweb.id',
        }),
      )
      const payload = sendSpy.mock.calls[0]?.[0]
      expect('html' in payload! ? payload.html : '').toContain('Sign in to MeracikWeb')
    })
  })
})
