import type { StorefrontFooterLabels } from '../i18n'
import type { Tenant } from '@/db/schema/auth'
import type { BrandingContent, FooterSectionContent } from '@/db/schema/storefront'

import { cn } from 'cn'
import { ExternalLink, MapPin, MessageCircle, Phone, Share2 } from 'lucide-react'

import { DEFAULT_FOOTER_LABELS, formatChromeTemplate } from '../i18n'
import {
  isIndonesianMobileNumber,
  normalizeWaNumber,
  resolveTenantWhatsAppNumber,
} from '../utils/whatsapp'

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height="24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="24"
    >
      <rect height="20" rx="5" ry="5" width="20" x="2" y="2" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  )
}

export interface FooterSectionProps {
  tenant: Tenant
  content?: FooterSectionContent
  labels?: Partial<StorefrontFooterLabels>
  className?: string
}

const CURRENT_YEAR = new Date().getFullYear()

export function Footer({ tenant, content, labels, className }: FooterSectionProps) {
  const resolvedLabels: StorefrontFooterLabels = {
    ...DEFAULT_FOOTER_LABELS,
    ...labels,
    navigation: {
      ...DEFAULT_FOOTER_LABELS.navigation,
      ...labels?.navigation,
    },
  }
  const branding =
    'brandingContent' in tenant ? (tenant.brandingContent as BrandingContent) || {} : {}

  const name = tenant.name || resolvedLabels.defaultTitle
  const tagline = content?.tagline || branding.tagline || branding.heroSubtitle || ''
  const address = tenant.address || null
  const city = tenant.city || null
  const phone = tenant.phone || null
  const googleMapsUrl = content?.socialLinks?.googleMaps || tenant.googleMapsUrl || null

  const instagramUrl =
    content?.socialLinks?.instagram ||
    branding.socialLinks?.instagram?.url ||
    (branding['socialMedia'] as Record<string, { url?: string }> | undefined)?.instagram?.url ||
    null

  const waNumber = resolveTenantWhatsAppNumber(tenant)
  const rawContentWa = content?.socialLinks?.whatsapp
  const resolvedContentWa = rawContentWa
    ? rawContentWa.startsWith('http')
      ? rawContentWa
      : isIndonesianMobileNumber(rawContentWa)
        ? `https://wa.me/${normalizeWaNumber(rawContentWa)}`
        : null
    : null
  const waUrl = resolvedContentWa ?? (waNumber ? `https://wa.me/${waNumber}` : null)

  const facebookUrl =
    content?.socialLinks?.facebook ||
    branding.socialLinks?.facebook?.url ||
    (branding['socialMedia'] as Record<string, { url?: string }> | undefined)?.facebook?.url ||
    null

  const tiktokUrl =
    content?.socialLinks?.tiktok ||
    branding.socialLinks?.tiktok?.url ||
    (branding['socialMedia'] as Record<string, { url?: string }> | undefined)?.tiktok?.url ||
    null

  const hasSocials = Boolean(instagramUrl || waUrl || googleMapsUrl || facebookUrl || tiktokUrl)

  return (
    <footer
      className={cn('border-separator bg-sunken text-secondary border-t py-12 sm:py-16', className)}
      data-slot="storefront-footer"
      id="footer"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 pb-12 sm:grid-cols-2 md:grid-cols-12 md:gap-8">
          <div className="flex flex-col gap-4 md:col-span-5">
            <h3 className="text-primary text-xl font-extrabold tracking-tight sm:text-2xl">
              {name}
            </h3>
            {tagline && (
              <p className="text-secondary max-w-md text-sm leading-relaxed">{tagline}</p>
            )}

            {hasSocials && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {instagramUrl && (
                  <a
                    aria-label="Instagram"
                    className="border-subtle bg-card hover:bg-sunken text-primary hover:text-accent-text focus-visible:outline-focus shadow-raised flex size-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={instagramUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <InstagramIcon className="size-4" />
                  </a>
                )}

                {waUrl && (
                  <a
                    aria-label="WhatsApp"
                    className="border-subtle bg-card hover:bg-sunken text-primary hover:text-success-text focus-visible:outline-focus shadow-raised flex size-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={waUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <MessageCircle className="size-4" />
                  </a>
                )}

                {googleMapsUrl && (
                  <a
                    aria-label="Google Maps"
                    className="border-subtle bg-card hover:bg-sunken text-primary hover:text-accent-text focus-visible:outline-focus shadow-raised flex size-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={googleMapsUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <MapPin className="size-4" />
                  </a>
                )}

                {facebookUrl && (
                  <a
                    aria-label="Facebook"
                    className="border-subtle bg-card hover:bg-sunken text-primary hover:text-accent-text focus-visible:outline-focus shadow-raised flex size-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={facebookUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <Share2 className="size-4" />
                  </a>
                )}

                {tiktokUrl && (
                  <a
                    aria-label="TikTok"
                    className="border-subtle bg-card hover:bg-sunken text-primary hover:text-accent-text focus-visible:outline-focus shadow-raised flex size-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={tiktokUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <ExternalLink className="size-4" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 md:col-span-3">
            <h4 className="text-primary text-xs font-bold tracking-wider uppercase">
              {resolvedLabels.navigationTitle}
            </h4>
            <ul className="flex flex-col gap-2 text-sm">
              {content?.navigation && content.navigation.length > 0 ? (
                content.navigation.map(nav => (
                  <li key={nav.href}>
                    <a className="hover:text-primary transition-colors" href={nav.href}>
                      {nav.label}
                    </a>
                  </li>
                ))
              ) : (
                <>
                  <li>
                    <a className="hover:text-primary transition-colors" href="#hero">
                      {resolvedLabels.navigation.home}
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-primary transition-colors" href="#catalog">
                      {resolvedLabels.navigation.catalog}
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-primary transition-colors" href="#gallery">
                      {resolvedLabels.navigation.gallery}
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-primary transition-colors" href="#reviews">
                      {resolvedLabels.navigation.reviews}
                    </a>
                  </li>
                  <li>
                    <a className="hover:text-primary transition-colors" href="#operating-hours">
                      {resolvedLabels.navigation.operatingHours}
                    </a>
                  </li>
                </>
              )}
            </ul>
          </div>

          <div className="flex flex-col gap-3 md:col-span-4">
            <h4 className="text-primary text-xs font-bold tracking-wider uppercase">
              {resolvedLabels.contactTitle}
            </h4>
            <div className="flex flex-col gap-2 text-sm leading-relaxed">
              {address && (
                <p className="flex items-start gap-2">
                  <MapPin className="text-secondary mt-0.5 size-4 shrink-0" />
                  <span>
                    {address}
                    {city ? `, ${city}` : ''}
                  </span>
                </p>
              )}
              {phone && (
                <p className="flex items-center gap-2">
                  <Phone className="text-secondary size-4 shrink-0" />
                  <span>{phone}</span>
                </p>
              )}
              {googleMapsUrl && (
                <div className="pt-2">
                  <a
                    className="text-accent-text hover:text-accent-text-active inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                    href={googleMapsUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <span>{resolvedLabels.directionsLink}</span>
                    <ExternalLink className="size-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="border-separator flex flex-col items-center justify-between gap-4 border-t pt-8 text-xs sm:flex-row">
          <p>{formatChromeTemplate(resolvedLabels.copyright, { name, year: CURRENT_YEAR })}</p>
          <p className="text-secondary">{resolvedLabels.poweredBy}</p>
        </div>
      </div>
    </footer>
  )
}
