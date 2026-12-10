import type { Metadata } from 'next'

import { notFound } from 'next/navigation'

import { requireActiveTenantContext, resolveActiveTenantContext } from '@/features/auth/server'
import {
  resolveTenantEntitlements,
  sanitizeBlocksForPlan,
  sanitizeProductForPlan,
  toTenantEntitlementInput,
} from '@/features/billing'
import { StorefrontPreviewClient } from '@/features/storefront'
import {
  getStorefrontChromeLabels,
  getStorefrontDraftDataBySlug,
} from '@/features/storefront/server'
import { resolveTenantLocale } from '@/lib/i18n/locales'

export const instant = false

interface PreviewPageProps {
  params: Promise<{ tenantSlug: string }>
}

const NOT_FOUND_METADATA: Metadata = {
  title: 'Storefront Not Found',
  robots: {
    follow: false,
    index: false,
  },
}

export async function generateMetadata({ params }: PreviewPageProps): Promise<Metadata> {
  const { tenantSlug } = await params
  const context = await resolveActiveTenantContext()

  if (context.status !== 'authenticated' || context.currentTenant.slug !== tenantSlug) {
    return NOT_FOUND_METADATA
  }

  const data = await getStorefrontDraftDataBySlug(tenantSlug)
  if (!data) {
    return NOT_FOUND_METADATA
  }

  return {
    title: `Preview: ${data.tenant.name}`,
    robots: {
      follow: false,
      index: false,
    },
  }
}

export default async function PreviewPage({ params }: PreviewPageProps) {
  const { tenantSlug } = await params
  const { currentTenant } = await requireActiveTenantContext()

  if (currentTenant.slug !== tenantSlug) {
    notFound()
  }

  const data = await getStorefrontDraftDataBySlug(tenantSlug)

  if (!data) {
    notFound()
  }
  const { categories, tenant } = data
  // The preview shows exactly what the current plan would put live. Trial shows every showcase
  // feature (K5).
  const { features } = resolveTenantEntitlements(toTenantEntitlementInput(tenant)).capabilities
  const products = data.products.map(product => sanitizeProductForPlan(product, features))
  const config = { ...data.config, blocks: sanitizeBlocksForPlan(data.config.blocks, features) }
  const tenantLocale = resolveTenantLocale(tenant)
  const chrome = getStorefrontChromeLabels(tenantLocale, {
    tenantName: tenant.name,
    timeZone: tenant.timeZone,
  })

  return (
    <StorefrontPreviewClient
      categories={categories}
      chrome={chrome}
      config={config}
      locale={tenantLocale}
      products={products}
      tenant={tenant}
    />
  )
}
