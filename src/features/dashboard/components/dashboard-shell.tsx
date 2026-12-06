/* oxlint-disable tailwindcss/no-conflicting-classes -- accessible skip link */
import type { CSSProperties, ReactNode } from 'react'

import type { SidebarUser } from './sidebar/nav-user'
import type { TenantSwitcherTenant } from './sidebar/tenant-switcher'
import type { AppLocale } from '@/lib/i18n/locales'

import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { buildDashboardSidebarLabels } from './labels'
import { DashboardSidebar } from './sidebar'

export interface DashboardShellProps {
  baseDomain?: string
  children: ReactNode
  currentLocale?: AppLocale
  currentTenant: TenantSwitcherTenant
  user: SidebarUser
}

export function DashboardShell({
  baseDomain,
  children,
  currentLocale = 'id',
  currentTenant,
  user,
}: DashboardShellProps) {
  const resolvedLocale = resolveSupportedLocale(currentLocale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const billingT = createLocaleTranslator(resolvedLocale, 'billing')
  const sidebarLabels = buildDashboardSidebarLabels(t, billingT)
  return (
    <SidebarProvider style={{ '--sidebar-width': '15rem' } as CSSProperties}>
      <a
        className="bg-accent-solid text-on-accent focus-visible:outline-focus sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:px-4 focus:py-2 focus:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2"
        href="#main-content"
      >
        {t('shell.skipToContent')}
      </a>
      <DashboardSidebar
        baseDomain={baseDomain}
        currentLocale={resolvedLocale}
        currentTenant={currentTenant}
        labels={sidebarLabels}
        user={user}
      />
      <SidebarInset className="bg-page text-body">
        <header className="border-separator bg-card sticky top-0 z-10 flex h-14 items-center gap-3 border-b px-4 md:hidden">
          <SidebarTrigger aria-label={t('shell.openNavMenu')} />
          <span className="text-primary truncate text-sm font-semibold">{currentTenant.name}</span>
        </header>
        <main className="flex-1 p-6 lg:p-8" id="main-content">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
