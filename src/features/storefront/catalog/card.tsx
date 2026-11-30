'use client'

import type { VariantProps } from 'class-variance-authority'

import type { ProductCatalogCardProps } from './types'

import { cva } from 'class-variance-authority'
import { cn } from 'cn'
import { PlusIcon, SlidersHorizontalIcon } from 'lucide-react'
import Image from 'next/image'

import { formatCurrency, getDiscountPercentage, hasValidDiscount } from '../utils/currency'
import { useOptionalProductCatalog } from './context'
import { hasProductCustomizations } from './helpers'

const cardVariants = cva(
  'group relative flex flex-col justify-between overflow-hidden transition-all duration-200',
  {
    defaultVariants: {
      density: 'default',
      radius: 'default',
      variant: 'outline',
    },
    variants: {
      density: {
        compact: 'gap-2 p-3 text-xs',
        default: 'gap-3 p-4 text-sm',
        spacious: 'gap-4 p-5 text-base',
      },
      radius: {
        default: 'rounded-xl',
        full: 'rounded-3xl',
        lg: 'rounded-2xl',
        none: 'rounded-none',
        sm: 'rounded-md',
      },
      variant: {
        elevated: 'border-subtle bg-card text-body shadow-raised hover:shadow-floating border',
        ghost: 'text-primary hover:bg-sunken bg-transparent',
        horizontal: 'border-subtle bg-card text-body shadow-raised flex-row items-center border',
        outline: 'border-subtle bg-card text-body hover:border-default shadow-raised border',
      },
    },
  },
)

export function ProductCatalogCard({
  product,
  onAddToCart: explicitOnAddToCart,
  onSelect: explicitOnSelect,
  variant = 'outline',
  radius = 'default',
  density = 'default',
  showDescription = true,
  showDiscountBadge = true,
  showCategoryBadge = false,
  addLabel = 'Tambah',
  customizeLabel = 'Pilih Opsi',
  className,
  ...props
}: ProductCatalogCardProps & VariantProps<typeof cardVariants>) {
  const context = useOptionalProductCatalog()
  const onAddToCart = explicitOnAddToCart ?? context?.onAddToCart
  const onSelect = explicitOnSelect ?? context?.onSelect

  const isCustomizable = hasProductCustomizations(product)
  const isDiscounted = hasValidDiscount(product.basePrice, product.originalPrice)
  const discountPct = isDiscounted
    ? getDiscountPercentage(product.basePrice, product.originalPrice)
    : 0

  const handleAction = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (isCustomizable) {
      onSelect?.(product)
    } else {
      onAddToCart?.(product)
    }
  }

  const handleCardClick = () => {
    if (isCustomizable) {
      onSelect?.(product)
    }
  }

  const isHorizontal = variant === 'horizontal'

  return (
    <div
      data-customizable={isCustomizable}
      data-product-id={product.id}
      data-slot="catalog-card"
      onClick={handleCardClick}
      className={cn(
        cardVariants({ density, radius, variant }),
        isCustomizable && 'cursor-pointer',
        className,
      )}
      {...props}
    >
      {/* Product Image / Placeholder */}
      <div
        data-slot="catalog-card-media"
        className={cn(
          'bg-sunken relative overflow-hidden',
          product.imageUrl && 'outline-image-outline outline-1 -outline-offset-1',
          isHorizontal
            ? 'size-24 shrink-0 rounded-md sm:size-28'
            : 'aspect-4/3 w-full rounded-md sm:aspect-square',
        )}
      >
        {product.imageUrl ? (
          <Image
            fill
            alt={product.name}
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            src={product.imageUrl}
          />
        ) : (
          <div className="text-secondary flex size-full items-center justify-center font-medium">
            <span className="text-xs uppercase">{product.name.slice(0, 2)}</span>
          </div>
        )}

        {/* Discount Badge */}
        {showDiscountBadge && isDiscounted && (
          <span
            className="bg-danger-solid text-on-danger absolute top-2 right-2 rounded-xs px-1.5 py-0.5 text-[10px] font-bold shadow-xs"
            data-slot="catalog-card-discount"
          >
            -{discountPct}%
          </span>
        )}

        {/* Category Badge */}
        {showCategoryBadge && product.category && (
          <span className="bg-raised/90 text-primary absolute top-2 left-2 rounded-xs px-1.5 py-0.5 text-[10px] font-medium backdrop-blur-xs">
            {product.category.name}
          </span>
        )}
      </div>

      {/* Product Details & Pricing */}
      <div className={cn('flex flex-1 flex-col justify-between', isHorizontal && 'px-3')}>
        <div>
          <h3 className="text-primary group-hover:text-accent-text line-clamp-1 font-semibold transition-colors">
            {product.name}
          </h3>

          {showDescription && product.description && (
            <p className="text-secondary mt-1 line-clamp-2 text-xs leading-relaxed">
              {product.description}
            </p>
          )}
        </div>

        {/* Footer: Price & Action Trigger */}
        <div className="border-separator mt-3 flex items-center justify-between gap-2 border-t pt-2">
          <div className="flex flex-col">
            {isDiscounted && product.originalPrice != null && (
              <span
                className="text-secondary text-[11px] tabular-nums line-through"
                data-slot="catalog-card-original-price"
              >
                {formatCurrency(product.originalPrice)}
              </span>
            )}
            <span
              className="text-primary font-bold tracking-tight tabular-nums"
              data-slot="catalog-card-price"
            >
              {formatCurrency(product.basePrice)}
            </span>
          </div>

          <button
            data-slot="catalog-card-action"
            type="button"
            onClick={handleAction}
            aria-label={
              isCustomizable ? `${customizeLabel}: ${product.name}` : `${addLabel}: ${product.name}`
            }
            className={cn(
              'focus-visible:outline-focus inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
              isCustomizable
                ? 'bg-sunken text-primary hover:bg-separator'
                : 'bg-accent-solid text-on-accent hover:bg-accent-solid-hover shadow-xs',
            )}
          >
            {isCustomizable ? (
              <>
                <SlidersHorizontalIcon className="size-3.5" data-icon="inline-start" />
                <span>{customizeLabel}</span>
              </>
            ) : (
              <>
                <PlusIcon className="size-3.5" data-icon="inline-start" />
                <span>{addLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
