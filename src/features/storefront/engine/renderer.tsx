import type { ReactNode } from 'react'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type { StorefrontBlock, StorefrontRegion } from '../types'
import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type {
  CatalogSectionContent,
  FooterSectionContent,
  GallerySectionContent,
  HeroSectionContent,
  OperatingHoursSectionContent,
  ReviewsSectionContent,
  StorefrontConfig,
  StorefrontSection,
} from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'

import { ProductCatalog } from '../catalog'
import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { Footer, Gallery, Hero, OperatingHours, Reviews } from '../sections'
import { DynamicThemeProvider } from '../theme/dynamic-theme-provider'
import { getThemeManifest } from '../theme/manifest'

export interface RoastCraftRendererProps {
  tenant: Tenant
  config?: StorefrontConfig
  categories?: Category[]
  products?: ProductWithVariants[]
  chrome?: Partial<StorefrontChromeLabels>
  locale?: AppLocale
  children?: ReactNode
  className?: string
  containerClassName?: string
}

type RenderableEntry = StorefrontBlock | StorefrontSection

const REGION_WEIGHT: Record<StorefrontRegion, number> = {
  footer: 2,
  header: 0,
  sections: 1,
}

function hasRegion(entry: RenderableEntry): entry is StorefrontBlock {
  return 'region' in entry && typeof entry.region === 'string'
}

function sortEntries(entries: RenderableEntry[]): RenderableEntry[] {
  return [...entries].sort((a, b) => {
    if (hasRegion(a) && hasRegion(b)) {
      const regionDiff = REGION_WEIGHT[a.region] - REGION_WEIGHT[b.region]
      if (regionDiff !== 0) {
        return regionDiff
      }
    }
    return a.sortOrder - b.sortOrder
  })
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
      case 'hero':
        return (
          <Hero
            key={entry.id}
            content={entry.content as HeroSectionContent}
            labels={chrome?.hero}
            tenant={tenant}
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
            tenant={tenant}
            variant={galleryContent?.variant || 'grid'}
          />
        )
      }

      case 'reviews': {
        const reviewsContent = entry.content as ReviewsSectionContent
        return (
          <Reviews
            key={entry.id}
            content={reviewsContent}
            labels={chrome?.reviews}
            tenant={tenant}
            variant={reviewsContent?.variant || 'grid'}
          />
        )
      }

      case 'operating_hours':
        return (
          <OperatingHours
            key={entry.id}
            content={entry.content as OperatingHoursSectionContent}
            labels={chrome?.operatingHours}
            tenant={tenant}
          />
        )

      case 'footer':
      case 'storefront_footer':
        return (
          <Footer
            key={entry.id}
            content={entry.content as FooterSectionContent}
            labels={chrome?.footer}
            tenant={tenant}
          />
        )

      case 'announcement_bar':
      case 'header_nav':
      case 'featured_categories':
      case 'story':
      case 'whatsapp_button':
        return null

      default:
        return null
    }
  }

  const rawEntries: RenderableEntry[] =
    config?.sections && config.sections.length > 0 ? config.sections : manifest.defaultBlocks
  const sortedEntries = sortEntries(rawEntries)

  return (
    <DynamicThemeProvider
      className={cn(resolvedFontFamily, className)}
      themeColor={resolvedThemeColor}
    >
      <div
        data-slot="storefront-layout-shell"
        data-theme={manifest.id}
        className={cn(
          'bg-page text-body relative flex min-h-screen flex-col overflow-x-hidden antialiased',
          containerClassName,
        )}
      >
        <main className="flex-1">{sortedEntries.map(renderEntry)}</main>
        {children}
      </div>
    </DynamicThemeProvider>
  )
}
