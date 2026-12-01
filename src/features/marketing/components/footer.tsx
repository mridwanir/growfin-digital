import Image from 'next/image'
import NextLink from 'next/link'

import { MeracikWordmark } from '@/components/brand'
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
  pageColumn: string
  platformColumn: string
  tagline: string
}

export interface FooterProps {
  anchorPrefix?: '' | '/'
  labels: FooterLabels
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

export function Footer({ anchorPrefix = '', labels }: FooterProps) {
  const formattedWhatsApp = formatSupportWhatsAppDisplay(SUPPORT_WHATSAPP_NUMBER)

  return (
    <footer className="bg-card border-separator border-t py-20">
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
            </nav>
          </div>
        </div>
      </div>
    </footer>
  )
}
