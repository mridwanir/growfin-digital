import type { ReactNode } from 'react'

import { PageViewTracker } from '@/features/analytics'
import { getCachedStorefrontLocaleBySlug } from '@/features/storefront/server'
import { rootFontClassName } from '@/lib/fonts'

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
  const tenantLocale = await getCachedStorefrontLocaleBySlug(slug)

  return (
    <html className={rootFontClassName} lang={tenantLocale}>
      <body>
        <PageViewTracker />
        {children}
      </body>
    </html>
  )
}
