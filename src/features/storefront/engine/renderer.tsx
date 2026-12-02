import type { ReactNode } from 'react'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type {
  AnnouncementBarContent,
  HeaderNavContent,
  HeroBlockContent,
  OperatingHoursBlockContent,
  ReviewsBlockContent,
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
import type {
  CatalogSectionContent,
  GallerySectionContent,
  StorefrontConfig,
  StorefrontSection,
} from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'

import {
  AnnouncementBarBlock,
  HeaderNavBlock,
  HeroBlock,
  OperatingHoursBlock,
  ReviewsBlock,
  StorefrontFooterBlock,
  StoryBlock,
  WhatsAppButtonBlock,
} from '../blocks'
import { ProductCatalog } from '../catalog'
import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { Gallery } from '../sections'
import { DynamicThemeProvider } from '../theme/dynamic-theme-provider'
import { getThemeManifest } from '../theme/manifest'
import { serializeRecord } from '../utils/serialization'

export interface RoastCraftRendererProps {
  tenant: Tenant | SerializedTenant
  config?: StorefrontConfig | Serializable<StorefrontConfig>
  categories?: Category[]
  products?: ProductWithVariants[]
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
  children,
  className,
  containerClassName,
}: RoastCraftRendererProps) {
  const manifest = getThemeManifest(config?.theme?.layoutId)
  const resolvedFontFamily = config?.theme?.fontFamily || 'font-sans'
  const resolvedThemeColor = config?.theme?.themeColor || manifest.defaultTokens.accent
  const catalogLabels = { ...DEFAULT_CATALOG_LABELS, ...chrome?.catalog }
  const serializedTenant = serializeRecord(tenant)

  const renderCatalogBlock = (id: string, content?: Record<string, unknown>) => {
    const catalogContent = content as CatalogSectionContent | undefined
    const title = (catalogContent?.title as string | undefined) || catalogLabels.defaultTitle
    const description = catalogContent?.description as string | undefined
    const placeholder =
      (catalogContent?.searchPlaceholder as string | undefined) || catalogLabels.searchPlaceholder
    const cols = (Number(catalogContent?.cols ?? catalogContent?.gridCols) || 3) as 1 | 2 | 3 | 4

    return (
      <section key={id} className="w-full py-12 md:py-20" data-slot="catalog-section" id="catalog">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ProductCatalog.Root
            allCategoryLabel={catalogLabels.allCategory}
            categories={categories}
            products={products}
            tenantSlug={tenant.slug}
          >
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-primary text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {title}
                </h2>
                {description && <p className="text-secondary mt-1 text-sm">{description}</p>}
              </div>
              <ProductCatalog.SearchInput
                clearSearchLabel={catalogLabels.clearSearch}
                placeholder={placeholder}
              />
            </div>
            <ProductCatalog.CategoryBar
              allLabel={catalogLabels.allCategory}
              className="mb-8"
              variant={catalogContent?.categoryVariant || 'pills'}
            />
            <ProductCatalog.Grid
              addLabel={catalogLabels.add}
              cardDensity={catalogContent?.cardDensity || 'default'}
              cardRadius={catalogContent?.cardRadius || 'default'}
              cardVariant={catalogContent?.cardVariant || 'outline'}
              cols={cols}
              customizeLabel={catalogLabels.chooseOptions}
              gap={(catalogContent?.gridGap as 'sm' | 'default' | 'lg') || 'default'}
            />
            <ProductCatalog.Empty
              actionLabel={catalogLabels.emptyAction}
              description={catalogLabels.emptyDescription}
              title={catalogLabels.emptyTitle}
            />
          </ProductCatalog.Root>
        </div>
      </section>
    )
  }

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
            labels={chrome?.announcementBar}
          />
        )

      case 'header_nav':
        return (
          <HeaderNavBlock
            key={entry.id}
            block={toTypedBlock<HeaderNavContent>(entry, 'header', 'header_nav')}
            labels={chrome?.headerNav}
            navigationLabels={chrome?.footer?.navigation}
            tenant={serializedTenant}
          />
        )

      case 'hero':
        return (
          <HeroBlock
            key={entry.id}
            block={toTypedBlock<HeroBlockContent>(entry, 'sections', 'hero')}
            labels={chrome?.hero}
            tenant={serializedTenant}
          />
        )

      case 'story':
        return (
          <StoryBlock
            key={entry.id}
            block={toTypedBlock<StoryContent>(entry, 'sections', 'story')}
            labels={chrome?.story}
            tenant={serializedTenant}
          />
        )

      case 'catalog':
      case 'catalog_grid':
        return renderCatalogBlock(entry.id, entry.content as Record<string, unknown>)

      case 'gallery': {
        const galleryContent = entry.content as GallerySectionContent
        return (
          <Gallery
            key={entry.id}
            content={galleryContent}
            labels={chrome?.gallery}
            tenant={tenant as Tenant}
            variant={galleryContent?.variant || 'grid'}
          />
        )
      }

      case 'reviews':
        return (
          <ReviewsBlock
            key={entry.id}
            block={toTypedBlock<ReviewsBlockContent>(entry, 'sections', 'reviews')}
            labels={chrome?.reviews}
            tenant={serializedTenant}
          />
        )

      case 'operating_hours':
        return (
          <OperatingHoursBlock
            key={entry.id}
            block={toTypedBlock<OperatingHoursBlockContent>(entry, 'sections', 'operating_hours')}
            labels={chrome?.operatingHours}
            tenant={serializedTenant}
          />
        )

      case 'footer':
      case 'storefront_footer':
        return (
          <StorefrontFooterBlock
            key={entry.id}
            block={toTypedBlock<StorefrontFooterContent>(entry, 'footer', 'storefront_footer')}
            labels={chrome?.footer}
            tenant={serializedTenant}
          />
        )

      case 'whatsapp_button':
        return (
          <WhatsAppButtonBlock
            key={entry.id}
            block={toTypedBlock<WhatsAppButtonContent>(entry, 'footer', 'whatsapp_button')}
            labels={chrome?.whatsappButton}
            tenant={serializedTenant}
          />
        )

      case 'featured_categories':
        return null

      default:
        return null
    }
  }

  const rawEntries: RenderableEntry[] =
    config?.sections && config.sections.length > 0
      ? (config.sections as RenderableEntry[])
      : manifest.defaultBlocks
  const headerEntries = sortRegionEntries(rawEntries, 'header')
  const sectionEntries = sortRegionEntries(rawEntries, 'sections')
  const footerEntries = sortRegionEntries(rawEntries, 'footer')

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
