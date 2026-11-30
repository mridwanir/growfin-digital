import type { ReactElement } from 'react'

import { Badge } from '@/components/ui/badge'

export interface TenantStatusBadgeProps {
  status: string | null | undefined
}

export function TenantStatusBadge({ status }: TenantStatusBadgeProps): ReactElement {
  switch (status) {
    case 'published':
      return <Badge tone="success">Aktif (Live)</Badge>
    case 'locked':
      return <Badge tone="danger">Terkunci (Expired)</Badge>
    default:
      return <Badge tone="warning">Draft</Badge>
  }
}

export interface TenantTierBadgeProps {
  tier: string | null | undefined
}

export function TenantTierBadge({ tier }: TenantTierBadgeProps): ReactElement {
  switch (tier) {
    case 'enterprise':
      return <Badge tone="spark">ENTERPRISE</Badge>
    case 'scale':
      return <Badge tone="spark">SCALE</Badge>
    case 'growth':
      return <Badge tone="spark">GROWTH</Badge>
    case 'starter':
      return <Badge tone="accent">STARTER</Badge>
    case 'pro':
      return <Badge tone="spark">PRO</Badge>
    case 'instant':
      return <Badge tone="accent">INSTANT</Badge>
    default:
      return <Badge tone="neutral">FREE DEMO</Badge>
  }
}
