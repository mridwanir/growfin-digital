'use client'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontCustomizationLabels } from '../i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import { MinusIcon, PlusIcon, XIcon } from 'lucide-react'
import Image from 'next/image'
import { useMemo, useState } from 'react'
import { createTranslator } from 'use-intl/core'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { trackEvent } from '@/features/analytics'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { calculateItemSubtotal, formatCurrency, useCartActions } from '../cart'
import { getDiscountPercentage } from '../utils/currency'
import { useOptionalStorefrontIntent } from './context'

export interface StorefrontIntentCustomizationModalProps {
  initialAddons?: string[]
  initialNotes?: string
  initialQuantity?: number
  initialVariants?: Record<string, string>
  locale?: AppLocale
  labels?: Partial<StorefrontCustomizationLabels>
  onOpenChange?: (open: boolean) => void
  open?: boolean
  product?: ProductWithVariants | null
  tenantSlug?: string
}

interface CustomizationModalContentProps {
  initialAddons?: string[]
  initialNotes?: string
  initialQuantity?: number
  initialVariants?: Record<string, string>
  locale: AppLocale
  onClose: () => void
  product: ProductWithVariants
  resolvedLabels: StorefrontCustomizationLabels
  tenantSlug?: string
}

function CustomizationModalContent({
  initialAddons,
  initialNotes,
  initialQuantity,
  initialVariants,
  locale,
  onClose,
  product,
  resolvedLabels,
  tenantSlug,
}: CustomizationModalContentProps) {
  const { addItem } = useCartActions()
  const t = useMemo(
    () =>
      createTranslator({
        locale,
        messages: { customization: resolvedLabels },
        namespace: 'customization',
      }),
    [locale, resolvedLabels],
  )
  const defaultVariants = useMemo(() => {
    const defaults: Record<string, string> = {}
    if (product.variants) {
      for (const variant of product.variants) {
        if (variant.options && variant.options.length > 0) {
          defaults[variant.name] = variant.options[0].label
        }
      }
    }
    return defaults
  }, [product.variants])

  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>(() => ({
    ...defaultVariants,
    ...initialVariants,
  }))
  const [selectedAddons, setSelectedAddons] = useState<string[]>(() => initialAddons ?? [])
  const [notes, setNotes] = useState(() => initialNotes ?? '')
  const [quantity, setQuantity] = useState(() => Math.max(1, initialQuantity ?? 1))

  const variantModifiers = useMemo(() => {
    return (product.variants ?? []).map(variant => {
      const selectedLabel = selectedVariants[variant.name]
      const option = variant.options?.find(opt => opt.label === selectedLabel)
      return option?.priceModifier ?? 0
    })
  }, [product.variants, selectedVariants])

  const activeAddons = useMemo(() => {
    return (product.addons ?? [])
      .filter(addon => selectedAddons.includes(addon.name))
      .map(addon => ({ price: addon.price }))
  }, [product.addons, selectedAddons])

  const unitPrice = useMemo(() => {
    return calculateItemSubtotal(product.basePrice, variantModifiers, activeAddons, 1)
  }, [product.basePrice, variantModifiers, activeAddons])

  const subtotal = useMemo(() => {
    return calculateItemSubtotal(product.basePrice, variantModifiers, activeAddons, quantity)
  }, [product.basePrice, variantModifiers, activeAddons, quantity])

  const discountPercentage = getDiscountPercentage(product.basePrice, product.originalPrice)
  const hasDiscount = discountPercentage > 0

  const handleToggleAddon = (addonName: string) => {
    setSelectedAddons(prev =>
      prev.includes(addonName) ? prev.filter(name => name !== addonName) : [...prev, addonName],
    )
  }

  const handleSubmit = (event?: { preventDefault?: () => void }) => {
    event?.preventDefault?.()
    addItem({
      name: product.name,
      basePrice: product.basePrice,
      notes: notes.trim() ? notes.trim() : undefined,
      productId: product.id,
      quantity,
      selectedAddons,
      selectedVariants: Object.keys(selectedVariants).length > 0 ? selectedVariants : undefined,
      subtotal,
      unitPrice,
    })
    trackEvent(
      'cart_add',
      {
        categoryId: product.categoryId ?? null,
        productId: product.id,
        quantity,
      },
      tenantSlug,
    )
    onClose()
  }

  return (
    <DialogContent data-slot="customization-dialog" showCloseButton={false}>
      <DialogClose
        data-slot="customization-close-button"
        render={
          <Button
            aria-label={resolvedLabels.closeButtonLabel}
            className="text-secondary hover:text-primary absolute top-3 right-3 z-10 size-9 rounded-full after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2"
            size="icon-sm"
            variant="ghost"
          />
        }
      >
        <XIcon />
      </DialogClose>

      <DialogHeader>
        <DialogTitle>{product.name}</DialogTitle>
        {product.description && <DialogDescription>{product.description}</DialogDescription>}
      </DialogHeader>

      <DialogBody className="flex flex-col gap-4">
        {product.imageUrl && (
          <div
            className="bg-sunken outline-image-outline relative h-56 w-full shrink-0 overflow-hidden rounded-md outline-1 -outline-offset-1"
            data-slot="customization-product-image"
          >
            <Image
              fill
              alt={product.name}
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 500px"
              src={product.imageUrl}
            />
            {hasDiscount && (
              <div className="bg-danger-solid text-on-danger absolute top-3 left-3 rounded-xs px-2 py-1 text-xs font-bold">
                -{discountPercentage}%
              </div>
            )}
          </div>
        )}

        <div className="flex items-baseline gap-2">
          <span className="text-primary text-lg font-bold tabular-nums">
            {formatCurrency(product.basePrice)}
          </span>
          {hasDiscount && product.originalPrice && (
            <span className="text-secondary text-sm tabular-nums line-through">
              {formatCurrency(product.originalPrice)}
            </span>
          )}
          {hasDiscount && !product.imageUrl && (
            <span className="bg-danger-solid text-on-danger rounded-xs px-1.5 py-0.5 text-xs font-bold">
              -{discountPercentage}%
            </span>
          )}
        </div>

        {product.imageGallery && product.imageGallery.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {product.imageGallery.map(imgUrl => (
              <Image
                key={imgUrl}
                className="outline-image-outline size-16 shrink-0 rounded-md object-cover outline-1 -outline-offset-1"
                height={64}
                src={imgUrl}
                width={64}
                alt={t('galleryAlt', {
                  productName: product.name,
                })}
              />
            ))}
          </div>
        )}

        {product.variants && product.variants.length > 0 && (
          <div className="border-separator flex flex-col gap-4 border-t pt-3">
            {product.variants.map(variant => (
              <div key={variant.id || variant.name} className="flex flex-col gap-2">
                <div className="text-primary text-sm font-semibold">
                  {variant.name}
                  {variant.required && <span className="text-danger-text ml-1">*</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {variant.options?.map(option => {
                    const isSelected = selectedVariants[variant.name] === option.label
                    return (
                      <button
                        key={option.id || option.label}
                        type="button"
                        onClick={() =>
                          setSelectedVariants(prev => ({
                            ...prev,
                            [variant.name]: option.label,
                          }))
                        }
                        className={cn(
                          'focus-visible:outline-focus rounded-md border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
                          isSelected
                            ? 'border-accent-solid bg-accent-solid text-on-accent'
                            : 'border-control bg-card text-primary hover:bg-sunken hover:border-control-hover',
                        )}
                      >
                        <span>{option.label}</span>
                        {option.priceModifier > 0 && (
                          <span className="ml-1 tabular-nums opacity-80">
                            +{formatCurrency(option.priceModifier)}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {product.addons && product.addons.length > 0 && (
          <div className="border-separator flex flex-col gap-3 border-t pt-3">
            <div className="text-primary text-sm font-semibold">
              {resolvedLabels.addonsOptional}
            </div>
            <div className="flex flex-col gap-2">
              {product.addons.map(addon => {
                const isSelected = selectedAddons.includes(addon.name)
                return (
                  <button
                    key={addon.id || addon.name}
                    type="button"
                    onClick={() => handleToggleAddon(addon.name)}
                    className={cn(
                      'focus-visible:outline-focus flex w-full items-center justify-between rounded-md border p-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
                      isSelected
                        ? 'border-accent-solid bg-accent-subtle text-primary'
                        : 'border-control bg-card text-primary hover:bg-sunken hover:border-control-hover',
                    )}
                  >
                    <span className="font-medium">{addon.name}</span>
                    <span className="text-secondary font-medium tabular-nums">
                      +{formatCurrency(addon.price)}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="border-separator flex flex-col gap-2 border-t pt-3">
          <label className="text-primary text-sm font-semibold" htmlFor="customization-notes-input">
            {resolvedLabels.notesOptional}
          </label>
          <Textarea
            id="customization-notes-input"
            placeholder={resolvedLabels.notesPlaceholder}
            rows={2}
            value={notes}
            onChange={e => setNotes(e.target.value)}
          />
        </div>
      </DialogBody>

      <DialogFooter className="flex-col gap-3 sm:flex-col sm:justify-normal">
        <div className="flex w-full items-center justify-between">
          <div className="flex items-center gap-3" data-slot="customization-quantity-stepper">
            <button
              aria-label={resolvedLabels.decreaseQuantityLabel}
              className="border-control bg-card text-primary hover:bg-sunken focus-visible:outline-focus flex size-9 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-45"
              data-slot="customization-quantity-decrement"
              disabled={quantity <= 1}
              type="button"
              onClick={() => setQuantity(prev => Math.max(1, prev - 1))}
            >
              <MinusIcon className="size-4" />
            </button>
            <span className="text-primary w-8 text-center font-bold tabular-nums">{quantity}</span>
            <button
              aria-label={resolvedLabels.increaseQuantityLabel}
              className="border-control bg-card text-primary hover:bg-sunken focus-visible:outline-focus flex size-9 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              data-slot="customization-quantity-increment"
              type="button"
              onClick={() => setQuantity(prev => prev + 1)}
            >
              <PlusIcon className="size-4" />
            </button>
          </div>
          <div className="text-right">
            <div className="text-secondary text-xs">{resolvedLabels.subtotal}</div>
            <div
              className="text-primary text-lg font-bold tabular-nums"
              data-slot="customization-subtotal"
            >
              {formatCurrency(subtotal)}
            </div>
          </div>
        </div>

        <Button
          className="w-full"
          data-slot="customization-submit-button"
          size="lg"
          type="button"
          variant="default"
          onClick={handleSubmit}
        >
          {resolvedLabels.addToCart}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

export function StorefrontIntentCustomizationModal({
  initialAddons,
  initialNotes,
  initialQuantity,
  initialVariants,
  labels,
  locale,
  onOpenChange,
  open,
  product,
  tenantSlug,
}: StorefrontIntentCustomizationModalProps) {
  const intent = useOptionalStorefrontIntent()
  const resolvedLocale = resolveSupportedLocale(locale ?? intent?.locale)
  const resolvedProduct = product !== undefined ? product : (intent?.customizingProduct ?? null)
  const resolvedOpen = open !== undefined ? open : Boolean(resolvedProduct)
  const resolvedTenantSlug = tenantSlug ?? intent?.tenant.slug
  const resolvedLabels: StorefrontCustomizationLabels = (() => {
    if (intent) {
      return {
        ...intent.chrome.customization,
        ...labels,
      }
    }
    if (
      !labels ||
      typeof labels.addToCart !== 'string' ||
      typeof labels.addonsOptional !== 'string' ||
      typeof labels.closeButtonLabel !== 'string' ||
      typeof labels.decreaseQuantityLabel !== 'string' ||
      typeof labels.galleryAlt !== 'string' ||
      typeof labels.increaseQuantityLabel !== 'string' ||
      typeof labels.notesOptional !== 'string' ||
      typeof labels.notesPlaceholder !== 'string' ||
      typeof labels.subtotal !== 'string'
    ) {
      throw new Error(
        'StorefrontIntent.CustomizationModal requires StorefrontIntent.Root or explicit labels prop',
      )
    }
    return labels as StorefrontCustomizationLabels
  })()

  const handleOpenChange = (nextOpen: boolean) => {
    if (onOpenChange) {
      onOpenChange(nextOpen)
    } else if (intent && !nextOpen) {
      intent.setCustomizingProduct(null)
    }
  }

  return (
    <Dialog open={resolvedOpen && Boolean(resolvedProduct)} onOpenChange={handleOpenChange}>
      {resolvedProduct && (
        <CustomizationModalContent
          key={resolvedProduct.id}
          initialAddons={initialAddons}
          initialNotes={initialNotes}
          initialQuantity={initialQuantity}
          initialVariants={initialVariants}
          locale={resolvedLocale}
          product={resolvedProduct}
          resolvedLabels={resolvedLabels}
          tenantSlug={resolvedTenantSlug}
          onClose={() => handleOpenChange(false)}
        />
      )}
    </Dialog>
  )
}
