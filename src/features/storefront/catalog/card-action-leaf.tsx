'use client'
/* oxlint-disable tailwindcss/no-hardcoded-colors -- Roast Craft Variant B theme palette */

import type { MouseEvent } from 'react'

import type { SerializedProduct } from '../types'

import { cn } from 'cn'
import { PlusIcon, SlidersHorizontalIcon } from 'lucide-react'

import { trackEvent } from '@/features/analytics'

import { useOptionalCartActions } from '../cart'
import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { hasProductCustomizations } from './helpers'

export interface CatalogCardActionLeafProps {
  product: SerializedProduct
  addLabel?: string
  customizeLabel?: string
  tenantSlug?: string
  className?: string
}

export function CatalogCardActionLeaf({
  product,
  addLabel = DEFAULT_CATALOG_LABELS.add,
  customizeLabel = DEFAULT_CATALOG_LABELS.chooseOptions,
  tenantSlug,
  className,
}: CatalogCardActionLeafProps) {
  const cartActions = useOptionalCartActions()
  const isCustomizable = hasProductCustomizations(product)
  const actionText = isCustomizable ? customizeLabel : addLabel

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()

    trackEvent(
      'product_click',
      {
        categoryId: product.categoryId ?? null,
        productId: product.id,
      },
      tenantSlug,
    )

    if (isCustomizable) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('growfin:select-product', { detail: product }))
      }
      return
    }

    trackEvent(
      'cart_add',
      {
        categoryId: product.categoryId ?? null,
        productId: product.id,
        quantity: 1,
      },
      tenantSlug,
    )

    if (cartActions) {
      cartActions.addItem({
        name: product.name,
        basePrice: product.basePrice,
        productId: product.id,
        quantity: 1,
      })
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('growfin:add-to-cart', { detail: product }))
    }
  }

  return (
    <button
      aria-label={`${actionText}: ${product.name}`}
      data-slot="catalog-card-action"
      type="button"
      onClick={handleClick}
      className={cn(
        'focus-visible:outline-focus inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
        isCustomizable
          ? 'border border-[#E6DDD2] bg-white text-[#110D0A] hover:bg-[#FBF8F3]'
          : 'bg-[#110D0A] text-white hover:bg-[#2A211A]',
        className,
      )}
    >
      {isCustomizable ? (
        <SlidersHorizontalIcon aria-hidden="true" className="size-3.5" data-icon="inline-start" />
      ) : (
        <PlusIcon aria-hidden="true" className="size-3.5" data-icon="inline-start" />
      )}
      <span>{actionText}</span>
    </button>
  )
}
