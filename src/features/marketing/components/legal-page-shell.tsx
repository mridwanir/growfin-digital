import type { ReactNode } from 'react'

import type { FooterLabels } from './footer'
import type { NavbarLabels } from './navbar'
import type { AppLocale } from '@/lib/i18n/locales'

import { ArrowLeft } from 'lucide-react'

import { Link as MarketingLink } from '@/i18n/navigation'

import { Footer } from './footer'
import { Navbar } from './navbar'

export interface LegalShellLabels {
  backToHome: string
  lastUpdatedLabel: string
  lastUpdatedValue: string
}

export interface LegalPageShellProps {
  children: ReactNode
  description: string
  footerLabels: FooterLabels
  heading: string
  labels: LegalShellLabels
  locale: AppLocale
  navbarLabels: NavbarLabels
}

export function LegalPageShell({
  children,
  description,
  footerLabels,
  heading,
  labels,
  locale,
  navbarLabels,
}: LegalPageShellProps) {
  return (
    <div className="bg-page text-body flex min-h-screen flex-col">
      <Navbar anchorPrefix="/" labels={navbarLabels} locale={locale} />

      <main className="bg-page flex-1" id="main-content">
        <article className="mx-auto w-full max-w-prose px-4 py-16">
          <header className="border-separator mb-10 flex flex-col gap-3 border-b pb-8">
            <MarketingLink
              className="text-ui text-secondary hover:text-primary focus-visible:outline-focus inline-flex w-fit items-center gap-1.5 rounded-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              <span>{labels.backToHome}</span>
            </MarketingLink>
            <h1 className="font-heading text-h2 sm:text-h1 text-primary font-bold text-balance">
              {heading}
            </h1>
            <p className="text-body-l text-secondary text-pretty">{description}</p>
            <p className="text-caption text-secondary">
              {labels.lastUpdatedLabel}: {labels.lastUpdatedValue}
            </p>
          </header>

          {children}
        </article>
      </main>

      <Footer anchorPrefix="/" labels={footerLabels} locale={locale} />
    </div>
  )
}
