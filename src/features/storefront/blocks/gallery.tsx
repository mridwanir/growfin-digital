/* oxlint-disable next/no-img-element, tailwindcss/no-hardcoded-colors -- Dynamic CDN images and Roast Craft Variant B theme palette */
import type { StorefrontGalleryLabels } from '../i18n'
import type { GalleryBlockContent, StorefrontBlock } from '../types'
import type { Tenant } from '@/db/schema/auth'
import type { BrandingContent } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import { createTranslator } from 'use-intl/core'

import { resolveSupportedLocale } from '@/lib/i18n/locales'

export interface GalleryBlockProps {
  block: StorefrontBlock<GalleryBlockContent>
  tenant?: Tenant
  labels: StorefrontGalleryLabels
  locale?: AppLocale
  className?: string
}
interface GalleryItemData {
  imageUrl: string
  caption?: string
}

const DEFAULT_GALLERY_IMAGES = [
  'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1559925393-8be0ec4767c8?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
]

function parseGalleryEntry(entry: unknown): GalleryItemData | null {
  if (typeof entry === 'string') {
    const trimmed = entry.trim()
    return trimmed ? { imageUrl: trimmed } : null
  }
  if (!entry || typeof entry !== 'object' || !('imageUrl' in entry)) {
    return null
  }
  const record = entry as { caption?: unknown; imageUrl?: unknown }
  const url = typeof record.imageUrl === 'string' ? record.imageUrl.trim() : ''
  if (!url) {
    return null
  }
  const caption = typeof record.caption === 'string' ? record.caption.trim() : ''
  return {
    caption: caption || undefined,
    imageUrl: url,
  }
}

function normalizeGalleryEntries(entries: unknown): GalleryItemData[] {
  if (!Array.isArray(entries)) {
    return []
  }
  const items: GalleryItemData[] = []
  for (const entry of entries) {
    const parsed = parseGalleryEntry(entry)
    if (parsed) {
      items.push(parsed)
    }
  }
  return items
}

function resolveGalleryItems(
  contentImages: GalleryBlockContent['images'],
  branding: BrandingContent | undefined,
  formatDefaultCaption: (index: number) => string,
): GalleryItemData[] {
  const fromContent = normalizeGalleryEntries(contentImages)
  if (fromContent.length > 0) {
    return fromContent
  }

  if (branding) {
    const fromLookbook = normalizeGalleryEntries(branding['lookbook'])
    if (fromLookbook.length > 0) {
      return fromLookbook
    }

    const fromBrandingGallery = normalizeGalleryEntries(
      branding['imageGallery'] ?? branding['images'],
    )
    if (fromBrandingGallery.length > 0) {
      return fromBrandingGallery
    }
  }

  return DEFAULT_GALLERY_IMAGES.map((imageUrl, index) => ({
    caption: formatDefaultCaption(index + 1),
    imageUrl,
  }))
}

export function GalleryBlock({ block, tenant, labels, locale, className }: GalleryBlockProps) {
  if (!block.isVisible) {
    return null
  }

  const resolvedLabels = labels
  const resolvedLocale = resolveSupportedLocale(locale ?? tenant?.defaultLocale)
  const t = createTranslator({
    locale: resolvedLocale,
    namespace: 'gallery',
    messages: {
      gallery: {
        defaultCaption: resolvedLabels.defaultCaption,
        photoAlt: resolvedLabels.photoAlt,
      },
    },
  })
  const branding =
    tenant && 'brandingContent' in tenant
      ? ((tenant.brandingContent as BrandingContent | null | undefined) ?? undefined)
      : undefined

  const title =
    block.content.title?.trim() || branding?.galleryTitle?.trim() || resolvedLabels.defaultTitle
  const description =
    block.content.description?.trim() || branding?.galleryDescription?.trim() || undefined

  const items = resolveGalleryItems(block.content.images, branding, index =>
    t('defaultCaption', { index }),
  )

  return (
    <section
      className={cn('w-full bg-[#FBF8F3] py-10 text-[#110D0A] md:py-14', className)}
      data-block-id={block.id}
      data-block-type="gallery"
      data-slot="gallery-block"
      id={`gallery-${block.id}`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 className="font-heading text-2xl font-bold text-[#110D0A] md:text-3xl">{title}</h2>
        {description && <p className="mt-2 text-sm text-[#6E655D]">{description}</p>}

        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {items.map((item, index) => {
            const alt = item.caption || t('photoAlt', { index: index + 1 })

            return (
              <figure
                key={`${block.id}-${item.imageUrl}`}
                className="group outline-image-outline relative aspect-square overflow-hidden rounded-lg bg-[#F3EDE4] outline-1 -outline-offset-1"
              >
                <img
                  alt={alt}
                  className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                  src={item.imageUrl}
                />
                {item.caption && (
                  <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 via-black/25 to-transparent p-3 text-xs font-medium text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    {item.caption}
                  </figcaption>
                )}
              </figure>
            )
          })}
        </div>
      </div>
    </section>
  )
}
