import crypto from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

import {
  buildInvoiceEmailPayload,
  isSettlementOrAccept,
  normalizePackageTier,
  PaymentAmountMismatchError,
  resolveServerCheckoutPricing,
  verifyMidtransSignature,
} from './server'

vi.mock('server-only', () => ({}))

describe('Billing feature slice - domain unit logic', () => {
  describe('normalizePackageTier', () => {
    it('normalizes tier names properly', () => {
      expect(normalizePackageTier('pro')).toBe('pro')
      expect(normalizePackageTier('enterprise')).toBe('pro')
      expect(normalizePackageTier('pro_annual')).toBe('pro')
      expect(normalizePackageTier('instant')).toBe('instant')
      expect(normalizePackageTier('instan')).toBe('instant')
      expect(normalizePackageTier('free')).toBe('free')
      expect(normalizePackageTier('free_trial')).toBe('free')
      expect(normalizePackageTier(null)).toBe('instant')
      expect(normalizePackageTier(undefined)).toBe('instant')
      expect(normalizePackageTier('unknown-tier')).toBe('instant')
    })
  })

  describe('verifyMidtransSignature', () => {
    const serverKey = 'test-midtrans-server-key'
    const orderId = 'ORD-12345'
    const statusCode = '200'
    const grossAmount = '299000.00'

    const generateSignature = (key = serverKey) => {
      return crypto
        .createHash('sha512')
        .update(`${orderId}${statusCode}${grossAmount}${key}`)
        .digest('hex')
    }

    it('verifies valid signature correctly', () => {
      const validSignature = generateSignature()
      expect(
        verifyMidtransSignature({
          grossAmount,
          orderId,
          receivedSignature: validSignature,
          serverKey,
          statusCode,
        }),
      ).toBe(true)
    })

    it('rejects tampered or forged signature', () => {
      expect(
        verifyMidtransSignature({
          grossAmount,
          orderId,
          receivedSignature: 'forged-signature-hex',
          serverKey,
          statusCode,
        }),
      ).toBe(false)
    })

    it('rejects signature generated with wrong server key', () => {
      const wrongKeySignature = generateSignature('wrong-server-key')
      expect(
        verifyMidtransSignature({
          grossAmount,
          orderId,
          receivedSignature: wrongKeySignature,
          serverKey,
          statusCode,
        }),
      ).toBe(false)
    })
  })

  describe('isSettlementOrAccept', () => {
    it('returns true for settlement status regardless of fraud status', () => {
      expect(
        isSettlementOrAccept({
          fraud_status: 'accept',
          transaction_status: 'settlement',
        }),
      ).toBe(true)
      expect(
        isSettlementOrAccept({
          fraud_status: undefined,
          transaction_status: 'settlement',
        }),
      ).toBe(true)
    })

    it('returns true for capture status with accept fraud status', () => {
      expect(
        isSettlementOrAccept({
          fraud_status: 'accept',
          transaction_status: 'capture',
        }),
      ).toBe(true)
    })

    it('returns false for capture status without accept fraud status', () => {
      expect(
        isSettlementOrAccept({
          fraud_status: 'challenge',
          transaction_status: 'capture',
        }),
      ).toBe(false)
      expect(
        isSettlementOrAccept({
          fraud_status: undefined,
          transaction_status: 'capture',
        }),
      ).toBe(false)
    })

    it('returns false for pending, cancel, deny, expire statuses', () => {
      expect(
        isSettlementOrAccept({
          fraud_status: 'accept',
          transaction_status: 'pending',
        }),
      ).toBe(false)
      expect(
        isSettlementOrAccept({
          fraud_status: 'accept',
          transaction_status: 'cancel',
        }),
      ).toBe(false)
      expect(
        isSettlementOrAccept({
          fraud_status: 'accept',
          transaction_status: 'deny',
        }),
      ).toBe(false)
      expect(
        isSettlementOrAccept({
          fraud_status: 'accept',
          transaction_status: 'expire',
        }),
      ).toBe(false)
    })
  })

  describe('resolveServerCheckoutPricing', () => {
    it('resolves self-serve pricing from server siteConfig for instant and pro tiers', () => {
      expect(resolveServerCheckoutPricing('instan')).toEqual({
        amount: 299000,
        pricingId: 'instan',
        success: true,
        targetTier: 'instant',
      })
      expect(resolveServerCheckoutPricing('instant')).toEqual({
        amount: 299000,
        pricingId: 'instan',
        success: true,
        targetTier: 'instant',
      })
      expect(resolveServerCheckoutPricing('pro-basic')).toEqual({
        amount: 999000,
        pricingId: 'pro-basic',
        success: true,
        targetTier: 'pro',
      })
      expect(resolveServerCheckoutPricing('pro')).toEqual({
        amount: 999000,
        pricingId: 'pro-basic',
        success: true,
        targetTier: 'pro',
      })
      expect(resolveServerCheckoutPricing('pro-advanced')).toEqual({
        amount: 2490000,
        pricingId: 'pro-advanced',
        success: true,
        targetTier: 'pro',
      })
    })

    it('rejects enterprise self-serve checkout attempts', () => {
      const result = resolveServerCheckoutPricing('enterprise')
      expect(result.success).toBe(false)
    })

    it('rejects missing, free, or unknown tiers without silently defaulting to 299000', () => {
      expect(resolveServerCheckoutPricing(undefined).success).toBe(false)
      expect(resolveServerCheckoutPricing(null).success).toBe(false)
      expect(resolveServerCheckoutPricing('').success).toBe(false)
      expect(resolveServerCheckoutPricing('   ').success).toBe(false)
      expect(resolveServerCheckoutPricing('free').success).toBe(false)
      expect(resolveServerCheckoutPricing('unknown-tier').success).toBe(false)
      expect(resolveServerCheckoutPricing('toString').success).toBe(false)
    })
  })

  describe('paymentAmountMismatchError', () => {
    it('captures orderId, expectedAmount, and receivedAmount', () => {
      const error = new PaymentAmountMismatchError({
        expectedAmount: 299000,
        orderId: '00000000-0000-4000-8000-000000000001',
        receivedAmount: 100,
      })

      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('PaymentAmountMismatchError')
      expect(error.orderId).toBe('00000000-0000-4000-8000-000000000001')
      expect(error.expectedAmount).toBe(299000)
      expect(error.receivedAmount).toBe(100)
    })
  })

  describe('buildInvoiceEmailPayload', () => {
    it('builds formatted invoice email payload from string recipient and instant tier', () => {
      const payload = buildInvoiceEmailPayload(
        {
          amount: 299000,
          businessName: 'Kopi Kenangan',
          orderId: 'ORD-001',
          packageTier: 'instant',
          paidAt: new Date('2026-11-30T07:00:00.000Z'),
          paymentMethod: 'QRIS',
          slug: 'kopi-kenangan',
        },
        'owner@kopi.example.com',
      )

      expect(payload).toMatchObject({
        from: 'MeracikWeb Billing <noreply@growfin.my.id>',
        subject: '[Lunas] Bukti Pembayaran Website Kopi Kenangan (ORD-001)',
        to: 'owner@kopi.example.com',
      })
      expect(payload.html).toContain('Rp 299.000')
      expect(payload.html).toContain('Paket Instan')
      expect(payload.html).toContain('QRIS')
      expect(payload.html).toContain('WIB')
      expect(payload.html).toContain('https://kopi-kenangan.')
    })

    it('accepts recipient object with email and name and falls back payment method to Online Payment', () => {
      const payload = buildInvoiceEmailPayload(
        {
          amount: 999000,
          businessName: 'Toko Pro',
          orderId: 'ORD-002',
          packageTier: 'pro',
          slug: 'toko-pro',
        },
        { name: 'Merchant Pro', email: 'merchant@meracikweb.id' },
      )

      expect(payload.to).toBe('merchant@meracikweb.id')
      expect(payload.html).toContain('Rp 999.000')
      expect(payload.html).toContain('Paket Pro')
      expect(payload.html).toContain('Online Payment')
    })

    it('maps pro_custom, enterprise, and unknown package tiers in email content', () => {
      const proCustomPayload = buildInvoiceEmailPayload(
        {
          amount: 2490000,
          businessName: 'Custom Store',
          orderId: 'ORD-003',
          packageTier: 'pro_custom',
          slug: 'custom-store',
        },
        'a@example.com',
      )
      const enterprisePayload = buildInvoiceEmailPayload(
        {
          amount: 15000000,
          businessName: 'Enterprise Store',
          orderId: 'ORD-004',
          packageTier: 'enterprise',
          slug: 'ent-store',
        },
        'b@example.com',
      )
      const fallbackPayload = buildInvoiceEmailPayload(
        {
          amount: 299000,
          businessName: 'Fallback Store',
          orderId: 'ORD-005',
          packageTier: null,
          slug: 'fallback-store',
        },
        'c@example.com',
      )

      expect(proCustomPayload.html).toContain('Paket Pro Custom')
      expect(enterprisePayload.html).toContain('Paket Enterprise')
      expect(fallbackPayload.html).toContain('Langganan Website Growfin')
    })
  })
})
