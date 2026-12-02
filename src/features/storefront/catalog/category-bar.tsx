'use client'

import type { VariantProps } from 'class-variance-authority'

import type { ProductCatalogCategoryBarProps } from './types'

import { cva } from 'class-variance-authority'
import { cn } from 'cn'

import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { useProductCatalog } from './context'

const categoryBarVariants = cva(
  'focus-visible:outline-focus inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap transition-all select-none focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-45',
  {
    defaultVariants: {
      size: 'default',
      variant: 'pills',
    },
    variants: {
      size: {
        default: 'h-8 px-4 text-xs font-medium',
        lg: 'h-9 px-5 text-sm font-semibold',
        sm: 'h-7 px-3 text-xs font-medium',
      },
      variant: {
        ghost: 'text-secondary hover:bg-sunken hover:text-primary rounded-md',
        pills: 'text-secondary bg-sunken hover:bg-separator hover:text-primary rounded-full',
        tabs: 'text-secondary hover:text-primary hover:border-default rounded-none border-b-2 border-transparent px-3 pb-2',
      },
    },
  },
)

const activeVariants = {
  ghost: 'bg-accent-subtle text-accent-text font-semibold',
  pills: 'bg-accent-solid text-on-accent hover:bg-accent-solid-hover font-semibold shadow-xs',
  tabs: 'border-accent-solid text-accent-text font-semibold',
}

export function ProductCatalogCategoryBar({
  variant = 'pills',
  size = 'default',
  showAll = true,
  allLabel,
  ariaLabel = DEFAULT_CATALOG_LABELS.categoryFilterAriaLabel,
  categories: explicitCategories,
  className,
  ...props
}: ProductCatalogCategoryBarProps & VariantProps<typeof categoryBarVariants>) {
  const {
    categories: contextCategories,
    activeCategory,
    setActiveCategory,
    allCategoryLabel,
  } = useProductCatalog()

  const categories = explicitCategories ?? contextCategories
  const resolvedAllLabel = allLabel ?? allCategoryLabel

  const isAllActive =
    !activeCategory ||
    activeCategory === 'all' ||
    activeCategory.toLowerCase() === resolvedAllLabel.toLowerCase()

  return (
    <div
      aria-label={ariaLabel}
      data-slot="catalog-category-bar"
      role="tablist"
      className={cn(
        'flex w-full min-w-0 scrollbar-none items-center gap-2 overflow-x-auto scroll-smooth py-1 [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden',
        variant === 'tabs' && 'border-separator border-b pb-0',
        className,
      )}
      {...props}
    >
      {showAll && (
        <button
          key="all"
          aria-selected={isAllActive}
          role="tab"
          tabIndex={isAllActive ? 0 : -1}
          type="button"
          onClick={() => setActiveCategory('all')}
          className={cn(
            categoryBarVariants({ size, variant }),
            isAllActive && activeVariants[variant ?? 'pills'],
          )}
        >
          {resolvedAllLabel}
        </button>
      )}

      {categories.map(category => {
        const isActive =
          activeCategory === category.id ||
          activeCategory === category.slug ||
          activeCategory.toLowerCase() === category.name.toLowerCase()

        return (
          <button
            key={category.id}
            aria-selected={isActive}
            role="tab"
            tabIndex={isActive ? 0 : -1}
            type="button"
            onClick={() => setActiveCategory(category.id)}
            className={cn(
              categoryBarVariants({ size, variant }),
              isActive && activeVariants[variant ?? 'pills'],
            )}
          >
            {category.name}
          </button>
        )
      })}
    </div>
  )
}
