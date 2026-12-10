import type { Metadata } from 'next'

import { notFound, redirect } from 'next/navigation'

import {
  resolveTenantEntitlements,
  sanitizeBlocksForPlan,
  sanitizeProductForPlan,
  toTenantEntitlementInput,
} from '@/features/billing'
import {
  ExpiredSiteScreen,
  hasVisibleHeaderNav,
  MeracikWatermark,
  pickStorefrontIntentChrome,
  RoastCraftRenderer,
  StorefrontIntent,
} from '@/features/storefront'
import {
  buildLocalBusinessJsonLd,
  buildSiteMetadata,
  getStorefrontChromeLabels,
  getStorefrontDataBySlug,
} from '@/features/storefront/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveTenantLocale } from '@/lib/i18n/locales'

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
    const chrome = getStorefrontChromeLabels(tenantLocale, {
      tenantName: tenant.name,
      timeZone: tenant.timeZone,
    })
    return {
      description: chrome.expired.description,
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

  const { categories, tenant } = data
  const tenantLocale = resolveTenantLocale(tenant)
  const chrome = getStorefrontChromeLabels(tenantLocale, {
    tenantName: tenant.name,
    timeZone: tenant.timeZone,
  })
  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
  // Defense in depth (K5): data saved under another plan, or while on Trial, never shows beyond
  // what the current plan includes.
  const { features } = entitlements.capabilities
  const products = data.products.map(product => sanitizeProductForPlan(product, features))
  const config = { ...data.config, blocks: sanitizeBlocksForPlan(data.config.blocks, features) }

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
  const headerNavVisible = hasVisibleHeaderNav(config)
  const intentChrome = pickStorefrontIntentChrome(chrome)

  return (
    <StorefrontIntent.Root
      chrome={intentChrome}
      hasVisibleHeaderNav={headerNavVisible}
      locale={tenantLocale}
      tenant={tenant}
      theme={config.theme}
    >
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        type="application/ld+json"
      />
      <RoastCraftRenderer
        categories={categories}
        chrome={chrome}
        config={config}
        locale={tenantLocale}
        products={products}
        tenant={tenant}
      >
        <StorefrontIntent.FloatingSafetyTrigger />
        <StorefrontIntent.CustomizationModal />
        <StorefrontIntent.Sheet />
        {!entitlements.capabilities.features.removeWatermark && (
          <MeracikWatermark labels={chrome.watermark} />
        )}
      </RoastCraftRenderer>
    </StorefrontIntent.Root>
  )
}
