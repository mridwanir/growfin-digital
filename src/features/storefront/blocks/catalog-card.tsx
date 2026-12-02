/* oxlint-disable next/no-img-element, tailwindcss/no-hardcoded-colors -- Dynamic CDN images and Roast Craft Variant B theme palette */
import type { ProductWithVariants } from '../catalog'

import { cn } from 'cn'

import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { StorefrontIntent } from '../intent'
import { formatCurrency, getDiscountPercentage, hasValidDiscount } from '../utils/currency'

export interface CatalogCardProps {
  product: ProductWithVariants
  addLabel?: string
  customizeLabel?: string
  fallbackAddLabel?: string
  fallbackCustomizeLabel?: string
  tenantSlug?: string
  categoryName?: string
  showDescription?: boolean
  showDiscountBadge?: boolean
  showCategoryBadge?: boolean
  className?: string
}

export function CatalogCard({
  product,
  addLabel,
  customizeLabel,
  fallbackAddLabel = DEFAULT_CATALOG_LABELS.add,
  fallbackCustomizeLabel = DEFAULT_CATALOG_LABELS.chooseOptions,
  tenantSlug,
  categoryName,
  showDescription = true,
  showDiscountBadge = true,
  showCategoryBadge = false,
  className,
}: CatalogCardProps) {
  const isDiscounted = hasValidDiscount(product.basePrice, product.originalPrice)
  const discountPct = isDiscounted
    ? getDiscountPercentage(product.basePrice, product.originalPrice)
    : 0
  const resolvedCategoryName = categoryName ?? product.category?.name
  const searchText = [product.name, product.description, resolvedCategoryName]
    .filter((value): value is string => Boolean(value && value.trim().length > 0))
    .join(' ')
    .toLowerCase()

  return (
    <article
      data-catalog-card=""
      data-category-id={product.categoryId ?? ''}
      data-product-id={product.id}
      data-search-text={searchText}
      data-slot="catalog-card"
      className={cn(
        'group flex flex-col justify-between border-b border-[#E8E1D7] p-5 transition-colors hover:bg-white',
        className,
      )}
    >
      <div>
        <div
          className="outline-image-outline relative aspect-square overflow-hidden rounded-lg bg-[#F3EDE4] outline-1 -outline-offset-1"
          data-slot="catalog-card-media"
        >
          {product.imageUrl ? (
            <img
              alt={product.name}
              className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
              src={product.imageUrl}
            />
          ) : (
            <div className="flex size-full items-center justify-center text-xs font-semibold tracking-wider text-[#6E655D] uppercase">
              {product.name.slice(0, 2)}
            </div>
          )}

          {showDiscountBadge && isDiscounted && (
            <span
              className="absolute top-2.5 left-2.5 rounded-full bg-[#110D0A] px-2 py-0.5 text-[10px] font-bold text-white"
              data-slot="catalog-card-discount"
            >
              -{discountPct}%
            </span>
          )}

          {showCategoryBadge && resolvedCategoryName && (
            <span className="absolute top-2.5 right-2.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#110D0A]">
              {resolvedCategoryName}
            </span>
          )}
        </div>

        <div className="mt-3">
          <h3 className="font-heading text-sm font-semibold text-[#110D0A]">{product.name}</h3>
          {showDescription && product.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6E655D]">
              {product.description}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2.5">
        <div className="flex items-baseline gap-2">
          <span
            className="text-sm font-bold text-[#110D0A] tabular-nums"
            data-slot="catalog-card-price"
          >
            {formatCurrency(product.basePrice)}
          </span>
          {isDiscounted && product.originalPrice != null && (
            <span
              className="text-xs text-[#6E655D] tabular-nums line-through"
              data-slot="catalog-card-original-price"
            >
              {formatCurrency(product.originalPrice)}
            </span>
          )}
        </div>

        <StorefrontIntent.ActionTrigger
          addLabel={addLabel}
          customizeLabel={customizeLabel}
          fallbackAddLabel={fallbackAddLabel}
          fallbackCustomizeLabel={fallbackCustomizeLabel}
          product={product}
          tenantSlug={tenantSlug}
        />
      </div>
    </article>
  )
}
