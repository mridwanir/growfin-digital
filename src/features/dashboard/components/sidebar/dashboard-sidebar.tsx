'use client'
import type { SidebarUser } from './nav-user'
import type { TenantSwitcherTenant } from './tenant-switcher'
import type { AppLocale } from '@/lib/i18n/locales'

import * as React from 'react'

import { LocaleSwitcher } from '@/components/ui/locale-switcher'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'

import { NavMain } from './nav-main'
import { NavUser } from './nav-user'
import { TenantSwitcher } from './tenant-switcher'

export interface DashboardSidebarProps extends React.ComponentProps<typeof Sidebar> {
  currentLocale?: AppLocale
  currentTenant: TenantSwitcherTenant
  user: SidebarUser
}

export function DashboardSidebar({
  currentLocale = 'id',
  currentTenant,
  user,
  ...props
}: DashboardSidebarProps) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TenantSwitcher currentTenant={currentTenant} locale={currentLocale} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain tenantSlug={currentTenant.slug} />
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center justify-end px-2 pb-1 group-data-[collapsible=icon]:hidden">
          <LocaleSwitcher currentLocale={currentLocale} mode="platform" />
        </div>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
