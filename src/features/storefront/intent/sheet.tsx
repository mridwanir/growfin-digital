'use client'

import type { StorefrontCartLabels, StorefrontValidationLabels } from '../i18n'
import type { FulfillmentMode } from '../utils/fulfillment'
import type { WhatsAppOrderMessages } from '../utils/whatsapp-client'
import type { TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import { MinusIcon, PlusIcon, ShoppingBagIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { trackEvent } from '@/features/analytics'

import {
  formatCurrency,
  useCartActions,
  useCartItems,
  useCartStoreApi,
  useCartTotal,
} from '../cart'
import { DEFAULT_CART_LABELS } from '../i18n'
import {
  buildOrderSummaryWithLabels,
  parseFulfillmentWithLabels,
  resolveTenantWhatsAppNumber,
} from '../utils/whatsapp-client'
import { useOptionalStorefrontIntent } from './context'

export interface StorefrontIntentSheetTenant {
  brandingContent?: unknown
  fulfillmentModes?: ReadonlyArray<FulfillmentMode>
  name: string
  phone?: string | null
  slug?: string
  transactionIntent?: TransactionIntent | null
  waNumber?: string | null
}

export interface StorefrontIntentSheetProps {
  initialAddress?: string
  initialCustomerName?: string
  initialErrors?: Record<string, string>
  initialFulfillmentMode?: string
  initialPickupPreferences?: string
  initialTableNumber?: string
  labels?: Partial<StorefrontCartLabels>
  locale?: AppLocale
  onOpenChange?: (open: boolean) => void
  open?: boolean
  tenant?: StorefrontIntentSheetTenant
  validationLabels?: Partial<StorefrontValidationLabels>
  whatsappLabels?: Partial<WhatsAppOrderMessages>
}

export function StorefrontIntentSheet({
  initialAddress,
  initialCustomerName,
  initialErrors,
  initialFulfillmentMode,
  initialPickupPreferences,
  initialTableNumber,
  labels,
  onOpenChange,
  open,
  tenant,
  validationLabels,
  whatsappLabels,
}: StorefrontIntentSheetProps) {
  const intent = useOptionalStorefrontIntent()

  const resolvedOpen = open !== undefined ? open : (intent?.isSheetOpen ?? false)
  const resolvedTenant: StorefrontIntentSheetTenant = tenant ?? {
    name: intent?.tenant.name ?? '',
    brandingContent: intent?.tenant.brandingContent,
    fulfillmentModes: intent?.fulfillmentModes,
    phone: intent?.tenant.phone,
    slug: intent?.tenant.slug,
    transactionIntent: intent?.transactionIntent,
    waNumber: intent?.waNumber,
  }

  const baseCartLabels = intent?.chrome.cart ?? DEFAULT_CART_LABELS
  const resolvedLabels: StorefrontCartLabels = {
    ...baseCartLabels,
    ...labels,
    modes: {
      ...baseCartLabels.modes,
      ...labels?.modes,
    },
  }
  const resolvedValidationLabels = validationLabels ?? intent?.chrome.validation
  const resolvedWhatsappLabels = whatsappLabels ?? intent?.chrome.whatsapp

  const whatsappValid = tenant
    ? Boolean(resolveTenantWhatsAppNumber(tenant))
    : (intent?.whatsappValid ?? Boolean(resolveTenantWhatsAppNumber(resolvedTenant)))

  const items = useCartItems()
  const total = useCartTotal()
  const store = useCartStoreApi()
  const { removeItem, updateQuantity } = useCartActions()

  const availableModes = useMemo(() => {
    if (resolvedTenant.fulfillmentModes && resolvedTenant.fulfillmentModes.length > 0) {
      return resolvedTenant.fulfillmentModes
    }
    return ['DINE_IN', 'TAKEAWAY', 'PICKUP', 'DELIVERY'] as const
  }, [resolvedTenant.fulfillmentModes])

  const [fulfillmentMode, setFulfillmentMode] = useState<string>(
    () => initialFulfillmentMode ?? availableModes[0] ?? 'DINE_IN',
  )
  const activeMode = availableModes.includes(fulfillmentMode as FulfillmentMode)
    ? fulfillmentMode
    : (availableModes[0] ?? 'DINE_IN')

  const [customerName, setCustomerName] = useState(() => initialCustomerName ?? '')
  const [tableNumber, setTableNumber] = useState(() => initialTableNumber ?? '')
  const [pickupPreferences, setPickupPreferences] = useState(() => initialPickupPreferences ?? '')
  const [address, setAddress] = useState(() => initialAddress ?? '')
  const [errors, setErrors] = useState<Record<string, string>>(() => initialErrors ?? {})

  const wasOpenRef = useRef(false)
  useEffect(() => {
    if (resolvedOpen && !wasOpenRef.current && items.length > 0) {
      trackEvent('checkout_start', undefined, resolvedTenant.slug)
    }
    wasOpenRef.current = resolvedOpen
  }, [resolvedOpen, items.length, resolvedTenant.slug])

  const handleOpenChange = (nextOpen: boolean) => {
    if (onOpenChange) {
      onOpenChange(nextOpen)
    } else {
      intent?.setSheetOpen(nextOpen)
    }
  }

  const handleIncrement = (itemKey: string, fallbackQty: number) => {
    const currentItem = store
      .getState()
      .items.find(i => (i.hash && i.hash === itemKey) || i.id === itemKey)
    const currentQty = currentItem?.quantity ?? fallbackQty
    updateQuantity(itemKey, currentQty + 1)
  }

  const handleDecrement = (itemKey: string, fallbackQty: number) => {
    const currentItem = store
      .getState()
      .items.find(i => (i.hash && i.hash === itemKey) || i.id === itemKey)
    const currentQty = currentItem?.quantity ?? fallbackQty
    updateQuantity(itemKey, currentQty - 1)
  }

  const handleCheckout = (event?: { preventDefault?: () => void }) => {
    event?.preventDefault?.()
    if (!whatsappValid) {
      return
    }

    let fulfillmentPayload: unknown
    switch (activeMode) {
      case 'DINE_IN':
        fulfillmentPayload = { customerName, mode: 'DINE_IN', tableNumber }
        break
      case 'TAKEAWAY':
        fulfillmentPayload = {
          customerName,
          mode: 'TAKEAWAY',
          ...(pickupPreferences.trim() ? { pickupPreferences: pickupPreferences.trim() } : {}),
        }
        break
      case 'PICKUP':
        fulfillmentPayload = {
          customerName,
          mode: 'PICKUP',
          ...(pickupPreferences.trim() ? { pickupPreferences: pickupPreferences.trim() } : {}),
        }
        break
      case 'DELIVERY':
        fulfillmentPayload = { address, customerName, mode: 'DELIVERY' }
        break
      default:
        fulfillmentPayload = { customerName, mode: activeMode }
    }

    const parseResult = parseFulfillmentWithLabels(fulfillmentPayload, resolvedValidationLabels)
    if (!parseResult.success) {
      const fieldErrors: Record<string, string> = {}
      for (const issue of parseResult.error.issues) {
        const field = issue.path[0] as string
        if (field && !fieldErrors[field]) {
          fieldErrors[field] = issue.message
        }
      }
      setErrors(fieldErrors)
      return
    }

    setErrors({})
    const { waUrl } = buildOrderSummaryWithLabels({
      cartItems: items,
      fulfillment: parseResult.data,
      messages: resolvedWhatsappLabels,
      tenant: resolvedTenant,
    })
    trackEvent(
      'checkout_complete',
      {
        fulfillmentMode: parseResult.data.mode,
        itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
        transactionIntent: resolvedTenant.transactionIntent ?? 'direct_order',
        items: items.slice(0, 100).map(item => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      },
      resolvedTenant.slug,
    )

    if (typeof window !== 'undefined' && window.open) {
      window.open(waUrl, '_blank')
    }
  }

  return (
    <Sheet open={resolvedOpen} onOpenChange={handleOpenChange}>
      <SheetContent
        className="w-full max-w-md sm:max-w-md"
        data-slot="cart-drawer"
        showCloseButton={false}
        side="right"
      >
        <SheetClose
          data-slot="cart-close-button"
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
        </SheetClose>

        <SheetHeader className="border-separator border-b">
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBagIcon className="text-accent-text size-5" />
            <span>{resolvedLabels.title}</span>
          </SheetTitle>
        </SheetHeader>

        {items.length === 0 ? (
          <SheetBody
            className="flex flex-1 flex-col items-center justify-center p-8 text-center"
            data-slot="cart-empty-state"
          >
            <div className="bg-sunken text-secondary mb-4 flex size-20 items-center justify-center rounded-full">
              <ShoppingBagIcon className="size-10 opacity-60" />
            </div>
            <h3 className="text-primary text-lg font-bold">{resolvedLabels.emptyTitle}</h3>
            <p className="text-secondary mt-2 max-w-xs text-sm leading-relaxed">
              {resolvedLabels.emptyDescription}
            </p>
            <Button
              className="mt-6"
              data-slot="cart-empty-close"
              type="button"
              variant="primary"
              onClick={() => handleOpenChange(false)}
            >
              {resolvedLabels.emptyCta}
            </Button>
          </SheetBody>
        ) : (
          <>
            <SheetBody className="flex flex-col gap-4">
              <div className="flex flex-col gap-3">
                {items.map(item => {
                  const itemKey = item.hash || item.id
                  return (
                    <div
                      key={itemKey}
                      className="border-subtle bg-card shadow-raised flex flex-col gap-2 rounded-md border p-3.5"
                      data-slot="cart-item-row"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="text-primary text-sm leading-snug font-semibold">
                          {item.name}
                        </div>
                        <button
                          aria-label={resolvedLabels.removeItemLabel}
                          className="text-secondary hover:text-danger-text focus-visible:outline-focus rounded-xs p-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                          data-slot="cart-item-remove"
                          type="button"
                          onClick={() => removeItem(itemKey)}
                        >
                          <Trash2Icon className="size-4" />
                        </button>
                      </div>

                      {item.selectedVariants && Object.keys(item.selectedVariants).length > 0 && (
                        <div className="text-secondary flex flex-col gap-0.5 text-xs">
                          {Object.entries(item.selectedVariants).map(([varName, optLabel]) => (
                            <div key={varName}>{`${varName}: ${optLabel}`}</div>
                          ))}
                        </div>
                      )}

                      {item.selectedAddons && item.selectedAddons.length > 0 && (
                        <div className="text-secondary flex flex-col gap-0.5 text-xs">
                          {item.selectedAddons.map(addon => (
                            <div key={addon}>{addon}</div>
                          ))}
                        </div>
                      )}

                      {item.notes && (
                        <div className="text-secondary text-xs italic">{item.notes}</div>
                      )}

                      <div className="border-separator flex items-center justify-between border-t pt-2">
                        <div
                          className="flex items-center gap-2"
                          data-slot="cart-item-quantity-stepper"
                        >
                          <button
                            aria-label={resolvedLabels.decreaseQuantityLabel}
                            className="border-control bg-card text-primary hover:bg-sunken hover:border-control-hover focus-visible:outline-focus flex size-7 items-center justify-center rounded-sm border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                            data-slot="cart-item-decrement"
                            type="button"
                            onClick={() => handleDecrement(itemKey, item.quantity)}
                          >
                            <MinusIcon className="size-3" />
                          </button>
                          <span className="text-primary w-6 text-center text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            aria-label={resolvedLabels.increaseQuantityLabel}
                            className="border-control bg-card text-primary hover:bg-sunken hover:border-control-hover focus-visible:outline-focus flex size-7 items-center justify-center rounded-sm border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                            data-slot="cart-item-increment"
                            type="button"
                            onClick={() => handleIncrement(itemKey, item.quantity)}
                          >
                            <PlusIcon className="size-3" />
                          </button>
                        </div>
                        <div className="text-primary text-sm font-bold tabular-nums">
                          {formatCurrency(item.subtotal)}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="border-separator flex flex-col gap-3 border-t pt-4">
                <div className="flex flex-col gap-1.5" data-slot="cart-fulfillment-mode-selector">
                  <label className="text-primary text-xs font-semibold">
                    {resolvedLabels.fulfillmentModeLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {availableModes.map(mode => {
                      const isSelected = activeMode === mode
                      const modeLabel =
                        mode === 'DINE_IN'
                          ? resolvedLabels.modes.DINE_IN
                          : mode === 'TAKEAWAY'
                            ? resolvedLabels.modes.TAKEAWAY
                            : mode === 'PICKUP'
                              ? resolvedLabels.modes.PICKUP
                              : resolvedLabels.modes.DELIVERY
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setFulfillmentMode(mode)
                            setErrors({})
                          }}
                          className={cn(
                            'focus-visible:outline-focus rounded-md border px-3 py-2 text-center text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
                            isSelected
                              ? 'border-accent-solid bg-accent-solid text-on-accent font-semibold'
                              : 'border-control bg-card text-primary hover:bg-sunken hover:border-control-hover',
                          )}
                        >
                          {modeLabel}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    className="text-primary text-xs font-semibold"
                    htmlFor="cart-customer-name"
                  >
                    {resolvedLabels.customerNameLabel} <span className="text-danger-text">*</span>
                  </label>
                  <Input
                    aria-describedby={errors.customerName ? 'cart-customer-name-error' : undefined}
                    aria-invalid={Boolean(errors.customerName)}
                    id="cart-customer-name"
                    placeholder={resolvedLabels.customerNamePlaceholder}
                    value={customerName}
                    onChange={e => {
                      setCustomerName(e.target.value)
                      if (errors.customerName) {
                        setErrors(prev => {
                          const next = { ...prev }
                          delete next.customerName
                          return next
                        })
                      }
                    }}
                  />
                  <FieldError id="cart-customer-name-error">{errors.customerName}</FieldError>
                </div>

                {activeMode === 'DINE_IN' && (
                  <div className="flex flex-col gap-1">
                    <label
                      className="text-primary text-xs font-semibold"
                      htmlFor="cart-table-number"
                    >
                      {resolvedLabels.tableNumberLabel} <span className="text-danger-text">*</span>
                    </label>
                    <Input
                      aria-describedby={errors.tableNumber ? 'cart-table-number-error' : undefined}
                      aria-invalid={Boolean(errors.tableNumber)}
                      id="cart-table-number"
                      placeholder={resolvedLabels.tableNumberPlaceholder}
                      value={tableNumber}
                      onChange={e => {
                        setTableNumber(e.target.value)
                        if (errors.tableNumber) {
                          setErrors(prev => {
                            const next = { ...prev }
                            delete next.tableNumber
                            return next
                          })
                        }
                      }}
                    />
                    <FieldError id="cart-table-number-error">{errors.tableNumber}</FieldError>
                  </div>
                )}

                {(activeMode === 'TAKEAWAY' || activeMode === 'PICKUP') && (
                  <div className="flex flex-col gap-1">
                    <label
                      className="text-primary text-xs font-semibold"
                      htmlFor="cart-pickup-preferences"
                    >
                      {resolvedLabels.pickupPreferencesLabel}{' '}
                      <span className="text-secondary font-normal">
                        {resolvedLabels.optionalBadge}
                      </span>
                    </label>
                    <Input
                      id="cart-pickup-preferences"
                      placeholder={resolvedLabels.pickupPreferencesPlaceholder}
                      value={pickupPreferences}
                      onChange={e => setPickupPreferences(e.target.value)}
                    />
                  </div>
                )}

                {activeMode === 'DELIVERY' && (
                  <div className="flex flex-col gap-1">
                    <label
                      className="text-primary text-xs font-semibold"
                      htmlFor="cart-delivery-address"
                    >
                      {resolvedLabels.deliveryAddressLabel}{' '}
                      <span className="text-danger-text">*</span>
                    </label>
                    <Textarea
                      aria-describedby={errors.address ? 'cart-delivery-address-error' : undefined}
                      aria-invalid={Boolean(errors.address)}
                      id="cart-delivery-address"
                      placeholder={resolvedLabels.deliveryAddressPlaceholder}
                      value={address}
                      onChange={e => {
                        setAddress(e.target.value)
                        if (errors.address) {
                          setErrors(prev => {
                            const next = { ...prev }
                            delete next.address
                            return next
                          })
                        }
                      }}
                    />
                    <FieldError id="cart-delivery-address-error">{errors.address}</FieldError>
                  </div>
                )}
              </div>
            </SheetBody>

            <SheetFooter className="border-separator gap-3 border-t">
              <div className="flex items-center justify-between text-base">
                <span className="text-primary font-semibold">{resolvedLabels.orderTotalLabel}</span>
                <span
                  className="text-primary text-lg font-bold tabular-nums"
                  data-slot="cart-subtotal"
                >
                  {formatCurrency(total)}
                </span>
              </div>

              {!whatsappValid && (
                <div
                  className="border-warning-border bg-warning-subtle text-warning-text rounded-md border px-3 py-2 text-xs leading-relaxed"
                  data-slot="intent-invalid-whatsapp-notice"
                  role="status"
                >
                  {resolvedLabels.invalidWhatsAppNotice}
                </div>
              )}

              <Button
                className="w-full"
                data-slot="cart-checkout-button"
                disabled={!whatsappValid}
                size="lg"
                type="button"
                variant="primary"
                onClick={handleCheckout}
              >
                {resolvedLabels.checkoutButton}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
