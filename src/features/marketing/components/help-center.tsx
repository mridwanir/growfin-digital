import type { ReactNode } from 'react'

import type { HelpFaqItem } from './help-faq-accordion'
import type { NavbarLabels } from './navbar'
import type { AppLocale } from '@/lib/i18n/locales'

import {
  ArrowRightIcon,
  CreditCardIcon,
  LifeBuoyIcon,
  MailIcon,
  MapPinIcon,
  MessageCircleIcon,
  PackageIcon,
  PaletteIcon,
} from 'lucide-react'
import NextLink from 'next/link'

import { MeracikWordmark } from '@/components/brand'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Link as MarketingLink } from '@/i18n/navigation'
import { buildSupportWhatsAppUrl, SUPPORT_EMAIL } from '@/lib/config/support'

import { HelpFaqAccordion } from './help-faq-accordion'
import { Navbar } from './navbar'

export interface HelpGuideLabel {
  ctaLabel: string
  description: string
  title: string
}

export interface HelpFaqLabel {
  answer: string
  question: string
}

export interface HelpCenterLabels {
  backToDashboard: string
  emailCta: string
  faqHeading: string
  faqSubhead: string
  faqs: {
    analyticsPrivacy: HelpFaqLabel
    customDomain: HelpFaqLabel
    draftStatus: HelpFaqLabel
    whatsappButton: HelpFaqLabel
  }
  guides: {
    billing: HelpGuideLabel
    editor: HelpGuideLabel
    googleMaps: HelpGuideLabel
    products: HelpGuideLabel
    whatsapp: HelpGuideLabel
  }
  guidesHeading: string
  guidesSubhead: string
  subtitle: string
  supportHeading: string
  supportSubhead: string
  title: string
  whatsappCta: string
  whatsappMessage: string
}

export interface HelpFooterLabels {
  copyright: string
  privacyLink: string
  tagline: string
  termsLink: string
}

export interface HelpCenterProps {
  desktopActionsSlot?: ReactNode
  footerLabels: HelpFooterLabels
  labels: HelpCenterLabels
  locale: AppLocale
  mobileActionsSlot?: ReactNode
  navbarLabels: NavbarLabels
}

const GUIDE_DEFINITIONS = [
  {
    key: 'googleMaps',
    anchorId: 'google-maps',
    href: '/onboarding',
    icon: MapPinIcon,
  },
  {
    key: 'products',
    anchorId: 'products',
    href: '/dashboard/products',
    icon: PackageIcon,
  },
  {
    key: 'editor',
    anchorId: 'editor',
    href: '/dashboard/editor',
    icon: PaletteIcon,
  },
  {
    key: 'whatsapp',
    anchorId: 'whatsapp',
    href: '/dashboard/settings?tab=general',
    icon: MessageCircleIcon,
  },
  {
    key: 'billing',
    anchorId: 'billing',
    href: '/dashboard/settings?tab=billing',
    icon: CreditCardIcon,
  },
] as const

export function HelpCenter({
  desktopActionsSlot,
  footerLabels,
  labels,
  locale,
  mobileActionsSlot,
  navbarLabels,
}: HelpCenterProps) {
  const faqItems: readonly HelpFaqItem[] = [
    {
      id: 'help-faq-1',
      answer: labels.faqs.draftStatus.answer,
      question: labels.faqs.draftStatus.question,
    },
    {
      id: 'help-faq-2',
      answer: labels.faqs.whatsappButton.answer,
      question: labels.faqs.whatsappButton.question,
    },
    {
      id: 'help-faq-3',
      answer: labels.faqs.customDomain.answer,
      question: labels.faqs.customDomain.question,
    },
    {
      id: 'help-faq-4',
      answer: labels.faqs.analyticsPrivacy.answer,
      question: labels.faqs.analyticsPrivacy.question,
    },
  ]

  const whatsappHref = buildSupportWhatsAppUrl(labels.whatsappMessage)

  return (
    <div className="bg-page text-body flex min-h-screen flex-col">
      <Navbar
        anchorPrefix="/"
        desktopActionsSlot={desktopActionsSlot}
        labels={navbarLabels}
        locale={locale}
        mobileActionsSlot={mobileActionsSlot}
      />

      <main className="flex-1" id="main-content">
        <section className="max-w-content desktop:px-24 mx-auto w-full px-4 pt-12 pb-8 md:px-8">
          <div className="max-w-[760px]">
            <h1 className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance">
              {labels.title}
            </h1>
            <p className="text-lead text-secondary mt-3 text-pretty">{labels.subtitle}</p>
          </div>
        </section>

        <section
          aria-labelledby="help-guides-heading"
          className="max-w-content desktop:px-24 mx-auto w-full px-4 py-8 md:px-8"
        >
          <div className="flex flex-col gap-2">
            <h2
              className="font-heading text-h2 text-primary font-bold text-balance"
              id="help-guides-heading"
            >
              {labels.guidesHeading}
            </h2>
            <p className="text-body-l text-secondary max-w-[640px] text-pretty">
              {labels.guidesSubhead}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {GUIDE_DEFINITIONS.map(guide => {
              const Icon = guide.icon
              const copy = labels.guides[guide.key]

              return (
                <Card key={guide.key} className="scroll-mt-24 justify-between" id={guide.anchorId}>
                  <CardHeader className="gap-3">
                    <div className="bg-accent-subtle text-accent-text inline-flex size-10 items-center justify-center rounded-md">
                      <Icon aria-hidden="true" className="size-5" />
                    </div>
                    <CardTitle className="text-lg">{copy.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <p className="text-secondary text-base leading-relaxed text-pretty">
                      {copy.description}
                    </p>
                  </CardContent>
                  <CardFooter className="bg-transparent">
                    <NextLink
                      className={buttonVariants({ size: 'md', variant: 'outline' })}
                      href={guide.href}
                    >
                      {copy.ctaLabel}
                      <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
                    </NextLink>
                  </CardFooter>
                </Card>
              )
            })}
          </div>
        </section>

        <section
          aria-labelledby="help-faq-heading"
          className="max-w-content desktop:px-24 mx-auto w-full px-4 py-12 md:px-8"
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col gap-2 lg:col-span-5">
              <h2
                className="font-heading text-h2 text-primary font-bold text-balance"
                id="help-faq-heading"
              >
                {labels.faqHeading}
              </h2>
              <p className="text-body-l text-secondary text-pretty">{labels.faqSubhead}</p>
            </div>
            <div className="lg:col-span-7">
              <HelpFaqAccordion items={faqItems} />
            </div>
          </div>
        </section>

        <section
          aria-labelledby="help-support-heading"
          className="max-w-content desktop:px-24 mx-auto w-full px-4 pt-4 pb-16 md:px-8"
        >
          <div className="border-subtle bg-card shadow-raised flex flex-col gap-6 rounded-lg border p-6 md:flex-row md:items-center md:justify-between md:p-8">
            <div className="flex max-w-[600px] items-start gap-4">
              <div className="bg-accent-subtle text-accent-text hidden size-11 shrink-0 items-center justify-center rounded-md sm:inline-flex">
                <LifeBuoyIcon aria-hidden="true" className="size-5" />
              </div>
              <div className="flex flex-col gap-2">
                <h2
                  className="font-heading text-h3 text-primary font-semibold text-balance"
                  id="help-support-heading"
                >
                  {labels.supportHeading}
                </h2>
                <p className="text-secondary text-base text-pretty">{labels.supportSubhead}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                className={buttonVariants({ size: 'lg', variant: 'primary' })}
                href={whatsappHref}
                rel="noopener noreferrer"
                target="_blank"
              >
                <MessageCircleIcon aria-hidden="true" data-icon="inline-start" />
                {labels.whatsappCta}
              </a>
              <a
                className={buttonVariants({ size: 'lg', variant: 'outline' })}
                href={`mailto:${SUPPORT_EMAIL}`}
              >
                <MailIcon aria-hidden="true" data-icon="inline-start" />
                {labels.emailCta}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-separator bg-card border-t">
        <div className="max-w-content desktop:px-24 mx-auto flex flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex flex-col gap-2">
            <MarketingLink
              className="focus-visible:outline-focus inline-flex w-fit items-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/"
            >
              <MeracikWordmark size="md" />
            </MarketingLink>
            <p className="text-ui text-secondary max-w-[420px]">{footerLabels.tagline}</p>
            <p className="text-caption text-secondary">{footerLabels.copyright}</p>
          </div>
          <div className="text-ui text-secondary flex flex-wrap items-center gap-6">
            <a
              className="hover:text-primary focus-visible:outline-focus rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href={`mailto:${SUPPORT_EMAIL}`}
            >
              {SUPPORT_EMAIL}
            </a>
            <MarketingLink
              className="hover:text-primary focus-visible:outline-focus rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/terms"
            >
              {footerLabels.termsLink}
            </MarketingLink>
            <MarketingLink
              className="hover:text-primary focus-visible:outline-focus rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/privacy"
            >
              {footerLabels.privacyLink}
            </MarketingLink>
          </div>
        </div>
      </footer>
    </div>
  )
}
