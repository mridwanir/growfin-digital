'use client'

import type { AppLocale } from '@/lib/i18n/locales'

import { Store } from 'lucide-react'
import * as React from 'react'

import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { isSubscriptionTier } from '@/features/billing'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export interface TenantSwitcherTenant {
  id: string
  name: string
  slug: string
  packageTier?: string | null
  category?: string | null
  [key: string]: unknown
}

export interface TenantSwitcherProps {
  currentTenant: TenantSwitcherTenant
  locale?: AppLocale
}

export function TenantSwitcher({ currentTenant, locale }: TenantSwitcherProps) {
  const t = createLocaleTranslator(resolveSupportedLocale(locale), 'billing')
  const tierLabel = isSubscriptionTier(currentTenant.packageTier)
    ? t(`tiers.${currentTenant.packageTier}`)
    : t('tiers.draft')

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg">
          <div className="bg-accent-solid text-on-accent flex aspect-square size-8 items-center justify-center rounded-lg">
            <Store className="size-4" />
          </div>
          <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-semibold">{currentTenant.name}</span>
            <span className="text-secondary truncate text-xs">{tierLabel}</span>
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
