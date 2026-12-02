/* oxlint-disable tailwindcss/no-hardcoded-colors -- Roast Craft Variant B theme palette */
import type { ProductWithVariants } from '../catalog'
import type { StorefrontCatalogLabels } from '../i18n'
import type { CatalogGridContent, StorefrontBlock } from '../types'
import type { Category } from '@/db/schema/catalog'

import { cn } from 'cn'

import { CatalogFilterShell } from '../catalog/filter-shell'
import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { CatalogCard } from './catalog-card'

export interface CatalogGridBlockProps {
  block: StorefrontBlock<CatalogGridContent>
  products: ProductWithVariants[]
  categories?: Category[]
  labels?: Partial<StorefrontCatalogLabels>
  tenantSlug?: string
  anchorId?: string
  className?: string
}

const GRID_COLUMNS_CLASS: Record<1 | 2 | 3 | 4, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
}

export function CatalogGridBlock({
  block,
  products,
  categories = [],
  labels,
  tenantSlug,
  anchorId,
  className,
}: CatalogGridBlockProps) {
  if (!block.isVisible) {
    return null
  }

  const resolvedLabels = { ...DEFAULT_CATALOG_LABELS, ...labels }
  const scopeCategoryId = block.content.categoryId?.trim() || null
  const categoryNameById = new Map(categories.map(category => [category.id, category.name]))

  const activeProducts = products.filter(product => {
    if (product.status !== 'active') {
      return false
    }
    if (scopeCategoryId && product.categoryId !== scopeCategoryId) {
      return false
    }
    return true
  })

  const scopedCategoryName = scopeCategoryId ? categoryNameById.get(scopeCategoryId) : undefined
  const title = block.content.title?.trim() || scopedCategoryName || resolvedLabels.defaultTitle
  const description = block.content.description?.trim()
  const cols = block.content.cols ?? 3
  const sectionId = anchorId ?? `catalog-${block.id}`
  const showCategoryBar = block.content.showCategoryBar !== false && !scopeCategoryId
  const showSearch = block.content.showSearch !== false

  return (
    <section
      className={cn('w-full bg-[#FBF8F3] py-12 text-[#110D0A] md:py-16', className)}
      data-block-id={block.id}
      data-block-type="catalog_grid"
      data-category-scope={scopeCategoryId ?? undefined}
      data-slot="catalog-grid-block"
      id={sectionId}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h2 className="font-heading text-2xl font-bold text-[#110D0A] md:text-3xl">{title}</h2>
          {description && <p className="mt-2 text-sm text-[#6E655D]">{description}</p>}
        </div>

        <CatalogFilterShell
          categories={categories}
          initialCount={activeProducts.length}
          instanceId={block.id}
          labels={resolvedLabels}
          scopeCategoryId={scopeCategoryId}
          searchPlaceholder={block.content.searchPlaceholder}
          showCategoryBar={showCategoryBar}
          showSearch={showSearch}
        >
          <div
            className={cn('grid w-full gap-0', GRID_COLUMNS_CLASS[cols])}
            data-slot="catalog-grid"
          >
            {activeProducts.map(product => (
              <CatalogCard
                key={`${block.id}-${product.id}`}
                fallbackAddLabel={resolvedLabels.add}
                fallbackCustomizeLabel={resolvedLabels.chooseOptions}
                product={product}
                tenantSlug={tenantSlug}
                categoryName={
                  product.categoryId ? categoryNameById.get(product.categoryId) : undefined
                }
              />
            ))}
          </div>
        </CatalogFilterShell>
      </div>
    </section>
  )
}
