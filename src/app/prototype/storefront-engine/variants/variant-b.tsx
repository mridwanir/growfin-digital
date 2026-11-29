'use client'

// PROTOTYPE Variant B: Caramel & Espresso Origin
// Dark announcement bar, search-first header, full-bleed caramel hero,
// dark story manifesto, ivory catalog grid, inspired by theme-roast-craft.png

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
const B = {
  darkBg: '#110D0A',
  caramel: '#C6936B',
  caramelLight: '#D4A37D',
  ivory: '#FBF8F3',
  cardBg: '#FFFFFF',
  ink: '#110D0A',
  muted: '#6E5B4F',
  border: '#E6DDD2',
  borderDark: '#2A211A',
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
    return <WhatsAppFabB content={c} />
  }

  const handleClick = () => onSelectBlock?.(block.id)
  const label = BLOCK_CATALOG[block.type]?.label ?? block.type

  let node: ReactNode = null
  switch (block.type) {
    case 'announcement_bar':
      node = <AnnouncementBarB content={c} />
      break
    case 'header_nav':
      node = <HeaderNavB tenant={tenant} content={c} />
      break
    case 'hero':
      node = <HeroB content={c} />
      break
    case 'featured_categories':
      node = <FeaturedCategoriesB categories={categories} content={c} />
      break
    case 'catalog_grid':
      node = <CatalogGridB products={products} categories={categories} content={c} />
      break
    case 'story':
      node = <StoryB content={c} />
      break
    case 'gallery':
      node = <GalleryB content={c} />
      break
    case 'operating_hours':
      node = <OperatingHoursB content={c} tenant={tenant} />
      break
    case 'reviews':
      node = <ReviewsB testimonials={testimonials} content={c} />
      break
    case 'storefront_footer':
      node = <FooterB content={c} tenant={tenant} />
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

function AnnouncementBarB({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null
  return (
    <div className={cn('relative py-2 text-center text-xs font-medium text-white/80', className)} style={{ backgroundColor: B.darkBg }} onClick={onClick}>
      <span>{String(content.text || '')}</span>
      {Boolean(content.ctaLabel) && (
        <a href={String(content.ctaHref || '#')} className="ml-2 font-semibold underline underline-offset-2" style={{ color: B.caramelLight }}>
          {String(content.ctaLabel)}
        </a>
      )}
      <button onClick={(e) => { e.stopPropagation(); setDismissed(true) }} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70" aria-label="Dismiss">
        <X className="size-3.5" />
      </button>
    </div>
  )
}

function HeaderNavB({ tenant, content, className, onClick }: { tenant: VariantRenderProps['tenant']; content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const links = (content.links ?? []) as Array<{ label: string; href: string }>
  const { searchQuery, setSearchQuery } = useCatalogFilter()
  return (
    <header className={cn('sticky top-0 z-30', className)} style={{ backgroundColor: B.darkBg }} onClick={onClick}>
      {/* Top bar: logo + search + tray */}
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 py-3">
        <span className="font-heading shrink-0 text-xl font-bold text-white">{tenant.name}</span>
        {/* Rounded inline search */}
        <div className="relative mx-auto max-w-md flex-1">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search our roasts..."
            className="w-full rounded-full border py-2 pl-10 pr-4 text-sm text-white/90 placeholder-white/40 outline-none"
            style={{ backgroundColor: '#1E1915', borderColor: B.borderDark }}
          />
        </div>
        <div className="hidden items-center gap-4 text-xs text-white/60 md:flex">
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5" />
            Open until 20:00
          </span>
        </div>
        <StorefrontIntent.TrayTrigger
          className="relative flex items-center gap-1.5 rounded-full bg-[#C6936B] px-4 py-2 text-xs font-semibold text-[#110D0A] hover:bg-[#D4A37D]"
          badgeClassName="hidden"
          showTotal={false}
        />
      </div>
      <nav className="border-t px-6 py-2" style={{ borderColor: B.borderDark }}>
        <div className="mx-auto flex max-w-7xl gap-6">
          {links.map(l => (
            <a key={l.label} href={l.href} className="text-xs font-medium text-white/60 transition-colors hover:text-white">
              {l.label}
            </a>
          ))}
        </div>
      </nav>
    </header>
  )
}

function HeroB({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section
      className={cn('relative overflow-hidden py-16 md:py-24', className)}
      style={{ backgroundColor: B.caramel }}
      onClick={onClick}
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 md:grid-cols-12">
        <div className="md:col-span-7">
          {Boolean(content.eyebrow) && (
            <span className="mb-3 inline-block text-xs font-semibold uppercase tracking-widest" style={{ color: B.darkBg + '99' }}>
              {String(content.eyebrow)}
            </span>
          )}
          <h1 className="font-heading text-4xl font-bold leading-tight tracking-tight md:text-5xl lg:text-6xl" style={{ color: B.darkBg }}>
            {String(content.title || '')}
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed" style={{ color: B.darkBg + 'CC' }}>
            {String(content.subtitle || '')}
          </p>
          <a
            href={String(content.primaryCtaHref || '#catalog')}
            className="mt-8 inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold text-white transition-colors"
            style={{ backgroundColor: B.darkBg }}
          >
            <ShoppingBag className="size-4" />
            {String(content.primaryCtaText || 'Shop now')}
          </a>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl shadow-2xl md:col-span-5">
          <Image
            src={String(content.heroImageUrl || '/prototype-roast-craft/hero.png')}
            alt="Hero product"
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 42vw"
          />
        </div>
      </div>
    </section>
  )
}

function StoryB({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-16 md:py-24', className)} style={{ backgroundColor: B.darkBg }} onClick={onClick} id="story">
      <div className="mx-auto max-w-3xl px-6 text-center">
        {Boolean(content.eyebrow) && (
          <span className="mb-3 inline-block text-xs font-semibold uppercase tracking-widest" style={{ color: B.caramelLight + '99' }}>
            {String(content.eyebrow)}
          </span>
        )}
        <h2 className="font-heading text-3xl font-bold leading-snug md:text-4xl lg:text-5xl" style={{ color: B.caramelLight }}>
          {String(content.title || '')}
        </h2>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/60">
          {String(content.body || '')}
        </p>
        {Boolean(content.highlightStat) && (
          <div className="mt-8 flex flex-wrap justify-center gap-6">
            <span className="rounded-full border px-5 py-2 text-sm font-semibold" style={{ borderColor: B.borderDark, color: B.caramelLight }}>
              {String(content.highlightStat)}
            </span>
            {Boolean(content.secondaryStat) && (
              <span className="rounded-full border px-5 py-2 text-sm font-semibold" style={{ borderColor: B.borderDark, color: B.caramelLight }}>
                {String(content.secondaryStat)}
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function FeaturedCategoriesB({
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
    <section className={cn('border-b py-6', className)} style={{ backgroundColor: B.ivory, borderColor: B.border }} onClick={onClick}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-4 px-6">
        <span className="mr-2 text-xs font-semibold uppercase tracking-wider" style={{ color: B.muted }}>Browse:</span>
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={(e) => { e.stopPropagation(); setActiveCategoryId(cat.id) }}
            className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:border-transparent hover:text-white"
            style={{ borderColor: B.border, color: B.muted }}
            onMouseEnter={e => { (e.target as HTMLElement).style.backgroundColor = B.darkBg; (e.target as HTMLElement).style.borderColor = B.darkBg }}
            onMouseLeave={e => { (e.target as HTMLElement).style.backgroundColor = ''; (e.target as HTMLElement).style.borderColor = B.border }}
          >
            {cat.name}
          </button>
        ))}
      </div>
    </section>
  )
}

function CatalogGridB({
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
    <section className={cn('py-12 md:py-16', className)} style={{ backgroundColor: B.ivory }} id="catalog" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: B.ink }}>
          {String(content.title || 'Best-selling roasts')}
        </h2>
        {Boolean(content.subtitle) && <p className="mt-2 text-sm" style={{ color: B.muted }}>{String(content.subtitle)}</p>}
        {/* Search bar */}
        {content.showSearch !== false && (
          <div className="relative mt-6 max-w-xs">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: B.muted }} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="w-full border-b bg-transparent py-2 pl-9 pr-3 text-sm outline-none"
              style={{ borderColor: B.border }}
            />
          </div>
        )}
        {/* 3-col borderless tabular cards */}
        <div className="mt-8 grid grid-cols-1 gap-0 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p, i) => (
            <div
              key={p.id}
              className="group border-b p-5 transition-colors hover:bg-white"
              style={{ borderColor: B.border }}
            >
              <div className="relative aspect-square overflow-hidden rounded-lg">
                <Image src={p.imageUrl} alt={p.name} fill className="object-cover transition-transform group-hover:scale-105" sizes="(max-width: 640px) 100vw, 33vw" />
                {p.badge && (
                  <span className="absolute left-2.5 top-2.5 rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: B.darkBg }}>
                    {p.badge}
                  </span>
                )}
              </div>
              <div className="mt-3">
                <h3 className="font-heading text-sm font-semibold" style={{ color: B.ink }}>{p.name}</h3>
                {p.description && <p className="mt-1 line-clamp-2 text-xs" style={{ color: B.muted }}>{p.description}</p>}
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-bold tabular-nums" style={{ color: B.ink }}>{formatIdr(p.basePrice)}</span>
                    {p.originalPrice && (
                      <span className="text-xs line-through tabular-nums" style={{ color: B.muted }}>{formatIdr(p.originalPrice)}</span>
                    )}
                  </div>
                  <StorefrontIntent.ActionTrigger
                    product={p}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#110D0A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2A211A]"
                    customizeClassName="inline-flex items-center justify-center gap-1 rounded-full border border-[#E6DDD2] bg-white px-3 py-2 text-xs font-semibold text-[#110D0A] transition-colors hover:bg-[#FBF8F3]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        {filtered.length === 0 && (
          <p className="mt-12 text-center text-sm" style={{ color: B.muted }}>No products match your search.</p>
        )}
      </div>
    </section>
  )
}

function OperatingHoursB({ content, tenant, className, onClick }: { content: Record<string, unknown>; tenant: VariantRenderProps['tenant']; className?: string; onClick?: () => void }) {
  const schedules = (content.schedules || []) as Array<{ day: string; hours: string; isOpen?: boolean }>
  return (
    <section className={cn('', className)} id="hours" onClick={onClick}>
      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Dark half: schedule */}
        <div className="p-8 md:p-12" style={{ backgroundColor: B.darkBg }}>
          <div className="mb-6 flex items-center gap-3">
            <Clock className="size-5" style={{ color: B.caramelLight }} />
            <h3 className="font-heading text-xl font-bold text-white">{String(content.title || 'Visit the roastery')}</h3>
          </div>
          <div className="space-y-3">
            {schedules.map(s => (
              <div key={s.day} className="flex items-center justify-between border-b py-2.5 text-sm" style={{ borderColor: B.borderDark }}>
                <span className="font-medium text-white/80">{s.day}</span>
                <span className="font-mono text-xs tabular-nums" style={{ color: B.caramelLight }}>{s.hours}</span>
              </div>
            ))}
          </div>
          {Boolean(content.note) && <p className="mt-4 text-xs text-white/40">{String(content.note)}</p>}
        </div>
        {/* Ivory half: location */}
        <div className="p-8 md:p-12" style={{ backgroundColor: B.ivory }}>
          <div className="mb-6 flex items-center gap-3">
            <MapPin className="size-5" style={{ color: B.ink }} />
            <h3 className="font-heading text-xl font-bold" style={{ color: B.ink }}>Location</h3>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: B.muted }}>{String(content.address || tenant.address || '')}</p>
          {tenant.phone && <p className="mt-3 text-sm font-semibold" style={{ color: B.ink }}>{tenant.phone}</p>}
          <a
            href="https://maps.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white"
            style={{ backgroundColor: B.darkBg }}
          >
            <MapPin className="size-3.5" />
            View on Google Maps
          </a>
        </div>
      </div>
    </section>
  )
}

function ReviewsB({ testimonials, content, className, onClick }: { testimonials: VariantRenderProps['testimonials']; content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  return (
    <section className={cn('py-12 md:py-16', className)} style={{ backgroundColor: B.ivory }} id="reviews" onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: B.ink }}>{String(content.title || 'Notes from regular brewers')}</h2>
        {Boolean(content.subtitle) && <p className="mt-2 text-sm" style={{ color: B.muted }}>{String(content.subtitle)}</p>}
        <div className="mt-8 space-y-4">
          {testimonials.map(t => (
            <div key={t.id} className="border-b py-5" style={{ borderColor: B.border }}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-heading text-sm font-semibold" style={{ color: B.ink }}>{t.authorName}</span>
                    {t.authorRole && <span className="text-xs" style={{ color: B.muted }}>{t.authorRole}</span>}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: B.muted }}>{t.text}</p>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={cn('size-3', i < t.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200')} />
                  ))}
                </div>
              </div>
              <span className="mt-2 block text-xs" style={{ color: B.muted }}>{t.dateLabel}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function GalleryB({ content, className, onClick }: { content: Record<string, unknown>; className?: string; onClick?: () => void }) {
  const images = (content.images || []) as Array<{ url: string; caption?: string }>
  return (
    <section className={cn('py-10', className)} style={{ backgroundColor: B.ivory }} onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <h2 className="font-heading text-2xl font-bold md:text-3xl" style={{ color: B.ink }}>{String(content.title || 'Gallery')}</h2>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {images.map((img, i) => (
            <div key={i} className="relative aspect-square overflow-hidden rounded-lg">
              <Image src={img.url} alt={img.caption || ''} fill className="object-cover" sizes="(max-width: 768px) 50vw, 25vw" />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FooterB({ content, tenant, className, onClick }: { content: Record<string, unknown>; tenant: VariantRenderProps['tenant']; className?: string; onClick?: () => void }) {
  const links = (content.links || []) as Array<{ label: string; href: string }>
  return (
    <footer className={cn('py-10', className)} style={{ backgroundColor: B.darkBg }} onClick={onClick}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="font-heading text-lg font-bold text-white">{tenant.name}</span>
            {Boolean(content.tagline) && <p className="mt-1 text-sm text-white/50">{String(content.tagline)}</p>}
          </div>
          <nav className="flex flex-wrap gap-5">
            {links.map(l => (
              <a key={l.label} href={l.href} className="text-sm font-medium text-white/50 hover:text-white">{l.label}</a>
            ))}
          </nav>
        </div>
        <div className="mt-6 border-t pt-6 text-xs text-white/30" style={{ borderColor: B.borderDark }}>
          {String(content.copyright || `\u00a9 ${new Date().getFullYear()} ${tenant.name}`)}
        </div>
      </div>
    </footer>
  )
}

function WhatsAppFabB({ content }: { content: Record<string, unknown> }) {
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
    <div className="border-t py-2 text-center text-[10px] font-medium tracking-wide" style={{ backgroundColor: B.ivory, borderColor: B.border, color: B.muted }}>
      Powered by MeracikWeb
    </div>
  )
}

// ─── Main export ──────────────────────────────────────────────────────
export function VariantB(props: VariantRenderProps) {
  const { blocks } = props
  const hasHeaderNav = getRegionBlocks(blocks, 'header').some(b => b.type === 'header_nav' && b.isVisible)

  return (
    <div style={{ backgroundColor: B.ivory, color: B.ink }} className="min-h-screen">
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
