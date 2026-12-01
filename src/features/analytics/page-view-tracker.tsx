'use client'

import { useEffect } from 'react'

import { trackEvent } from './client'

export interface PageViewTrackerProps {
  tenantSlug?: string
}

export function PageViewTracker({ tenantSlug }: PageViewTrackerProps) {
  useEffect(() => {
    trackEvent('page_view', undefined, tenantSlug)
  }, [tenantSlug])

  return null
}
