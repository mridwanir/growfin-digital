import type { ReactElement } from 'react'

import { Badge } from '@/components/ui/badge'
import { isSubscriptionTier } from '@/features/billing'

export interface TenantStatusBadgeProps {
  isPlanExpired?: boolean
  label: string
  status: string | null | undefined
}

export function TenantStatusBadge({
  isPlanExpired = false,
  label,
  status,
}: TenantStatusBadgeProps): ReactElement {
  if (isPlanExpired) {
    return <Badge tone="danger">{label}</Badge>
  }

  switch (status) {
    case 'published':
      return <Badge tone="success">{label}</Badge>
    case 'locked':
      return <Badge tone="danger">{label}</Badge>
    default:
      return <Badge tone="warning">{label}</Badge>
  }
}

export interface TenantTierBadgeProps {
  label: string
  tier: string | null | undefined
}

export function TenantTierBadge({ label, tier }: TenantTierBadgeProps): ReactElement {
  const normalizedTier = isSubscriptionTier(tier) ? tier : null

  switch (normalizedTier) {
    case 'enterprise':
      return <Badge tone="spark">{label}</Badge>
    case 'scale':
      return <Badge tone="spark">{label}</Badge>
    case 'growth':
      return <Badge tone="spark">{label}</Badge>
    case 'starter':
      return <Badge tone="accent">{label}</Badge>
    default:
      return <Badge tone="neutral">{label}</Badge>
  }
}
