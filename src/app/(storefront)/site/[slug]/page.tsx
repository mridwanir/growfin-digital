import type { Metadata } from 'next'

import { notFound, redirect } from 'next/navigation'
import { createElement } from 'react'

import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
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
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveTenantLocale } from '@/lib/i18n/locales'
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
  const tenantLocale = resolveTenantLocale(tenant)
  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))

  if (entitlements.isLocked || entitlements.isPlanExpired) {
    const chrome = getStorefrontChromeLabels(tenantLocale)
    return {
      description: formatChromeTemplate(chrome.expired.description, { businessName: tenant.name }),
      robots: { follow: false, index: false },
      title: `${tenant.name} - ${chrome.expired.heading}`,
    }
  }

  if (!entitlements.isPublished || entitlements.isDraftPreview) {
    return { title: 'Site Not Found' }
  }

  const isCustomDomainRequest =
    Boolean(tenant.customDomain) && slug.toLowerCase() === tenant.customDomain!.toLowerCase()
  if (isCustomDomainRequest && !entitlements.hasActiveCustomDomain) {
    return {
      robots: { follow: false, index: false },
      title: tenant.name,
    }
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
  const tenantLocale = resolveTenantLocale(tenant)
  const chrome = getStorefrontChromeLabels(tenantLocale)
  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))

  if (entitlements.isLocked || entitlements.isPlanExpired) {
    return <ExpiredSiteScreen businessName={tenant.name} labels={chrome.expired} />
  }
  if (!entitlements.isPublished || entitlements.isDraftPreview) {
    notFound()
  }

  const isCustomDomainRequest =
    Boolean(tenant.customDomain) && slug.toLowerCase() === tenant.customDomain!.toLowerCase()
  if (isCustomDomainRequest && !entitlements.hasActiveCustomDomain) {
    const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN
    redirect(`https://${tenant.slug}.${baseDomain}`)
  }

  const archetype = resolveArchetype(tenant.category)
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
        !entitlements.capabilities.removeBranding && <MeracikWatermark labels={chrome.watermark} />,
      )}
    </StorefrontCartProvider>
  )
}
