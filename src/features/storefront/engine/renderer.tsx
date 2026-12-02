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
import { mergeStorefrontChromeLabels } from '../i18n'
import { PreviewBlockFrame } from '../preview/preview-block-frame'
import { DynamicThemeProvider } from '../theme/dynamic-theme-provider'
import { getThemeManifest } from '../theme/manifest'
import { serializeRecord } from '../utils/serialization'
import { resolveTenantWhatsAppNumber } from '../utils/whatsapp-client'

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
  selectedBlockId?: string | null
  onSelectBlock?: (blockId: string) => void
  blockLabels?: Partial<Record<StorefrontBlockType, string>>
}

const DEFAULT_BLOCK_LABELS: Record<StorefrontBlockType, string> = {
  announcement_bar: 'Announcement bar',
  catalog_grid: 'Catalog grid',
  featured_categories: 'Featured categories',
  gallery: 'Gallery',
  header_nav: 'Header nav',
  hero: 'Hero banner',
  operating_hours: 'Operating hours',
  reviews: 'Reviews',
  storefront_footer: 'Footer',
  story: 'Story',
  whatsapp_button: 'WhatsApp button',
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

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function toTypedBlock<T extends Record<string, unknown>>(
  entry: RenderableEntry,
  region: StorefrontRegion,
  type: StorefrontBlockType,
): StorefrontBlock<T> {
  return {
    id: entry.id,
    type,
    content: readRecord(entry.content) as T,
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
  locale: _locale,
  selectedBlockId,
  onSelectBlock,
  blockLabels,
  children,
  className,
  containerClassName,
}: RoastCraftRendererProps) {
  const manifest = getThemeManifest(config?.theme?.layoutId)
  const resolvedFontFamily = config?.theme?.fontFamily || 'font-sans'
  const resolvedThemeColor = config?.theme?.themeColor || manifest.defaultTokens.accent
  const resolvedChrome = mergeStorefrontChromeLabels(chrome)
  const serializedTenant = serializeRecord(tenant)
  const serializedCategories = serializeRecord(categories) as SerializedCategory[]
  const serializedProducts = serializeRecord(products) as SerializedProduct[]
  const isInteractivePreview = onSelectBlock !== undefined || selectedBlockId !== undefined
  const resolvedBlockLabels = { ...DEFAULT_BLOCK_LABELS, ...blockLabels }

  const rawEntries: RenderableEntry[] =
    config?.sections && config.sections.length > 0
      ? (config.sections as RenderableEntry[])
      : manifest.defaultBlocks
  const headerEntries = sortRegionEntries(rawEntries, 'header')
  const sectionEntries = sortRegionEntries(rawEntries, 'sections')
  const footerEntries = sortRegionEntries(rawEntries, 'footer')

  const primaryCatalogBlock = sectionEntries.find(entry => {
    if (!entry.isVisible || (entry.type !== 'catalog_grid' && entry.type !== 'catalog')) {
      return false
    }
    const content = readRecord(entry.content)
    return !content.categoryId
  })

  const wrapPreviewBlock = (
    entryId: string,
    blockType: StorefrontBlockType,
    node: ReactNode,
  ): ReactNode => {
    if (!isInteractivePreview) {
      return node
    }
    return (
      <PreviewBlockFrame
        key={entryId}
        blockId={entryId}
        blockType={blockType}
        isSelected={selectedBlockId === entryId}
        label={resolvedBlockLabels[blockType] ?? blockType}
        onSelectBlock={onSelectBlock}
      >
        {node}
      </PreviewBlockFrame>
    )
  }

  const renderEntry = (entry: RenderableEntry) => {
    if (!entry.isVisible) {
      return null
    }

    switch (entry.type) {
      case 'announcement_bar':
        return wrapPreviewBlock(
          entry.id,
          'announcement_bar',
          <AnnouncementBarBlock
            key={entry.id}
            block={toTypedBlock<AnnouncementBarContent>(entry, 'header', 'announcement_bar')}
          />,
        )

      case 'header_nav':
        return wrapPreviewBlock(
          entry.id,
          'header_nav',
          <HeaderNavBlock
            key={entry.id}
            block={toTypedBlock<HeaderNavContent>(entry, 'header', 'header_nav')}
            className={isInteractivePreview ? 'static' : undefined}
            labels={resolvedChrome.headerNav}
            navigationLabels={resolvedChrome.footer.navigation}
            tenant={serializedTenant}
          />,
        )

      case 'hero':
        return wrapPreviewBlock(
          entry.id,
          'hero',
          <HeroBlock
            key={entry.id}
            block={toTypedBlock<HeroBlockContent>(entry, 'sections', 'hero')}
            labels={resolvedChrome.hero}
            tenant={serializedTenant}
          />,
        )

      case 'featured_categories':
        return wrapPreviewBlock(
          entry.id,
          'featured_categories',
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
          />,
        )

      case 'story':
        return wrapPreviewBlock(
          entry.id,
          'story',
          <StoryBlock
            key={entry.id}
            block={toTypedBlock<StoryContent>(entry, 'sections', 'story')}
            labels={resolvedChrome.story}
            tenant={serializedTenant}
          />,
        )

      case 'catalog':
      case 'catalog_grid': {
        const rawContent = readRecord(entry.content)
        const rawCols = Number(rawContent.cols ?? rawContent.gridCols)
        const cols: 1 | 2 | 3 | 4 =
          rawCols === 1 || rawCols === 2 || rawCols === 3 || rawCols === 4 ? rawCols : 3
        const typedBlock: StorefrontBlock<CatalogGridContent> = {
          ...toTypedBlock<CatalogGridContent>(entry, 'sections', 'catalog_grid'),
          content: {
            ...rawContent,
            cols,
          },
        }
        return wrapPreviewBlock(
          entry.id,
          'catalog_grid',
          <CatalogGridBlock
            key={entry.id}
            anchorId={primaryCatalogBlock?.id === entry.id ? 'catalog' : undefined}
            block={typedBlock}
            categories={serializedCategories}
            labels={resolvedChrome.catalog}
            products={serializedProducts}
            tenantSlug={serializedTenant.slug}
          />,
        )
      }

      case 'gallery':
        return wrapPreviewBlock(
          entry.id,
          'gallery',
          <GalleryBlock
            key={entry.id}
            block={toTypedBlock<GalleryBlockContent>(entry, 'sections', 'gallery')}
            labels={resolvedChrome.gallery}
            tenant={serializedTenant}
          />,
        )

      case 'reviews':
        return wrapPreviewBlock(
          entry.id,
          'reviews',
          <ReviewsBlock
            key={entry.id}
            block={toTypedBlock<ReviewsBlockContent>(entry, 'sections', 'reviews')}
            labels={resolvedChrome.reviews}
            tenant={serializedTenant}
          />,
        )

      case 'operating_hours':
        return wrapPreviewBlock(
          entry.id,
          'operating_hours',
          <OperatingHoursBlock
            key={entry.id}
            block={toTypedBlock<OperatingHoursBlockContent>(entry, 'sections', 'operating_hours')}
            labels={resolvedChrome.operatingHours}
            tenant={serializedTenant}
          />,
        )

      case 'footer':
      case 'storefront_footer':
        return wrapPreviewBlock(
          entry.id,
          'storefront_footer',
          <StorefrontFooterBlock
            key={entry.id}
            block={toTypedBlock<StorefrontFooterContent>(entry, 'footer', 'storefront_footer')}
            labels={resolvedChrome.footer}
            tenant={serializedTenant}
          />,
        )

      case 'whatsapp_button': {
        if (!resolveTenantWhatsAppNumber(serializedTenant)) {
          return null
        }
        return wrapPreviewBlock(
          entry.id,
          'whatsapp_button',
          <WhatsAppButtonBlock
            key={entry.id}
            block={toTypedBlock<WhatsAppButtonContent>(entry, 'footer', 'whatsapp_button')}
            className={isInteractivePreview ? 'static' : undefined}
            labels={resolvedChrome.whatsappButton}
            tenant={serializedTenant}
          />,
        )
      }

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
