import type { ReactElement } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { Badge } from '@/components/ui/badge'
import { isSubscriptionTier } from '@/features/billing'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export interface TenantStatusBadgeProps {
  isPlanExpired?: boolean
  label?: string
  locale?: AppLocale
  status: string | null | undefined
}

export function TenantStatusBadge({
  isPlanExpired = false,
  label,
  locale,
  status,
}: TenantStatusBadgeProps): ReactElement {
  const t = createLocaleTranslator(resolveSupportedLocale(locale), 'billing')

  if (isPlanExpired) {
    return <Badge tone="danger">{label ?? t('statuses.expired')}</Badge>
  }

  switch (status) {
    case 'published':
      return <Badge tone="success">{label ?? t('statuses.live')}</Badge>
    case 'locked':
      return <Badge tone="danger">{label ?? t('statuses.locked')}</Badge>
    default:
      return <Badge tone="warning">{label ?? t('statuses.draft')}</Badge>
  }
}

export interface TenantTierBadgeProps {
  label?: string
  locale?: AppLocale
  tier: string | null | undefined
}

export function TenantTierBadge({ label, locale, tier }: TenantTierBadgeProps): ReactElement {
  const t = createLocaleTranslator(resolveSupportedLocale(locale), 'billing')
  const normalizedTier = isSubscriptionTier(tier) ? tier : null

  switch (normalizedTier) {
    case 'enterprise':
      return <Badge tone="spark">{label ?? t('tierBadges.enterprise')}</Badge>
    case 'scale':
      return <Badge tone="spark">{label ?? t('tierBadges.scale')}</Badge>
    case 'growth':
      return <Badge tone="spark">{label ?? t('tierBadges.growth')}</Badge>
    case 'starter':
      return <Badge tone="accent">{label ?? t('tierBadges.starter')}</Badge>
    default:
      return <Badge tone="neutral">{label ?? t('tierBadges.draft')}</Badge>
  }
}
