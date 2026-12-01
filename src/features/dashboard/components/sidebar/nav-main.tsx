'use client'

import type { LucideIcon } from 'lucide-react'

import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import {
  BookOpen,
  LayoutGrid,
  Package,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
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

export function NavMain({ currentLocale = 'id' }: NavMainProps) {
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
      icon: Sparkles,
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

  const settingsItems: NavItem[] = [
    {
      icon: SlidersHorizontal,
      isActive: isRouteActive(pathname, '/dashboard/settings'),
      title: t('sidebar.settings'),
      url: '/dashboard/settings',
    },
  ]
  const helpLabel = t('sidebar.helpDocs')
  const helpHref = resolvedLocale === 'en' ? '/en/help' : '/help'
  const soonLabel = t('sidebar.soonBadge')
  const opensInNewTabLabel = t('sidebar.opensInNewTab')

  const activeButtonClasses =
    'h-10 gap-3 rounded-md border border-transparent px-3 text-sm font-medium text-primary group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0! [&_svg]:size-[18px] data-active:bg-accent-subtle data-active:border-accent-solid data-active:text-accent-text data-active:font-semibold data-active:hover:bg-accent-subtle data-active:hover:text-accent-text'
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
              className="bg-accent-solid h-[18px] w-[3px] shrink-0 rounded-full group-data-[collapsible=icon]:hidden"
            />
          )}
          <item.icon className={cn('shrink-0', item.isActive && 'text-accent-text')} />
          <span className="flex-1 truncate">{item.title}</span>
          {item.isSoon && (
            <Badge
              className="ml-auto shrink-0 font-semibold group-data-[collapsible=icon]:hidden"
              size="sm"
              tone={item.isActive ? 'accent' : 'neutral'}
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
          {renderInternalItems(settingsItems)}
          <SidebarMenuItem>
            <SidebarMenuButton
              className="text-primary h-10 gap-3 rounded-md px-3 text-sm font-medium group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0! [&_svg]:size-[18px]"
              render={<a href={helpHref} rel="noopener noreferrer" target="_blank" />}
              tooltip={helpLabel}
            >
              <BookOpen className="shrink-0" />
              <span className="flex-1 truncate">{helpLabel}</span>
              <span className="sr-only">, {opensInNewTabLabel}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>
    </>
  )
}
