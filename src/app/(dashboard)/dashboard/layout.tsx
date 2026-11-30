/* oxlint-disable react/only-export-components -- Next.js route config */
import type { ReactNode } from 'react'

import { getLocale } from 'next-intl/server'

import { requireActiveTenantContext } from '@/features/auth/server'
import { DashboardShell } from '@/features/dashboard'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

export const instant = false

export async function DashboardGuard({ children }: { children: ReactNode }) {
  await requireActiveTenantContext()
  return children
}

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { currentTenant, session } = await requireActiveTenantContext()
  const platformLocale = resolveSupportedLocale(await getLocale())

  const currentTenantDto = {
    id: currentTenant.id,
    name: currentTenant.name,
    category: currentTenant.category,
    packageTier: currentTenant.packageTier,
    slug: currentTenant.slug,
  }

  const userDto = {
    name: session.user.name,
    avatar: session.user.image,
    email: session.user.email,
    role: session.user.role ?? null,
  }

  return (
    <DashboardShell currentLocale={platformLocale} currentTenant={currentTenantDto} user={userDto}>
      {children}
    </DashboardShell>
  )
}
