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
