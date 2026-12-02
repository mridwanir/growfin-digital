import { ArrowLeft, ChevronRightIcon, Clock, Home } from 'lucide-react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

import 'server-only'

export async function ComingSoonWorkspace() {
  const platformLocale = await getPlatformRequestLocale()
  const t = createLocaleTranslator(platformLocale, 'dashboard')

  return (
    <div className="flex flex-1 flex-col gap-6">
      <nav
        aria-label={t('comingSoon.breadcrumbLabel')}
        className="text-secondary flex items-center gap-1.5 text-xs font-medium"
      >
        <Link
          aria-label={t('comingSoon.breadcrumbHome')}
          className="hover:text-primary focus-visible:outline-focus inline-flex items-center rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          href="/dashboard"
        >
          <Home aria-hidden="true" className="size-3.5" />
          <span className="sr-only">{t('comingSoon.breadcrumbHome')}</span>
        </Link>
        <ChevronRightIcon aria-hidden="true" className="size-3.5" />
        <span className="text-primary">{t('comingSoon.badge')}</span>
      </nav>

      <div className="flex min-h-[calc(100vh-10rem)] flex-1 items-center justify-center py-8">
        <div className="border-subtle bg-card shadow-floating flex w-full max-w-[560px] flex-col items-center gap-6 rounded-lg border px-10 py-12 text-center">
          <div className="bg-accent-subtle border-accent-border text-accent-text shadow-floating flex size-16 items-center justify-center rounded-md border">
            <Clock aria-hidden="true" className="size-7" />
          </div>

          <div className="flex flex-col items-center gap-2">
            <h1 className="font-heading text-h3 text-primary font-semibold text-balance">
              {t('comingSoon.title')}
            </h1>
            <p className="text-secondary text-base text-pretty">{t('comingSoon.description')}</p>
          </div>

          <div className="pt-1">
            <Link
              className={buttonVariants({ size: 'default', variant: 'default' })}
              href="/dashboard"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              {t('comingSoon.backToOverview')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
