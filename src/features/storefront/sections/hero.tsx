import type { StorefrontHeroLabels } from '../i18n'
/* oxlint-disable next/no-img-element -- Dynamic storefront images require raw img elements for CDN URLs */
import type { OperatingHours, Tenant } from '@/db/schema/auth'
import type { BrandingContent, HeroSectionContent } from '@/db/schema/storefront'

import { cn } from 'cn'
import { ArrowRight, MessageCircle, ShoppingBag } from 'lucide-react'

import { DEFAULT_HERO_LABELS, formatChromeTemplate } from '../i18n'
import { resolveTenantWhatsAppNumber } from '../utils/whatsapp'

function OperationalBadge({
  appearance,
  closedLabel,
  hoursText,
  isOpen,
  openNowLabel,
}: {
  appearance: 'light' | 'overlay'
  closedLabel: string
  hoursText: string
  isOpen: boolean
  openNowLabel: string
}) {
  return (
    <div
      data-slot="operational-badge"
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold',
        appearance === 'overlay'
          ? 'text-inverse border-white/20 bg-black/40 shadow-xs backdrop-blur-md'
          : 'border-subtle bg-sunken text-primary shadow-raised',
      )}
    >
      <span className="relative flex size-2">
        {isOpen && (
          <span className="bg-success-solid absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping" />
        )}
        <span
          className={cn(
            'relative inline-flex size-2 rounded-full',
            isOpen ? 'bg-success-solid' : 'bg-danger-solid',
          )}
        />
      </span>
      <span>{isOpen ? `${openNowLabel} • ${hoursText}` : closedLabel}</span>
    </div>
  )
}

export interface HeroSectionProps {
  tenant: Tenant
  content?: HeroSectionContent
  variant?: 'default' | 'centered' | 'split' | 'minimal' | 'bold'
  catalogAnchorId?: string
  labels?: Partial<StorefrontHeroLabels>
  className?: string
}

export function Hero({
  tenant,
  content,
  variant = 'default',
  catalogAnchorId = 'catalog',
  labels,
  className,
}: HeroSectionProps) {
  const resolvedLabels = { ...DEFAULT_HERO_LABELS, ...labels }
  const branding =
    'brandingContent' in tenant ? (tenant.brandingContent as BrandingContent) || {} : {}
  const operatingHours = (tenant.operatingHours as OperatingHours) || {}

  const name = content?.title || tenant.name || resolvedLabels.defaultTitle
  const tagline = content?.subtitle || branding.tagline || branding.heroSubtitle || ''
  const description =
    content?.description ||
    (content?.subtitle ? '' : branding.heroTitle) ||
    branding.heroSubtitle ||
    branding.tagline ||
    ''
  const heroImageUrl =
    content?.heroImageUrl ||
    branding.heroImageUrl ||
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=80'
  const logoUrl = content?.logoUrl || branding.logoUrl || null
  const iconEmoji = content?.iconEmoji || branding.iconEmoji || '🏪'
  const effectiveCatalogAnchorId = content?.catalogAnchorId || catalogAnchorId
  const primaryButtonText = content?.primaryButtonText || resolvedLabels.primaryButtonText
  const whatsappButtonText = content?.whatsappButtonText || resolvedLabels.whatsappButtonText
  const showOperationalBadge = content?.showOperationalBadge ?? true
  const isOpen = operatingHours.isOpen !== false
  const openTime = operatingHours.openTime || '08:00'
  const closeTime = operatingHours.closeTime || '21:00'
  const hoursText = operatingHours.raw || `${openTime} - ${closeTime}`

  const waNumber = resolveTenantWhatsAppNumber(tenant)
  const waMessage = formatChromeTemplate(resolvedLabels.defaultWhatsAppGreeting, { name })
  const waUrl = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(waMessage)}`
    : undefined
  if (variant === 'split') {
    return (
      <section
        className={cn('bg-page relative w-full overflow-hidden py-12 md:py-20', className)}
        data-slot="storefront-hero"
        id="hero"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
            <div className="flex flex-col items-start gap-6">
              {showOperationalBadge && (
                <OperationalBadge
                  appearance="light"
                  closedLabel={resolvedLabels.closed}
                  hoursText={hoursText}
                  isOpen={isOpen}
                  openNowLabel={resolvedLabels.openNow}
                />
              )}
              <div className="flex items-center gap-4">
                {logoUrl ? (
                  <img
                    alt={name}
                    className="border-subtle shadow-raised size-16 rounded-2xl border object-cover"
                    src={logoUrl}
                  />
                ) : (
                  <div className="bg-accent-solid text-on-accent shadow-raised flex size-16 items-center justify-center rounded-2xl text-2xl font-bold">
                    {iconEmoji || name.charAt(0)}
                  </div>
                )}
                <div>
                  <h1 className="text-primary text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                    {name}
                  </h1>
                  {tagline && (
                    <p className="text-secondary mt-1 text-sm font-medium sm:text-base">
                      {tagline}
                    </p>
                  )}
                </div>
              </div>

              {description && description !== tagline && (
                <p className="text-secondary max-w-xl text-base leading-relaxed sm:text-lg">
                  {description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a
                  className="bg-accent-solid text-on-accent hover:bg-accent-solid-hover shadow-raised inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all hover:-translate-y-0.5"
                  href={`#${effectiveCatalogAnchorId}`}
                >
                  <ShoppingBag className="size-4" />
                  <span>{primaryButtonText}</span>
                  <ArrowRight className="size-4" />
                </a>
                {waUrl && (
                  <a
                    className="border-control bg-card text-primary hover:bg-sunken hover:border-control-hover shadow-raised inline-flex items-center gap-2 rounded-xl border px-6 py-3.5 text-sm font-semibold transition-all hover:-translate-y-0.5"
                    href={waUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <MessageCircle className="size-4" />
                    <span>{whatsappButtonText}</span>
                  </a>
                )}
              </div>
            </div>

            <div className="outline-image-outline shadow-floating relative aspect-4/3 w-full overflow-hidden rounded-3xl outline-1 -outline-offset-1 lg:aspect-square">
              <img
                alt={name}
                className="size-full object-cover transition-transform duration-700 hover:scale-105"
                loading="eager"
                src={heroImageUrl}
              />
            </div>
          </div>
        </div>
      </section>
    )
  }

  // Default / Centered / Bold
  return (
    <header
      data-slot="storefront-hero"
      id="hero"
      className={cn(
        'text-inverse relative flex min-h-[480px] w-full items-center justify-center overflow-hidden py-20 md:min-h-[580px]',
        className,
      )}
    >
      <div className="absolute inset-0 z-0">
        <img alt={name} className="size-full object-cover" loading="eager" src={heroImageUrl} />
        <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
      </div>

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
        {showOperationalBadge && (
          <div className="mb-6">
            <OperationalBadge
              appearance="overlay"
              closedLabel={resolvedLabels.closed}
              hoursText={hoursText}
              isOpen={isOpen}
              openNowLabel={resolvedLabels.openNow}
            />
          </div>
        )}

        <div className="mb-6 flex flex-col items-center gap-4">
          {logoUrl ? (
            <img
              alt={name}
              className="size-20 rounded-full border-2 border-white/60 object-cover shadow-xl"
              src={logoUrl}
            />
          ) : (
            <div className="flex size-20 items-center justify-center rounded-full border-2 border-white/60 bg-white/20 text-3xl font-bold shadow-xl backdrop-blur-md">
              {iconEmoji || name.charAt(0)}
            </div>
          )}
          <h1 className="text-inverse text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl">
            {name}
          </h1>
          {tagline && (
            <p className="text-inverse-muted max-w-xl text-lg font-medium sm:text-xl">{tagline}</p>
          )}
        </div>

        {description && description !== tagline && (
          <p className="text-inverse-muted mb-8 max-w-lg text-sm sm:text-base">{description}</p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-4">
          <a
            className="bg-accent-solid text-on-accent hover:bg-accent-solid-hover shadow-floating inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-base font-semibold transition-all hover:-translate-y-0.5"
            href={`#${effectiveCatalogAnchorId}`}
          >
            <ShoppingBag className="size-5" />
            <span>{primaryButtonText}</span>
          </a>
          {waUrl && (
            <a
              className="bg-card/90 text-primary hover:bg-card inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-base font-semibold shadow-lg backdrop-blur-md transition-all hover:-translate-y-0.5"
              href={waUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <MessageCircle className="size-5" />
              <span>{whatsappButtonText}</span>
            </a>
          )}
        </div>
      </div>
    </header>
  )
}
