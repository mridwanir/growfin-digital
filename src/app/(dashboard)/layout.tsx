/* oxlint-disable react/only-export-components -- Next.js route segment config */
import type { ReactNode } from 'react'

import { NextIntlClientProvider } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { cookies } from 'next/headers'

import { DashboardGuard } from '@/features/dashboard/server'
import { rootFontClassName } from '@/lib/fonts'
import { NEXT_LOCALE_COOKIE, resolveSupportedLocale } from '@/lib/i18n/locales'

import '@/styles/globals.css'

export const instant = false

export default async function DashboardRootLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies()
  const platformLocale = resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  setRequestLocale(platformLocale)

  return (
    <html className={rootFontClassName} lang={platformLocale}>
      <body>
        <NextIntlClientProvider locale={platformLocale} messages={null}>
          <DashboardGuard>{children}</DashboardGuard>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
