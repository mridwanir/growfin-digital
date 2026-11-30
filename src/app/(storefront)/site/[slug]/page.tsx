import type { Metadata } from 'next'

import type { PackageTier } from '@/lib/site-config'

import { notFound } from 'next/navigation'
import { createElement } from 'react'

import {
  buildLocalBusinessJsonLd,
  buildSiteMetadata,
  ExpiredSiteScreen,
  formatChromeTemplate,
  getStorefrontLayout,
  MeracikWatermark,
  resolveArchetype,
  StorefrontCartProvider,
  StorefrontClientIslands,
} from '@/features/storefront'
import { getStorefrontChromeLabels, getStorefrontDataBySlug } from '@/features/storefront/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { PACKAGE_LIMITS } from '@/lib/site-config'
// oxlint-disable-next-line react/only-export-components -- Next.js 16 Route Segment Config for Cache Components
export const instant = false

// oxlint-disable react/no-danger -- Structured JSON-LD script for SEO

interface SitePageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: SitePageProps): Promise<Metadata> {
  const { slug } = await params
  const data = await getStorefrontDataBySlug(slug)

  if (!data) {
    return { title: 'Site Not Found' }
  }

  const { config, tenant } = data
  const tenantLocale = resolveSupportedLocale(
    'defaultLocale' in tenant ? tenant.defaultLocale : undefined,
  )
  const now = new Date()
  const isLockedOrExpired =
    tenant.status === 'locked' ||
    (Boolean(tenant.siteActiveUntil) && new Date(tenant.siteActiveUntil!) < now)

  if (isLockedOrExpired) {
    const chrome = getStorefrontChromeLabels(tenantLocale)
    return {
      description: formatChromeTemplate(chrome.expired.description, { businessName: tenant.name }),
      robots: { follow: false, index: false },
      title: `${tenant.name} - ${chrome.expired.heading}`,
    }
  }

  if (tenant.status !== 'published') {
    return { title: 'Site Not Found' }
  }

  return buildSiteMetadata(tenant, config, { locale: tenantLocale })
}

export default async function SitePage({ params }: SitePageProps) {
  const { slug } = await params
  const data = await getStorefrontDataBySlug(slug)

  if (!data) {
    notFound()
  }

  const { categories, config, products, tenant } = data
  const tenantLocale = resolveSupportedLocale(
    'defaultLocale' in tenant ? tenant.defaultLocale : undefined,
  )
  const chrome = getStorefrontChromeLabels(tenantLocale)
  const now = new Date()
  const isLocked = tenant.status === 'locked'
  const isExpired = Boolean(tenant.siteActiveUntil && new Date(tenant.siteActiveUntil) < now)

  if (isLocked || isExpired) {
    return <ExpiredSiteScreen businessName={tenant.name} labels={chrome.expired} />
  }
  if (tenant.status !== 'published') {
    notFound()
  }

  const archetype = resolveArchetype(tenant.category)

  const activeTier: PackageTier = (tenant.packageTier as PackageTier) || 'instan'
  const tierLimits = PACKAGE_LIMITS[activeTier] || PACKAGE_LIMITS.instan

  const jsonLd = buildLocalBusinessJsonLd(tenant, archetype, config, { locale: tenantLocale })
  return (
    <StorefrontCartProvider tenantId={tenant.id}>
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        type="application/ld+json"
      />
      {createElement(
        getStorefrontLayout(
          config?.theme?.layoutId ||
            ('themeConfig' in tenant
              ? (tenant.themeConfig as { layoutId?: string } | undefined)?.layoutId
              : undefined),
          archetype,
        ),
        { categories, chrome, config, locale: tenantLocale, products, tenant },
        <StorefrontClientIslands chrome={chrome} locale={tenantLocale} tenant={tenant} />,
        !tierLimits.removeBranding && <MeracikWatermark labels={chrome.watermark} />,
      )}
    </StorefrontCartProvider>
  )
}
