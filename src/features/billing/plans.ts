/**
 * Single source of truth for plans (blueprint §2.1 and §2.2). Prices, durations, limits, and
 * feature flags live only here. Display names come from i18n (`billing.tiers.<id>`), never from
 * this file.
 */

/**
 * Ordered by rank: a later tier outranks an earlier one.
 */
export const SUBSCRIPTION_TIERS = [
  'trial',
  'instan',
  'pro_basic',
  'pro_advanced',
  'enterprise',
] as const
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number]

export type PlanBilling = 'annual' | 'custom' | 'one_time' | 'trial'

/**
 * What a renewal extends: only the domain, or both the website and the domain.
 */
export type RenewalScope = 'domain' | 'site_and_domain'

export interface PlanRenewal {
  priceIdr: number
  scope: RenewalScope
}

export interface PlanLimits {
  maxCategories: number
  maxProducts: number
}

export interface PlanCustomDomain {
  allowedTlds: readonly string[]
  enabled: boolean
}

export interface PlanFeatures {
  /**
   * Planned feature (v2.x): defined in config only, not built yet.
   */
  booking: boolean
  /**
   * Variant price modifiers, multi-photo gallery, and specification table.
   */
  marketplaceCatalog: boolean
  /**
   * Compare-at price, discount badge, flash sale (not built), and custom button labels.
   */
  promo: boolean
  removeWatermark: boolean
  /**
   * Planned feature: defined in config only, not built yet.
   */
  storefrontPaymentGateway: boolean
}

export interface PlanCapabilities {
  customDomain: PlanCustomDomain
  features: PlanFeatures
  limits: PlanLimits
}

export interface PlanDefinition {
  billing: PlanBilling
  capabilities: PlanCapabilities
  /**
   * Days added to the domain on activation, upgrade, and renewal. `null`: plan has no domain term.
   */
  domainDurationDays: number | null
  featured: boolean
  id: SubscriptionTier
  priceIdr: number | null
  /**
   * `null`: the plan cannot be renewed in self-serve checkout.
   */
  renewal: PlanRenewal | null
  selfServeCheckout: boolean
  /**
   * Days added to the website on activation, upgrade, and renewal. `null`: the website never
   * expires.
   */
  siteDurationDays: number | null
}

export const PLAN_DEFINITIONS: Record<SubscriptionTier, PlanDefinition> = {
  enterprise: {
    id: 'enterprise',
    billing: 'custom',
    domainDurationDays: null,
    featured: false,
    priceIdr: null,
    renewal: null,
    selfServeCheckout: false,
    siteDurationDays: null,
    capabilities: {
      customDomain: { allowedTlds: ['.com', '.id', 'custom'], enabled: true },
      limits: { maxCategories: 100, maxProducts: 1000 },
      features: {
        booking: true,
        marketplaceCatalog: true,
        promo: true,
        removeWatermark: true,
        storefrontPaymentGateway: true,
      },
    },
  },
  instan: {
    id: 'instan',
    billing: 'one_time',
    domainDurationDays: null,
    featured: false,
    priceIdr: 299000,
    renewal: null,
    selfServeCheckout: true,
    siteDurationDays: null,
    capabilities: {
      customDomain: { allowedTlds: [], enabled: false },
      limits: { maxCategories: 5, maxProducts: 20 },
      features: {
        booking: false,
        marketplaceCatalog: false,
        promo: false,
        removeWatermark: false,
        storefrontPaymentGateway: false,
      },
    },
  },
  pro_advanced: {
    id: 'pro_advanced',
    billing: 'annual',
    domainDurationDays: 365,
    featured: true,
    priceIdr: 2490000,
    renewal: { priceIdr: 2490000, scope: 'site_and_domain' },
    selfServeCheckout: true,
    siteDurationDays: 365,
    capabilities: {
      customDomain: { allowedTlds: ['.com', '.id'], enabled: true },
      limits: { maxCategories: 50, maxProducts: 300 },
      features: {
        booking: true,
        marketplaceCatalog: true,
        promo: true,
        removeWatermark: true,
        storefrontPaymentGateway: true,
      },
    },
  },
  pro_basic: {
    id: 'pro_basic',
    billing: 'one_time',
    domainDurationDays: 365,
    featured: false,
    priceIdr: 999000,
    // Domain renewal for Pro Basic is not offered in self-serve checkout until the owner sets its
    // price (decision Q1, 10 Dec 2026). Set `{ scope: 'domain', priceIdr }` here to enable it.
    renewal: null,
    selfServeCheckout: true,
    siteDurationDays: null,
    capabilities: {
      customDomain: { allowedTlds: ['.com'], enabled: true },
      limits: { maxCategories: 20, maxProducts: 100 },
      features: {
        booking: false,
        marketplaceCatalog: false,
        promo: true,
        removeWatermark: true,
        storefrontPaymentGateway: false,
      },
    },
  },
  trial: {
    id: 'trial',
    billing: 'trial',
    domainDurationDays: null,
    featured: false,
    priceIdr: null,
    renewal: null,
    selfServeCheckout: false,
    siteDurationDays: null,
    capabilities: {
      customDomain: { allowedTlds: [], enabled: false },
      limits: { maxCategories: 5, maxProducts: 7 },
      // Trial showcases promo, marketplace catalog, and booking so the owner sees what upgrades unlock.
      features: {
        booking: true,
        marketplaceCatalog: true,
        promo: true,
        removeWatermark: false,
        storefrontPaymentGateway: false,
      },
    },
  },
}

/**
 * Tiers that can be bought in self-serve checkout, derived from `PLAN_DEFINITIONS`.
 */
export type SelfServeSubscriptionTier = Extract<
  SubscriptionTier,
  'instan' | 'pro_advanced' | 'pro_basic'
>

export const SELF_SERVE_TIERS = SUBSCRIPTION_TIERS.filter(
  tier => PLAN_DEFINITIONS[tier].selfServeCheckout,
) as readonly SelfServeSubscriptionTier[]

const SUBSCRIPTION_TIER_SET: ReadonlySet<string> = new Set(SUBSCRIPTION_TIERS)

export function isSubscriptionTier(value: unknown): value is SubscriptionTier {
  return typeof value === 'string' && SUBSCRIPTION_TIER_SET.has(value)
}

export function isSelfServeTier(value: unknown): value is SelfServeSubscriptionTier {
  return isSubscriptionTier(value) && PLAN_DEFINITIONS[value].selfServeCheckout
}

export function getTierRank(tier: SubscriptionTier): number {
  return SUBSCRIPTION_TIERS.indexOf(tier)
}

/**
 * The lowest self-serve or enterprise tier that has the feature, used for upgrade hints.
 */
export function getMinimumTierForFeature(feature: keyof PlanFeatures): SubscriptionTier | null {
  return (
    SUBSCRIPTION_TIERS.find(
      tier => tier !== 'trial' && PLAN_DEFINITIONS[tier].capabilities.features[feature],
    ) ?? null
  )
}
