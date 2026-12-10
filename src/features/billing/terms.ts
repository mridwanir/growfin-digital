import type { SubscriptionTier } from './plans'
import type { PaymentKind } from '@/db/schema/subscription-payments'

import { getTierRank, PLAN_DEFINITIONS } from './plans'
import { InvalidSubscriptionTierError } from './types'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DEFAULT_TERM_DAYS = 365

/**
 * Extends from the current expiry when it is still in the future, otherwise from `now`.
 */
function computeExtendedDate(
  currentExpiry: Date | null | undefined,
  durationDays: number,
  now: Date,
): Date {
  const baseMs =
    currentExpiry &&
    Number.isFinite(currentExpiry.getTime()) &&
    currentExpiry.getTime() > now.getTime()
      ? currentExpiry.getTime()
      : now.getTime()
  return new Date(baseMs + durationDays * MS_PER_DAY)
}

interface TenantTermUpdate {
  domainActiveUntil: Date | null
  packageTier: SubscriptionTier
  siteActiveUntil: Date | null
}

/**
 * Computes the tenant's new plan and expiry dates from the frozen payment. Pure: no database
 * access.
 *
 * - `activation` and `upgrade`: the tenant moves to the paid tier; expiry follows the target plan
 *   rule (blueprint §2.1). Remaining days are never lost: a still-running domain term is extended.
 * - `renewal`: the tier stays, and the term that the plan defines is extended.
 * - A paid order for a tier below the tenant's current tier (for example an old pending order paid
 *   late) is recorded but never lowers the plan or shortens a term. Returns `null` then.
 */
export function computeTenantTermUpdate(params: {
  currentDomainActiveUntil: Date | null
  currentSiteActiveUntil: Date | null
  currentTier: SubscriptionTier
  now: Date
  paymentKind: PaymentKind
  snapshotTier: SubscriptionTier
}): TenantTermUpdate | null {
  const { currentDomainActiveUntil, currentSiteActiveUntil, currentTier, now, paymentKind } = params
  const targetPlan = PLAN_DEFINITIONS[params.snapshotTier]

  if (paymentKind === 'renewal') {
    if (!targetPlan.renewal) {
      throw new InvalidSubscriptionTierError(params.snapshotTier)
    }
    const extendsSite = targetPlan.renewal.scope === 'site_and_domain'
    return {
      packageTier: currentTier,
      domainActiveUntil: computeExtendedDate(
        currentDomainActiveUntil,
        targetPlan.domainDurationDays ?? DEFAULT_TERM_DAYS,
        now,
      ),
      siteActiveUntil: extendsSite
        ? computeExtendedDate(
            currentSiteActiveUntil,
            targetPlan.siteDurationDays ?? DEFAULT_TERM_DAYS,
            now,
          )
        : currentSiteActiveUntil,
    }
  }

  if (getTierRank(currentTier) > getTierRank(params.snapshotTier)) {
    return null
  }

  return {
    packageTier: params.snapshotTier,
    domainActiveUntil:
      targetPlan.domainDurationDays === null
        ? currentDomainActiveUntil
        : computeExtendedDate(currentDomainActiveUntil, targetPlan.domainDurationDays, now),
    siteActiveUntil:
      targetPlan.siteDurationDays === null
        ? null
        : computeExtendedDate(currentSiteActiveUntil, targetPlan.siteDurationDays, now),
  }
}
