/* oxlint-disable react/only-export-components -- Next.js route config */
import type { ReactNode } from 'react'

import { NextIntlClientProvider } from 'next-intl'

import { requireActiveTenantContext } from '@/features/auth/server'
import { DashboardShell } from '@/features/dashboard'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export const instant = false

export default async function DashboardWorkspaceLayout({ children }: { children: ReactNode }) {
  const [{ currentTenant, session }, platformLocale] = await Promise.all([
    requireActiveTenantContext(),
    getPlatformRequestLocale(),
  ])
  const messages = getMessagesForLocale(platformLocale)
  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN

  const currentTenantDto = {
    id: currentTenant.id,
    name: currentTenant.name,
    category: currentTenant.category,
    customDomain: currentTenant.customDomain,
    domainActiveUntil: currentTenant.domainActiveUntil?.toISOString() ?? null,
    packageTier: currentTenant.packageTier,
    siteActiveUntil: currentTenant.siteActiveUntil?.toISOString() ?? null,
    slug: currentTenant.slug,
    status: currentTenant.status,
  }

  const userDto = {
    name: session.user.name,
    avatar: session.user.image,
    email: session.user.email,
    role: session.user.role ?? null,
  }

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      timeZone="Asia/Jakarta"
      messages={{
        billing: messages.billing,
        common: messages.common,
        dashboard: messages.dashboard,
      }}
    >
      <DashboardShell
        baseDomain={baseDomain}
        currentLocale={platformLocale}
        currentTenant={currentTenantDto}
        user={userDto}
      >
        {children}
      </DashboardShell>
    </NextIntlClientProvider>
  )
}
