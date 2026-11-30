/* oxlint-disable react/only-export-components -- Next.js route config */
import type { ReactNode } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { cookies } from 'next/headers'

import { requireActiveTenantContext } from '@/features/auth/server'
import { DashboardShell } from '@/features/dashboard'
import { DEFAULT_LOCALE, NEXT_LOCALE_COOKIE, resolveSupportedLocale } from '@/lib/i18n/locales'

export const instant = false

export async function DashboardGuard({ children }: { children: ReactNode }) {
  await requireActiveTenantContext()
  return children
}

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  let platformLocale: AppLocale = DEFAULT_LOCALE
  try {
    const cookieStore = await cookies()
    platformLocale = resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch (error) {
    if (error && typeof error === 'object' && 'digest' in error) {
      throw error
    }
  }

  const { currentTenant, session } = await requireActiveTenantContext()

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
