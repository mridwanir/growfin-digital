import type { ReactNode } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { ArrowLeft } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { Link as MarketingLink } from '@/i18n/navigation'

import { buildNavbarLabels } from '../labels'
import { Footer } from './footer'
import { Navbar } from './navbar'

export type LegalDocumentType = 'privacy' | 'terms'

export interface LegalPageShellProps {
  children: ReactNode
  document: LegalDocumentType
  locale: AppLocale
}

export async function LegalPageShell({ children, document, locale }: LegalPageShellProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })

  return (
    <div className="bg-page text-body flex min-h-screen flex-col">
      <Navbar anchorPrefix="/" labels={buildNavbarLabels(t)} locale={locale} />

      <main className="bg-page flex-1" id="main-content">
        <article className="mx-auto w-full max-w-prose px-4 py-16">
          <header className="border-separator mb-10 flex flex-col gap-3 border-b pb-8">
            <MarketingLink
              className="text-ui text-secondary hover:text-primary focus-visible:outline-focus inline-flex w-fit items-center gap-1.5 rounded-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              <span>{t('legal.backToHome')}</span>
            </MarketingLink>
            <h1 className="font-heading text-h2 sm:text-h1 text-primary font-bold text-balance">
              {t(`pages.${document}.heading`)}
            </h1>
            <p className="text-body-l text-secondary text-pretty">
              {t(`pages.${document}.subtitle`)}
            </p>
            <p className="text-caption text-secondary">
              {t('legal.lastUpdatedLabel')}: {t('legal.lastUpdatedValue')}
            </p>
          </header>

          {children}
        </article>
      </main>

      <Footer anchorPrefix="/" locale={locale} />
    </div>
  )
}
