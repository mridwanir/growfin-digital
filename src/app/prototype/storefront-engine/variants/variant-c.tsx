'use client'

// PROTOTYPE Variant C: Azure Studio Clean
// White/F7F8FB surfaces, #0D65E9 azure accent, bordered cards,
// matching the current Storefront Editor preview canvas in meracikweb-platform.figcraft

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
const C = {
  pageBg: '#FFFFFF',
  sunken: '#F7F8FB',
  azure: '#0D65E9',
  azureHover: '#0851BE',
  azureSubtle: '#EFF4FE',
  ink: '#111418',
  body: '#32363C',
  muted: '#51565D',
  border: '#DCE0E6',
  darkFooter: '#06080B',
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
    return <WhatsAppFabC content={c} />
  }

  const handleClick = () => onSelectBlock?.(block.id)
  const label = BLOCK_CATALOG[block.type]?.label ?? block.type

  let node: ReactNode = null
  switch (block.type) {
    case 'announcement_bar':
      node = <AnnouncementBarC content={c} />
      break
    case 'header_nav':
      node = <HeaderNavC tenant={tenant} content={c} />
      break
    case 'hero':
      node = <HeroC content={c} />
      break
    case 'featured_categories':
      node = <FeaturedCategoriesC categories={categories} content={c} />
      break
    case 'catalog_grid':
      node = <CatalogGridC products={products} categories={categories} content={c} />
      break
    case 'story':
      node = <StoryC content={c} />
      break
    case 'gallery':
      node = <GalleryC content={c} />
      break
    case 'operating_hours':
      node = <OperatingHoursC content={c} tenant={tenant} />
      break
    case 'reviews':
      node = <ReviewsC testimonials={testimonials} content={c} />
      break
    case 'storefront_footer':
      node = <FooterC content={c} tenant={tenant} />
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

function AnnouncementBarC({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null
  return (
    <div className={cn('relative py-2.5 text-center text-xs font-medium text-white', className)} style={{ backgroundColor: C.azure }} onClick={onClick}>
      <span>{String(content.text || '')}</span>
      {Boolean(content.ctaLabel) && (
        <a href={String(content.ctaHref || '#')} className="ml-2 font-semibold underline underline-offset-2 hover:opacity-80">
          {String(content.ctaLabel)}
        </a>
      )}
      <button onClick={(e) => { e.stopPropagation(); setDismissed(true) }} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/60 hover:text-white" aria-label="Dismiss">
        <X className="size-3.5" />
      </button>
    </div>
  )
}

function HeaderNavC({ tenant, content, className, onClick }: { tenant: VariantRenderProps['tenant']; content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const links = (content.links ?? []) as Array<{ label: string; href: string }>
  return (
    <header className={cn('sticky top-0 z-30 border-b bg-white', className)} style={{ borderColor: C.border }} onClick={onClick}>
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
        <span className="font-heading text-lg font-bold" style={{ color: C.ink }}>{tenant.name}</span>
        <nav className="hidden items-center gap-6 md:flex">
          {links.map(l => (
            <a key={l.label} href={l.href} className="text-sm font-medium transition-colors hover:opacity-70" style={{ color: C.muted }}>
              {l.label}
            </a>
          ))}
        </nav>
        <StorefrontIntent.TrayTrigger
          className="relative inline-flex items-center gap-1.5 rounded-lg border border-[#DCE0E6] bg-[#EFF4FE] px-3.5 py-2 text-sm font-semibold text-[#0851BE] transition-colors hover:bg-[#DCE8FC]"
          badgeClassName="hidden"
          showTotal={false}
        />
      </div>
    </header>
  )
}

function HeroC({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-10 md:py-16', className)} style={{ backgroundColor: C.pageBg }} onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 items-center gap-8 overflow-hidden rounded-2xl p-8 md:grid-cols-2 md:p-12" style={{ backgroundColor: C.sunken }}>
          {/* Left text */}
          <div>
            {Boolean(content.eyebrow) && (
              <span className="mb-3 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ backgroundColor: C.azure }}>
                {String(content.eyebrow)}
              </span>
            )}
            <h1 className="font-heading text-3xl font-bold leading-tight tracking-tight md:text-4xl lg:text-5xl" style={{ color: C.ink }}>
              {String(content.title || '')}
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed" style={{ color: C.body }}>
              {String(content.subtitle || '')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href={String(content.primaryCtaHref || '#catalog')}
                className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                style={{ backgroundColor: C.azure }}
              >
                <ShoppingBag className="size-4" />
                {String(content.primaryCtaText || 'Shop roasts')}
              </a>
              {Boolean(content.secondaryCtaText) && (
                <a
                  href={String(content.secondaryCtaHref || '#story')}
                  className="inline-flex items-center gap-2 rounded-lg border px-5 py-2.5 text-sm font-semibold transition-colors"
                  style={{ borderColor: C.border, color: C.ink }}
                >
                  {String(content.secondaryCtaText)}
                </a>
              )}
            </div>
          </div>
          {/* Right image */}
          <div className="relative aspect-[16/10] overflow-hidden rounded-xl">
            <Image
              src={String(content.heroImageUrl || '/prototype-roast-craft/hero.png')}
              alt="Hero"
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 50vw"
            />
          </div>
        </div>
      </div>
    </section>
  )
}

function FeaturedCategoriesC({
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
    <section className={cn('py-10 md:py-14', className)} style={{ backgroundColor: C.pageBg }} id="categories" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: C.ink }}>
          {String(content.title || 'Explore by craft')}
        </h2>
        {Boolean(content.subtitle) && <p className="mt-2 text-sm" style={{ color: C.muted }}>{String(content.subtitle)}</p>}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={(e) => { e.stopPropagation(); setActiveCategoryId(cat.id) }}
              className="group overflow-hidden rounded-xl border text-left transition-all hover:shadow-md"
              style={{ borderColor: C.border }}
            >
              {cat.imageUrl && (
                <div className="relative h-32 overflow-hidden">
                  <Image src={cat.imageUrl} alt={cat.name} fill className="object-cover transition-transform group-hover:scale-105" sizes="(max-width: 640px) 100vw, 33vw" />
                </div>
              )}
              <div className="p-4">
                <span className="font-heading text-sm font-semibold" style={{ color: C.ink }}>{cat.name}</span>
                {cat.description && <p className="mt-1 text-xs" style={{ color: C.muted }}>{cat.description}</p>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

function CatalogGridC({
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
    <section className={cn('py-10 md:py-14', className)} style={{ backgroundColor: C.pageBg }} id="catalog" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: C.ink }}>
              {String(content.title || 'Best-selling roasts')}
            </h2>
            {Boolean(content.subtitle) && <p className="mt-1 text-sm" style={{ color: C.muted }}>{String(content.subtitle)}</p>}
          </div>
          {content.showSearch !== false && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: C.muted }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="rounded-lg border bg-white py-2 pl-9 pr-3 text-sm outline-none"
                style={{ borderColor: C.border }}
              />
            </div>
          )}
        </div>
        {/* Category pills */}
        {content.showCategoryFilter !== false && (
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              onClick={() => setActiveCategoryId(null)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                !activeCategoryId ? 'text-white' : 'border',
              )}
              style={!activeCategoryId ? { backgroundColor: C.azure } : { borderColor: C.border, color: C.muted }}
            >
              All
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setActiveCategoryId(cat.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  activeCategoryId === cat.id ? 'text-white' : 'border',
                )}
                style={activeCategoryId === cat.id ? { backgroundColor: C.azure } : { borderColor: C.border, color: C.muted }}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
        {/* 4-col bordered product cards */}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map(p => (
            <div key={p.id} className="group overflow-hidden rounded-xl border transition-shadow hover:shadow-md" style={{ borderColor: C.border }}>
              <div className="relative aspect-square overflow-hidden">
                <Image src={p.imageUrl} alt={p.name} fill className="object-cover transition-transform group-hover:scale-105" sizes="(max-width: 640px) 100vw, 25vw" />
                {p.badge && (
                  <span className="absolute left-2.5 top-2.5 rounded-md px-2 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: C.azure }}>
                    {p.badge}
                  </span>
                )}
              </div>
              <div className="p-3.5">
                <h3 className="text-sm font-semibold leading-snug" style={{ color: C.ink }}>{p.name}</h3>
                {p.description && <p className="mt-1 line-clamp-2 text-xs" style={{ color: C.muted }}>{p.description}</p>}
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-bold tabular-nums" style={{ color: C.ink }}>{formatIdr(p.basePrice)}</span>
                    {p.originalPrice && (
                      <span className="text-xs line-through tabular-nums" style={{ color: C.muted }}>{formatIdr(p.originalPrice)}</span>
                    )}
                  </div>
                  <StorefrontIntent.ActionTrigger
                    product={p}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-[#0D65E9] px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0851BE]"
                    customizeClassName="inline-flex items-center justify-center gap-1 rounded-md border border-[#DCE0E6] bg-white px-2.5 py-2 text-xs font-semibold text-[#111418] transition-colors hover:bg-[#F7F8FB]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        {filtered.length === 0 && (
          <p className="mt-12 text-center text-sm" style={{ color: C.muted }}>No products match your search.</p>
        )}
      </div>
    </section>
  )
}

function StoryC({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-10 md:py-14', className)} style={{ backgroundColor: C.pageBg }} id="story" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 items-center gap-6 overflow-hidden rounded-xl border md:grid-cols-[1fr_1.5fr]" style={{ borderColor: C.border }}>
          <div className="relative aspect-[4/3] overflow-hidden md:aspect-auto md:h-full">
            <Image
              src={String(content.imageUrl || '/prototype-roast-craft/pourover.png')}
              alt="Story"
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 40vw"
            />
          </div>
          <div className="p-6 md:p-8">
            {Boolean(content.eyebrow) && (
              <span className="mb-2 inline-block text-xs font-semibold uppercase tracking-wider" style={{ color: C.azure }}>
                {String(content.eyebrow)}
              </span>
            )}
            <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: C.ink }}>
              {String(content.title || '')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed" style={{ color: C.body }}>
              {String(content.body || '')}
            </p>
            {Boolean(content.highlightStat) && (
              <div className="mt-5 flex flex-wrap gap-4">
                <span className="rounded-md px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: C.azureSubtle, color: C.azure }}>
                  {String(content.highlightStat)}
                </span>
                {Boolean(content.secondaryStat) && (
                  <span className="rounded-md px-3 py-1.5 text-xs font-semibold" style={{ backgroundColor: C.azureSubtle, color: C.azure }}>
                    {String(content.secondaryStat)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function OperatingHoursC({ content, tenant, className, onClick }: { content: Record<string, unknown>; tenant: VariantRenderProps['tenant']; className?: string; onClick?: () => void }) {
  const schedules = (content.schedules || []) as Array<{ day: string; hours: string; isOpen?: boolean }>
  return (
    <section className={cn('py-10 md:py-14', className)} style={{ backgroundColor: C.pageBg }} id="hours" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Schedule */}
          <div className="rounded-xl border p-6" style={{ borderColor: C.border }}>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-lg" style={{ backgroundColor: C.azureSubtle }}>
                <Clock className="size-4" style={{ color: C.azure }} />
              </div>
              <h3 className="font-heading text-lg font-bold" style={{ color: C.ink }}>{String(content.title || 'Opening hours')}</h3>
            </div>
            <div className="space-y-2">
              {schedules.map(s => (
                <div key={s.day} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm" style={{ backgroundColor: C.sunken }}>
                  <span className="font-medium" style={{ color: C.ink }}>{s.day}</span>
                  <span className="font-mono text-xs tabular-nums" style={{ color: C.muted }}>{s.hours}</span>
                </div>
              ))}
            </div>
            {Boolean(content.note) && <p className="mt-3 text-xs" style={{ color: C.muted }}>{String(content.note)}</p>}
          </div>
          {/* Location */}
          <div className="rounded-xl border p-6" style={{ borderColor: C.border }}>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-lg" style={{ backgroundColor: C.azureSubtle }}>
                <MapPin className="size-4" style={{ color: C.azure }} />
              </div>
              <h3 className="font-heading text-lg font-bold" style={{ color: C.ink }}>Location</h3>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: C.body }}>{String(content.address || tenant.address || '')}</p>
            {tenant.phone && <p className="mt-2 text-sm font-medium" style={{ color: C.ink }}>{tenant.phone}</p>}
            <a
              href="https://maps.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors"
              style={{ backgroundColor: C.azure }}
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

function ReviewsC({ testimonials, content, className, onClick }: { testimonials: VariantRenderProps['testimonials']; content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-10 md:py-14', className)} style={{ backgroundColor: C.sunken }} id="reviews" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: C.ink }}>{String(content.title || 'Customer reviews')}</h2>
        {Boolean(content.subtitle) && <p className="mt-2 text-sm" style={{ color: C.muted }}>{String(content.subtitle)}</p>}
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.map(t => (
            <div key={t.id} className="rounded-xl border bg-white p-5" style={{ borderColor: C.border }}>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: C.azure }}>
                    {t.authorName.charAt(0)}
                  </div>
                  <div>
                    <span className="text-sm font-semibold" style={{ color: C.ink }}>{t.authorName}</span>
                    {t.authorRole && <p className="text-xs" style={{ color: C.muted }}>{t.authorRole}</p>}
                  </div>
                </div>
                <div className="flex gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={cn('size-3', i < t.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200')} />
                  ))}
                </div>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: C.body }}>{t.text}</p>
              <span className="mt-2 block text-xs" style={{ color: C.muted }}>{t.dateLabel}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function GalleryC({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const images = (content.images || []) as Array<{ url: string; caption?: string }>
  return (
    <section className={cn('py-10 md:py-14', className)} style={{ backgroundColor: C.pageBg }} onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-xl font-bold md:text-2xl" style={{ color: C.ink }}>{String(content.title || 'Gallery')}</h2>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {images.map((img, i) => (
            <div key={i} className="relative aspect-square overflow-hidden rounded-lg border" style={{ borderColor: C.border }}>
              <Image src={img.url} alt={img.caption || ''} fill className="object-cover" sizes="(max-width: 768px) 50vw, 25vw" />
              {img.caption && (
                <span className="absolute bottom-0 left-0 right-0 bg-black/40 px-2 py-1 text-xs text-white backdrop-blur-sm">{img.caption}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FooterC({ content, tenant, className, onClick }: { content: Record<string, unknown>; tenant: VariantRenderProps['tenant']; className?: string; onClick?: () => void }) {
  const links = (content.links || []) as Array<{ label: string; href: string }>
  return (
    <footer className={cn('py-8', className)} style={{ backgroundColor: C.darkFooter, color: '#C6CBD1' }} onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
          <div>
            <span className="font-heading text-base font-bold text-white">{tenant.name}</span>
            {Boolean(content.tagline) && <p className="mt-1 text-xs opacity-60">{String(content.tagline)}</p>}
          </div>
          <nav className="flex flex-wrap gap-4">
            {links.map(l => (
              <a key={l.label} href={l.href} className="text-xs font-medium opacity-60 hover:opacity-100">{l.label}</a>
            ))}
          </nav>
        </div>
        <div className="mt-5 border-t border-white/10 pt-5 text-xs opacity-40">
          {String(content.copyright || `\u00a9 ${new Date().getFullYear()} ${tenant.name}`)}
        </div>
      </div>
    </footer>
  )
}

function WhatsAppFabC({ content }: { content: Record<string, unknown> }) {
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
    <div className="border-t py-2 text-center text-[10px] font-medium tracking-wide" style={{ backgroundColor: C.pageBg, borderColor: C.border, color: C.muted }}>
      Powered by MeracikWeb
    </div>
  )
}

// ─── Main export ──────────────────────────────────────────────────────
export function VariantC(props: VariantRenderProps) {
  const { blocks } = props
  const hasHeaderNav = getRegionBlocks(blocks, 'header').some(b => b.type === 'header_nav' && b.isVisible)

  return (
    <div style={{ backgroundColor: C.pageBg, color: C.ink }} className="min-h-screen">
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
