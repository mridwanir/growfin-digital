import type { SubscriptionTier } from './plans'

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
  getMinimumTierForFeature,
  getTierRank,
  isSelfServeTier,
  isSubscriptionTier,
  PLAN_DEFINITIONS,
  SELF_SERVE_TIERS,
  SUBSCRIPTION_TIERS,
} from './plans'
import {
  calculateCheckoutAmount,
  canCreateCategory,
  canCreateProduct,
  getCheckoutOffers,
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
import { computeTenantTermUpdate } from './terms'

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

  describe('plan definitions (blueprint §2.1 and §2.2)', () => {
    it('defines the five canonical tiers in rank order and rejects legacy aliases via isSubscriptionTier', () => {
      expect(SUBSCRIPTION_TIERS).toEqual([
        'trial',
        'instan',
        'pro_basic',
        'pro_advanced',
        'enterprise',
      ])
      expect(Object.keys(PLAN_DEFINITIONS).sort()).toEqual([...SUBSCRIPTION_TIERS].sort())
      for (const tier of SUBSCRIPTION_TIERS) {
        expect(isSubscriptionTier(tier)).toBe(true)
        expect(PLAN_DEFINITIONS[tier].id).toBe(tier)
      }
      for (const invalid of [
        'starter',
        'growth',
        'scale',
        'free',
        'free_trial',
        'instant',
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

    it('derives the self-serve tiers from PLAN_DEFINITIONS: Trial and Enterprise cannot be bought', () => {
      expect(SELF_SERVE_TIERS).toEqual(['instan', 'pro_basic', 'pro_advanced'])
      expect(isSelfServeTier('instan')).toBe(true)
      expect(isSelfServeTier('trial')).toBe(false)
      expect(isSelfServeTier('enterprise')).toBe(false)
      expect(isSelfServeTier('starter')).toBe(false)
      expect(getTierRank('trial')).toBeLessThan(getTierRank('instan'))
      expect(getTierRank('pro_advanced')).toBeLessThan(getTierRank('enterprise'))
    })

    it('p1: prices, billing types, and terms match blueprint §2.1', () => {
      expect(PLAN_DEFINITIONS.trial).toMatchObject({
        billing: 'trial',
        domainDurationDays: null,
        priceIdr: null,
        selfServeCheckout: false,
        siteDurationDays: null,
      })
      expect(PLAN_DEFINITIONS.instan).toMatchObject({
        billing: 'one_time',
        domainDurationDays: null,
        priceIdr: 299000,
        renewal: null,
        selfServeCheckout: true,
        siteDurationDays: null,
      })
      expect(PLAN_DEFINITIONS.pro_basic).toMatchObject({
        billing: 'one_time',
        domainDurationDays: 365,
        priceIdr: 999000,
        selfServeCheckout: true,
        siteDurationDays: null,
      })
      expect(PLAN_DEFINITIONS.pro_advanced).toMatchObject({
        billing: 'annual',
        domainDurationDays: 365,
        featured: true,
        priceIdr: 2490000,
        renewal: { priceIdr: 2490000, scope: 'site_and_domain' },
        selfServeCheckout: true,
        siteDurationDays: 365,
      })
      expect(PLAN_DEFINITIONS.enterprise).toMatchObject({
        billing: 'custom',
        priceIdr: null,
        selfServeCheckout: false,
      })
    })

    it('p10 (deferred, decision Q1): Pro Basic domain renewal is not offered in self-serve checkout', () => {
      expect(PLAN_DEFINITIONS.pro_basic.renewal).toBeNull()
      const result = calculateCheckoutAmount(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: new Date('2027-01-01T00:00:00.000Z'),
          packageTier: 'pro_basic',
          siteActiveUntil: null,
          status: 'published',
        },
        'pro_basic',
      )
      expect(result).toEqual({ error: expect.any(String), status: 400, success: false })
    })

    it('defines the feature matrix of blueprint §2.2 for every tier', () => {
      const matrix = SUBSCRIPTION_TIERS.map(tier => {
        const { customDomain, features, limits } = PLAN_DEFINITIONS[tier].capabilities
        return [
          tier,
          limits.maxProducts,
          limits.maxCategories,
          customDomain.enabled,
          features.promo,
          features.marketplaceCatalog,
          features.booking,
          features.storefrontPaymentGateway,
          features.removeWatermark,
        ]
      })
      expect(matrix).toEqual([
        ['trial', 7, 5, false, true, true, true, false, false],
        ['instan', 20, 5, false, false, false, false, false, false],
        ['pro_basic', 100, 20, true, true, false, false, false, true],
        ['pro_advanced', 300, 50, true, true, true, true, true, true],
        ['enterprise', 1000, 100, true, true, true, true, true, true],
      ])
      expect(PLAN_DEFINITIONS.pro_basic.capabilities.customDomain.allowedTlds).toEqual(['.com'])
      expect(PLAN_DEFINITIONS.pro_advanced.capabilities.customDomain.allowedTlds).toEqual([
        '.com',
        '.id',
      ])
      expect(PLAN_DEFINITIONS.enterprise.capabilities.customDomain.allowedTlds).toContain('custom')
      expect(PLAN_DEFINITIONS.instan.capabilities.customDomain.allowedTlds).toEqual([])
    })

    it('finds the lowest tier that unlocks a feature for upgrade hints', () => {
      expect(getMinimumTierForFeature('promo')).toBe('pro_basic')
      expect(getMinimumTierForFeature('marketplaceCatalog')).toBe('pro_advanced')
      expect(getMinimumTierForFeature('removeWatermark')).toBe('pro_basic')
    })
  })

  describe('resolveTenantEntitlements & policy helpers', () => {
    const now = new Date('2026-11-30T12:00:00.000Z')
    const base = {
      customDomain: null,
      domainActiveUntil: null,
      siteActiveUntil: null,
    } as const

    it('p2: resolves null, trial, and draft websites to the Trial plan and denies public published status', () => {
      const draftEntitlements = resolveTenantEntitlements(
        { ...base, packageTier: null, status: 'draft' },
        now,
      )

      expect(draftEntitlements.tier).toBe('trial')
      expect(draftEntitlements.plan.id).toBe('trial')
      expect(draftEntitlements.isDraftPreview).toBe(true)
      expect(draftEntitlements.isPublished).toBe(false)
      expect(draftEntitlements.isLocked).toBe(false)
      expect(draftEntitlements.isPlanExpired).toBe(false)
      expect(draftEntitlements.isDomainExpired).toBe(false)
      expect(draftEntitlements.hasActiveCustomDomain).toBe(false)
      expect(draftEntitlements.capabilities).toEqual(PLAN_DEFINITIONS.trial.capabilities)

      const trialStored = resolveTenantEntitlements(
        { ...base, packageTier: 'trial', status: 'draft' },
        now,
      )
      expect(trialStored.tier).toBe('trial')
      expect(trialStored.capabilities).toEqual(PLAN_DEFINITIONS.trial.capabilities)

      const publishedWithoutPlan = resolveTenantEntitlements(
        { ...base, packageTier: null, status: 'published' },
        now,
      )
      expect(publishedWithoutPlan.isDraftPreview).toBe(true)
      expect(publishedWithoutPlan.isPublished).toBe(false)

      const legacyValue = resolveTenantEntitlements(
        { ...base, packageTier: 'starter', status: 'published' },
        now,
      )
      expect(legacyValue.tier).toBe('trial')

      const paidButDraftStatus = resolveTenantEntitlements(
        { ...base, packageTier: 'pro_basic', status: 'draft' },
        now,
      )
      expect(paidButDraftStatus.isDraftPreview).toBe(true)
      expect(paidButDraftStatus.isPublished).toBe(false)
      expect(paidButDraftStatus.capabilities).toEqual(PLAN_DEFINITIONS.trial.capabilities)
    })

    it('resolves published tiers with the capability gates of each plan', () => {
      const instan = resolveTenantEntitlements(
        {
          customDomain: 'ignored.com',
          domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
          packageTier: 'instan',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(instan.tier).toBe('instan')
      expect(instan.isPublished).toBe(true)
      expect(instan.isDraftPreview).toBe(false)
      expect(instan.isPlanExpired).toBe(false)
      expect(instan.hasActiveCustomDomain).toBe(false)
      expect(instan.capabilities.features.removeWatermark).toBe(false)
      expect(instan.capabilities.features.promo).toBe(false)
      expect(instan.capabilities.features.marketplaceCatalog).toBe(false)

      const proBasic = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
          packageTier: 'pro_basic',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(proBasic.hasActiveCustomDomain).toBe(true)
      expect(proBasic.isDomainExpired).toBe(false)
      expect(proBasic.capabilities.features.removeWatermark).toBe(true)
      expect(proBasic.capabilities.features.promo).toBe(true)
      expect(proBasic.capabilities.features.marketplaceCatalog).toBe(false)
      expect(proBasic.capabilities.customDomain.allowedTlds).toEqual(['.com'])

      const proAdvanced = resolveTenantEntitlements(
        {
          customDomain: 'kopi.id',
          domainActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
          packageTier: 'pro_advanced',
          siteActiveUntil: new Date('2027-11-30T00:00:00.000Z'),
          status: 'published',
        },
        now,
      )
      expect(proAdvanced.hasActiveCustomDomain).toBe(true)
      expect(proAdvanced.capabilities.customDomain.allowedTlds).toEqual(['.com', '.id'])
      expect(proAdvanced.capabilities.features.marketplaceCatalog).toBe(true)
      expect(proAdvanced.capabilities.features.booking).toBe(true)
      expect(proAdvanced.capabilities.features.storefrontPaymentGateway).toBe(true)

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
      expect(enterprise.capabilities.limits.maxProducts).toBe(1000)
    })

    it('evaluates siteActiveUntil expiry transition including exact boundary and locked status', () => {
      const activeTerm = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: new Date('2027-06-01T00:00:00.000Z'),
          packageTier: 'pro_advanced',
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
          packageTier: 'pro_advanced',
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
          packageTier: 'pro_basic',
          siteActiveUntil: null,
          status: 'locked',
        },
        now,
      )
      expect(lockedTenant.isLocked).toBe(true)
      expect(lockedTenant.isPublished).toBe(false)
      expect(lockedTenant.hasActiveCustomDomain).toBe(false)
    })

    it('evaluates domainActiveUntil boundary independently without expiring the website', () => {
      const expiredDomain = resolveTenantEntitlements(
        {
          customDomain: 'kopi.com',
          domainActiveUntil: now,
          packageTier: 'pro_basic',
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
          packageTier: 'pro_basic',
          siteActiveUntil: null,
          status: 'published',
        },
        now,
      )
      expect(detachedDomain.isDomainExpired).toBe(false)
      expect(detachedDomain.hasActiveCustomDomain).toBe(false)
    })

    it('enforces creation caps via canCreateProduct and canCreateCategory', () => {
      const trial = resolveTenantEntitlements({ ...base, packageTier: null, status: 'draft' }, now)
      expect(canCreateProduct(trial, 6)).toBe(true)
      expect(canCreateProduct(trial, 7)).toBe(false)
      expect(canCreateProduct(trial, 12)).toBe(false)
      expect(canCreateCategory(trial, 4)).toBe(true)
      expect(canCreateCategory(trial, 5)).toBe(false)

      const instan = resolveTenantEntitlements(
        { ...base, packageTier: 'instan', status: 'published' },
        now,
      )
      expect(canCreateProduct(instan, 19)).toBe(true)
      expect(canCreateProduct(instan, 20)).toBe(false)
      expect(canCreateCategory(instan, 4)).toBe(true)
      expect(canCreateCategory(instan, 5)).toBe(false)
    })

    it('lists the checkout offers the server would accept for each state (P12)', () => {
      const tenant = (
        packageTier: SubscriptionTier | null,
        siteActiveUntil: Date | null = null,
        status: 'draft' | 'published' = 'published',
      ) => ({
        customDomain: null,
        domainActiveUntil: null,
        packageTier,
        siteActiveUntil,
        status,
      })
      const kinds = (input: ReturnType<typeof tenant>) =>
        getCheckoutOffers(input).map(offer => `${offer.tier}:${offer.paymentKind}`)

      expect(kinds(tenant(null, null, 'draft'))).toEqual([
        'instan:activation',
        'pro_basic:activation',
        'pro_advanced:activation',
      ])
      expect(kinds(tenant('trial', null, 'draft'))).toEqual([
        'instan:activation',
        'pro_basic:activation',
        'pro_advanced:activation',
      ])
      expect(kinds(tenant('instan'))).toEqual(['pro_basic:upgrade', 'pro_advanced:upgrade'])
      expect(kinds(tenant('pro_basic'))).toEqual(['pro_advanced:upgrade'])
      expect(kinds(tenant('pro_advanced', new Date('2027-06-01T00:00:00.000Z')))).toEqual([
        'pro_advanced:renewal',
      ])
      // Expired Pro Advanced can only renew; it cannot fall back to a lower plan (D-04).
      expect(kinds(tenant('pro_advanced', new Date('2026-01-01T00:00:00.000Z')))).toEqual([
        'pro_advanced:renewal',
      ])
      expect(kinds(tenant('enterprise'))).toEqual([])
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
    const draftTenant = {
      customDomain: null,
      domainActiveUntil: null,
      packageTier: null,
      siteActiveUntil: null,
      status: 'draft' as const,
    }
    const tenantOn = (
      packageTier: 'instan' | 'pro_advanced' | 'pro_basic' | 'enterprise',
      siteActiveUntil: Date | null = null,
    ) => ({
      customDomain: null,
      domainActiveUntil: null,
      packageTier,
      siteActiveUntil,
      status: 'published' as const,
    })

    it('computes full activation amounts for trial tenants and rejects trial, enterprise, legacy, or unknown tiers (P7)', () => {
      expect(calculateCheckoutAmount(draftTenant, 'instan')).toEqual({
        amountIdr: 299000,
        fromTier: 'trial',
        paymentKind: 'activation',
        success: true,
        targetTier: 'instan',
      })
      expect(calculateCheckoutAmount(draftTenant, 'pro_basic')).toEqual({
        amountIdr: 999000,
        fromTier: 'trial',
        paymentKind: 'activation',
        success: true,
        targetTier: 'pro_basic',
      })
      expect(calculateCheckoutAmount(draftTenant, 'pro_advanced')).toEqual({
        amountIdr: 2490000,
        fromTier: 'trial',
        paymentKind: 'activation',
        success: true,
        targetTier: 'pro_advanced',
      })

      for (const invalidTier of [
        'enterprise',
        'trial',
        '',
        '   ',
        'free',
        'starter',
        'growth',
        'scale',
        'instant',
        'pro',
        'pro-basic',
        'pro-advanced',
        'unknown-tier',
        'toString',
      ]) {
        const result = calculateCheckoutAmount(draftTenant, invalidTier)
        expect(result).toEqual({
          error: expect.any(String),
          status: 400,
          success: false,
        })
      }
    })

    it('p6: upgrades charge the full price of the target plan with no proration', () => {
      expect(calculateCheckoutAmountFromIndex(tenantOn('instan'), 'pro_basic')).toEqual({
        amountIdr: 999000,
        fromTier: 'instan',
        paymentKind: 'upgrade',
        success: true,
        targetTier: 'pro_basic',
      })
      expect(calculateCheckoutAmount(tenantOn('pro_basic'), 'pro_advanced')).toEqual({
        amountIdr: 2490000,
        fromTier: 'pro_basic',
        paymentKind: 'upgrade',
        success: true,
        targetTier: 'pro_advanced',
      })
      expect(calculateCheckoutAmount(tenantOn('instan'), 'pro_advanced')).toEqual({
        amountIdr: 2490000,
        fromTier: 'instan',
        paymentKind: 'upgrade',
        success: true,
        targetTier: 'pro_advanced',
      })
    })

    it('p4/P5: Pro Advanced renews for the full annual price, before or after expiry', () => {
      const expected = {
        amountIdr: 2490000,
        fromTier: 'pro_advanced',
        paymentKind: 'renewal',
        success: true,
        targetTier: 'pro_advanced',
      }
      expect(
        calculateCheckoutAmount(
          tenantOn('pro_advanced', new Date('2027-03-01T00:00:00.000Z')),
          'pro_advanced',
        ),
      ).toEqual(expected)
      expect(
        calculateCheckoutAmount(
          tenantOn('pro_advanced', new Date('2026-10-01T00:00:00.000Z')),
          'pro_advanced',
        ),
      ).toEqual(expected)
    })

    it('p11/P12: rejects Instan renewal, downgrades (including an expired Pro Advanced), and Enterprise tenants', () => {
      const expiredProAdvanced = tenantOn('pro_advanced', new Date('2026-10-01T00:00:00.000Z'))
      for (const [tenant, targetTier] of [
        [tenantOn('instan'), 'instan'],
        [tenantOn('pro_basic'), 'pro_basic'],
        [tenantOn('pro_basic'), 'instan'],
        [tenantOn('pro_advanced'), 'pro_basic'],
        [tenantOn('pro_advanced'), 'instan'],
        [expiredProAdvanced, 'pro_basic'],
        [expiredProAdvanced, 'instan'],
        [tenantOn('enterprise'), 'pro_advanced'],
        [tenantOn('enterprise'), 'pro_basic'],
        [tenantOn('enterprise'), 'instan'],
      ] as const) {
        const result = calculateCheckoutAmount(tenant, targetTier)
        expect(result).toEqual({
          error: expect.any(String),
          status: 400,
          success: false,
        })
      }
    })
  })

  describe('computeTenantTermUpdate (P3 to P6, P9, P13)', () => {
    const now = new Date('2026-12-01T00:00:00.000Z')
    const DAY = 24 * 60 * 60 * 1000
    const plusDays = (from: Date, days: number) => new Date(from.getTime() + days * DAY)
    const empty = { currentDomainActiveUntil: null, currentSiteActiveUntil: null, now }

    it('p3: activating Pro Advanced from Trial sets site and domain to paid date plus 365 days', () => {
      expect(
        computeTenantTermUpdate({
          ...empty,
          currentTier: 'trial',
          paymentKind: 'activation',
          snapshotTier: 'pro_advanced',
        }),
      ).toEqual({
        domainActiveUntil: plusDays(now, 365),
        packageTier: 'pro_advanced',
        siteActiveUntil: plusDays(now, 365),
      })
    })

    it('p4: renewing before expiry adds 365 days to the old expiry for site and domain', () => {
      const siteExpiry = plusDays(now, 40)
      const domainExpiry = plusDays(now, 55)
      expect(
        computeTenantTermUpdate({
          currentDomainActiveUntil: domainExpiry,
          currentSiteActiveUntil: siteExpiry,
          currentTier: 'pro_advanced',
          now,
          paymentKind: 'renewal',
          snapshotTier: 'pro_advanced',
        }),
      ).toEqual({
        domainActiveUntil: plusDays(domainExpiry, 365),
        packageTier: 'pro_advanced',
        siteActiveUntil: plusDays(siteExpiry, 365),
      })
    })

    it('p5: renewing after expiry adds 365 days to the payment date', () => {
      expect(
        computeTenantTermUpdate({
          currentDomainActiveUntil: plusDays(now, -20),
          currentSiteActiveUntil: plusDays(now, -10),
          currentTier: 'pro_advanced',
          now,
          paymentKind: 'renewal',
          snapshotTier: 'pro_advanced',
        }),
      ).toEqual({
        domainActiveUntil: plusDays(now, 365),
        packageTier: 'pro_advanced',
        siteActiveUntil: plusDays(now, 365),
      })
    })

    it('p6: Instan to Pro Basic keeps the website forever and gives the domain 365 days', () => {
      expect(
        computeTenantTermUpdate({
          ...empty,
          currentTier: 'instan',
          paymentKind: 'upgrade',
          snapshotTier: 'pro_basic',
        }),
      ).toEqual({
        domainActiveUntil: plusDays(now, 365),
        packageTier: 'pro_basic',
        siteActiveUntil: null,
      })
    })

    it('p9: Pro Basic to Pro Advanced makes the website annual and never loses remaining domain days', () => {
      const domainExpiry = plusDays(now, 100)
      expect(
        computeTenantTermUpdate({
          currentDomainActiveUntil: domainExpiry,
          currentSiteActiveUntil: null,
          currentTier: 'pro_basic',
          now,
          paymentKind: 'upgrade',
          snapshotTier: 'pro_advanced',
        }),
      ).toEqual({
        domainActiveUntil: plusDays(domainExpiry, 365),
        packageTier: 'pro_advanced',
        siteActiveUntil: plusDays(now, 365),
      })
    })

    it('activating Instan leaves the domain untouched and the website forever', () => {
      expect(
        computeTenantTermUpdate({
          ...empty,
          currentTier: 'trial',
          paymentKind: 'activation',
          snapshotTier: 'instan',
        }),
      ).toEqual({ domainActiveUntil: null, packageTier: 'instan', siteActiveUntil: null })
    })

    it('p13: a late payment for a lower tier never lowers the plan or shortens a term', () => {
      expect(
        computeTenantTermUpdate({
          currentDomainActiveUntil: plusDays(now, 300),
          currentSiteActiveUntil: plusDays(now, 300),
          currentTier: 'pro_advanced',
          now,
          paymentKind: 'upgrade',
          snapshotTier: 'pro_basic',
        }),
      ).toBeNull()
    })

    it('rejects a renewal for a plan without a renewal price', () => {
      expect(() =>
        computeTenantTermUpdate({
          ...empty,
          currentTier: 'pro_basic',
          paymentKind: 'renewal',
          snapshotTier: 'pro_basic',
        }),
      ).toThrow()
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
          packageTier: 'instan',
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
      expect(payload.html).toContain('Paket Template Instan')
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
          packageTier: 'pro_basic',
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
      expect(payload.html).toContain('Pro Basic Tier')
      expect(payload.html).toContain('Online Payment')
      expect(payload.html).toContain('Rp 999.000')
      expect(payload.html).toContain('March 16, 2026')
      expect(payload.html).toContain('00:30 WIB')
      expect(payload.html).toContain('Visit Your Public Storefront')
      expect(payload.html).not.toContain('🎉')
    })

    it('maps all canonical tiers and rejects legacy aliases by falling back to localized defaultTitle', async () => {
      const cases = [
        { expected: 'Paket Template Instan', locale: 'id' as const, tier: 'instan' },
        { expected: 'Paket Pro Basic', locale: 'id' as const, tier: 'pro_basic' },
        { expected: 'Paket Pro Advanced', locale: 'id' as const, tier: 'pro_advanced' },
        { expected: 'Paket Enterprise', locale: 'id' as const, tier: 'enterprise' },
        { expected: 'Paket Uji Coba', locale: 'id' as const, tier: 'trial' },
        { expected: 'Langganan Website MeracikWeb', locale: 'id' as const, tier: 'starter' },
        { expected: 'Langganan Website MeracikWeb', locale: 'id' as const, tier: 'instant' },
        { expected: 'Langganan Website MeracikWeb', locale: 'id' as const, tier: null },
        { expected: 'Instant Template Tier', locale: 'en' as const, tier: 'instan' },
        { expected: 'Pro Basic Tier', locale: 'en' as const, tier: 'pro_basic' },
        { expected: 'Pro Advanced Tier', locale: 'en' as const, tier: 'pro_advanced' },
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
            packageTier: 'instan',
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
              packageTier: 'instan',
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
          packageTier: 'instan',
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
