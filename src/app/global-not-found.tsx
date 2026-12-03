import type { Metadata } from 'next'

import Link from 'next/link'

import { MeracikWordmark } from '@/components/brand'
import { buttonVariants } from '@/components/ui/button'
import { rootFontClassName } from '@/lib/fonts'
import { DEFAULT_LOCALE } from '@/lib/i18n/locales'
import idCommon from '@/lib/i18n/messages/id/common.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'

import '@/styles/globals.css'

const notFoundCopy = idMarketing.notFound

export const metadata: Metadata = {
  description: notFoundCopy.description,
  title: `${notFoundCopy.title} | ${idCommon.brand.name}`,
}

export default function GlobalNotFound() {
  return (
    <html className={rootFontClassName} lang={DEFAULT_LOCALE}>
      <body className="bg-page text-body flex min-h-screen flex-col items-center justify-center p-6">
        <main className="border-separator bg-card flex w-full max-w-md flex-col items-center gap-6 rounded-xl border p-8 text-center shadow-sm">
          <MeracikWordmark size="lg" />
          <div className="flex flex-col gap-2">
            <p className="text-accent-text text-ui font-semibold tracking-wider uppercase">404</p>
            <h1 className="font-heading text-primary text-2xl font-bold tracking-tight">
              {notFoundCopy.title}
            </h1>
            <p className="text-secondary text-sm">{notFoundCopy.description}</p>
          </div>
          <Link className={buttonVariants({ variant: 'default' })} href="/">
            {notFoundCopy.backHome}
          </Link>
        </main>
      </body>
    </html>
  )
}
