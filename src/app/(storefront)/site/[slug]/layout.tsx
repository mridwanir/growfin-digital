import type { ReactNode } from 'react'

import { PageViewTracker } from '@/features/analytics'
import { getStorefrontDataBySlug } from '@/features/storefront/server'
import { rootFontClassName } from '@/lib/fonts'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import '@/styles/globals.css'

export function generateStaticParams() {
  return [{ slug: '__placeholder__' }]
}

interface SiteLayoutProps {
  children: ReactNode
  params: Promise<{ slug: string }>
}

export default async function SiteLayout({ children, params }: SiteLayoutProps) {
  const { slug } = await params
  const data = await getStorefrontDataBySlug(slug)
  const rawLocale =
    data?.tenant && 'defaultLocale' in data.tenant ? data.tenant.defaultLocale : undefined
  const tenantLocale = resolveSupportedLocale(rawLocale)

  return (
    <html className={rootFontClassName} lang={tenantLocale}>
      <body>
        <PageViewTracker />
        {children}
      </body>
    </html>
  )
}
