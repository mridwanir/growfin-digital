import type { ReactNode } from 'react'

import { requireActiveTenantContext } from '@/features/auth/server'

import 'server-only'

export async function DashboardGuard({ children }: { children: ReactNode }) {
  await requireActiveTenantContext()
  return children
}
