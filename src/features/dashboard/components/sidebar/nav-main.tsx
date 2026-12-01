'use client'

import type { LucideIcon } from 'lucide-react'

import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import {
  BookOpen,
  LayoutGrid,
  Package,
  Palette,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Users,
  Zap,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { Badge } from '@/components/ui/badge'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export interface NavMainProps {
  currentLocale?: AppLocale
  tenantSlug?: string
}

interface NavItem {
  icon: LucideIcon
  isActive: boolean
  isSoon?: boolean
  title: string
  url: string
}

function isRouteActive(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`)
}

export function NavMain({ currentLocale = 'id', tenantSlug: _tenantSlug }: NavMainProps) {
  const pathname = usePathname() || ''
  const resolvedLocale = resolveSupportedLocale(currentLocale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')

  const workspaceItems: NavItem[] = [
    {
      icon: LayoutGrid,
      isActive: pathname === '/dashboard' || pathname === '/dashboard/',
      title: t('sidebar.overview'),
      url: '/dashboard',
    },
    {
      icon: ShoppingBag,
      isActive: isRouteActive(pathname, '/dashboard/orders'),
      isSoon: true,
      title: t('sidebar.orders'),
      url: '/dashboard/orders',
    },
    {
      icon: Package,
      isActive: isRouteActive(pathname, '/dashboard/products'),
      title: t('sidebar.products'),
      url: '/dashboard/products',
    },
    {
      icon: Users,
      isActive: isRouteActive(pathname, '/dashboard/customers'),
      isSoon: true,
      title: t('sidebar.customers'),
      url: '/dashboard/customers',
    },
  ]

  const storefrontItems: NavItem[] = [
    {
      icon: Palette,
      isActive: isRouteActive(pathname, '/dashboard/editor'),
      title: t('sidebar.storefrontEditor'),
      url: '/dashboard/editor',
    },
    {
      icon: Zap,
      isActive: isRouteActive(pathname, '/dashboard/campaigns'),
      isSoon: true,
      title: t('sidebar.campaigns'),
      url: '/dashboard/campaigns',
    },
    {
      icon: Tag,
      isActive: isRouteActive(pathname, '/dashboard/discounts'),
      isSoon: true,
      title: t('sidebar.discounts'),
      url: '/dashboard/discounts',
    },
  ]

  const settingsActive = isRouteActive(pathname, '/dashboard/settings')
  const settingsLabel = t('sidebar.settings')
  const helpLabel = t('sidebar.helpDocs')
  const helpHref = resolvedLocale === 'en' ? '/en/help' : '/help'
  const soonLabel = t('sidebar.soonBadge')
  const opensInNewTabLabel = t('sidebar.opensInNewTab')

  const activeButtonClasses =
    'relative border border-transparent data-active:bg-card data-active:border-accent-border data-active:text-primary data-active:font-semibold data-active:shadow-raised data-active:hover:bg-card'

  const renderInternalItems = (items: NavItem[]) =>
    items.map(item => (
      <SidebarMenuItem key={item.url}>
        <SidebarMenuButton
          aria-current={item.isActive ? 'page' : undefined}
          className={activeButtonClasses}
          isActive={item.isActive}
          render={<Link href={item.url} />}
          tooltip={item.title}
        >
          {item.isActive && (
            <span
              aria-hidden="true"
              className="bg-accent-solid absolute inset-y-1 left-0 w-[3px] rounded-r-full group-data-[collapsible=icon]:hidden"
            />
          )}
          <item.icon className={cn('size-4', item.isActive && 'text-accent-solid')} />
          <span className="flex-1 truncate">{item.title}</span>
          {item.isSoon && (
            <Badge
              className="ml-auto shrink-0 group-data-[collapsible=icon]:hidden"
              size="sm"
              tone="neutral"
            >
              {soonLabel}
            </Badge>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    ))

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>{t('sidebar.workspaceGroup')}</SidebarGroupLabel>
        <SidebarMenu>{renderInternalItems(workspaceItems)}</SidebarMenu>
      </SidebarGroup>

      <SidebarGroup>
        <SidebarGroupLabel>{t('sidebar.storefrontGroup')}</SidebarGroupLabel>
        <SidebarMenu>{renderInternalItems(storefrontItems)}</SidebarMenu>
      </SidebarGroup>

      <SidebarGroup className="mt-auto">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              aria-current={settingsActive ? 'page' : undefined}
              className={activeButtonClasses}
              isActive={settingsActive}
              render={<Link href="/dashboard/settings" />}
              tooltip={settingsLabel}
            >
              {settingsActive && (
                <span
                  aria-hidden="true"
                  className="bg-accent-solid absolute inset-y-1 left-0 w-[3px] rounded-r-full group-data-[collapsible=icon]:hidden"
                />
              )}
              <SlidersHorizontal className={cn('size-4', settingsActive && 'text-accent-solid')} />
              <span className="flex-1 truncate">{settingsLabel}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<a href={helpHref} rel="noopener noreferrer" target="_blank" />}
              tooltip={helpLabel}
            >
              <BookOpen className="size-4" />
              <span className="flex-1 truncate">{helpLabel}</span>
              <span className="sr-only">, {opensInNewTabLabel}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>
    </>
  )
}
