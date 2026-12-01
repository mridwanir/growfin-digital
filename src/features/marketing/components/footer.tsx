import type { AppLocale } from '@/lib/i18n/locales'

import Image from 'next/image'
import NextLink from 'next/link'

import { MeracikWordmark } from '@/components/brand'
import { LocaleSwitcher } from '@/components/ui/locale-switcher'
import { Link as MarketingLink } from '@/i18n/navigation'
import {
  buildSupportWhatsAppUrl,
  SUPPORT_EMAIL,
  SUPPORT_WHATSAPP_NUMBER,
} from '@/lib/config/support'

export interface FooterLinkLabels {
  editor: string
  emailSupport: string
  faq: string
  features: string
  googleMaps: string
  help: string
  login: string
  pricing: string
  privacy: string
  register: string
  terms: string
  themes: string
  whatsappSupport: string
}

export interface FooterLabels {
  contactEmail: string
  contactWhatsApp: string
  copyright: string
  legalColumn: string
  links: FooterLinkLabels
  localeLabel: string
  pageColumn: string
  platformColumn: string
  tagline: string
}

export interface FooterProps {
  anchorPrefix?: '' | '/'
  labels: FooterLabels
  locale: AppLocale
}

const PAGE_ANCHORS = [
  { id: 'features', key: 'features' },
  { id: 'themes', key: 'themes' },
  { id: 'pricing', key: 'pricing' },
  { id: 'faq', key: 'faq' },
] as const

function formatSupportWhatsAppDisplay(rawNumber: string): string {
  if (rawNumber.startsWith('62') && rawNumber.length >= 12) {
    return `+${rawNumber.slice(0, 2)} ${rawNumber.slice(2, 5)}-${rawNumber.slice(5, 9)}-${rawNumber.slice(9)}`
  }
  return `+${rawNumber}`
}

const FOOTER_LINK_CLASS =
  'text-secondary hover:text-primary focus-visible:outline-focus w-fit rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2'

export function Footer({ anchorPrefix = '', labels, locale }: FooterProps) {
  const formattedWhatsApp = formatSupportWhatsAppDisplay(SUPPORT_WHATSAPP_NUMBER)

  return (
    <footer className="bg-card border-separator overflow-hidden border-t pt-20 pb-0">
      <div className="max-w-content desktop:px-24 mx-auto px-4 md:px-8">
        <div className="flex flex-col gap-12 lg:flex-row lg:justify-between lg:gap-16">
          <div className="flex max-w-[320px] flex-col gap-4">
            <MarketingLink
              className="focus-visible:outline-focus inline-flex w-fit items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/"
            >
              <Image
                alt=""
                aria-hidden="true"
                className="h-7 w-[42px] object-contain"
                height={599}
                quality={90}
                src="/images/marketing/brand/mark-colored-trimmed.png"
                width={976}
              />
              <MeracikWordmark size="lg" />
            </MarketingLink>

            <p className="text-ui text-secondary text-pretty">{labels.tagline}</p>

            <div className="text-ui text-secondary flex flex-col gap-1.5">
              <a
                aria-label={`${labels.contactEmail}: ${SUPPORT_EMAIL}`}
                className={FOOTER_LINK_CLASS}
                href={`mailto:${SUPPORT_EMAIL}`}
              >
                {SUPPORT_EMAIL}
              </a>
              <a
                className={FOOTER_LINK_CLASS}
                href={buildSupportWhatsAppUrl()}
                rel="noopener noreferrer"
                target="_blank"
              >
                {labels.contactWhatsApp} {formattedWhatsApp}
              </a>
              <p className="text-caption text-secondary pt-2">{labels.copyright}</p>
            </div>
          </div>

          <div className="text-ui grid grid-cols-2 gap-10 sm:grid-cols-3 lg:gap-14">
            <nav aria-label={labels.pageColumn} className="flex flex-col gap-3">
              <h2 className="font-heading text-primary font-semibold">{labels.pageColumn}</h2>
              {PAGE_ANCHORS.map(anchor =>
                anchorPrefix === '/' ? (
                  <MarketingLink
                    key={anchor.id}
                    className={FOOTER_LINK_CLASS}
                    href={`/#${anchor.id}`}
                  >
                    {labels.links[anchor.key]}
                  </MarketingLink>
                ) : (
                  <a key={anchor.id} className={FOOTER_LINK_CLASS} href={`#${anchor.id}`}>
                    {labels.links[anchor.key]}
                  </a>
                ),
              )}
            </nav>

            <nav aria-label={labels.platformColumn} className="flex flex-col gap-3">
              <h2 className="font-heading text-primary font-semibold">{labels.platformColumn}</h2>
              <NextLink className={FOOTER_LINK_CLASS} href="/login">
                {labels.links.login}
              </NextLink>
              <NextLink className={FOOTER_LINK_CLASS} href="/register">
                {labels.links.register}
              </NextLink>
              <MarketingLink className={FOOTER_LINK_CLASS} href="/help#editor">
                {labels.links.editor}
              </MarketingLink>
              <MarketingLink className={FOOTER_LINK_CLASS} href="/help#google-maps">
                {labels.links.googleMaps}
              </MarketingLink>
              <MarketingLink className={FOOTER_LINK_CLASS} href="/help">
                {labels.links.help}
              </MarketingLink>
            </nav>

            <nav aria-label={labels.legalColumn} className="flex flex-col gap-3">
              <h2 className="font-heading text-primary font-semibold">{labels.legalColumn}</h2>
              <a
                className={FOOTER_LINK_CLASS}
                href={buildSupportWhatsAppUrl()}
                rel="noopener noreferrer"
                target="_blank"
              >
                {labels.links.whatsappSupport}
              </a>
              <a className={FOOTER_LINK_CLASS} href={`mailto:${SUPPORT_EMAIL}`}>
                {labels.links.emailSupport}
              </a>
              <MarketingLink className={FOOTER_LINK_CLASS} href="/terms">
                {labels.links.terms}
              </MarketingLink>
              <MarketingLink className={FOOTER_LINK_CLASS} href="/privacy">
                {labels.links.privacy}
              </MarketingLink>
              <div aria-label={labels.localeLabel} className="pt-2">
                <LocaleSwitcher currentLocale={locale} mode="marketing" />
              </div>
            </nav>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-10 flex h-20 justify-center overflow-hidden pt-4 sm:h-28 lg:h-[146px]"
      >
        <div className="flex items-center gap-3 select-none sm:gap-5">
          <Image
            alt=""
            aria-hidden="true"
            className="h-[clamp(2.25rem,7.5vw,6.875rem)] w-auto object-contain"
            height={599}
            quality={90}
            src="/images/marketing/brand/mark-colored-trimmed.png"
            width={976}
          />
          <span className="font-heading text-primary text-[clamp(3.25rem,11vw,10.125rem)] leading-[1.05] font-bold tracking-[-0.045em] whitespace-nowrap">
            Meracik<span className="text-accent-text">Web</span>
          </span>
        </div>
      </div>
    </footer>
  )
}
