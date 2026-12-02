import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_EMAIL_FROM,
  resend,
  sanitizeEmailHref,
  sanitizeEmailSubject,
  sendTransactionalEmail,
} from './resend'

vi.mock('server-only', () => ({}))

describe('Email security guards and Resend delivery wrapper', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('sanitizeEmailHref', () => {
    it('allows http, https, and mailto URLs', () => {
      expect(sanitizeEmailHref('https://meracikweb.id/reset?token=abc')).toBe(
        'https://meracikweb.id/reset?token=abc',
      )
      expect(sanitizeEmailHref('http://localhost:3000/verify?token=123')).toBe(
        'http://localhost:3000/verify?token=123',
      )
      expect(sanitizeEmailHref('mailto:support@meracikweb.id')).toBe('mailto:support@meracikweb.id')
    })

    it('rejects javascript, data, vbscript, and invalid URLs', () => {
      expect(() => sanitizeEmailHref('javascript:alert(1)')).toThrow()
      expect(() => sanitizeEmailHref('  JaVaScRiPt:alert(1)')).toThrow()
      expect(() => sanitizeEmailHref('data:text/html,<script>alert(1)</script>')).toThrow()
      expect(() => sanitizeEmailHref('vbscript:msgbox(1)')).toThrow()
      expect(() => sanitizeEmailHref('/relative-path')).toThrow()
      expect(() => sanitizeEmailHref('')).toThrow()
    })
  })

  describe('sanitizeEmailSubject', () => {
    it('strips CR and LF characters to prevent header injection', () => {
      expect(sanitizeEmailSubject('Reset password\r\nBcc: attacker@evil.test')).toBe(
        'Reset passwordBcc: attacker@evil.test',
      )
      expect(sanitizeEmailSubject('Line1\nLine2\rLine3')).toBe('Line1Line2Line3')
    })
  })

  describe('sendTransactionalEmail', () => {
    it('dispatches sanitized subject with DEFAULT_EMAIL_FROM and inspects success response', async () => {
      const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'email_ok_1' },
        error: null,
        headers: null,
      })

      const result = await sendTransactionalEmail({
        html: '<p>Hello</p>',
        subject: 'Hello\r\nWorld',
        to: 'merchant@example.com',
      })

      expect(sendSpy).toHaveBeenCalledExactlyOnceWith({
        from: DEFAULT_EMAIL_FROM,
        html: '<p>Hello</p>',
        subject: 'HelloWorld',
        to: 'merchant@example.com',
      })
      expect(result).toEqual({
        data: { id: 'email_ok_1' },
        error: null,
        headers: null,
      })
    })

    it('forwards idempotencyKey in Resend requestOptions when provided', async () => {
      const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'email_idem_1' },
        error: null,
        headers: null,
      })

      await sendTransactionalEmail(
        {
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: '<p>Invoice</p>',
          subject: 'Invoice',
          to: 'merchant@example.com',
        },
        { idempotencyKey: 'invoice/ORD-123' },
      )

      expect(sendSpy).toHaveBeenCalledWith(
        {
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: '<p>Invoice</p>',
          subject: 'Invoice',
          to: 'merchant@example.com',
        },
        { idempotencyKey: 'invoice/ORD-123' },
      )
    })

    it('throws when Resend returns an error by default', async () => {
      vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: null,
        error: { name: 'validation_error', message: 'Invalid API key', statusCode: 403 },
        headers: null,
      })

      await expect(
        sendTransactionalEmail({
          html: '<p>Auth</p>',
          subject: 'Verify',
          to: 'merchant@example.com',
        }),
      ).rejects.toThrow('Invalid API key')
    })

    it('returns the error response without throwing when throwOnError is false', async () => {
      const apiError = {
        name: 'rate_limit_exceeded' as const,
        message: 'Rate limit exceeded',
        statusCode: 429,
      }
      vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: null,
        error: apiError,
        headers: null,
      })

      const result = await sendTransactionalEmail(
        {
          html: '<p>Invoice</p>',
          subject: 'Invoice',
          to: 'merchant@example.com',
        },
        { throwOnError: false },
      )

      expect(result).toEqual({
        data: null,
        error: apiError,
        headers: null,
      })
    })
  })
})
