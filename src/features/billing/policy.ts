import type {
  PlanCapabilities,
  PlanDefinition,
  SelfServeSubscriptionTier,
  SubscriptionTier,
} from './plans'
import type { StoreStatus } from '@/db/schema/auth'
import type { PaymentKind } from '@/db/schema/subscription-payments'

import {
  getTierRank,
  isSelfServeTier,
  isSubscriptionTier,
  PLAN_DEFINITIONS,
  SELF_SERVE_TIERS,
} from './plans'

export interface TenantEntitlementInput {
  /**
   * `null` is normalized to `trial`.
   */
  packageTier: SubscriptionTier | null
  status: StoreStatus
  customDomain: string | null
  siteActiveUntil: Date | null
  domainActiveUntil: Date | null
}

export interface TenantEntitlementSource {
  customDomain?: string | null
  domainActiveUntil?: Date | null
  packageTier?: string | null
  siteActiveUntil?: Date | null
  status?: string | null
}

export function toStoreStatus(status: string | null | undefined): StoreStatus {
  if (
    status === 'published' ||
    status === 'suspended' ||
    status === 'locked' ||
    status === 'draft'
  ) {
    return status
  }
  return 'draft'
}

export function toTenantEntitlementInput(tenant: TenantEntitlementSource): TenantEntitlementInput {
  return {
    customDomain: tenant.customDomain ?? null,
    domainActiveUntil: tenant.domainActiveUntil ?? null,
    packageTier: isSubscriptionTier(tenant.packageTier) ? tenant.packageTier : null,
    siteActiveUntil: tenant.siteActiveUntil ?? null,
    status: toStoreStatus(tenant.status),
  }
}

export interface TenantEntitlements {
  tier: SubscriptionTier
  plan: PlanDefinition
  isDraftPreview: boolean
  isPublished: boolean
  isLocked: boolean
  isPlanExpired: boolean
  hasActiveCustomDomain: boolean
  isDomainExpired: boolean
  capabilities: PlanCapabilities
}

export type CheckoutCalculationResult =
  | {
      amountIdr: number
      fromTier: SubscriptionTier
      paymentKind: PaymentKind
      success: true
      targetTier: SelfServeSubscriptionTier
    }
  | {
      error: string
      status: 400
      success: false
    }

export interface CheckoutOffer {
  amountIdr: number
  paymentKind: PaymentKind
  tier: SelfServeSubscriptionTier
}

/**
 * Normalizes the stored tier: `null`, unknown, or legacy values mean `trial`. The input may be a
 * raw tenant row (`packageTier: string | null`), so unknown strings are tolerated.
 */
export function resolveEffectiveTier(packageTier: string | null | undefined): SubscriptionTier {
  return isSubscriptionTier(packageTier) ? packageTier : 'trial'
}

export function resolveTenantEntitlements(
  tenant: TenantEntitlementInput | TenantEntitlementSource,
  now: Date = new Date(),
): TenantEntitlements {
  const tier = resolveEffectiveTier(tenant.packageTier)
  const plan = PLAN_DEFINITIONS[tier]
  const status = toStoreStatus(tenant.status)
  const siteActiveUntil = tenant.siteActiveUntil ?? null
  const domainActiveUntil = tenant.domainActiveUntil ?? null
  const customDomain = tenant.customDomain ?? null

  const isDraftPreview = tier === 'trial' || status === 'draft'
  const isLocked = status === 'locked'
  const isPlanExpired = Boolean(siteActiveUntil && siteActiveUntil.getTime() <= now.getTime())
  const isPublished = status === 'published' && !isDraftPreview
  const capabilities = isDraftPreview ? PLAN_DEFINITIONS.trial.capabilities : plan.capabilities

  const isDomainExpired = Boolean(
    customDomain && domainActiveUntil && domainActiveUntil.getTime() <= now.getTime(),
  )
  const hasActiveCustomDomain =
    capabilities.customDomain.enabled &&
    Boolean(customDomain) &&
    !isDomainExpired &&
    !isPlanExpired &&
    !isLocked

  return {
    capabilities,
    hasActiveCustomDomain,
    isDomainExpired,
    isDraftPreview,
    isLocked,
    isPlanExpired,
    isPublished,
    plan,
    tier,
  }
}

/**
 * Capabilities that apply to public storefront output: the tier's own capabilities, except that a
 * trial or draft website is shown with trial capabilities.
 */
export function resolveStorefrontCapabilities(
  tenant: TenantEntitlementInput | TenantEntitlementSource,
): PlanCapabilities {
  return resolveTenantEntitlements(tenant).capabilities
}

export function canCreateProduct(entitlements: TenantEntitlements, currentCount: number): boolean {
  return currentCount < entitlements.capabilities.limits.maxProducts
}

export function canCreateCategory(entitlements: TenantEntitlements, currentCount: number): boolean {
  return currentCount < entitlements.capabilities.limits.maxCategories
}

function reject(error: string): CheckoutCalculationResult {
  return { error, status: 400, success: false }
}

export function calculateCheckoutAmount(
  tenant: TenantEntitlementInput,
  targetTier: string,
): CheckoutCalculationResult {
  const normalizedTarget = typeof targetTier === 'string' ? targetTier.trim() : ''
  if (!normalizedTarget) {
    return reject('Subscription tier is required')
  }

  if (!isSubscriptionTier(normalizedTarget)) {
    return reject(`Unsupported subscription tier: ${normalizedTarget}`)
  }

  if (normalizedTarget === 'enterprise') {
    return reject('Enterprise tier is not available for self-serve checkout')
  }

  if (!isSelfServeTier(normalizedTarget)) {
    return reject(`Subscription tier is not available for self-serve checkout: ${normalizedTarget}`)
  }

  const targetPlan = PLAN_DEFINITIONS[normalizedTarget]
  if (targetPlan.priceIdr === null) {
    return reject(`Subscription tier is not available for self-serve checkout: ${normalizedTarget}`)
  }

  const currentTier = resolveEffectiveTier(tenant.packageTier)

  // Trial (and unset) websites buy a plan at its full price.
  if (currentTier === 'trial') {
    return {
      amountIdr: targetPlan.priceIdr,
      fromTier: currentTier,
      paymentKind: 'activation',
      success: true,
      targetTier: normalizedTarget,
    }
  }

  const currentRank = getTierRank(currentTier)
  const targetRank = getTierRank(normalizedTarget)

  if (targetRank > currentRank) {
    // Upgrade: full price of the target plan, no proration (blueprint §2.1, D-05).
    return {
      amountIdr: targetPlan.priceIdr,
      fromTier: currentTier,
      paymentKind: 'upgrade',
      success: true,
      targetTier: normalizedTarget,
    }
  }

  if (targetRank === currentRank) {
    // Renewal is only for the same plan, and only when the plan defines a renewal price. This
    // also covers an expired plan: there is no way to "downgrade" by letting a plan lapse (D-04).
    if (!targetPlan.renewal) {
      return reject('Tenant is already on this subscription tier')
    }
    return {
      amountIdr: targetPlan.renewal.priceIdr,
      fromTier: currentTier,
      paymentKind: 'renewal',
      success: true,
      targetTier: normalizedTarget,
    }
  }

  return reject('Tier downgrades are not supported via self-serve checkout')
}

/**
 * The self-serve offers that `calculateCheckoutAmount` would accept for this tenant. The pricing UI
 * uses this, so buttons never offer something the server rejects.
 */
export function getCheckoutOffers(tenant: TenantEntitlementInput): CheckoutOffer[] {
  const offers: CheckoutOffer[] = []
  for (const tier of SELF_SERVE_TIERS) {
    const result = calculateCheckoutAmount(tenant, tier)
    if (result.success) {
      offers.push({ amountIdr: result.amountIdr, paymentKind: result.paymentKind, tier })
    }
  }
  return offers
}
