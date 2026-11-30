/* oxlint-disable react/only-export-components -- Next.js route segment config */
import type { ReactNode } from 'react'

import { getStorefrontDraftDataBySlug } from '@/features/storefront/server'
import { rootFontClassName } from '@/lib/fonts'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import '@/styles/globals.css'

export const instant = false

export function generateStaticParams() {
  return [{ tenantSlug: '__placeholder__' }]
}

interface PreviewLayoutProps {
  children: ReactNode
  params: Promise<{ tenantSlug: string }>
}

export default async function PreviewLayout({ children, params }: PreviewLayoutProps) {
  const { tenantSlug } = await params
  const data = await getStorefrontDraftDataBySlug(tenantSlug)
  const rawLocale =
    data?.tenant && 'defaultLocale' in data.tenant ? data.tenant.defaultLocale : undefined
  const tenantLocale = resolveSupportedLocale(rawLocale)

  return (
    <html className={rootFontClassName} lang={tenantLocale}>
      <body>{children}</body>
    </html>
  )
}
