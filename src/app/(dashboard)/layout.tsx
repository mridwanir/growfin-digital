import type { ReactNode } from 'react'

import { NextIntlClientProvider } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { cookies } from 'next/headers'
import { NuqsAdapter } from 'nuqs/adapters/next/app'

import { Toaster } from '@/components/ui/toast'
import { DashboardGuard } from '@/features/dashboard/server'
import { rootFontClassName } from '@/lib/fonts'
import { NEXT_LOCALE_COOKIE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import '@/styles/globals.css'

export const instant = false

export default async function DashboardRootLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies()
  const platformLocale = resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  setRequestLocale(platformLocale)
  const messages = getMessagesForLocale(platformLocale)

  return (
    <html className={rootFontClassName} lang={platformLocale}>
      <body>
        <NextIntlClientProvider locale={platformLocale} messages={null} timeZone="Asia/Jakarta">
          <Toaster
            closeLabel={messages.common.toast.closeLabel}
            viewportLabel={messages.common.toast.viewportLabel}
          >
            <NuqsAdapter>
              <DashboardGuard>{children}</DashboardGuard>
            </NuqsAdapter>
          </Toaster>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
