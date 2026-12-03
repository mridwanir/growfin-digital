'use client'

import type { AppLocale } from '@/lib/i18n/locales'

import { ChevronDown, ExternalLink, Settings, Store } from 'lucide-react'
import Link from 'next/link'

import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { serializeSettingsTabHref } from '../../search-params'
import { TenantTierBadge } from '../tenant-badges'

export interface TenantSwitcherTenant {
  id: string
  name: string
  slug: string
  customDomain?: string | null
  domainActiveUntil?: Date | null
  packageTier?: string | null
  status?: string | null
  siteActiveUntil?: Date | null
  category?: string | null
  [key: string]: unknown
}

export interface TenantSwitcherProps {
  baseDomain?: string
  currentTenant: TenantSwitcherTenant
  locale?: AppLocale
}

export function TenantSwitcher({
  baseDomain = DEFAULT_BASE_DOMAIN,
  currentTenant,
  locale,
}: TenantSwitcherProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const billingT = createLocaleTranslator(resolvedLocale, 'billing')
  const dashboardT = createLocaleTranslator(resolvedLocale, 'dashboard')

  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(currentTenant))
  const activeCustomDomain = !entitlements.isDomainExpired
    ? currentTenant.customDomain?.trim()
    : null
  const host = activeCustomDomain || `${currentTenant.slug}.${baseDomain}`
  const storefrontUrl = `https://${host}`
  const isPublished = currentTenant.status === 'published' && !entitlements.isPlanExpired
  const statusLabel = entitlements.isPlanExpired
    ? billingT('statuses.expired')
    : currentTenant.status === 'published'
      ? billingT('statuses.live')
      : billingT('statuses.draft')

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover>
          <PopoverTrigger
            render={
              <SidebarMenuButton
                className="bg-card border-subtle hover:bg-card-hover data-popup-open:bg-card shadow-raised h-auto min-h-[68px] gap-2 rounded-md border px-2.5 py-2 group-data-[collapsible=icon]:min-h-0 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:shadow-none"
                size="lg"
                tooltip={currentTenant.name}
              />
            }
          >
            <div className="bg-accent-solid text-on-accent flex aspect-square size-8 shrink-0 items-center justify-center rounded-[4px]">
              <Store className="size-4" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col text-left leading-tight group-data-[collapsible=icon]:hidden">
              <span className="text-primary truncate text-sm font-semibold">
                {currentTenant.name}
              </span>
              <span className="text-secondary truncate text-xs">{host}</span>
            </div>
            <ChevronDown className="text-secondary ml-auto size-4 shrink-0 group-data-[collapsible=icon]:hidden" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 gap-3 p-3" side="bottom" sideOffset={6}>
            <div className="flex flex-col gap-1">
              <span className="text-secondary text-xs font-medium">
                {dashboardT('sidebar.activeBusiness')}
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="text-primary truncate text-sm font-semibold">
                  {currentTenant.name}
                </span>
                <Badge size="sm" tone="neutral">
                  {statusLabel}
                </Badge>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-secondary font-medium">
                {dashboardT('sidebar.subscriptionTier')}
              </span>
              <TenantTierBadge locale={resolvedLocale} tier={currentTenant.packageTier} />
            </div>

            <div className="flex flex-col gap-0.5 text-xs">
              <span className="text-secondary font-medium">
                {dashboardT('sidebar.storefrontUrl')}
              </span>
              <span className="text-primary truncate font-mono text-xs">{storefrontUrl}</span>
            </div>

            <Separator />

            <div className="flex flex-col gap-1">
              <Link
                className="text-body hover:bg-sunken hover:text-primary focus-visible:outline-focus flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                href={serializeSettingsTabHref('general')}
              >
                <Settings className="size-4 shrink-0" />
                <span>{dashboardT('sidebar.businessSettings')}</span>
              </Link>
              {isPublished ? (
                <a
                  className="text-body hover:bg-sunken hover:text-primary focus-visible:outline-focus flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                  href={storefrontUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ExternalLink className="size-4 shrink-0" />
                  <span>{dashboardT('sidebar.openStorefront')}</span>
                </a>
              ) : (
                <Link
                  className="text-body hover:bg-sunken hover:text-primary focus-visible:outline-focus flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                  href={`/preview/${currentTenant.slug}`}
                >
                  <ExternalLink className="size-4 shrink-0" />
                  <span>{dashboardT('sidebar.previewDraft')}</span>
                </Link>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
