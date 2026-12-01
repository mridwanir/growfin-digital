import type { ReactNode } from 'react'

import { PageViewTracker } from '@/features/analytics'
import { getCachedStorefrontBootstrapBySlug } from '@/features/storefront/server'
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
  const bootstrap = await getCachedStorefrontBootstrapBySlug(slug)

  return (
    <html className={rootFontClassName} lang={bootstrap.defaultLocale}>
      <body>
        <PageViewTracker tenantSlug={bootstrap.slug} />
        {children}
      </body>
    </html>
  )
}
