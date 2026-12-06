import type { ReactNode } from 'react'

import { NextIntlClientProvider } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { cookies } from 'next/headers'
import Link from 'next/link'

import { MeracikWordmark } from '@/components/brand'
import { LocaleSwitcher } from '@/components/shared/locale-switcher'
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
            <header className="border-separator bg-card border-b">
              <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
                <Link aria-label={messages.common.brand.name} href="/">
                  <MeracikWordmark size="md" />
                </Link>
                <LocaleSwitcher currentLocale={platformLocale} mode="platform" />
              </div>
            </header>
            {children}
          </Toaster>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
