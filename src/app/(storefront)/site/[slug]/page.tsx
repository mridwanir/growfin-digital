import type { Metadata } from 'next'

import { notFound, redirect } from 'next/navigation'

import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import {
  buildLocalBusinessJsonLd,
  buildSiteMetadata,
  ExpiredSiteScreen,
  formatChromeTemplate,
  hasVisibleHeaderNav,
  MeracikWatermark,
  pickStorefrontIntentChrome,
  RoastCraftRenderer,
  serializeRecord,
  StorefrontIntent,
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

  const jsonLd = buildLocalBusinessJsonLd(tenant, config, { locale: tenantLocale })
  const serializedTenant = serializeRecord(tenant)
  const serializedConfig = serializeRecord(config)
  const serializedCategories = serializeRecord(categories)
  const serializedProducts = serializeRecord(products)
  const headerNavVisible = hasVisibleHeaderNav(serializedConfig)
  const intentChrome = pickStorefrontIntentChrome(chrome)

  return (
    <StorefrontIntent.Root
      chrome={intentChrome}
      hasVisibleHeaderNav={headerNavVisible}
      locale={tenantLocale}
      tenant={serializedTenant}
    >
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        type="application/ld+json"
      />
      <RoastCraftRenderer
        categories={serializedCategories}
        chrome={chrome}
        config={serializedConfig}
        locale={tenantLocale}
        products={serializedProducts}
        tenant={serializedTenant}
      >
        <StorefrontIntent.FloatingSafetyTrigger />
        <StorefrontIntent.CustomizationModal />
        <StorefrontIntent.Sheet />
        {!entitlements.capabilities.removeBranding && (
          <MeracikWatermark labels={chrome.watermark} />
        )}
      </RoastCraftRenderer>
    </StorefrontIntent.Root>
  )
}
