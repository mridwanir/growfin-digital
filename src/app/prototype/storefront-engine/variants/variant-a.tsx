'use client'

// PROTOTYPE Variant A: Light Roastery Editorial
// Warm bone page, 12-col asymmetric hero, terracotta accent, card-based catalog

import type { VariantRenderProps } from './shared-props'

import { cn } from 'cn'
import { Clock, MapPin, MessageCircle, Search, ShoppingBag, Star, X } from 'lucide-react'
import Image from 'next/image'
import { type ReactNode, useState } from 'react'

import {
  type StorefrontBlock,
  BLOCK_CATALOG,
  getRegionBlocks,
  formatIdr,
  StorefrontIntent,
  useCatalogFilter,
} from '@/features/storefront/prototype-engine'

// ─── Color tokens ────────────────────────────────────────────────────
const A = {
  pageBg: '#FAF8F5',
  cardBg: '#FFFFFF',
  accent: '#8B3E1F',
  accentHover: '#6E2F15',
  accentSubtle: '#F8EDE7',
  ink: '#1B1410',
  muted: '#6E5B4F',
  border: '#E8DDD3',
  badge: '#D4A65A',
} as const

// ─── Region renderer ──────────────────────────────────────────────────
function RenderRegion({
  blocks,
  region,
  props,
}: {
  blocks: StorefrontBlock[]
  region: 'header' | 'sections' | 'footer'
  props: VariantRenderProps
}) {
  const regionBlocks = getRegionBlocks(blocks, region)
  return (
    <>
      {regionBlocks
        .filter(b => b.isVisible)
        .map(block => (
          <BlockRenderer key={block.id} block={block} props={props} />
        ))}
    </>
  )
}

function SelectionWrapper({
  isSelected,
  label,
  sticky,
  onClick,
  children,
}: {
  isSelected: boolean
  label: string
  sticky?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <div
      onClick={onClick}
      className={cn('relative isolate', sticky && 'sticky top-0 z-30')}
    >
      {children}
      {isSelected && (
        <>
          <div className="pointer-events-none absolute inset-0 z-20 ring-2 ring-[#0D65E9] ring-inset" />
          <span className="pointer-events-none absolute left-0 top-0 z-20 rounded-br-lg bg-[#0D65E9] px-2.5 py-1 text-xs font-semibold text-white">
            {label}
          </span>
        </>
      )}
    </div>
  )
}

function BlockRenderer({ block, props }: { block: StorefrontBlock; props: VariantRenderProps }) {
  const { selectedBlockId, onSelectBlock, tenant, categories, products, testimonials } = props
  const isSelected = selectedBlockId === block.id
  const c = block.content as Record<string, unknown>

  if (block.type === 'whatsapp_button') {
    return <WhatsAppFabA content={c} />
  }

  const handleClick = () => onSelectBlock?.(block.id)
  const label = BLOCK_CATALOG[block.type]?.label ?? block.type

  let node: ReactNode = null
  switch (block.type) {
    case 'announcement_bar':
      node = <AnnouncementBarA content={c} />
      break
    case 'header_nav':
      node = <HeaderNavA tenant={tenant} content={c} />
      break
    case 'hero':
      node = <HeroA content={c} />
      break
    case 'featured_categories':
      node = <FeaturedCategoriesA categories={categories} content={c} />
      break
    case 'catalog_grid':
      node = <CatalogGridA products={products} categories={categories} content={c} />
      break
    case 'story':
      node = <StoryA content={c} />
      break
    case 'gallery':
      node = <GalleryA content={c} />
      break
    case 'operating_hours':
      node = <OperatingHoursA content={c} tenant={tenant} />
      break
    case 'reviews':
      node = <ReviewsA testimonials={testimonials} content={c} />
      break
    case 'storefront_footer':
      node = <FooterA content={c} tenant={tenant} />
      break
    default:
      return null
  }

  return (
    <SelectionWrapper
      isSelected={isSelected}
      label={label}
      sticky={block.type === 'header_nav'}
      onClick={handleClick}
    >
      {node}
    </SelectionWrapper>
  )
}

// ─── Block components ────────────────────────────────────────────────

function AnnouncementBarA({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null
  return (
    <div className={cn('relative py-2.5 text-center text-sm font-medium text-white', className)} style={{ backgroundColor: A.accent }} onClick={onClick}>
      <span>{String(content.text || '')}</span>
      {Boolean(content.ctaLabel) && (
        <a href={String(content.ctaHref || '#')} className="ml-3 underline underline-offset-2 font-semibold hover:opacity-80">
          {String(content.ctaLabel)}
        </a>
      )}
      <button onClick={(e) => { e.stopPropagation(); setDismissed(true) }} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white" aria-label="Dismiss">
        <X className="size-4" />
      </button>
    </div>
  )
}

function HeaderNavA({ tenant, content, className, onClick }: { tenant: VariantRenderProps['tenant']; content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const links = (content.links ?? []) as Array<{ label: string; href: string }>
  return (
    <header className={cn('sticky top-0 z-30 border-b bg-white/95 backdrop-blur-sm', className)} style={{ borderColor: A.border }} onClick={onClick}>
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
        <span className="font-heading text-xl font-bold" style={{ color: A.ink }}>{tenant.name}</span>
        <nav className="hidden items-center gap-6 md:flex">
          {links.map(l => (
            <a key={l.label} href={l.href} className="text-sm font-medium hover:opacity-70" style={{ color: A.muted }}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <StorefrontIntent.TrayTrigger
            className="relative inline-flex items-center gap-1.5 rounded-full bg-[#8B3E1F] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#6E2F15]"
            badgeClassName="hidden"
            showTotal={false}
          />
        </div>
      </div>
    </header>
  )
}

function HeroA({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-12 md:py-20', className)} style={{ backgroundColor: A.pageBg }} onClick={onClick}>
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-6 md:grid-cols-12 md:items-center">
        {/* Left 7 cols: headline */}
        <div className="md:col-span-7">
          {Boolean(content.eyebrow) && (
            <span className="mb-3 inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider" style={{ backgroundColor: A.accentSubtle, color: A.accent }}>
              {String(content.eyebrow)}
            </span>
          )}
          <h1 className="font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl lg:text-6xl" style={{ color: A.ink }}>
            {String(content.title || '')}
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed md:text-lg" style={{ color: A.muted }}>
            {String(content.subtitle || '')}
          </p>
          {/* Origin metadata strip */}
          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs font-medium" style={{ color: A.muted }}>
            <span className="rounded border px-2 py-1" style={{ borderColor: A.border }}>Aceh Gayo, 1550 masl</span>
            <span className="rounded border px-2 py-1" style={{ borderColor: A.border }}>Flores Manggarai</span>
            <span className="rounded border px-2 py-1" style={{ borderColor: A.border }}>Roasted Tue &amp; Fri</span>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={String(content.primaryCtaHref || '#catalog')}
              className="inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold text-white transition-colors"
              style={{ backgroundColor: A.accent }}
            >
              <ShoppingBag className="size-4" />
              {String(content.primaryCtaText || 'Shop roasts')}
            </a>
            {Boolean(content.secondaryCtaText) && (
              <a
                href={String(content.secondaryCtaHref || '#story')}
                className="inline-flex items-center gap-2 rounded-lg border px-6 py-3 text-sm font-semibold transition-colors"
                style={{ borderColor: A.accent, color: A.accent }}
              >
                {String(content.secondaryCtaText)}
              </a>
            )}
          </div>
        </div>
        {/* Right 5 cols: hero image */}
        <div className="relative md:col-span-5">
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl">
            <Image
              src={String(content.heroImageUrl || '/prototype-roast-craft/hero.png')}
              alt="Roastery hero"
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 40vw"
            />
          </div>
          {/* Live status chip */}
          <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold shadow-md backdrop-blur-sm" style={{ color: A.ink }}>
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            Open daily 08:00 – 20:00 WIB
          </div>
        </div>
      </div>
    </section>
  )
}

function FeaturedCategoriesA({
  categories,
  content,
  className,
  onClick,
}: {
  categories: VariantRenderProps['categories']
  content: Record<string, unknown>
  className?: string
  onClick?: () => void
}) {
  const { setActiveCategoryId } = useCatalogFilter()

  return (
    <section className={cn('py-12 md:py-16', className)} style={{ backgroundColor: A.pageBg }} id="categories" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: A.ink }}>
          {String(content.title || 'Explore by craft')}
        </h2>
        {Boolean(content.subtitle) && <p className="mt-2 text-sm" style={{ color: A.muted }}>{String(content.subtitle)}</p>}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={(e) => { e.stopPropagation(); setActiveCategoryId(cat.id) }}
              className="group flex items-center gap-4 rounded-xl border bg-white p-4 text-left transition-all hover:shadow-md"
              style={{ borderColor: A.border }}
            >
              {cat.imageUrl && (
                <div className="relative size-16 shrink-0 overflow-hidden rounded-lg">
                  <Image src={cat.imageUrl} alt={cat.name} fill className="object-cover transition-transform group-hover:scale-105" sizes="64px" />
                </div>
              )}
              <div>
                <span className="font-heading text-base font-semibold" style={{ color: A.ink }}>{cat.name}</span>
                {cat.description && <p className="mt-0.5 text-xs" style={{ color: A.muted }}>{cat.description}</p>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function CatalogGridA({
  products,
  categories,
  content,
  className,
  onClick,
}: {
  products: VariantRenderProps['products']
  categories: VariantRenderProps['categories']
  content: Record<string, unknown>
  className?: string
  onClick?: () => void
}) {
  const { activeCategoryId, setActiveCategoryId, searchQuery, setSearchQuery, filterProducts } = useCatalogFilter()
  const scopeCategoryId = (content.categoryId as string) || undefined
  const filtered = filterProducts(products, scopeCategoryId)

  return (
    <section className={cn('py-12 md:py-16', className)} style={{ backgroundColor: A.pageBg }} id="catalog" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: A.ink }}>
          {String(content.title || 'Best-selling roasts')}
        </h2>
        {Boolean(content.subtitle) && <p className="mt-2 text-sm" style={{ color: A.muted }}>{String(content.subtitle)}</p>}
        {/* Filters */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {content.showCategoryFilter !== false && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveCategoryId(null)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  !activeCategoryId ? 'text-white' : 'border bg-white',
                )}
                style={
                  !activeCategoryId
                    ? { backgroundColor: A.accent }
                    : { borderColor: A.border, color: A.muted }
                }
              >
                All
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategoryId(cat.id)}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                    activeCategoryId === cat.id ? 'text-white' : 'border bg-white',
                  )}
                  style={
                    activeCategoryId === cat.id
                      ? { backgroundColor: A.accent }
                      : { borderColor: A.border, color: A.muted }
                  }
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
          {content.showSearch !== false && (
            <div className="relative ml-auto">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: A.muted }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search roasts..."
                className="rounded-lg border bg-white py-2 pl-9 pr-3 text-sm outline-none"
                style={{ borderColor: A.border }}
              />
            </div>
          )}
        </div>
        {/* Product grid */}
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map(p => (
            <div key={p.id} className="group overflow-hidden rounded-xl border bg-white transition-shadow hover:shadow-md" style={{ borderColor: A.border }}>
              <div className="relative aspect-square overflow-hidden">
                <Image src={p.imageUrl} alt={p.name} fill className="object-cover transition-transform group-hover:scale-105" sizes="(max-width: 640px) 100vw, 25vw" />
                {p.badge && (
                  <span className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold text-white" style={{ backgroundColor: A.badge }}>
                    {p.badge}
                  </span>
                )}
              </div>
              <div className="p-4">
                <h3 className="font-heading text-sm font-semibold leading-snug" style={{ color: A.ink }}>{p.name}</h3>
                {p.description && <p className="mt-1 line-clamp-2 text-xs" style={{ color: A.muted }}>{p.description}</p>}
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-bold tabular-nums" style={{ color: A.accent }}>{formatIdr(p.basePrice)}</span>
                    {p.originalPrice && (
                      <span className="text-xs line-through tabular-nums" style={{ color: A.muted }}>{formatIdr(p.originalPrice)}</span>
                    )}
                    {p.unitLabel && <span className="text-xs" style={{ color: A.muted }}>/ {p.unitLabel}</span>}
                  </div>
                  <StorefrontIntent.ActionTrigger
                    product={p}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#8B3E1F] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6E2F15]"
                    customizeClassName="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs font-semibold text-[#1B1410] transition-colors hover:bg-[#F8EDE7]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        {filtered.length === 0 && (
          <p className="mt-12 text-center text-sm" style={{ color: A.muted }}>No products match your search.</p>
        )}
      </div>
    </section>
  )
}

function StoryA({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-12 md:py-20', className)} style={{ backgroundColor: A.pageBg }} id="story" onClick={onClick}>
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 md:grid-cols-2 md:items-center">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
          <Image
            src={String(content.imageUrl || '/prototype-roast-craft/pourover.png')}
            alt="Roasting story"
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 50vw"
          />
        </div>
        <div>
          {Boolean(content.eyebrow) && (
            <span className="mb-2 inline-block text-xs font-semibold uppercase tracking-wider" style={{ color: A.accent }}>
              {String(content.eyebrow)}
            </span>
          )}
          <h2 className="font-heading text-3xl font-bold leading-tight md:text-4xl" style={{ color: A.ink }}>
            {String(content.title || '')}
          </h2>
          <p className="mt-4 leading-relaxed" style={{ color: A.muted }}>{String(content.body || '')}</p>
          {Boolean(content.highlightStat) && (
            <div className="mt-6 flex flex-wrap gap-6">
              <div className="rounded-lg p-3" style={{ backgroundColor: A.accentSubtle }}>
                <span className="font-heading text-lg font-bold" style={{ color: A.accent }}>{String(content.highlightStat)}</span>
              </div>
              {Boolean(content.secondaryStat) && (
                <div className="rounded-lg p-3" style={{ backgroundColor: A.accentSubtle }}>
                  <span className="font-heading text-lg font-bold" style={{ color: A.accent }}>{String(content.secondaryStat)}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function OperatingHoursA({ content, tenant, className, onClick }: { content: Record<string, unknown>; tenant: VariantRenderProps['tenant']; className?: string; onClick?: () => void }) {
  const schedules = (content.schedules || []) as Array<{ day: string; hours: string; isOpen?: boolean }>
  return (
    <section className={cn('py-12 md:py-16', className)} style={{ backgroundColor: A.cardBg }} id="hours" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Schedule card */}
          <div className="rounded-2xl border p-6 md:p-8" style={{ borderColor: A.border, backgroundColor: A.pageBg }}>
            <div className="mb-5 flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl" style={{ backgroundColor: A.accentSubtle }}>
                <Clock className="size-5" style={{ color: A.accent }} />
              </div>
              <div>
                <h3 className="font-heading text-lg font-bold" style={{ color: A.ink }}>{String(content.title || 'Visit the roastery')}</h3>
                {Boolean(content.note) && <p className="text-xs" style={{ color: A.muted }}>{String(content.note)}</p>}
              </div>
            </div>
            <div className="space-y-2.5">
              {schedules.map(s => (
                <div key={s.day} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: A.cardBg }}>
                  <span className="font-semibold" style={{ color: A.ink }}>{s.day}</span>
                  <span className="font-mono text-xs tabular-nums" style={{ color: A.muted }}>{s.hours}</span>
                </div>
              ))}
            </div>
          </div>
          {/* Location card */}
          <div className="rounded-2xl border p-6 md:p-8" style={{ borderColor: A.border, backgroundColor: A.pageBg }}>
            <div className="mb-5 flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl" style={{ backgroundColor: A.accentSubtle }}>
                <MapPin className="size-5" style={{ color: A.accent }} />
              </div>
              <div>
                <h3 className="font-heading text-lg font-bold" style={{ color: A.ink }}>Location</h3>
                <p className="text-xs" style={{ color: A.muted }}>{tenant.name}</p>
              </div>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: A.muted }}>{String(content.address || tenant.address || '')}</p>
            {tenant.phone && <p className="mt-3 text-sm font-medium" style={{ color: A.ink }}>{tenant.phone}</p>}
            <a
              href="https://maps.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors"
              style={{ backgroundColor: A.accent }}
            >
              <MapPin className="size-4" />
              View on Google Maps
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}

function ReviewsA({ testimonials, content, className, onClick }: { testimonials: VariantRenderProps['testimonials']; content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-12 md:py-16', className)} style={{ backgroundColor: A.pageBg }} id="reviews" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: A.ink }}>{String(content.title || 'Notes from regular brewers')}</h2>
        {Boolean(content.subtitle) && <p className="mt-2 text-sm" style={{ color: A.muted }}>{String(content.subtitle)}</p>}
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.map(t => (
            <div key={t.id} className="rounded-xl border bg-white p-5" style={{ borderColor: A.border }}>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 items-center justify-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: A.accent }}>
                    {t.authorName.charAt(0)}
                  </div>
                  <div>
                    <span className="text-sm font-semibold" style={{ color: A.ink }}>{t.authorName}</span>
                    {t.authorRole && <p className="text-xs" style={{ color: A.muted }}>{t.authorRole}</p>}
                  </div>
                </div>
                <div className="flex gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={cn('size-3.5', i < t.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200')} />
                  ))}
                </div>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: A.muted }}>{t.text}</p>
              <span className="mt-2 block text-xs" style={{ color: A.muted }}>{t.dateLabel}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function GalleryA({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const images = (content.images || []) as Array<{ url: string; caption?: string }>
  return (
    <section className={cn('py-12 md:py-16', className)} style={{ backgroundColor: A.cardBg }} onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: A.ink }}>{String(content.title || 'Inside the roastery')}</h2>
        <div className="mt-8 flex gap-4 overflow-x-auto pb-4">
          {images.map((img, i) => (
            <div key={i} className="relative aspect-[4/3] w-72 shrink-0 overflow-hidden rounded-xl">
              <Image src={img.url} alt={img.caption || ''} fill className="object-cover" sizes="288px" />
              {img.caption && (
                <span className="absolute bottom-0 left-0 right-0 bg-black/40 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">{img.caption}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FooterA({ content, tenant, className, onClick }: { content: Record<string, unknown>; tenant: VariantRenderProps['tenant']; className?: string; onClick?: () => void }) {
  const links = (content.links || []) as Array<{ label: string; href: string }>
  return (
    <footer className={cn('py-10', className)} style={{ backgroundColor: A.ink, color: '#E8DDD3' }} onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="font-heading text-lg font-bold text-white">{tenant.name}</span>
            {Boolean(content.tagline) && <p className="mt-1 text-sm opacity-70">{String(content.tagline)}</p>}
          </div>
          <nav className="flex flex-wrap gap-5">
            {links.map(l => (
              <a key={l.label} href={l.href} className="text-sm font-medium opacity-70 hover:opacity-100">{l.label}</a>
            ))}
          </nav>
        </div>
        <div className="mt-6 border-t border-white/10 pt-6 text-xs opacity-50">
          {String(content.copyright || `\u00a9 ${new Date().getFullYear()} ${tenant.name}`)}
        </div>
      </div>
    </footer>
  )
}

function WhatsAppFabA({ content }: { content: Record<string, unknown> }) {
  const { whatsappValid, waNumber } = StorefrontIntent.useIntentState()
  const label = String(content.label || 'Chat on WhatsApp')
  if (!whatsappValid) return null
  return (
    <a
      href={`https://wa.me/${waNumber}?text=${encodeURIComponent(String(content.greeting || ''))}`}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-16 right-5 z-30 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:bg-emerald-700"
    >
      <MessageCircle className="size-4" />
      <span>{label}</span>
    </a>
  )
}

// ─── Watermark ────────────────────────────────────────────────────────
function WatermarkBar() {
  return (
    <div className="border-t py-2 text-center text-[10px] font-medium tracking-wide" style={{ backgroundColor: A.pageBg, borderColor: A.border, color: A.muted }}>
      Powered by MeracikWeb
    </div>
  )
}

// ─── Main export ──────────────────────────────────────────────────────
export function VariantA(props: VariantRenderProps) {
  const { blocks } = props
  const hasHeaderNav = getRegionBlocks(blocks, 'header').some(b => b.type === 'header_nav' && b.isVisible)

  return (
    <div style={{ backgroundColor: A.pageBg, color: A.ink }} className="min-h-screen">
      <RenderRegion blocks={blocks} region="header" props={props} />
      <main>
        <RenderRegion blocks={blocks} region="sections" props={props} />
      </main>
      <RenderRegion blocks={blocks} region="footer" props={props} />
      <StorefrontIntent.FloatingSafetyTrigger hasHeaderNav={hasHeaderNav} />
      <WatermarkBar />
    </div>
  )
}
