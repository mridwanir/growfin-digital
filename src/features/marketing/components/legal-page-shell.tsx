import type { ReactNode } from 'react'

import type { NavbarLabels } from './navbar'
import type { AppLocale } from '@/lib/i18n/locales'

import { ArrowLeft } from 'lucide-react'
import Image from 'next/image'

import { MeracikWordmark } from '@/components/brand'
import { LocaleSwitcher } from '@/components/ui/locale-switcher'
import { Link as MarketingLink } from '@/i18n/navigation'
import { SUPPORT_EMAIL } from '@/lib/config/support'

import { Navbar } from './navbar'

export interface LegalShellLabels {
  backToHome: string
  copyright: string
  helpLink: string
  lastUpdatedLabel: string
  lastUpdatedValue: string
  privacyLink: string
  supportLabel: string
  termsLink: string
}

export interface LegalPageShellProps {
  children: ReactNode
  description: string
  heading: string
  labels: LegalShellLabels
  locale: AppLocale
  navbarLabels: NavbarLabels
}

export function LegalPageShell({
  children,
  description,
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

      <footer className="bg-card border-separator border-t">
        <div className="max-w-content desktop:px-24 mx-auto flex flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex flex-col gap-2">
            <MarketingLink
              className="focus-visible:outline-focus inline-flex w-fit items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/"
            >
              <Image
                alt=""
                aria-hidden="true"
                className="h-6 w-9 object-contain"
                height={599}
                quality={90}
                src="/images/marketing/brand/mark-colored-trimmed.png"
                width={976}
              />
              <MeracikWordmark size="md" />
            </MarketingLink>
            <p className="text-caption text-secondary">{labels.copyright}</p>
          </div>

          <nav
            aria-label={labels.supportLabel}
            className="text-ui flex flex-wrap items-center gap-x-6 gap-y-3"
          >
            <MarketingLink
              className="text-secondary hover:text-primary focus-visible:outline-focus rounded-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/terms"
            >
              {labels.termsLink}
            </MarketingLink>
            <MarketingLink
              className="text-secondary hover:text-primary focus-visible:outline-focus rounded-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/privacy"
            >
              {labels.privacyLink}
            </MarketingLink>
            <MarketingLink
              className="text-secondary hover:text-primary focus-visible:outline-focus rounded-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/help"
            >
              {labels.helpLink}
            </MarketingLink>
            <a
              className="text-accent-text hover:text-accent-text-active focus-visible:outline-focus rounded-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href={`mailto:${SUPPORT_EMAIL}`}
            >
              {SUPPORT_EMAIL}
            </a>
            <LocaleSwitcher currentLocale={locale} mode="marketing" />
          </nav>
        </div>
      </footer>
    </div>
  )
}
