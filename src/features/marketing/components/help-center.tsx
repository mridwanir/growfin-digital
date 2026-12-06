import type { ReactNode } from 'react'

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
import { getTranslations } from 'next-intl/server'
import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { buildDashboardSettingsHref } from '@/features/dashboard/search-params'
import { buildSupportWhatsAppUrl, SUPPORT_EMAIL } from '@/lib/config/support'
import { cn } from '@/lib/utils'

import { buildFaqItems, buildNavbarLabels } from '../labels'
import { FaqAccordion } from './faq-accordion'
import { Footer } from './footer'
import { Navbar } from './navbar'

export interface HelpCenterProps {
  desktopActionsSlot?: ReactNode
  locale: AppLocale
  mobileDrawerActionsSlot?: ReactNode
  mobileHeaderActionSlot?: ReactNode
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
    href: buildDashboardSettingsHref('general'),
    icon: MessageCircleIcon,
  },
  {
    key: 'billing',
    anchorId: 'billing',
    href: buildDashboardSettingsHref('billing'),
    icon: CreditCardIcon,
  },
] as const

export async function HelpCenter({
  desktopActionsSlot,
  locale,
  mobileDrawerActionsSlot,
  mobileHeaderActionSlot,
}: HelpCenterProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })
  const faqItems = buildFaqItems(t, 'help')
  const whatsappHref = buildSupportWhatsAppUrl(t('help.whatsappMessage'))

  return (
    <div className="bg-page text-body flex min-h-screen flex-col">
      <Navbar
        anchorPrefix="/"
        desktopActionsSlot={desktopActionsSlot}
        labels={buildNavbarLabels(t)}
        locale={locale}
        mobileDrawerActionsSlot={mobileDrawerActionsSlot}
        mobileHeaderActionSlot={mobileHeaderActionSlot}
      />

      <main className="flex-1" id="main-content">
        <section className="max-w-content desktop:px-24 mx-auto w-full px-4 pt-12 pb-8 md:px-8">
          <div className="max-w-[760px]">
            <h1 className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance">
              {t('help.title')}
            </h1>
            <p className="text-lead text-secondary mt-3 text-pretty">{t('help.subtitle')}</p>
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
              {t('help.guidesHeading')}
            </h2>
            <p className="text-body-l text-secondary max-w-[640px] text-pretty">
              {t('help.guidesSubhead')}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {GUIDE_DEFINITIONS.map(guide => {
              const Icon = guide.icon

              return (
                <Card key={guide.key} className="scroll-mt-24 justify-between" id={guide.anchorId}>
                  <CardHeader className="gap-3">
                    <div className="bg-accent-subtle text-accent-text inline-flex size-10 items-center justify-center rounded-md">
                      <Icon aria-hidden="true" className="size-5" />
                    </div>
                    <CardTitle className="text-lg">{t(`help.guides.${guide.key}.title`)}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <p className="text-secondary text-base leading-relaxed text-pretty">
                      {t(`help.guides.${guide.key}.description`)}
                    </p>
                  </CardContent>
                  <CardFooter className="bg-transparent">
                    <NextLink
                      className={cn(buttonVariants({ size: 'default', variant: 'outline' }))}
                      href={guide.href}
                    >
                      {t(`help.guides.${guide.key}.ctaLabel`)}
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
                {t('help.faqHeading')}
              </h2>
              <p className="text-body-l text-secondary text-pretty">{t('help.faqSubhead')}</p>
            </div>
            <div className="lg:col-span-7">
              <FaqAccordion
                defaultOpenId="help-faq-1"
                itemClassName="border-subtle bg-card rounded-lg border px-6 py-1 last:border-b"
                items={faqItems}
              />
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
                  {t('help.supportHeading')}
                </h2>
                <p className="text-secondary text-base text-pretty">{t('help.supportSubhead')}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                className={buttonVariants({ size: 'lg', variant: 'default' })}
                href={whatsappHref}
                rel="noopener noreferrer"
                target="_blank"
              >
                <MessageCircleIcon aria-hidden="true" data-icon="inline-start" />
                {t('help.whatsappCta')}
              </a>
              <a
                className={cn(buttonVariants({ size: 'lg', variant: 'outline' }))}
                href={`mailto:${SUPPORT_EMAIL}`}
              >
                <MailIcon aria-hidden="true" data-icon="inline-start" />
                {t('help.emailCta')}
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer anchorPrefix="/" locale={locale} />
    </div>
  )
}
