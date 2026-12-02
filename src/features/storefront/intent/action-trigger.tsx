'use client'
/* oxlint-disable tailwindcss/no-hardcoded-colors -- Roast Craft Variant B catalog card action palette */

import type { MouseEvent } from 'react'

import type { ProductWithVariants } from '../catalog'
import type { SerializedProduct } from '../types'

import { cn } from 'cn'
import { PlusIcon, SlidersHorizontalIcon } from 'lucide-react'

import { trackEvent } from '@/features/analytics'

import { useOptionalCartActions } from '../cart'
import { hasProductCustomizations } from '../catalog/helpers'
import { DEFAULT_CATALOG_LABELS } from '../i18n'
import { useOptionalStorefrontIntent } from './context'

export interface StorefrontIntentActionTriggerProps {
  addLabel?: string
  className?: string
  customizeLabel?: string
  fallbackAddLabel?: string
  fallbackCustomizeLabel?: string
  onAddToCart?: (product: SerializedProduct | ProductWithVariants) => void
  onSelect?: (product: SerializedProduct | ProductWithVariants) => void
  product: SerializedProduct | ProductWithVariants
  tenantSlug?: string
}

export function StorefrontIntentActionTrigger({
  addLabel,
  className,
  customizeLabel,
  fallbackAddLabel,
  fallbackCustomizeLabel,
  onAddToCart,
  onSelect,
  product,
  tenantSlug,
}: StorefrontIntentActionTriggerProps) {
  const intent = useOptionalStorefrontIntent()
  const cartActions = useOptionalCartActions()
  const isCustomizable = hasProductCustomizations(product)
  const resolvedAddLabel =
    addLabel ??
    (intent
      ? intent.adapter.getActionLabel({ chrome: intent.chrome, isCustomizable: false })
      : undefined) ??
    fallbackAddLabel ??
    DEFAULT_CATALOG_LABELS.add
  const resolvedCustomizeLabel =
    customizeLabel ??
    (intent
      ? intent.adapter.getActionLabel({ chrome: intent.chrome, isCustomizable: true })
      : undefined) ??
    fallbackCustomizeLabel ??
    DEFAULT_CATALOG_LABELS.chooseOptions
  const actionText = isCustomizable ? resolvedCustomizeLabel : resolvedAddLabel
  const resolvedTenantSlug = tenantSlug ?? intent?.tenant.slug

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()

    trackEvent(
      'product_click',
      {
        categoryId: product.categoryId ?? null,
        productId: product.id,
      },
      resolvedTenantSlug,
    )

    if (isCustomizable) {
      if (onSelect) {
        onSelect(product)
      } else if (intent) {
        intent.setCustomizingProduct(product)
      } else if (typeof window !== 'undefined') {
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
      resolvedTenantSlug,
    )

    if (onAddToCart) {
      onAddToCart(product)
    } else if (cartActions) {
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
