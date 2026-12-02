import type { ReactNode } from 'react'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type {
  AnnouncementBarContent,
  CatalogGridContent,
  FeaturedCategoriesContent,
  GalleryBlockContent,
  HeaderNavContent,
  HeroBlockContent,
  OperatingHoursBlockContent,
  ReviewsBlockContent,
  SerializedCategory,
  SerializedProduct,
  SerializedTenant,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontFooterContent,
  StorefrontRegion,
  StoryContent,
  WhatsAppButtonContent,
} from '../types'
import type { Serializable } from '../utils/serialization'
import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig, StorefrontSection } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'

import {
  AnnouncementBarBlock,
  CatalogGridBlock,
  FeaturedCategoriesBlock,
  GalleryBlock,
  HeaderNavBlock,
  HeroBlock,
  OperatingHoursBlock,
  ReviewsBlock,
  StorefrontFooterBlock,
  StoryBlock,
  WhatsAppButtonBlock,
} from '../blocks'
import { resolveStorefrontChromeLabels } from '../i18n'
import { DynamicThemeProvider } from '../theme/dynamic-theme-provider'
import { getThemeManifest } from '../theme/manifest'
import { serializeRecord } from '../utils/serialization'

export interface RoastCraftRendererProps {
  tenant: Tenant | SerializedTenant
  config?: StorefrontConfig | Serializable<StorefrontConfig>
  categories?: (Category | SerializedCategory)[]
  products?: (ProductWithVariants | SerializedProduct)[]
  chrome?: Partial<StorefrontChromeLabels>
  locale?: AppLocale
  children?: ReactNode
  className?: string
  containerClassName?: string
}

type RenderableEntry = StorefrontBlock | StorefrontSection

function hasRegion(entry: RenderableEntry): entry is StorefrontBlock {
  return 'region' in entry && typeof entry.region === 'string'
}

function resolveEntryRegion(entry: RenderableEntry): StorefrontRegion {
  if (hasRegion(entry)) {
    return entry.region
  }
  switch (entry.type as string) {
    case 'announcement_bar':
    case 'header_nav':
      return 'header'
    case 'footer':
    case 'storefront_footer':
    case 'whatsapp_button':
      return 'footer'
    default:
      return 'sections'
  }
}

function sortRegionEntries(
  entries: RenderableEntry[],
  region: StorefrontRegion,
): RenderableEntry[] {
  return entries
    .filter(entry => resolveEntryRegion(entry) === region)
    .toSorted((a, b) => a.sortOrder - b.sortOrder)
}

function toTypedBlock<T>(
  entry: RenderableEntry,
  region: StorefrontRegion,
  type: StorefrontBlockType,
): StorefrontBlock<T> {
  return {
    id: entry.id,
    type,
    content: (entry.content ?? {}) as T,
    isVisible: entry.isVisible,
    region,
    sortOrder: entry.sortOrder,
  }
}

export function RoastCraftRenderer({
  tenant,
  config,
  categories = [],
  products = [],
  chrome,
  locale,
  children,
  className,
  containerClassName,
}: RoastCraftRendererProps) {
  const manifest = getThemeManifest(config?.theme?.layoutId)
  const resolvedFontFamily = config?.theme?.fontFamily || 'font-sans'
  const resolvedThemeColor = config?.theme?.themeColor || manifest.defaultTokens.accent
  const resolvedChrome = resolveStorefrontChromeLabels(locale, chrome)
  const serializedTenant = serializeRecord(tenant)
  const serializedCategories = serializeRecord(categories) as SerializedCategory[]
  const serializedProducts = serializeRecord(products) as SerializedProduct[]

  const rawEntries: RenderableEntry[] =
    config?.sections && config.sections.length > 0
      ? (config.sections as RenderableEntry[])
      : manifest.defaultBlocks
  const headerEntries = sortRegionEntries(rawEntries, 'header')
  const sectionEntries = sortRegionEntries(rawEntries, 'sections')
  const footerEntries = sortRegionEntries(rawEntries, 'footer')

  const primaryCatalogBlock = sectionEntries.find(
    entry =>
      entry.isVisible &&
      (entry.type === 'catalog_grid' || entry.type === 'catalog') &&
      !(entry.content as CatalogGridContent | undefined)?.categoryId,
  )

  const renderEntry = (entry: RenderableEntry) => {
    if (!entry.isVisible) {
      return null
    }

    switch (entry.type) {
      case 'announcement_bar':
        return (
          <AnnouncementBarBlock
            key={entry.id}
            block={toTypedBlock<AnnouncementBarContent>(entry, 'header', 'announcement_bar')}
            labels={resolvedChrome.announcementBar}
          />
        )

      case 'header_nav':
        return (
          <HeaderNavBlock
            key={entry.id}
            block={toTypedBlock<HeaderNavContent>(entry, 'header', 'header_nav')}
            labels={resolvedChrome.headerNav}
            navigationLabels={resolvedChrome.footer.navigation}
            tenant={serializedTenant}
          />
        )

      case 'hero':
        return (
          <HeroBlock
            key={entry.id}
            block={toTypedBlock<HeroBlockContent>(entry, 'sections', 'hero')}
            labels={resolvedChrome.hero}
            tenant={serializedTenant}
          />
        )

      case 'featured_categories':
        return (
          <FeaturedCategoriesBlock
            key={entry.id}
            categories={serializedCategories}
            defaultTitle={resolvedChrome.featuredCategories.defaultTitle}
            targetCatalogId={primaryCatalogBlock ? 'catalog' : undefined}
            block={toTypedBlock<FeaturedCategoriesContent>(
              entry,
              'sections',
              'featured_categories',
            )}
          />
        )

      case 'story':
        return (
          <StoryBlock
            key={entry.id}
            block={toTypedBlock<StoryContent>(entry, 'sections', 'story')}
            labels={resolvedChrome.story}
            tenant={serializedTenant}
          />
        )

      case 'catalog':
      case 'catalog_grid': {
        const rawContent = (entry.content ?? {}) as Record<string, unknown>
        const rawCols = Number(rawContent.cols ?? rawContent.gridCols)
        const cols: 1 | 2 | 3 | 4 =
          rawCols === 1 || rawCols === 2 || rawCols === 3 || rawCols === 4 ? rawCols : 3
        const typedBlock: StorefrontBlock<CatalogGridContent> = {
          ...toTypedBlock<CatalogGridContent>(entry, 'sections', 'catalog_grid'),
          content: {
            ...(rawContent as CatalogGridContent),
            cols,
          },
        }
        return (
          <CatalogGridBlock
            key={entry.id}
            anchorId={primaryCatalogBlock?.id === entry.id ? 'catalog' : undefined}
            block={typedBlock}
            categories={serializedCategories}
            labels={resolvedChrome.catalog}
            products={serializedProducts}
            tenantSlug={serializedTenant.slug}
          />
        )
      }

      case 'gallery':
        return (
          <GalleryBlock
            key={entry.id}
            block={toTypedBlock<GalleryBlockContent>(entry, 'sections', 'gallery')}
            labels={resolvedChrome.gallery}
            tenant={serializedTenant}
          />
        )

      case 'reviews':
        return (
          <ReviewsBlock
            key={entry.id}
            block={toTypedBlock<ReviewsBlockContent>(entry, 'sections', 'reviews')}
            labels={resolvedChrome.reviews}
            tenant={serializedTenant}
          />
        )

      case 'operating_hours':
        return (
          <OperatingHoursBlock
            key={entry.id}
            block={toTypedBlock<OperatingHoursBlockContent>(entry, 'sections', 'operating_hours')}
            labels={resolvedChrome.operatingHours}
            tenant={serializedTenant}
          />
        )

      case 'footer':
      case 'storefront_footer':
        return (
          <StorefrontFooterBlock
            key={entry.id}
            block={toTypedBlock<StorefrontFooterContent>(entry, 'footer', 'storefront_footer')}
            labels={resolvedChrome.footer}
            tenant={serializedTenant}
          />
        )

      case 'whatsapp_button':
        return (
          <WhatsAppButtonBlock
            key={entry.id}
            block={toTypedBlock<WhatsAppButtonContent>(entry, 'footer', 'whatsapp_button')}
            labels={resolvedChrome.whatsappButton}
            tenant={serializedTenant}
          />
        )

      default:
        return null
    }
  }
  return (
    <DynamicThemeProvider
      className={cn(resolvedFontFamily, className)}
      themeColor={resolvedThemeColor}
    >
      <div
        data-slot="storefront-layout-shell"
        data-theme={manifest.id}
        className={cn(
          'relative flex min-h-screen flex-col overflow-x-hidden bg-(--rc-ivory,#FBF8F3) text-(--rc-espresso,#110D0A) antialiased',
          containerClassName,
        )}
      >
        {headerEntries.map(renderEntry)}
        <main className="flex-1">{sectionEntries.map(renderEntry)}</main>
        {footerEntries.map(renderEntry)}
        {children}
      </div>
    </DynamicThemeProvider>
  )
}
