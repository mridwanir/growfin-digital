/* oxlint-disable tailwindcss/no-hardcoded-colors -- Roast Craft Variant B theme palette */
import type { StorefrontFeaturedCategoriesLabels } from '../i18n'
import type { FeaturedCategoriesContent, StorefrontBlock } from '../types'
import type { Category } from '@/db/schema/catalog'

import { cn } from 'cn'

import { FeaturedCategoryTrigger } from '../catalog/featured-category-trigger'

export interface FeaturedCategoriesBlockProps {
  block: StorefrontBlock<FeaturedCategoriesContent>
  categories: Category[]
  labels: StorefrontFeaturedCategoriesLabels
  targetCatalogId?: string
  className?: string
}

export function FeaturedCategoriesBlock({
  block,
  categories,
  labels,
  targetCatalogId = 'catalog',
  className,
}: FeaturedCategoriesBlockProps) {
  if (!block.isVisible) {
    return null
  }

  const selectedIds = block.content.categoryIds
  let visibleCategories =
    selectedIds && selectedIds.length > 0
      ? categories.filter(category => selectedIds.includes(category.id))
      : categories

  if (typeof block.content.maxItems === 'number' && block.content.maxItems > 0) {
    visibleCategories = visibleCategories.slice(0, block.content.maxItems)
  }

  if (visibleCategories.length === 0) {
    return null
  }

  const title = block.content.title?.trim() || labels.defaultTitle.trim()
  const description = block.content.description?.trim()

  return (
    <section
      className={cn('w-full border-b border-[#E8E1D7] bg-[#FBF8F3] py-6 text-[#110D0A]', className)}
      data-block-id={block.id}
      data-block-type="featured_categories"
      data-slot="featured-categories-block"
      id={`featured-categories-${block.id}`}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:px-6 lg:px-8">
        {(title || description) && (
          <div>
            {title && (
              <h2 className="font-heading text-xs font-semibold tracking-wider text-[#6E655D] uppercase">
                {title}
              </h2>
            )}
            {description && <p className="mt-1 text-xs text-[#6E655D]">{description}</p>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {visibleCategories.map(category => (
            <FeaturedCategoryTrigger
              key={`${block.id}-${category.id}`}
              categoryId={category.id}
              label={category.name}
              targetCatalogId={targetCatalogId}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
