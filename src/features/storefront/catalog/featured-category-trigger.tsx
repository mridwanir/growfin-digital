'use client'
/* oxlint-disable tailwindcss/no-hardcoded-colors -- Roast Craft Variant B theme palette */

import { cn } from 'cn'

import { useOptionalStorefrontCatalogFilter } from './filter-context'

export interface FeaturedCategoryTriggerProps {
  categoryId: string
  label: string
  targetCatalogId?: string
  className?: string
}

export function FeaturedCategoryTrigger({
  categoryId,
  label,
  targetCatalogId = 'catalog',
  className,
}: FeaturedCategoryTriggerProps) {
  const filterContext = useOptionalStorefrontCatalogFilter()

  const handleClick = () => {
    filterContext?.setActiveCategory(categoryId)

    if (typeof window === 'undefined') {
      return
    }

    const target =
      document.getElementById(targetCatalogId) ??
      document.querySelector<HTMLElement>('[data-block-type="catalog_grid"]')
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  return (
    <button
      data-category-trigger={categoryId}
      data-slot="featured-category-trigger"
      type="button"
      onClick={handleClick}
      className={cn(
        'focus-visible:outline-focus inline-flex cursor-pointer items-center rounded-full border border-[#E6DDD2] bg-white px-4 py-1.5 text-xs font-semibold text-[#6E655D] transition-colors hover:border-[#110D0A] hover:bg-[#110D0A] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2',
        className,
      )}
    >
      {label}
    </button>
  )
}
