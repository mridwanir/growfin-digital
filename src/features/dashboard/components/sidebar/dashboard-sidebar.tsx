'use client'
import type { SidebarUser } from './nav-user'
import type { TenantSwitcherTenant } from './tenant-switcher'
import type { AppLocale } from '@/lib/i18n/locales'

import Link from 'next/link'
import * as React from 'react'

import { BrandMark, MeracikWordmark } from '@/components/brand'
import { LocaleSwitcher } from '@/components/ui/locale-switcher'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { NavMain } from './nav-main'
import { NavUser } from './nav-user'
import { TenantSwitcher } from './tenant-switcher'

export interface DashboardSidebarProps extends React.ComponentProps<typeof Sidebar> {
  baseDomain?: string
  currentLocale?: AppLocale
  currentTenant: TenantSwitcherTenant
  user: SidebarUser
}

export function DashboardSidebar({
  baseDomain,
  currentLocale = 'id',
  currentTenant,
  user,
  ...props
}: DashboardSidebarProps) {
  const resolvedLocale = resolveSupportedLocale(currentLocale)

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="gap-2">
        <Link
          className="focus-visible:outline-focus flex items-center gap-2 rounded-md px-2 py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 focus-visible:outline-2 focus-visible:outline-offset-2"
          href="/dashboard"
        >
          <BrandMark className="h-4 w-auto shrink-0" />
          <MeracikWordmark className="group-data-[collapsible=icon]:hidden" size="sm" />
        </Link>
        <TenantSwitcher
          baseDomain={baseDomain}
          currentTenant={currentTenant}
          locale={resolvedLocale}
        />
      </SidebarHeader>
      <SidebarContent>
        <NavMain currentLocale={resolvedLocale} tenantSlug={currentTenant.slug} />
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center justify-end px-2 pb-1 group-data-[collapsible=icon]:hidden">
          <LocaleSwitcher currentLocale={resolvedLocale} mode="platform" />
        </div>
        <NavUser currentLocale={resolvedLocale} user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
