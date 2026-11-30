import crypto from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

import {
  buildSupportWhatsAppUrl,
  SUPPORT_CONFIG,
  SUPPORT_DOMAIN,
  SUPPORT_EMAIL,
  SUPPORT_WHATSAPP_NUMBER,
} from '@/lib/config/support'

import { calculateCheckoutAmount as calculateCheckoutAmountFromIndex } from './index'
import {
  DRAFT_PREVIEW_CAPABILITIES,
  isSubscriptionTier,
  PLAN_DEFINITIONS,
  SUBSCRIPTION_TIERS,
} from './plans'
import {
  calculateCheckoutAmount,
  canCreateCategory,
  canCreateProduct,
  getSelectableUpgradeTiers,
  resolveTenantEntitlements,
} from './policy'
import {
  buildInvoiceEmailPayload,
  isSettlementOrAccept,
  PaymentAmountMismatchError,
  verifyMidtransSignature,
} from './server'

vi.mock('server-only', () => ({}))

describe('Billing feature slice - domain unit logic', () => {
  describe('support config', () => {
    it('exposes canonical MeracikWeb support constants and builds WhatsApp URLs', () => {
      expect(SUPPORT_EMAIL).toBe('support@meracikweb.id')
      expect(SUPPORT_WHATSAPP_NUMBER).toBe('6289630352370')
      expect(SUPPORT_DOMAIN).toBe('meracikweb.id')
      expect(SUPPORT_CONFIG).toEqual({
        domain: 'meracikweb.id',
        email: 'support@meracikweb.id',
        whatsappNumber: '6289630352370',
      })
      expect(buildSupportWhatsAppUrl('Halo tim MeracikWeb')).toBe(
        'https://wa.me/6289630352370?text=Halo%20tim%20MeracikWeb',
      )
    })
  })

  describe('plan definitions and draft preview capabilities', () => {
    it('defines canonical subscription tiers and rejects legacy aliases via isSubscriptionTier', () => {
      expect(SUBSCRIPTION_TIERS).toEqual(['starter', 'growth', 'scale', 'enterprise'])
      for (const tier of SUBSCRIPTION_TIERS) {
        expect(isSubscriptionTier(tier)).toBe(true)
      }
      for (const invalid of [
        'free',
        'free_trial',
        'instant',
        'instan',
        'pro',
        'pro-basic',
        '',
        null,
        undefined,
        123,
      ]) {
        expect(isSubscriptionTier(invalid)).toBe(false)
      }
    })

    it('defines draft preview sandbox limits and all four commercial tier matrices', () => {
      expect(DRAFT_PREVIEW_CAPABILITIES).toEqual({
        allowedDomainTlds: [],
        compareAtPricing: true,
        customCtaLabels: false,
        customDomain: false,
        customIntegrations: false,
        maxCategories: 5,
        maxProducts: 7,
        nativeBookingEngine: false,
        paymentGateway: false,
        promoEngine: false,
        removeBranding: false,
        variantPriceModifiers: true,
      })

      expect(PLAN_DEFINITIONS.starter).toMatchObject({
        id: 'starter',
        name: 'Starter',
        durationDays: null,
        featured: false,
        includedDomainYears: null,
        priceDisplay: 'Rp 299.000',
        priceIdr: 299000,
        selfServeCheckout: true,
        capabilities: {
          allowedDomainTlds: [],
          compareAtPricing: true,
          customCtaLabels: false,
          customDomain: false,
          customIntegrations: false,
          maxCategories: 5,
          maxProducts: 20,
          nativeBookingEngine: false,
          paymentGateway: false,
          promoEngine: false,
          removeBranding: false,
          variantPriceModifiers: true,
        },
      })

      expect(PLAN_DEFINITIONS.growth).toMatchObject({
        id: 'growth',
        name: 'Growth',
        durationDays: null,
        featured: false,
        includedDomainYears: 1,
        priceDisplay: 'Rp 999.000',
        priceIdr: 999000,
        selfServeCheckout: true,
        capabilities: {
          allowedDomainTlds: ['.com'],
          compareAtPricing: true,
          customCtaLabels: true,
          customDomain: true,
          customIntegrations: false,
          maxCategories: 20,
          maxProducts: 100,
          nativeBookingEngine: false,
          paymentGateway: false,
          promoEngine: false,
          removeBranding: true,
          variantPriceModifiers: true,
        },
      })

      expect(PLAN_DEFINITIONS.scale).toMatchObject({
        id: 'scale',
        name: 'Scale',
        durationDays: null,
        featured: true,
        includedDomainYears: 1,
        priceDisplay: 'Rp 2.460.000',
        priceIdr: 2460000,
        selfServeCheckout: true,
        capabilities: {
          allowedDomainTlds: ['.com', '.id'],
          compareAtPricing: true,
          customCtaLabels: true,
          customDomain: true,
          customIntegrations: false,
          maxCategories: 50,
          maxProducts: 300,
          nativeBookingEngine: false,
          paymentGateway: false,
          promoEngine: false,
          removeBranding: true,
          variantPriceModifiers: true,
        },
      })

      expect(PLAN_DEFINITIONS.enterprise).toMatchObject({
        id: 'enterprise',
        name: 'Enterprise',
        durationDays: null,
        featured: false,
        includedDomainYears: null,
        priceIdr: null,
        selfServeCheckout: false,
        capabilities: {
          allowedDomainTlds: ['.com', '.id', 'custom'],
          compareAtPricing: true,
          customCtaLabels: true,
          customDomain: true,
          customIntegrations: true,
          maxCategories: 100,
          maxProducts: 1000,
          nativeBookingEngine: false,
          paymentGateway: false,
          promoEngine: false,
          removeBranding: true,
          variantPriceModifiers: true,
        },
      })
    })
  })

  describe('resolveTenantEntitlements & policy helpers', () => {
    const now = new Date('2026-11-30T12:00:00.000Z')

    it('resolves unpaid draft preview sandbox limits and denies public published status', () => {
      const draftEntitlements = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: null,
          siteActiveUntil: null,
          status: 'draft',
        },
        now,
      )

      expect(draftEntitlements.tier).toBeNull()
      expect(draftEntitlements.plan).toBeNull()
      expect(draftEntitlements.isDraftPreview).toBe(true)
      expect(draftEntitlements.isPublished).toBe(false)
      expect(draftEntitlements.isLocked).toBe(false)
      expect(draftEntitlements.isPlanExpired).toBe(false)
      expect(draftEntitlements.isDomainExpired).toBe(false)
      expect(draftEntitlements.hasActiveCustomDomain).toBe(false)
      expect(draftEntitlements.capabilities).toEqual(DRAFT_PREVIEW_CAPABILITIES)

      const publishedWithoutPlan = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: null,
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(publishedWithoutPlan.isDraftPreview).toBe(true)
      expect(publishedWithoutPlan.isPublished).toBe(false)
      expect(publishedWithoutPlan.capabilities).toEqual(DRAFT_PREVIEW_CAPABILITIES)

      const paidButDraftStatus = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: 'growth',
          siteActiveUntil: null,
          status: 'draft',
        },
        now,
      )
      expect(paidButDraftStatus.isDraftPreview).toBe(true)
      expect(paidButDraftStatus.isPublished).toBe(false)
      expect(paidButDraftStatus.capabilities).toEqual(DRAFT_PREVIEW_CAPABILITIES)
    })

    it('resolves published lifetime tiers with capability gates for Starter, Growth, Scale, and Enterprise', () => {
      const starter = resolveTenantEntitlements(
        {
          customDomain: 'ignored.com',
          domainActiveUntil: '2027-11-30T00:00:00.000Z',
          packageTier: 'starter',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(starter.tier).toBe('starter')
      expect(starter.isPublished).toBe(true)
      expect(starter.isDraftPreview).toBe(false)
      expect(starter.isPlanExpired).toBe(false)
      expect(starter.hasActiveCustomDomain).toBe(false)
      expect(starter.capabilities.removeBranding).toBe(false)
      expect(starter.capabilities.customCtaLabels).toBe(false)
      expect(starter.capabilities.variantPriceModifiers).toBe(true)
      expect(starter.capabilities.compareAtPricing).toBe(true)

      const growth = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: '2027-11-30T00:00:00.000Z',
          packageTier: 'growth',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(growth.hasActiveCustomDomain).toBe(true)
      expect(growth.isDomainExpired).toBe(false)
      expect(growth.capabilities.removeBranding).toBe(true)
      expect(growth.capabilities.customCtaLabels).toBe(true)
      expect(growth.capabilities.allowedDomainTlds).toEqual(['.com'])

      const scale = resolveTenantEntitlements(
        {
          customDomain: 'kopi.id',
          domainActiveUntil: '2027-11-30T00:00:00.000Z',
          packageTier: 'scale',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(scale.hasActiveCustomDomain).toBe(true)
      expect(scale.capabilities.allowedDomainTlds).toEqual(['.com', '.id'])
      expect(scale.capabilities.promoEngine).toBe(false)
      expect(scale.capabilities.nativeBookingEngine).toBe(false)
      expect(scale.capabilities.paymentGateway).toBe(false)

      const enterprise = resolveTenantEntitlements(
        {
          customDomain: 'brand.co.id',
          domainActiveUntil: null,
          packageTier: 'enterprise',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(enterprise.hasActiveCustomDomain).toBe(true)
      expect(enterprise.capabilities.customIntegrations).toBe(true)
    })

    it('evaluates siteActiveUntil expiry transition including exact boundary and locked status', () => {
      const activeTerm = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: '2027-06-01T00:00:00.000Z',
          packageTier: 'growth',
          siteActiveUntil: '2026-11-30T12:00:00.001Z',
          status: 'published',
        },
        now,
      )
      expect(activeTerm.isPlanExpired).toBe(false)
      expect(activeTerm.hasActiveCustomDomain).toBe(true)

      const exactBoundaryExpired = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: '2027-06-01T00:00:00.000Z',
          packageTier: 'growth',
          siteActiveUntil: now,
          status: 'published',
        },
        now,
      )
      expect(exactBoundaryExpired.isPlanExpired).toBe(true)
      expect(exactBoundaryExpired.hasActiveCustomDomain).toBe(false)

      const lockedTenant = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: '2027-06-01T00:00:00.000Z',
          packageTier: 'growth',
          siteActiveUntil: null,
          status: 'locked',
        },
        now,
      )
      expect(lockedTenant.isLocked).toBe(true)
      expect(lockedTenant.isPublished).toBe(false)
      expect(lockedTenant.hasActiveCustomDomain).toBe(false)
    })

    it('evaluates domainActiveUntil boundary independently without expiring lifetime site access', () => {
      const expiredDomain = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: now,
          packageTier: 'growth',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(expiredDomain.isDomainExpired).toBe(true)
      expect(expiredDomain.hasActiveCustomDomain).toBe(false)
      expect(expiredDomain.isPlanExpired).toBe(false)
      expect(expiredDomain.isPublished).toBe(true)

      const detachedDomain = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: '2025-01-01T00:00:00.000Z',
          packageTier: 'growth',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(detachedDomain.isDomainExpired).toBe(false)
      expect(detachedDomain.hasActiveCustomDomain).toBe(false)
    })

    it('enforces creation caps via canCreateProduct and canCreateCategory', () => {
      const draft = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: null,
          siteActiveUntil: null,
          status: 'draft',
        },
        now,
      )
      expect(canCreateProduct(draft, 6)).toBe(true)
      expect(canCreateProduct(draft, 7)).toBe(false)
      expect(canCreateProduct(draft, 12)).toBe(false)
      expect(canCreateCategory(draft, 4)).toBe(true)
      expect(canCreateCategory(draft, 5)).toBe(false)

      const starter = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: 'starter',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(canCreateProduct(starter, 19)).toBe(true)
      expect(canCreateProduct(starter, 20)).toBe(false)
      expect(canCreateCategory(starter, 4)).toBe(true)
      expect(canCreateCategory(starter, 5)).toBe(false)
    })

    it('computes selectable self-serve upgrade tiers for each state', () => {
      const draft = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: null,
          siteActiveUntil: null,
          status: 'draft',
        },
        now,
      )
      const starter = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: 'starter',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      const growth = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: 'growth',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      const scale = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: 'scale',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      const enterprise = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: 'enterprise',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      const expiredStarter = resolveTenantEntitlements(
        {
          customDomain: null,
          domainActiveUntil: null,
          packageTier: 'starter',
          siteActiveUntil: '2026-01-01T00:00:00.000Z',
          status: 'published',
        },
        now,
      )

      expect(getSelectableUpgradeTiers(draft)).toEqual(['starter', 'growth', 'scale'])
      expect(getSelectableUpgradeTiers(expiredStarter)).toEqual(['starter', 'growth', 'scale'])
      expect(getSelectableUpgradeTiers(starter)).toEqual(['growth', 'scale'])
      expect(getSelectableUpgradeTiers(growth)).toEqual(['scale'])
      expect(getSelectableUpgradeTiers(scale)).toEqual([])
      expect(getSelectableUpgradeTiers(enterprise)).toEqual([])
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

  describe('calculateCheckoutAmount', () => {
    const now = new Date('2026-11-30T12:00:00.000Z')

    it('computes full tier_activation amounts for unpaid draft tenants and rejects enterprise or unknown tiers', () => {
      const draftTenant = {
        customDomain: null,
        domainActiveUntil: null,
        packageTier: null,
        siteActiveUntil: null,
        status: 'draft' as const,
      }

      expect(calculateCheckoutAmount(draftTenant, 'starter', now)).toEqual({
        amountIdr: 299000,
        fromTier: null,
        paymentKind: 'tier_activation',
        success: true,
        targetTier: 'starter',
      })
      expect(calculateCheckoutAmount(draftTenant, 'growth', now)).toEqual({
        amountIdr: 999000,
        fromTier: null,
        paymentKind: 'tier_activation',
        success: true,
        targetTier: 'growth',
      })
      expect(calculateCheckoutAmount(draftTenant, 'scale', now)).toEqual({
        amountIdr: 2460000,
        fromTier: null,
        paymentKind: 'tier_activation',
        success: true,
        targetTier: 'scale',
      })

      for (const invalidTier of [
        'enterprise',
        '',
        '   ',
        'free',
        'instan',
        'instant',
        'pro',
        'pro-basic',
        'pro-advanced',
        'unknown-tier',
        'toString',
      ]) {
        const result = calculateCheckoutAmount(draftTenant, invalidTier, now)
        expect(result).toEqual({
          error: expect.any(String),
          status: 400,
          success: false,
        })
      }
    })

    it('charges full tier_activation amount when tenant is on an active or expired timed plan', () => {
      const activeTimedStarter = {
        customDomain: null,
        domainActiveUntil: null,
        packageTier: 'starter' as const,
        siteActiveUntil: new Date('2026-12-30T12:00:00.000Z'),
        status: 'published' as const,
      }
      const expiredTimedGrowth = {
        customDomain: null,
        domainActiveUntil: null,
        packageTier: 'growth' as const,
        siteActiveUntil: new Date('2026-11-01T12:00:00.000Z'),
        status: 'published' as const,
      }

      expect(calculateCheckoutAmount(activeTimedStarter, 'growth', now)).toEqual({
        amountIdr: 999000,
        fromTier: 'starter',
        paymentKind: 'tier_activation',
        success: true,
        targetTier: 'growth',
      })
      expect(calculateCheckoutAmount(activeTimedStarter, 'starter', now)).toEqual({
        amountIdr: 299000,
        fromTier: 'starter',
        paymentKind: 'tier_activation',
        success: true,
        targetTier: 'starter',
      })
      expect(calculateCheckoutAmount(expiredTimedGrowth, 'growth', now)).toEqual({
        amountIdr: 999000,
        fromTier: 'growth',
        paymentKind: 'tier_activation',
        success: true,
        targetTier: 'growth',
      })
      expect(calculateCheckoutAmount(expiredTimedGrowth, 'starter', now)).toEqual({
        amountIdr: 299000,
        fromTier: 'growth',
        paymentKind: 'tier_activation',
        success: true,
        targetTier: 'starter',
      })
    })

    it('computes exact IDR difference deltas for active lifetime upgrades and rejects same-tier or downgrades', () => {
      const lifetimeStarter = {
        customDomain: null,
        domainActiveUntil: null,
        packageTier: 'starter' as const,
        siteActiveUntil: null,
        status: 'published' as const,
      }
      const lifetimeGrowth = {
        customDomain: 'kopi.com',
        domainActiveUntil: '2027-11-30T00:00:00.000Z',
        packageTier: 'growth' as const,
        siteActiveUntil: null,
        status: 'published' as const,
      }
      const lifetimeScale = {
        customDomain: 'kopi.id',
        domainActiveUntil: '2027-11-30T00:00:00.000Z',
        packageTier: 'scale' as const,
        siteActiveUntil: null,
        status: 'published' as const,
      }
      const lifetimeEnterprise = {
        customDomain: 'brand.co.id',
        domainActiveUntil: null,
        packageTier: 'enterprise' as const,
        siteActiveUntil: null,
        status: 'published' as const,
      }

      expect(calculateCheckoutAmountFromIndex(lifetimeStarter, 'growth', now)).toEqual({
        amountIdr: 700000,
        fromTier: 'starter',
        paymentKind: 'tier_upgrade',
        success: true,
        targetTier: 'growth',
      })
      expect(calculateCheckoutAmount(lifetimeGrowth, 'scale', now)).toEqual({
        amountIdr: 1461000,
        fromTier: 'growth',
        paymentKind: 'tier_upgrade',
        success: true,
        targetTier: 'scale',
      })
      expect(calculateCheckoutAmount(lifetimeStarter, 'scale', now)).toEqual({
        amountIdr: 2161000,
        fromTier: 'starter',
        paymentKind: 'tier_upgrade',
        success: true,
        targetTier: 'scale',
      })

      for (const [tenant, targetTier] of [
        [lifetimeStarter, 'starter'],
        [lifetimeGrowth, 'growth'],
        [lifetimeGrowth, 'starter'],
        [lifetimeScale, 'scale'],
        [lifetimeScale, 'growth'],
        [lifetimeScale, 'starter'],
        [lifetimeEnterprise, 'scale'],
        [lifetimeEnterprise, 'growth'],
        [lifetimeEnterprise, 'starter'],
      ] as const) {
        const result = calculateCheckoutAmount(tenant, targetTier, now)
        expect(result).toEqual({
          error: expect.any(String),
          status: 400,
          success: false,
        })
      }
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
        from: 'MeracikWeb <noreply@meracikweb.id>',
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
