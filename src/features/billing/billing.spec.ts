import crypto from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'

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
  toStoreStatus,
  toTenantEntitlementInput,
} from './policy'
import {
  buildInvoiceEmailPayload,
  createSnapTransaction,
  fetchMidtransStatus,
  isSettlementOrAccept,
  MidtransApiError,
  midtransSnapResponseSchema,
  midtransStatusResponseSchema,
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
          domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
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
          domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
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
          domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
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
          domainActiveUntil: new Date('2027-06-01T00:00:00.000Z'),
          packageTier: 'growth',
          siteActiveUntil: new Date('2026-11-30T12:00:00.001Z'),
          status: 'published',
        },
        now,
      )
      expect(activeTerm.isPlanExpired).toBe(false)
      expect(activeTerm.hasActiveCustomDomain).toBe(true)

      const exactBoundaryExpired = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: new Date('2027-06-01T00:00:00.000Z'),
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
          domainActiveUntil: new Date('2027-06-01T00:00:00.000Z'),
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
          domainActiveUntil: new Date('2025-01-01T00:00:00.000Z'),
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
          siteActiveUntil: new Date('2026-01-01T00:00:00.000Z'),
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

  describe('midtrans-client environment endpoint selection', () => {
    const mockFetchJson = (payload: unknown) =>
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify(payload), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        }),
      )

    it('uses sandbox endpoints when MIDTRANS_IS_PRODUCTION is false even in test or production NODE_ENV', async () => {
      for (const nodeEnv of ['test', 'production'] as const) {
        vi.resetModules()
        vi.stubEnv('MIDTRANS_IS_PRODUCTION', 'false')
        vi.stubEnv('MIDTRANS_SERVER_KEY', 'SB-Mid-server-test-key')
        vi.stubEnv('NODE_ENV', nodeEnv)
        vi.stubEnv('SKIP_ENV_VALIDATION', '')

        const fetchSpy = mockFetchJson({
          redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-1',
          token: 'tok-1',
        })
        // Dynamic import required to re-evaluate env and midtrans-client after stubbing process.env.
        const { createSnapTransaction, fetchMidtransStatus } = await import('./midtrans-client')

        await createSnapTransaction({
          grossAmount: 299000,
          orderId: 'pay-sandbox-1',
        })
        expect(fetchSpy).toHaveBeenCalledWith(
          'https://app.sandbox.midtrans.com/snap/v1/transactions',
          expect.objectContaining({ method: 'POST' }),
        )

        const statusSpy = mockFetchJson({
          order_id: 'pay-sandbox-1',
          status_code: '200',
          transaction_status: 'settlement',
        })
        await fetchMidtransStatus('pay-sandbox-1')
        expect(statusSpy).toHaveBeenCalledWith(
          'https://api.sandbox.midtrans.com/v2/pay-sandbox-1/status',
          expect.objectContaining({ method: 'GET' }),
        )

        vi.unstubAllEnvs()
        vi.restoreAllMocks()
      }
    })

    it('uses production endpoints when MIDTRANS_IS_PRODUCTION is true regardless of NODE_ENV', async () => {
      for (const nodeEnv of ['test', 'development', 'production'] as const) {
        vi.resetModules()
        vi.stubEnv('MIDTRANS_IS_PRODUCTION', 'true')
        vi.stubEnv('MIDTRANS_SERVER_KEY', 'Mid-server-test-key')
        vi.stubEnv('NODE_ENV', nodeEnv)
        vi.stubEnv('SKIP_ENV_VALIDATION', '')

        const fetchSpy = mockFetchJson({
          redirect_url: 'https://app.midtrans.com/snap/v2/vtweb/tok-2',
          token: 'tok-2',
        })
        // Dynamic import required to re-evaluate env and midtrans-client after stubbing process.env.
        const { createSnapTransaction, fetchMidtransStatus } = await import('./midtrans-client')

        await createSnapTransaction({
          grossAmount: 999000,
          orderId: 'pay-prod-1',
        })
        expect(fetchSpy).toHaveBeenCalledWith(
          'https://app.midtrans.com/snap/v1/transactions',
          expect.objectContaining({ method: 'POST' }),
        )

        const statusSpy = mockFetchJson({
          order_id: 'pay-prod-1',
          status_code: '200',
          transaction_status: 'settlement',
        })
        await fetchMidtransStatus('pay-prod-1')
        expect(statusSpy).toHaveBeenCalledWith(
          'https://api.midtrans.com/v2/pay-prod-1/status',
          expect.objectContaining({ method: 'GET' }),
        )

        vi.unstubAllEnvs()
        vi.restoreAllMocks()
      }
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
        domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
        packageTier: 'growth' as const,
        siteActiveUntil: null,
        status: 'published' as const,
      }
      const lifetimeScale = {
        customDomain: 'kopi.id',
        domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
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
    it('captures paymentId, expectedAmount, and receivedAmount', () => {
      const error = new PaymentAmountMismatchError({
        expectedAmount: 299000,
        paymentId: '00000000-0000-4000-8000-000000000001',
        receivedAmount: 100,
      })

      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('PaymentAmountMismatchError')
      expect(error.paymentId).toBe('00000000-0000-4000-8000-000000000001')
      expect(error.expectedAmount).toBe(299000)
      expect(error.receivedAmount).toBe(100)
    })
  })

  describe('toStoreStatus & toTenantEntitlementInput', () => {
    it('normalizes unknown statuses and tiers into TenantEntitlementInput safely', () => {
      expect(toStoreStatus('published')).toBe('published')
      expect(toStoreStatus('locked')).toBe('locked')
      expect(toStoreStatus('suspended')).toBe('suspended')
      expect(toStoreStatus('unknown')).toBe('draft')
      expect(toStoreStatus(null)).toBe('draft')

      expect(
        toTenantEntitlementInput({
          packageTier: 'legacy-tier',
          status: 'unknown',
        }),
      ).toEqual({
        customDomain: null,
        domainActiveUntil: null,
        packageTier: null,
        siteActiveUntil: null,
        status: 'draft',
      })
    })
  })

  describe('buildInvoiceEmailPayload', () => {
    it('defaults to id locale with localized labels, canonical tier titles, Rp formatting, WIB time, and MeracikWeb branding', async () => {
      const payload = await buildInvoiceEmailPayload(
        {
          amount: 299000,
          businessName: 'Kopi Senja',
          orderId: 'ORD-ID-001',
          packageTier: 'starter',
          paidAt: new Date('2026-03-15T17:30:00.000Z'),
          paymentMethod: 'QRIS',
          slug: 'kopi-senja',
        },
        'owner@kopi.example.com',
      )

      expect(payload).toMatchObject({
        from: 'MeracikWeb <noreply@meracikweb.id>',
        subject: '[Lunas] Bukti Pembayaran Website Kopi Senja (ORD-ID-001)',
        to: 'owner@kopi.example.com',
      })
      expect(payload.html).toContain('Pembayaran Berhasil &amp; Website Aktif!')
      expect(payload.html).toContain('No. Transaksi / Order ID:')
      expect(payload.html).toContain('Paket Langganan:')
      expect(payload.html).toContain('Metode Pembayaran:')
      expect(payload.html).toContain('Tanggal Pembayaran:')
      expect(payload.html).toContain('Total Dibayar:')
      expect(payload.html).toContain('Paket Starter')
      expect(payload.html).toContain('Rp 299.000')
      expect(payload.html).toContain('QRIS')
      expect(payload.html).toContain('16 Maret 2026')
      expect(payload.html).toMatch(/00[.:]30 WIB/)
      expect(payload.html).toContain('Kunjungi Website Publik Anda')
      expect(payload.html).toContain('https://kopi-senja.')
      expect(payload.html).not.toContain('🎉')
      expect(payload.html).not.toContain('Growfin')
    })

    it('renders en locale invoice subject, labels, canonical tiers, Rp dot formatting, and WIB Jakarta time', async () => {
      const payload = await buildInvoiceEmailPayload(
        {
          amount: 999000,
          businessName: 'Roast Craft',
          locale: 'en',
          orderId: 'ORD-EN-002',
          packageTier: 'growth',
          paidAt: new Date('2026-03-15T17:30:00.000Z'),
          slug: 'roast-craft',
        },
        { name: 'Merchant', email: 'merchant@meracikweb.id' },
      )

      expect(payload).toMatchObject({
        from: 'MeracikWeb <noreply@meracikweb.id>',
        subject: '[Paid] Payment Receipt for Roast Craft (ORD-EN-002)',
        to: 'merchant@meracikweb.id',
      })
      expect(payload.html).toContain('Payment Confirmed &amp; Storefront Active!')
      expect(payload.html).toContain('Transaction / Order ID:')
      expect(payload.html).toContain('Subscription Tier:')
      expect(payload.html).toContain('Payment Method:')
      expect(payload.html).toContain('Payment Date:')
      expect(payload.html).toContain('Total Paid:')
      expect(payload.html).toContain('Growth Tier')
      expect(payload.html).toContain('Online Payment')
      expect(payload.html).toContain('Rp 999.000')
      expect(payload.html).toContain('March 16, 2026')
      expect(payload.html).toContain('00:30 WIB')
      expect(payload.html).toContain('Visit Your Public Storefront')
      expect(payload.html).not.toContain('🎉')
    })

    it('maps all canonical tiers and rejects legacy aliases by falling back to localized defaultTitle', async () => {
      const cases = [
        { expected: 'Paket Starter', locale: 'id' as const, tier: 'starter' },
        { expected: 'Paket Growth', locale: 'id' as const, tier: 'growth' },
        { expected: 'Paket Scale', locale: 'id' as const, tier: 'scale' },
        { expected: 'Paket Enterprise', locale: 'id' as const, tier: 'enterprise' },
        { expected: 'Langganan Website MeracikWeb', locale: 'id' as const, tier: 'instant' },
        { expected: 'Langganan Website MeracikWeb', locale: 'id' as const, tier: null },
        { expected: 'Starter Tier', locale: 'en' as const, tier: 'starter' },
        { expected: 'Growth Tier', locale: 'en' as const, tier: 'growth' },
        { expected: 'Scale Tier', locale: 'en' as const, tier: 'scale' },
        { expected: 'Enterprise Tier', locale: 'en' as const, tier: 'enterprise' },
        { expected: 'MeracikWeb Subscription', locale: 'en' as const, tier: 'pro_custom' },
        { expected: 'MeracikWeb Subscription', locale: 'en' as const, tier: null },
      ]

      for (const testCase of cases) {
        const payload = await buildInvoiceEmailPayload(
          {
            amount: 2460000,
            businessName: 'Tier Check',
            locale: testCase.locale,
            orderId: `ORD-${testCase.locale}-${String(testCase.tier)}`,
            packageTier: testCase.tier,
            slug: 'tier-check',
          },
          'tier@example.com',
        )
        expect(payload.html).toContain(testCase.expected)
      }
    })

    it('falls back to MeracikWeb domain and support metadata when NEXT_PUBLIC_BASE_DOMAIN is empty', async () => {
      vi.resetModules()
      vi.stubEnv('NEXT_PUBLIC_BASE_DOMAIN', '')
      vi.stubEnv('EMAIL_FROM', '')
      vi.stubEnv('NODE_ENV', 'test')

      try {
        // Dynamic import required to evaluate env fallbacks after stubbing process.env.
        const { buildInvoiceEmailPayload: buildWithFallback } = await import('./invoice')
        const payload = await buildWithFallback(
          {
            amount: 299000,
            businessName: 'Kopi Meracik',
            locale: 'id',
            orderId: 'ORD-DOMAIN-1',
            packageTier: 'starter',
            slug: 'kopi-meracik',
          },
          'owner@meracikweb.id',
        )

        expect(payload.from).toBe('MeracikWeb <noreply@meracikweb.id>')
        expect(payload.html).toContain('https://kopi-meracik.meracikweb.id')
        expect(payload.html).toContain('support@meracikweb.id')
      } finally {
        vi.unstubAllEnvs()
        vi.resetModules()
      }
    })

    it('rejects invalid non-DNS-label tenant slugs before constructing storefront URLs', async () => {
      for (const invalidSlug of [
        'evil.com#@',
        'kopi"onclick="alert(1)',
        'Kopi-Senja',
        '-kopi',
        'kopi/senja',
      ]) {
        await expect(
          buildInvoiceEmailPayload(
            {
              amount: 299000,
              businessName: 'Kopi Senja',
              orderId: 'ORD-BAD-SLUG',
              packageTier: 'starter',
              slug: invalidSlug,
            },
            'owner@example.com',
          ),
        ).rejects.toThrow()
      }
    })

    it('escapes interpolated dynamic HTML fields once and strips subject newlines', async () => {
      const payload = await buildInvoiceEmailPayload(
        {
          amount: 299000,
          businessName: '<script>alert("xss")</script> & Kopi\r\nBcc: evil@attacker.test',
          locale: 'en',
          orderId: 'ORD-<123>&"',
          packageTier: 'starter',
          paymentMethod: '<img src=x onerror=alert(1)>',
          slug: 'kopi-senja',
        },
        'xss@example.com',
      )

      expect(payload.subject).toBe(
        '[Paid] Payment Receipt for <script>alert("xss")</script> & KopiBcc: evil@attacker.test (ORD-<123>&")',
      )
      expect(payload.html).not.toContain('<script>')
      expect(payload.html).not.toContain('<img src=x')
      expect(payload.html).not.toContain('&amp;amp;')
      expect(payload.html).toContain(
        '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; Kopi',
      )
      expect(payload.html).toContain('ORD-&lt;123&gt;&amp;&quot;')
      expect(payload.html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    })
  })
  describe('midtrans response schemas and client resilience', () => {
    afterEach(() => {
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    it('validates Snap and Status payloads via Zod schemas including 404/407 body shapes', () => {
      expect(
        midtransSnapResponseSchema.safeParse({
          redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok-1',
          token: 'tok-1',
        }).success,
      ).toBe(true)
      expect(
        midtransSnapResponseSchema.safeParse({
          redirect_url: 'not-a-url',
          token: '',
        }).success,
      ).toBe(false)

      expect(
        midtransStatusResponseSchema.safeParse({
          order_id: 'pay-1',
          status_code: '200',
          transaction_status: 'settlement',
        }).success,
      ).toBe(true)
      expect(
        midtransStatusResponseSchema.safeParse({
          status_code: '200',
        }).success,
      ).toBe(false)
      expect(
        midtransStatusResponseSchema.safeParse({
          status_code: '404',
          status_message: "Transaction doesn't exist.",
        }).success,
      ).toBe(true)
      expect(
        midtransStatusResponseSchema.safeParse({
          status_code: '407',
          status_message: 'Expired transaction',
        }).success,
      ).toBe(true)
    })

    it('enforces maxRetries: 0 on Snap POST and maps upstream 4xx/5xx, timeout, and invalid JSON to MidtransApiError', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const fetch503Spy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(
          new Response(JSON.stringify({ error_messages: ['gateway error'] }), { status: 503 }),
        )

      await expect(
        createSnapTransaction({
          grossAmount: 299000,
          orderId: 'pay-snap-503',
        }),
      ).rejects.toMatchObject({
        name: 'MidtransApiError',
        code: 'UPSTREAM_ERROR',
        httpStatus: 503,
      })
      expect(fetch503Spy).toHaveBeenCalledTimes(1)

      fetch503Spy.mockRestore()
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
        new DOMException('The operation timed out.', 'TimeoutError'),
      )
      await expect(
        createSnapTransaction({
          grossAmount: 299000,
          orderId: 'pay-snap-timeout',
        }),
      ).rejects.toMatchObject({
        name: 'MidtransApiError',
        code: 'TIMEOUT',
      })

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ redirect_url: 'invalid', token: '' }), { status: 200 }),
      )
      await expect(
        createSnapTransaction({
          grossAmount: 299000,
          orderId: 'pay-snap-invalid',
        }),
      ).rejects.toMatchObject({
        name: 'MidtransApiError',
        code: 'VALIDATION_ERROR',
      })
      errSpy.mockRestore()
    })

    it('retries GET status lookup up to maxRetries: 2 and classifies 407, 404, and >=400 status_code bodies', async () => {
      vi.useFakeTimers()
      vi.spyOn(Math, 'random').mockReturnValue(0)
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const retrySpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response('busy', { status: 503 }))
        .mockResolvedValueOnce(new Response('busy', { status: 502 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              order_id: 'pay-retry-ok',
              status_code: '200',
              transaction_status: 'settlement',
            }),
            { status: 200 },
          ),
        )

      const retryPromise = fetchMidtransStatus('pay-retry-ok')
      await vi.runAllTimersAsync()
      await expect(retryPromise).resolves.toMatchObject({
        order_id: 'pay-retry-ok',
        status_code: '200',
        transaction_status: 'settlement',
      })
      expect(retrySpy).toHaveBeenCalledTimes(3)

      retrySpy.mockRestore()
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status_code: '407',
            status_message: 'Transaction has expired',
          }),
          { status: 200 },
        ),
      )
      await expect(fetchMidtransStatus('pay-expired')).rejects.toMatchObject({
        name: 'MidtransApiError',
        code: 'EXPIRED',
        upstreamStatusCode: '407',
      })

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status_code: '404',
            status_message: "Transaction doesn't exist.",
          }),
          { status: 200 },
        ),
      )
      await expect(fetchMidtransStatus('pay-missing')).rejects.toMatchObject({
        name: 'MidtransApiError',
        code: 'NOT_FOUND',
        upstreamStatusCode: '404',
      })

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status_code: '500',
            status_message: 'Internal error',
          }),
          { status: 200 },
        ),
      )
      await expect(fetchMidtransStatus('pay-500-body')).rejects.toBeInstanceOf(MidtransApiError)
      errSpy.mockRestore()
    })
  })
})
