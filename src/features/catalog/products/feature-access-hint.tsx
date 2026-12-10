'use client'

import { useTranslations } from 'next-intl'

import { useProductFeatureAccess } from './feature-access-context'

/**
 * One line under a gated field: names the plan that unlocks it, or marks a Trial showcase. Renders
 * nothing when the plan includes the feature.
 */
export function FeatureAccessHint({
  feature,
  id,
  subject,
}: {
  id?: string
  feature: 'marketplaceCatalog' | 'promo'
  subject: string
}) {
  const t = useTranslations('catalog')
  const access = useProductFeatureAccess()
  const state = access[feature]
  if (state === 'enabled') return null
  const plan = access.planLabels[feature]
  return (
    <p className="text-secondary text-xs" id={id}>
      {state === 'locked'
        ? t('gating.lockedHint', { plan, subject })
        : t('gating.showcaseHint', { plan, subject })}
    </p>
  )
}
