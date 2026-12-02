/* oxlint-disable next/no-img-element -- Dynamic storefront logos require raw img elements for CDN URLs */
import type { StorefrontFooterLabels, StorefrontHeaderNavLabels } from '../i18n'
import type { HeaderNavContent, HeaderNavLink, SerializedTenant, StorefrontBlock } from '../types'
import type { OperatingHours } from '@/db/schema/auth'
import type { BrandingContent } from '@/db/schema/storefront'

import { cn } from 'cn'
import { Clock } from 'lucide-react'

import { DEFAULT_FOOTER_LABELS, DEFAULT_HEADER_NAV_LABELS } from '../i18n'
import { StorefrontIntent } from '../intent'
import { HeaderNavSearchTrigger } from './header-nav-triggers'

export interface HeaderNavBlockProps {
  block: StorefrontBlock<HeaderNavContent>
  tenant: SerializedTenant
  labels?: Partial<StorefrontHeaderNavLabels>
  navigationLabels?: Partial<StorefrontFooterLabels['navigation']>
  className?: string
}

export function HeaderNavBlock({
  block,
  tenant,
  labels,
  navigationLabels,
  className,
}: HeaderNavBlockProps) {
  const resolvedLabels = { ...DEFAULT_HEADER_NAV_LABELS, ...labels }
  const resolvedNavLabels = { ...DEFAULT_FOOTER_LABELS.navigation, ...navigationLabels }
  const branding =
    'brandingContent' in tenant && tenant.brandingContent
      ? (tenant.brandingContent as BrandingContent)
      : {}
  const operatingHours = (tenant.operatingHours as OperatingHours | null) ?? {}

  const logoUrl = block.content?.logoUrl?.trim() || branding.logoUrl || tenant.logo || null
  const showSearch = block.content?.showSearch !== false
  const showTray = block.content?.showTray !== false
  const isOpen = operatingHours.isOpen !== false
  const statusText = isOpen ? resolvedLabels.openNow : resolvedLabels.closed

  const defaultNavigation: HeaderNavLink[] = [
    { href: '#hero', label: resolvedNavLabels.home },
    { href: '#catalog', label: resolvedNavLabels.catalog },
    { href: '#operating-hours', label: resolvedNavLabels.operatingHours },
    { href: '#reviews', label: resolvedNavLabels.reviews },
  ]
  const navigation =
    block.content?.navigation && block.content.navigation.length > 0
      ? block.content.navigation
      : defaultNavigation

  return (
    <header
      data-block-id={block.id}
      data-slot="header-nav"
      className={cn(
        'sticky top-0 z-30 border-b border-(--rc-border-dark,#2A221C) bg-(--rc-espresso,#110D0A) font-sans text-white',
        className,
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3">
        <a className="flex shrink-0 items-center gap-2.5" href="#hero">
          {logoUrl && (
            <img
              alt={tenant.name}
              className="size-8 rounded-lg border border-(--rc-border-dark,#2A221C) object-cover"
              src={logoUrl}
            />
          )}
          <span className="font-heading text-xl font-bold tracking-tight text-white">
            {tenant.name}
          </span>
        </a>

        {showSearch && (
          <div className="hidden min-w-0 flex-1 sm:block">
            <HeaderNavSearchTrigger placeholder={resolvedLabels.searchPlaceholder} />
          </div>
        )}

        <div className="flex shrink-0 items-center gap-4">
          <span className="hidden items-center gap-1.5 text-xs text-white/70 md:inline-flex">
            <Clock
              aria-hidden="true"
              className="size-3.5 text-(--storefront-accent-hover,#D4A37D)"
            />
            <span>{statusText}</span>
          </span>
          {showTray && <StorefrontIntent.TrayTrigger fallbackLabel={resolvedLabels.trayLabel} />}
        </div>
      </div>

      {navigation.length > 0 && (
        <nav
          aria-label={resolvedLabels.openMenuLabel}
          className="border-t border-(--rc-border-dark,#2A221C) px-6 py-2"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-6">
            {navigation.map(item => (
              <a
                key={`${item.href}-${item.label}`}
                className="text-xs font-medium text-white/65 transition-colors hover:text-white"
                href={item.href}
              >
                {item.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  )
}
