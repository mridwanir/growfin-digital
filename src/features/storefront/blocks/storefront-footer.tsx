import type { StorefrontFooterLabels } from '../i18n'
import type { HeaderNavLink, StorefrontBlock, StorefrontFooterContent } from '../types'
import type { Tenant } from '@/db/schema/auth'
import type { BrandingContent } from '@/db/schema/storefront'

import { cn } from 'cn'
import { ExternalLink, MapPin, MessageCircle, Phone, Share2 } from 'lucide-react'

import { DEFAULT_FOOTER_LABELS, formatChromeTemplate } from '../i18n'
import {
  isIndonesianMobileNumber,
  normalizeWaNumber,
  resolveTenantWhatsAppNumber,
} from '../utils/whatsapp-client'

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

const CURRENT_YEAR = new Date().getFullYear()

export interface StorefrontFooterBlockProps {
  block: StorefrontBlock<StorefrontFooterContent>
  tenant: Tenant
  labels?: Partial<StorefrontFooterLabels>
  className?: string
}

export function StorefrontFooterBlock({
  block,
  tenant,
  labels,
  className,
}: StorefrontFooterBlockProps) {
  const resolvedLabels: StorefrontFooterLabels = {
    ...DEFAULT_FOOTER_LABELS,
    ...labels,
    navigation: {
      ...DEFAULT_FOOTER_LABELS.navigation,
      ...labels?.navigation,
    },
  }
  const branding =
    'brandingContent' in tenant && tenant.brandingContent
      ? (tenant.brandingContent as BrandingContent)
      : {}
  const socialMedia = branding['socialMedia'] as Record<string, { url?: string }> | undefined

  const name = tenant.name || resolvedLabels.defaultTitle
  const tagline = block.content?.tagline?.trim() || branding.tagline || branding.heroSubtitle || ''
  const address = tenant.address || null
  const city = tenant.city || null
  const phone = tenant.phone || null
  const googleMapsUrl = block.content?.socialLinks?.googleMaps || tenant.googleMapsUrl || null

  const instagramUrl =
    block.content?.socialLinks?.instagram ||
    branding.socialLinks?.instagram?.url ||
    socialMedia?.instagram?.url ||
    null

  const waNumber = resolveTenantWhatsAppNumber(tenant)
  const rawContentWa = block.content?.socialLinks?.whatsapp
  const resolvedContentWa = rawContentWa
    ? rawContentWa.startsWith('http')
      ? rawContentWa
      : isIndonesianMobileNumber(rawContentWa)
        ? `https://wa.me/${normalizeWaNumber(rawContentWa)}`
        : null
    : null
  const waUrl = resolvedContentWa ?? (waNumber ? `https://wa.me/${waNumber}` : null)

  const facebookUrl =
    block.content?.socialLinks?.facebook ||
    branding.socialLinks?.facebook?.url ||
    socialMedia?.facebook?.url ||
    null

  const tiktokUrl =
    block.content?.socialLinks?.tiktok ||
    branding.socialLinks?.tiktok?.url ||
    socialMedia?.tiktok?.url ||
    null

  const hasSocials = Boolean(instagramUrl || waUrl || googleMapsUrl || facebookUrl || tiktokUrl)

  const defaultNavigation: HeaderNavLink[] = [
    { href: '#hero', label: resolvedLabels.navigation.home },
    { href: '#catalog', label: resolvedLabels.navigation.catalog },
    { href: '#gallery', label: resolvedLabels.navigation.gallery },
    { href: '#operating-hours', label: resolvedLabels.navigation.operatingHours },
    { href: '#reviews', label: resolvedLabels.navigation.reviews },
  ]
  const navigation =
    block.content?.navigation && block.content.navigation.length > 0
      ? block.content.navigation
      : defaultNavigation

  return (
    <footer
      data-block-id={block.id}
      data-slot="storefront-footer"
      id="footer"
      className={cn(
        'border-t border-(--rc-border-dark,#2A221C) bg-(--rc-espresso,#110D0A) py-12 font-sans text-white/75 sm:py-16',
        className,
      )}
    >
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 gap-10 pb-12 sm:grid-cols-2 md:grid-cols-12 md:gap-8">
          <div className="flex flex-col gap-4 md:col-span-5">
            <h3 className="font-heading text-xl font-bold tracking-tight text-white sm:text-2xl">
              {name}
            </h3>
            {tagline && <p className="max-w-md text-sm leading-relaxed text-white/60">{tagline}</p>}

            {hasSocials && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {instagramUrl && (
                  <a
                    aria-label="Instagram"
                    className="flex size-10 items-center justify-center rounded-xl border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) text-white/80 transition-colors hover:border-(--storefront-accent-hover,#D4A37D) hover:text-white"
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
                    className="flex size-10 items-center justify-center rounded-xl border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) text-white/80 transition-colors hover:border-emerald-500 hover:text-emerald-400"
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
                    className="flex size-10 items-center justify-center rounded-xl border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) text-white/80 transition-colors hover:border-(--storefront-accent-hover,#D4A37D) hover:text-white"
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
                    className="flex size-10 items-center justify-center rounded-xl border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) text-white/80 transition-colors hover:border-(--storefront-accent-hover,#D4A37D) hover:text-white"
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
                    className="flex size-10 items-center justify-center rounded-xl border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) text-white/80 transition-colors hover:border-(--storefront-accent-hover,#D4A37D) hover:text-white"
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
            <h4 className="text-xs font-bold tracking-wider text-white uppercase">
              {resolvedLabels.navigationTitle}
            </h4>
            <ul className="flex flex-col gap-2 text-sm">
              {navigation.map(nav => (
                <li key={`${nav.href}-${nav.label}`}>
                  <a className="transition-colors hover:text-white" href={nav.href}>
                    {nav.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-3 md:col-span-4">
            <h4 className="text-xs font-bold tracking-wider text-white uppercase">
              {resolvedLabels.contactTitle}
            </h4>
            {address && (
              <p className="flex items-start gap-2 text-sm leading-relaxed text-white/65">
                <MapPin
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-(--storefront-accent-hover,#D4A37D)"
                />
                <span>
                  {address}
                  {city ? `, ${city}` : ''}
                </span>
              </p>
            )}
            {phone && (
              <p className="flex items-center gap-2 text-sm text-white/80">
                <Phone
                  aria-hidden="true"
                  className="size-4 shrink-0 text-(--storefront-accent-hover,#D4A37D)"
                />
                <span>{phone}</span>
              </p>
            )}
            {googleMapsUrl && (
              <a
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--storefront-accent-hover,#D4A37D) transition-colors hover:text-white"
                href={googleMapsUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <span>{resolvedLabels.directionsLink}</span>
                <ExternalLink aria-hidden="true" className="size-3" />
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-2 border-t border-(--rc-border-dark,#2A221C) pt-6 text-xs text-white/45 sm:flex-row">
          <span>
            {formatChromeTemplate(resolvedLabels.copyright, { name, year: CURRENT_YEAR })}
          </span>
          <span>{resolvedLabels.poweredBy}</span>
        </div>
      </div>
    </footer>
  )
}
