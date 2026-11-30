import type { SubscriptionTier } from './plans'
import type { TenantEntitlementInput } from './policy'
import type { StoreStatus } from '@/db/schema/auth'

import { isSubscriptionTier } from './plans'

export interface LegacyTenantEntitlementSource {
  packageTier: string | null | undefined
  status: StoreStatus
  customDomain: string | null
  siteActiveUntil: Date | string | null
  domainActiveUntil: Date | string | null
}

export function mapLegacyPackageTier(
  packageTier: string | null | undefined,
  status?: StoreStatus,
): SubscriptionTier | null {
  if (!packageTier) return null
  if (isSubscriptionTier(packageTier)) return packageTier
  if (packageTier === 'instant' || packageTier === 'instan') return 'starter'
  if (packageTier === 'pro' || packageTier === 'pro-basic' || packageTier === 'pro-advanced') {
    return 'growth'
  }
  if (packageTier === 'free' || packageTier === 'free_trial') {
    return status === 'draft' ? null : 'starter'
  }
  return null
}

export function toEntitlementInput(tenant: LegacyTenantEntitlementSource): TenantEntitlementInput {
  return {
    customDomain: tenant.customDomain,
    domainActiveUntil: tenant.domainActiveUntil,
    packageTier: mapLegacyPackageTier(tenant.packageTier, tenant.status),
    siteActiveUntil: tenant.siteActiveUntil,
    status: tenant.status,
  }
}
