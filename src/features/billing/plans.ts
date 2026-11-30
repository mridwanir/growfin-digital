export const SUBSCRIPTION_TIERS = ['starter', 'growth', 'scale', 'enterprise'] as const
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number]

export interface TierCapabilities {
  maxProducts: number
  maxCategories: number
  customDomain: boolean
  allowedDomainTlds: readonly string[]
  removeBranding: boolean
  variantPriceModifiers: boolean
  compareAtPricing: boolean
  customCtaLabels: boolean
  promoEngine: boolean
  nativeBookingEngine: boolean
  paymentGateway: boolean
  customIntegrations: boolean
}

export interface PlanDefinition {
  id: SubscriptionTier
  name: string
  priceIdr: number | null
  priceDisplay: string
  billingPeriodLabel: string
  durationDays: number | null
  includedDomainYears: number | null
  featured: boolean
  selfServeCheckout: boolean
  capabilities: TierCapabilities
}

export const DRAFT_PREVIEW_CAPABILITIES: TierCapabilities = {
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
}

export const PLAN_DEFINITIONS: Record<SubscriptionTier, PlanDefinition> = {
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    billingPeriodLabel: 'Custom',
    durationDays: null,
    featured: false,
    includedDomainYears: null,
    priceDisplay: 'Custom',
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
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    billingPeriodLabel: 'Lifetime',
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
  },
  scale: {
    id: 'scale',
    name: 'Scale',
    billingPeriodLabel: 'Lifetime',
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
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    billingPeriodLabel: 'Lifetime',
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
  },
}

const SUBSCRIPTION_TIER_SET: ReadonlySet<string> = new Set(SUBSCRIPTION_TIERS)

export function isSubscriptionTier(value: unknown): value is SubscriptionTier {
  return typeof value === 'string' && SUBSCRIPTION_TIER_SET.has(value)
}
