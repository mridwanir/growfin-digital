import type { ReactNode } from 'react'

import { NextIntlClientProvider } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import { rootFontClassName } from '@/lib/fonts'
import { isSupportedLocale, SUPPORTED_LOCALES } from '@/lib/i18n/locales'
import { cn } from '@/lib/utils'

import '@/styles/globals.css'

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map(locale => ({ locale }))
}

interface MarketingLocaleLayoutProps {
  children: ReactNode
}

export default async function MarketingLocaleLayout({ children }: MarketingLocaleLayoutProps) {
  const rawLocale: unknown = await getRootLocale()

  if (!isSupportedLocale(rawLocale)) {
    notFound()
  }

  setRequestLocale(rawLocale)

  return (
    <html className={cn(rootFontClassName, 'scroll-smooth')} lang={rawLocale}>
      <body>
        <NextIntlClientProvider locale={rawLocale} messages={null} timeZone="Asia/Jakarta">
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
