import type { ReactNode } from 'react'

import { NextIntlClientProvider } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { cookies } from 'next/headers'

import { Toaster } from '@/components/ui/toast'
import { rootFontClassName } from '@/lib/fonts'
import { NEXT_LOCALE_COOKIE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import '@/styles/globals.css'

export const instant = false

export default async function AuthRootLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies()
  const platformLocale = resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  setRequestLocale(platformLocale)
  const messages = getMessagesForLocale(platformLocale)

  return (
    <html className={rootFontClassName} lang={platformLocale}>
      <body className="bg-page text-body min-h-screen">
        <NextIntlClientProvider
          locale={platformLocale}
          timeZone="Asia/Jakarta"
          messages={{
            auth: {
              login: messages.auth.login,
              onboarding: messages.auth.onboarding,
              register: messages.auth.register,
              shell: messages.auth.shell,
            },
            billing: {
              checkout: messages.billing.checkout,
              planBilling: messages.billing.planBilling,
              statuses: messages.billing.statuses,
              tierBadges: messages.billing.tierBadges,
              tiers: messages.billing.tiers,
            },
            common: {
              validation: messages.common.validation,
            },
          }}
        >
          <Toaster
            closeLabel={messages.common.toast.closeLabel}
            viewportLabel={messages.common.toast.viewportLabel}
          >
            {children}
          </Toaster>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
