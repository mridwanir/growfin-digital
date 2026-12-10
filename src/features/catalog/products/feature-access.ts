import type { SubscriptionTier, TenantEntitlements } from '@/features/billing'

import { getMinimumTierForFeature } from '@/features/billing'

/**
 * How a plan-gated product feature appears in the product form:
 *
 * - `enabled`: included in the plan;
 * - `showcase`: Trial, active so the owner can see it, marked as a paid feature;
 * - `locked`: not included, shown disabled with the plan that unlocks it.
 */
export type FeatureAccessState = 'enabled' | 'locked' | 'showcase'

export interface ProductFeatureAccess {
  marketplaceCatalog: FeatureAccessState
  planLabels: { marketplaceCatalog: string; promo: string }
  promo: FeatureAccessState
}

export const DEFAULT_PRODUCT_FEATURE_ACCESS: ProductFeatureAccess = {
  marketplaceCatalog: 'enabled',
  planLabels: { marketplaceCatalog: '', promo: '' },
  promo: 'enabled',
}

function toState(enabled: boolean, isShowcase: boolean): FeatureAccessState {
  if (!enabled) return 'locked'
  return isShowcase ? 'showcase' : 'enabled'
}

/**
 * Builds the form state from the website's entitlements. `tierNames` maps a tier to its display
 * name (from `billing.tierBadges`).
 */
export function resolveProductFeatureAccess(
  entitlements: Pick<TenantEntitlements, 'capabilities' | 'isDraftPreview'>,
  tierNames: Record<SubscriptionTier, string>,
): ProductFeatureAccess {
  const { features } = entitlements.capabilities
  const isShowcase = entitlements.isDraftPreview
  return {
    marketplaceCatalog: toState(features.marketplaceCatalog, isShowcase),
    promo: toState(features.promo, isShowcase),
    planLabels: {
      promo: tierNames[getMinimumTierForFeature('promo') ?? 'pro_basic'],
      marketplaceCatalog:
        tierNames[getMinimumTierForFeature('marketplaceCatalog') ?? 'pro_advanced'],
    },
  }
}
