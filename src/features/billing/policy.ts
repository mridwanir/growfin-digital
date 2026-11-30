import type { PlanDefinition, SubscriptionTier, TierCapabilities } from './plans'
import type { StoreStatus } from '@/db/schema/auth'

import {
  DRAFT_PREVIEW_CAPABILITIES,
  isSubscriptionTier,
  PLAN_DEFINITIONS,
  SUBSCRIPTION_TIERS,
} from './plans'

export interface TenantEntitlementInput {
  packageTier: SubscriptionTier | null
  status: StoreStatus
  customDomain: string | null
  siteActiveUntil: Date | string | null
  domainActiveUntil: Date | string | null
}

export interface TenantEntitlementSource {
  customDomain?: string | null
  domainActiveUntil?: Date | string | null
  packageTier?: string | null
  siteActiveUntil?: Date | string | null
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
  tier: SubscriptionTier | null
  plan: PlanDefinition | null
  isDraftPreview: boolean
  isPublished: boolean
  isLocked: boolean
  isPlanExpired: boolean
  hasActiveCustomDomain: boolean
  isDomainExpired: boolean
  capabilities: TierCapabilities
}

export type CheckoutCalculationResult =
  | {
      amountIdr: number
      fromTier: SubscriptionTier | null
      paymentKind: 'tier_activation' | 'tier_upgrade'
      success: true
      targetTier: Exclude<SubscriptionTier, 'enterprise'>
    }
  | {
      error: string
      status: 400
      success: false
    }

const SELF_SERVE_UPGRADE_TIERS: readonly SubscriptionTier[] = SUBSCRIPTION_TIERS.filter(
  tier => PLAN_DEFINITIONS[tier].selfServeCheckout,
)

export function resolveTenantEntitlements(
  tenant: TenantEntitlementInput,
  now: Date = new Date(),
): TenantEntitlements {
  const tier =
    tenant.packageTier && isSubscriptionTier(tenant.packageTier) ? tenant.packageTier : null
  const plan = tier ? PLAN_DEFINITIONS[tier] : null

  const isDraftPreview = tier === null || tenant.status === 'draft'
  const isLocked = tenant.status === 'locked'
  const siteActiveUntilDate = tenant.siteActiveUntil
    ? tenant.siteActiveUntil instanceof Date
      ? tenant.siteActiveUntil
      : new Date(tenant.siteActiveUntil)
    : null
  const isPlanExpired = Boolean(
    siteActiveUntilDate && siteActiveUntilDate.getTime() <= now.getTime(),
  )
  const isPublished = tenant.status === 'published' && !isDraftPreview
  const capabilities = isDraftPreview || !plan ? DRAFT_PREVIEW_CAPABILITIES : plan.capabilities

  const domainActiveUntilDate = tenant.domainActiveUntil
    ? tenant.domainActiveUntil instanceof Date
      ? tenant.domainActiveUntil
      : new Date(tenant.domainActiveUntil)
    : null
  const isDomainExpired = Boolean(
    tenant.customDomain &&
    domainActiveUntilDate &&
    domainActiveUntilDate.getTime() <= now.getTime(),
  )
  const hasActiveCustomDomain =
    capabilities.customDomain &&
    Boolean(tenant.customDomain) &&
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

export function canCreateProduct(entitlements: TenantEntitlements, currentCount: number): boolean {
  return currentCount < entitlements.capabilities.maxProducts
}

export function canCreateCategory(entitlements: TenantEntitlements, currentCount: number): boolean {
  return currentCount < entitlements.capabilities.maxCategories
}

export function getSelectableUpgradeTiers(entitlements: TenantEntitlements): SubscriptionTier[] {
  if (entitlements.tier === null || entitlements.isDraftPreview || entitlements.isPlanExpired) {
    return [...SELF_SERVE_UPGRADE_TIERS]
  }
  const currentRank = SUBSCRIPTION_TIERS.indexOf(entitlements.tier)
  return SELF_SERVE_UPGRADE_TIERS.filter(tier => SUBSCRIPTION_TIERS.indexOf(tier) > currentRank)
}

export function calculateCheckoutAmount(
  tenant: TenantEntitlementInput,
  targetTier: string,
  now: Date = new Date(),
): CheckoutCalculationResult {
  const normalizedTarget = typeof targetTier === 'string' ? targetTier.trim() : ''
  if (!normalizedTarget) {
    return {
      error: 'Subscription tier is required',
      status: 400,
      success: false,
    }
  }

  if (!isSubscriptionTier(normalizedTarget)) {
    return {
      error: `Unsupported subscription tier: ${normalizedTarget}`,
      status: 400,
      success: false,
    }
  }

  if (normalizedTarget === 'enterprise') {
    return {
      error: 'Enterprise tier is not available for self-serve checkout',
      status: 400,
      success: false,
    }
  }

  const targetPlan = PLAN_DEFINITIONS[normalizedTarget]
  if (!targetPlan.selfServeCheckout || targetPlan.priceIdr === null) {
    return {
      error: `Subscription tier is not available for self-serve checkout: ${normalizedTarget}`,
      status: 400,
      success: false,
    }
  }

  const entitlements = resolveTenantEntitlements(tenant, now)

  if (
    entitlements.tier === null ||
    entitlements.isDraftPreview ||
    entitlements.isPlanExpired ||
    tenant.siteActiveUntil !== null
  ) {
    return {
      amountIdr: targetPlan.priceIdr,
      fromTier: entitlements.tier,
      paymentKind: 'tier_activation',
      success: true,
      targetTier: normalizedTarget,
    }
  }

  const currentTier = entitlements.tier
  const currentRank = SUBSCRIPTION_TIERS.indexOf(currentTier)
  const targetRank = SUBSCRIPTION_TIERS.indexOf(normalizedTarget)

  if (targetRank <= currentRank) {
    const error =
      targetRank === currentRank
        ? 'Tenant is already on this subscription tier'
        : 'Tier downgrades are not supported via self-serve checkout'
    return {
      error,
      status: 400,
      success: false,
    }
  }

  const currentPlan = PLAN_DEFINITIONS[currentTier]
  if (currentPlan.priceIdr === null) {
    return {
      error: 'Current plan pricing does not support self-serve upgrades',
      status: 400,
      success: false,
    }
  }

  return {
    amountIdr: targetPlan.priceIdr - currentPlan.priceIdr,
    fromTier: currentTier,
    paymentKind: 'tier_upgrade',
    success: true,
    targetTier: normalizedTarget,
  }
}
