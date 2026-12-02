/* oxlint-disable next/no-img-element -- Dynamic storefront hero images require raw img elements for CDN URLs */
import type { StorefrontHeroLabels } from '../i18n'
import type { HeroBlockContent, SerializedTenant, StorefrontBlock } from '../types'
import type { OperatingHours } from '@/db/schema/auth'
import type { BrandingContent } from '@/db/schema/storefront'

import { cn } from 'cn'
import { ArrowRight, ShoppingBag } from 'lucide-react'

import { DEFAULT_HERO_LABELS } from '../i18n'
import { resolveTenantWhatsAppNumber } from '../utils/whatsapp-client'

export interface HeroBlockProps {
  block: StorefrontBlock<HeroBlockContent>
  tenant: SerializedTenant
  labels?: Partial<StorefrontHeroLabels>
  className?: string
}

export function HeroBlock({ block, tenant, labels, className }: HeroBlockProps) {
  const resolvedLabels = { ...DEFAULT_HERO_LABELS, ...labels }
  const branding =
    'brandingContent' in tenant && tenant.brandingContent
      ? (tenant.brandingContent as BrandingContent)
      : {}
  const brandingRecord = branding as Record<string, unknown>
  const operatingHours = (tenant.operatingHours as OperatingHours | null) ?? {}

  const title = block.content?.title?.trim() || tenant.name || resolvedLabels.defaultTitle
  const subtitle =
    block.content?.subtitle?.trim() || branding.tagline || branding.heroSubtitle || ''
  const description =
    block.content?.description?.trim() || (block.content?.subtitle ? '' : branding.heroTitle) || ''

  const fallbackLegacyHeroImage =
    typeof brandingRecord.heroImage === 'string' ? brandingRecord.heroImage : ''
  const heroImageUrl =
    block.content?.heroImageUrl?.trim() || branding.heroImageUrl || fallbackLegacyHeroImage || ''

  const catalogAnchorId = block.content?.catalogAnchorId?.trim() || 'catalog'
  const primaryButtonText =
    block.content?.primaryButtonText?.trim() || resolvedLabels.primaryButtonText
  const secondaryButtonText = block.content?.secondaryButtonText?.trim() || ''
  const showOperationalBadge = block.content?.showOperationalBadge ?? true

  const isOpen = operatingHours.isOpen !== false
  const openTime = operatingHours.openTime || '08:00'
  const closeTime = operatingHours.closeTime || '21:00'
  const hoursText = operatingHours.raw || `${openTime} - ${closeTime}`

  const waNumber = resolveTenantWhatsAppNumber(tenant)
  const secondaryHref = waNumber ? `https://wa.me/${waNumber}` : '#operating-hours'

  return (
    <section
      data-block-id={block.id}
      data-slot="storefront-hero"
      id="hero"
      className={cn(
        'relative overflow-hidden bg-(--storefront-accent,#C6936B) py-16 font-sans text-(--rc-espresso,#110D0A) md:py-24',
        className,
      )}
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 md:grid-cols-12">
        <div className="md:col-span-7">
          {showOperationalBadge && (
            <div
              className="mb-4 inline-flex items-center gap-2 rounded-full border border-black/15 bg-(--rc-ivory,#FBF8F3)/85 px-3.5 py-1.5 text-xs font-semibold text-(--rc-espresso,#110D0A)"
              data-slot="operational-badge"
            >
              <span
                className={cn(
                  'inline-flex size-2 rounded-full',
                  isOpen ? 'bg-emerald-600' : 'bg-rose-600',
                )}
              />
              <span>
                {isOpen ? `${resolvedLabels.openNow} • ${hoursText}` : resolvedLabels.closed}
              </span>
            </div>
          )}

          <h1 className="font-heading text-4xl leading-tight font-bold tracking-tight text-(--rc-espresso,#110D0A) md:text-5xl lg:text-6xl">
            {title}
          </h1>

          {subtitle && (
            <p className="mt-4 max-w-xl text-base leading-relaxed text-(--rc-espresso,#110D0A)/85 sm:text-lg">
              {subtitle}
            </p>
          )}

          {description && description !== subtitle && (
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-(--rc-espresso,#110D0A)/75">
              {description}
            </p>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              className="inline-flex items-center gap-2 rounded-full bg-(--rc-espresso,#110D0A) px-7 py-3.5 text-sm font-bold text-white transition-colors hover:bg-(--rc-border-dark,#2A221C)"
              href={`#${catalogAnchorId}`}
            >
              <ShoppingBag aria-hidden="true" className="size-4" />
              <span>{primaryButtonText}</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </a>

            {secondaryButtonText && (
              <a
                className="inline-flex items-center gap-2 rounded-full border border-black/25 bg-(--rc-ivory,#FBF8F3)/80 px-6 py-3.5 text-sm font-semibold text-(--rc-espresso,#110D0A) transition-colors hover:bg-white"
                href={secondaryHref}
                rel={waNumber ? 'noopener noreferrer' : undefined}
                target={waNumber ? '_blank' : undefined}
              >
                <span>{secondaryButtonText}</span>
              </a>
            )}
          </div>
        </div>

        <div className="relative aspect-4/3 overflow-hidden rounded-2xl border border-black/15 bg-black/10 shadow-2xl md:col-span-5">
          {heroImageUrl ? (
            <img
              alt={title}
              className="size-full object-cover"
              loading="eager"
              src={heroImageUrl}
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center bg-(--rc-espresso,#110D0A) p-8 text-center text-white">
              <span className="font-heading text-5xl font-bold text-(--storefront-accent-hover,#D4A37D)">
                {title.charAt(0).toUpperCase()}
              </span>
              <span className="mt-3 text-xs font-medium tracking-widest text-white/60 uppercase">
                {tenant.category || title}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
