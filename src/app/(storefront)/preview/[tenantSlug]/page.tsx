import type { Metadata } from 'next'

import { notFound } from 'next/navigation'

import { requireActiveTenantContext, resolveActiveTenantContext } from '@/features/auth/server'
import { serializeRecord, StorefrontPreviewClient } from '@/features/storefront'
import {
  getStorefrontChromeLabels,
  getStorefrontDraftDataBySlug,
} from '@/features/storefront/server'
import { resolveTenantLocale } from '@/lib/i18n/locales'
// oxlint-disable-next-line react/only-export-components -- Next.js 16 Route Segment Config for Cache Components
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
  const { categories, config, products, tenant } = data
  const tenantLocale = resolveTenantLocale(tenant)
  const chrome = getStorefrontChromeLabels(tenantLocale)

  return (
    <StorefrontPreviewClient
      categories={serializeRecord(categories)}
      chrome={chrome}
      config={serializeRecord(config)}
      locale={tenantLocale}
      products={serializeRecord(products)}
      tenant={serializeRecord(tenant)}
    />
  )
}
