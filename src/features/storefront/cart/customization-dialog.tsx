'use client'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontCustomizationLabels } from '../i18n'

import { cn } from 'cn'
import { MinusIcon, PlusIcon, XIcon } from 'lucide-react'
import Image from 'next/image'
import { useMemo, useState } from 'react'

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
import { IconButton } from '@/components/ui/icon-button'
import { Textarea } from '@/components/ui/textarea'
import { trackEvent } from '@/features/analytics'

import { DEFAULT_CUSTOMIZATION_LABELS, formatChromeTemplate } from '../i18n'
import { getDiscountPercentage } from '../utils/currency'
import { calculateItemSubtotal, formatCurrency, useCartActions } from './index'

export interface ProductCustomizationDialogProps {
  initialAddons?: string[]
  initialNotes?: string
  initialQuantity?: number
  initialVariants?: Record<string, string>
  onOpenChange: (open: boolean) => void
  open: boolean
  product: ProductWithVariants | null
  labels?: Partial<StorefrontCustomizationLabels>
  tenantSlug?: string
}

export function ProductCustomizationDialog(props: ProductCustomizationDialogProps) {
  const {
    initialAddons,
    initialNotes,
    initialQuantity,
    initialVariants,
    labels,
    onOpenChange,
    open,
    product,
    tenantSlug,
  } = props
  const resolvedLabels = { ...DEFAULT_CUSTOMIZATION_LABELS, ...labels }
  const { addItem } = useCartActions()

  const defaultVariants = useMemo(() => {
    const defaults: Record<string, string> = {}
    if (product?.variants) {
      for (const variant of product.variants) {
        if (variant.options && variant.options.length > 0) {
          defaults[variant.name] = variant.options[0].label
        }
      }
    }
    return defaults
  }, [product?.variants])

  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>(() => ({
    ...defaultVariants,
    ...initialVariants,
  }))
  const [selectedAddons, setSelectedAddons] = useState<string[]>(() => initialAddons ?? [])
  const [notes, setNotes] = useState(() => initialNotes ?? '')
  const [quantity, setQuantity] = useState(() => Math.max(1, initialQuantity ?? 1))

  const variantModifiers = useMemo(() => {
    return (product?.variants ?? []).map(variant => {
      const selectedLabel = selectedVariants[variant.name]
      const option = variant.options?.find(opt => opt.label === selectedLabel)
      return option?.priceModifier ?? 0
    })
  }, [product?.variants, selectedVariants])

  const activeAddons = useMemo(() => {
    return (product?.addons ?? [])
      .filter(addon => selectedAddons.includes(addon.name))
      .map(addon => ({ price: addon.price }))
  }, [product?.addons, selectedAddons])

  const unitPrice = useMemo(() => {
    return calculateItemSubtotal(product?.basePrice ?? 0, variantModifiers, activeAddons, 1)
  }, [product?.basePrice, variantModifiers, activeAddons])

  const subtotal = useMemo(() => {
    return calculateItemSubtotal(product?.basePrice ?? 0, variantModifiers, activeAddons, quantity)
  }, [product?.basePrice, variantModifiers, activeAddons, quantity])

  const discountPercentage = getDiscountPercentage(product?.basePrice, product?.originalPrice)
  const hasDiscount = discountPercentage > 0

  const handleToggleAddon = (addonName: string) => {
    setSelectedAddons(prev =>
      prev.includes(addonName) ? prev.filter(name => name !== addonName) : [...prev, addonName],
    )
  }
  const handleSubmit = (event?: { preventDefault?: () => void }) => {
    if (!product) {
      return
    }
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
    onOpenChange(false)
  }

  return (
    <Dialog open={open && Boolean(product)} onOpenChange={nextOpen => onOpenChange(nextOpen)}>
      {product && (
        <DialogContent data-slot="customization-dialog" showCloseButton={false}>
          <DialogClose
            data-slot="customization-close-button"
            render={
              <IconButton
                aria-label={resolvedLabels.closeButtonLabel}
                className="absolute top-3 right-3 z-10"
                size="close"
                tone="subtle"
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
            {/* Product Media */}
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

            {/* Product Price */}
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

            {/* Gallery previews if available */}
            {product.imageGallery && product.imageGallery.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {product.imageGallery.map(imgUrl => (
                  <Image
                    key={imgUrl}
                    className="outline-image-outline size-16 shrink-0 rounded-md object-cover outline-1 -outline-offset-1"
                    height={64}
                    src={imgUrl}
                    width={64}
                    alt={formatChromeTemplate(resolvedLabels.galleryAlt, {
                      productName: product.name,
                    })}
                  />
                ))}
              </div>
            )}

            {/* Variants */}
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

            {/* Addons */}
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

            {/* Notes */}
            <div className="border-separator flex flex-col gap-2 border-t pt-3">
              <label
                className="text-primary text-sm font-semibold"
                htmlFor="customization-notes-input"
              >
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
                <span className="text-primary w-8 text-center font-bold tabular-nums">
                  {quantity}
                </span>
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
              variant="primary"
              onClick={handleSubmit}
            >
              {resolvedLabels.addToCart}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
