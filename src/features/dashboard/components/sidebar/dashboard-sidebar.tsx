'use client'
import type { DashboardSidebarLabels } from '../labels'
import type { SidebarUser } from './nav-user'
import type { TenantSwitcherTenant } from './tenant-switcher'
import type { AppLocale } from '@/lib/i18n/locales'

import Link from 'next/link'
import * as React from 'react'

import { BrandMark, MeracikWordmark } from '@/components/brand'
import { LocaleSwitcher } from '@/components/shared/locale-switcher'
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

export type { DashboardSidebarLabels }

export interface DashboardSidebarProps extends React.ComponentProps<typeof Sidebar> {
  baseDomain?: string
  currentLocale?: AppLocale
  currentTenant: TenantSwitcherTenant
  labels: DashboardSidebarLabels
  user: SidebarUser
}

export function DashboardSidebar({
  baseDomain,
  currentLocale = 'id',
  currentTenant,
  labels,
  user,
  ...props
}: DashboardSidebarProps) {
  const resolvedLocale = resolveSupportedLocale(currentLocale)
  const helpHref = resolvedLocale === 'en' ? '/en/help' : '/help'

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="gap-4 px-3 pt-4 pb-2">
        <Link
          className="focus-visible:outline-focus flex items-center gap-3 rounded-md px-1 py-0.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 focus-visible:outline-2 focus-visible:outline-offset-2"
          href="/dashboard"
        >
          <span className="border-subtle bg-card shadow-raised flex size-[34px] shrink-0 items-center justify-center rounded-sm border p-1">
            <BrandMark className="h-4 w-auto shrink-0" />
          </span>
          <MeracikWordmark className="group-data-[collapsible=icon]:hidden" size="md" />
        </Link>
        <TenantSwitcher
          baseDomain={baseDomain}
          currentTenant={currentTenant}
          labels={labels.tenantSwitcher}
        />
      </SidebarHeader>
      <SidebarContent>
        <NavMain helpHref={helpHref} labels={labels.navMain} />
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center justify-end px-2 pb-1 group-data-[collapsible=icon]:hidden">
          <LocaleSwitcher currentLocale={resolvedLocale} mode="platform" />
        </div>
        <NavUser labels={labels.navUser} user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
