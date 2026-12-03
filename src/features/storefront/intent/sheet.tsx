'use client'

import type {
  StorefrontCartLabels,
  StorefrontChromeLabels,
  StorefrontIntakeLabels,
  StorefrontIntentChromeLabels,
  StorefrontValidationLabels,
  StorefrontWhatsAppIntentsLabels,
} from '../i18n'
import type { FulfillmentMode } from '../utils/fulfillment'
import type { WhatsAppOrderMessages } from '../utils/whatsapp-client'
import type { TransactionIntentAdapter } from './adapter'
import type { TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import { MinusIcon, PlusIcon, ShoppingBagIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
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
import { pickStorefrontIntentChrome } from '../i18n'
import { resolveTenantWhatsAppNumber } from '../utils/whatsapp-client'
import { getTransactionIntentAdapter } from './adapter'
import { useOptionalStorefrontIntent } from './context'

export interface StorefrontIntentSheetTenant {
  brandingContent?: unknown
  defaultLocale?: AppLocale | string | null
  fulfillmentModes?: ReadonlyArray<FulfillmentMode>
  name: string
  phone?: string | null
  slug?: string
  transactionIntent?: TransactionIntent | null
  waNumber?: string | null
}

export interface StorefrontIntentSheetProps {
  chrome?: StorefrontIntentChromeLabels | StorefrontChromeLabels
  initialAddress?: string
  initialCheckInOrDate?: string
  initialCompanyOrProject?: string
  initialCustomerName?: string
  initialErrors?: Record<string, string>
  initialFulfillmentMode?: string
  initialGuestCount?: string
  initialNotes?: string
  initialPickupPreferences?: string
  initialPreferredDate?: string
  initialPreferredTime?: string
  initialTableNumber?: string
  intakeLabels?: Partial<StorefrontIntakeLabels>
  labels?: Partial<StorefrontCartLabels>
  locale?: AppLocale
  onOpenChange?: (open: boolean) => void
  open?: boolean
  tenant?: StorefrontIntentSheetTenant
  validationLabels?: Partial<StorefrontValidationLabels>
  whatsappIntentsLabels?: Partial<StorefrontWhatsAppIntentsLabels>
  whatsappLabels?: Partial<WhatsAppOrderMessages>
}

interface DirectOrderIntakeFieldsProps {
  activeMode: string
  address: string
  availableModes: ReadonlyArray<FulfillmentMode>
  clearFieldError: (field: string) => void
  errors: Record<string, string>
  onAddressChange: (value: string) => void
  onModeChange: (mode: FulfillmentMode) => void
  onPickupPreferencesChange: (value: string) => void
  onTableNumberChange: (value: string) => void
  pickupPreferences: string
  resolvedLabels: StorefrontCartLabels
  tableNumber: string
}

function DirectOrderIntakeFields({
  activeMode,
  address,
  availableModes,
  clearFieldError,
  errors,
  onAddressChange,
  onModeChange,
  onPickupPreferencesChange,
  onTableNumberChange,
  pickupPreferences,
  resolvedLabels,
  tableNumber,
}: DirectOrderIntakeFieldsProps) {
  return (
    <>
      <div className="flex flex-col gap-1.5" data-slot="cart-fulfillment-mode-selector">
        <label className="text-primary text-xs font-semibold">
          {resolvedLabels.fulfillmentModeLabel}
        </label>
        <div className="grid grid-cols-2 gap-2">
          {availableModes.map(mode => {
            const isSelected = activeMode === mode
            const modeLabel = resolvedLabels.modes[mode]
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onModeChange(mode)}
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

      {activeMode === 'DINE_IN' && (
        <div className="flex flex-col gap-1">
          <label className="text-primary text-xs font-semibold" htmlFor="cart-table-number">
            {resolvedLabels.tableNumberLabel} <span className="text-danger-text">*</span>
          </label>
          <Input
            aria-describedby={errors.tableNumber ? 'cart-table-number-error' : undefined}
            aria-invalid={Boolean(errors.tableNumber)}
            id="cart-table-number"
            placeholder={resolvedLabels.tableNumberPlaceholder}
            value={tableNumber}
            onChange={e => {
              onTableNumberChange(e.target.value)
              clearFieldError('tableNumber')
            }}
          />
          <FieldError id="cart-table-number-error">{errors.tableNumber}</FieldError>
        </div>
      )}

      {(activeMode === 'TAKEAWAY' || activeMode === 'PICKUP') && (
        <div className="flex flex-col gap-1">
          <label className="text-primary text-xs font-semibold" htmlFor="cart-pickup-preferences">
            {resolvedLabels.pickupPreferencesLabel}{' '}
            <span className="text-secondary font-normal">{resolvedLabels.optionalBadge}</span>
          </label>
          <Input
            id="cart-pickup-preferences"
            placeholder={resolvedLabels.pickupPreferencesPlaceholder}
            value={pickupPreferences}
            onChange={e => onPickupPreferencesChange(e.target.value)}
          />
        </div>
      )}

      {activeMode === 'DELIVERY' && (
        <div className="flex flex-col gap-1">
          <label className="text-primary text-xs font-semibold" htmlFor="cart-delivery-address">
            {resolvedLabels.deliveryAddressLabel} <span className="text-danger-text">*</span>
          </label>
          <Textarea
            aria-describedby={errors.address ? 'cart-delivery-address-error' : undefined}
            aria-invalid={Boolean(errors.address)}
            id="cart-delivery-address"
            placeholder={resolvedLabels.deliveryAddressPlaceholder}
            value={address}
            onChange={e => {
              onAddressChange(e.target.value)
              clearFieldError('address')
            }}
          />
          <FieldError id="cart-delivery-address-error">{errors.address}</FieldError>
        </div>
      )}
    </>
  )
}

interface AppointmentBookingFieldsProps {
  clearFieldError: (field: string) => void
  errors: Record<string, string>
  notes: string
  onNotesChange: (value: string) => void
  onPreferredDateChange: (value: string) => void
  onPreferredTimeChange: (value: string) => void
  optionalBadge: string
  preferredDate: string
  preferredTime: string
  resolvedIntakeLabels: StorefrontIntakeLabels
}

function AppointmentBookingFields({
  clearFieldError,
  errors,
  notes,
  onNotesChange,
  onPreferredDateChange,
  onPreferredTimeChange,
  optionalBadge,
  preferredDate,
  preferredTime,
  resolvedIntakeLabels,
}: AppointmentBookingFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label className="text-primary text-xs font-semibold" htmlFor="intent-preferred-date">
            {resolvedIntakeLabels.preferredDateLabel} <span className="text-danger-text">*</span>
          </label>
          <Input
            aria-describedby={errors.preferredDate ? 'intent-preferred-date-error' : undefined}
            aria-invalid={Boolean(errors.preferredDate)}
            id="intent-preferred-date"
            type="date"
            value={preferredDate}
            onChange={e => {
              onPreferredDateChange(e.target.value)
              clearFieldError('preferredDate')
            }}
          />
          <FieldError id="intent-preferred-date-error">{errors.preferredDate}</FieldError>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-primary text-xs font-semibold" htmlFor="intent-preferred-time">
            {resolvedIntakeLabels.preferredTimeLabel} <span className="text-danger-text">*</span>
          </label>
          <Input
            aria-describedby={errors.preferredTime ? 'intent-preferred-time-error' : undefined}
            aria-invalid={Boolean(errors.preferredTime)}
            id="intent-preferred-time"
            type="time"
            value={preferredTime}
            onChange={e => {
              onPreferredTimeChange(e.target.value)
              clearFieldError('preferredTime')
            }}
          />
          <FieldError id="intent-preferred-time-error">{errors.preferredTime}</FieldError>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-primary text-xs font-semibold" htmlFor="intent-booking-notes">
          {resolvedIntakeLabels.notesLabel}{' '}
          <span className="text-secondary font-normal">{optionalBadge}</span>
        </label>
        <Textarea
          id="intent-booking-notes"
          placeholder={resolvedIntakeLabels.notesPlaceholder}
          value={notes}
          onChange={e => onNotesChange(e.target.value)}
        />
      </div>
    </>
  )
}

interface InquiryQuoteFieldsProps {
  clearFieldError: (field: string) => void
  companyOrProject: string
  errors: Record<string, string>
  notes: string
  onCompanyOrProjectChange: (value: string) => void
  onNotesChange: (value: string) => void
  optionalBadge: string
  resolvedIntakeLabels: StorefrontIntakeLabels
}

function InquiryQuoteFields({
  clearFieldError,
  companyOrProject,
  errors,
  notes,
  onCompanyOrProjectChange,
  onNotesChange,
  optionalBadge,
  resolvedIntakeLabels,
}: InquiryQuoteFieldsProps) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <label className="text-primary text-xs font-semibold" htmlFor="intent-company-project">
          {resolvedIntakeLabels.companyOrProjectLabel} <span className="text-danger-text">*</span>
        </label>
        <Input
          aria-describedby={errors.companyOrProject ? 'intent-company-project-error' : undefined}
          aria-invalid={Boolean(errors.companyOrProject)}
          id="intent-company-project"
          placeholder={resolvedIntakeLabels.companyOrProjectPlaceholder}
          value={companyOrProject}
          onChange={e => {
            onCompanyOrProjectChange(e.target.value)
            clearFieldError('companyOrProject')
          }}
        />
        <FieldError id="intent-company-project-error">{errors.companyOrProject}</FieldError>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-primary text-xs font-semibold" htmlFor="intent-inquiry-notes">
          {resolvedIntakeLabels.notesLabel}{' '}
          <span className="text-secondary font-normal">{optionalBadge}</span>
        </label>
        <Textarea
          id="intent-inquiry-notes"
          placeholder={resolvedIntakeLabels.notesPlaceholder}
          value={notes}
          onChange={e => onNotesChange(e.target.value)}
        />
      </div>
    </>
  )
}

interface ReservationFieldsProps {
  checkInOrDate: string
  clearFieldError: (field: string) => void
  errors: Record<string, string>
  guestCount: string
  notes: string
  onCheckInOrDateChange: (value: string) => void
  onGuestCountChange: (value: string) => void
  onNotesChange: (value: string) => void
  optionalBadge: string
  resolvedIntakeLabels: StorefrontIntakeLabels
}

function ReservationFields({
  checkInOrDate,
  clearFieldError,
  errors,
  guestCount,
  notes,
  onCheckInOrDateChange,
  onGuestCountChange,
  onNotesChange,
  optionalBadge,
  resolvedIntakeLabels,
}: ReservationFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label className="text-primary text-xs font-semibold" htmlFor="intent-checkin-date">
            {resolvedIntakeLabels.checkInOrDateLabel} <span className="text-danger-text">*</span>
          </label>
          <Input
            aria-describedby={errors.checkInOrDate ? 'intent-checkin-date-error' : undefined}
            aria-invalid={Boolean(errors.checkInOrDate)}
            id="intent-checkin-date"
            placeholder={resolvedIntakeLabels.checkInOrDatePlaceholder}
            value={checkInOrDate}
            onChange={e => {
              onCheckInOrDateChange(e.target.value)
              clearFieldError('checkInOrDate')
            }}
          />
          <FieldError id="intent-checkin-date-error">{errors.checkInOrDate}</FieldError>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-primary text-xs font-semibold" htmlFor="intent-guest-count">
            {resolvedIntakeLabels.guestCountLabel} <span className="text-danger-text">*</span>
          </label>
          <Input
            aria-describedby={errors.guestCount ? 'intent-guest-count-error' : undefined}
            aria-invalid={Boolean(errors.guestCount)}
            id="intent-guest-count"
            min={1}
            placeholder={resolvedIntakeLabels.guestCountPlaceholder}
            type="number"
            value={guestCount}
            onChange={e => {
              onGuestCountChange(e.target.value)
              clearFieldError('guestCount')
            }}
          />
          <FieldError id="intent-guest-count-error">{errors.guestCount}</FieldError>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-primary text-xs font-semibold" htmlFor="intent-reservation-notes">
          {resolvedIntakeLabels.notesLabel}{' '}
          <span className="text-secondary font-normal">{optionalBadge}</span>
        </label>
        <Textarea
          id="intent-reservation-notes"
          placeholder={resolvedIntakeLabels.notesPlaceholder}
          value={notes}
          onChange={e => onNotesChange(e.target.value)}
        />
      </div>
    </>
  )
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasNonEmptyStringKeys<const K extends string>(
  value: unknown,
  keys: readonly K[],
): value is Record<K, string> {
  if (!isPlainRecord(value)) {
    return false
  }
  return keys.every(key => typeof value[key] === 'string' && value[key].length > 0)
}

const CART_MODE_KEYS = ['DELIVERY', 'DINE_IN', 'PICKUP', 'TAKEAWAY'] as const

const CART_LABEL_KEYS = [
  'checkoutButton',
  'closeButtonLabel',
  'customerNameLabel',
  'customerNamePlaceholder',
  'decreaseQuantityLabel',
  'deliveryAddressLabel',
  'deliveryAddressPlaceholder',
  'emptyCta',
  'emptyDescription',
  'emptyTitle',
  'fulfillmentModeLabel',
  'increaseQuantityLabel',
  'invalidWhatsAppNotice',
  'optionalBadge',
  'orderTotalLabel',
  'pickupPreferencesLabel',
  'pickupPreferencesPlaceholder',
  'removeItemLabel',
  'tableNumberLabel',
  'tableNumberPlaceholder',
  'title',
] as const

const INTAKE_LABEL_KEYS = [
  'checkInOrDateLabel',
  'checkInOrDatePlaceholder',
  'companyOrProjectLabel',
  'companyOrProjectPlaceholder',
  'guestCountLabel',
  'guestCountPlaceholder',
  'notesLabel',
  'notesPlaceholder',
  'preferredDateLabel',
  'preferredTimeLabel',
] as const

const VALIDATION_LABEL_KEYS = [
  'addressMinLength',
  'checkInOrDateRequired',
  'companyOrProjectRequired',
  'customerNameRequired',
  'guestCountMin',
  'preferredDateRequired',
  'preferredTimeRequired',
  'tableNumberRequired',
] as const

const WHATSAPP_LABEL_KEYS = [
  'addonsLabel',
  'addressLabel',
  'customerHeading',
  'customerNameLabel',
  'greeting',
  'modeLabel',
  'notesLabel',
  'preferencesLabel',
  'subtotalLabel',
  'tableNumberLabel',
  'totalLabel',
  'variantsLabel',
] as const

const WHATSAPP_APPOINTMENT_KEYS = [
  'detailsHeading',
  'greeting',
  'notesLabel',
  'preferredDateLabel',
  'preferredTimeLabel',
] as const

const WHATSAPP_INQUIRY_KEYS = [
  'companyOrProjectLabel',
  'detailsHeading',
  'greeting',
  'notesLabel',
] as const

const WHATSAPP_RESERVATION_KEYS = [
  'checkInOrDateLabel',
  'detailsHeading',
  'greeting',
  'guestCountLabel',
  'notesLabel',
] as const

function isCompleteCartLabels(value: unknown): value is StorefrontCartLabels {
  if (!isPlainRecord(value)) {
    return false
  }
  return (
    hasNonEmptyStringKeys(value.modes, CART_MODE_KEYS) &&
    hasNonEmptyStringKeys(value, CART_LABEL_KEYS)
  )
}

function isCompleteIntakeLabels(value: unknown): value is StorefrontIntakeLabels {
  return hasNonEmptyStringKeys(value, INTAKE_LABEL_KEYS)
}

function isCompleteValidationLabels(value: unknown): value is StorefrontValidationLabels {
  return hasNonEmptyStringKeys(value, VALIDATION_LABEL_KEYS)
}

function isCompleteWhatsAppLabels(value: unknown): value is WhatsAppOrderMessages {
  if (!isPlainRecord(value)) {
    return false
  }
  return (
    hasNonEmptyStringKeys(value.modes, CART_MODE_KEYS) &&
    hasNonEmptyStringKeys(value, WHATSAPP_LABEL_KEYS)
  )
}

function isCompleteWhatsAppIntentsLabels(value: unknown): value is StorefrontWhatsAppIntentsLabels {
  if (!isPlainRecord(value)) {
    return false
  }
  return (
    hasNonEmptyStringKeys(value.appointment_booking, WHATSAPP_APPOINTMENT_KEYS) &&
    hasNonEmptyStringKeys(value.inquiry_quote, WHATSAPP_INQUIRY_KEYS) &&
    hasNonEmptyStringKeys(value.reservation, WHATSAPP_RESERVATION_KEYS)
  )
}

function resolveSheetLabelBundle({
  adapter,
  baseChrome,
  intakeLabels,
  labels,
  validationLabels,
  whatsappIntentsLabels,
  whatsappLabels,
}: {
  adapter: TransactionIntentAdapter
  baseChrome: StorefrontIntentChromeLabels | null
  intakeLabels?: Partial<StorefrontIntakeLabels>
  labels?: Partial<StorefrontCartLabels>
  validationLabels?: Partial<StorefrontValidationLabels>
  whatsappIntentsLabels?: Partial<StorefrontWhatsAppIntentsLabels>
  whatsappLabels?: Partial<WhatsAppOrderMessages>
}) {
  if (!baseChrome) {
    if (
      !isCompleteCartLabels(labels) ||
      !isCompleteIntakeLabels(intakeLabels) ||
      !isCompleteValidationLabels(validationLabels) ||
      !isCompleteWhatsAppLabels(whatsappLabels) ||
      !isCompleteWhatsAppIntentsLabels(whatsappIntentsLabels)
    ) {
      throw new Error(
        'StorefrontIntent.Sheet requires StorefrontIntent.Root or explicit chrome/label props',
      )
    }
    return {
      resolvedIntakeLabels: intakeLabels,
      resolvedLabels: labels,
      resolvedValidationLabels: validationLabels,
      resolvedWhatsappIntentsLabels: whatsappIntentsLabels,
      resolvedWhatsappLabels: whatsappLabels,
    }
  }

  const sheetCopy = adapter.getSheetCopy(baseChrome)
  const baseCartLabels = baseChrome.cart
  return {
    resolvedIntakeLabels: { ...baseChrome.intake, ...intakeLabels },
    resolvedValidationLabels: { ...baseChrome.validation, ...validationLabels },
    resolvedLabels: {
      ...baseCartLabels,
      checkoutButton: sheetCopy.submitButton,
      emptyCta: sheetCopy.emptyCta,
      emptyDescription: sheetCopy.emptyDescription,
      emptyTitle: sheetCopy.emptyTitle,
      title: sheetCopy.sheetTitle,
      ...labels,
      modes: {
        ...baseCartLabels.modes,
        ...labels?.modes,
      },
    },
    resolvedWhatsappIntentsLabels: {
      appointment_booking: {
        ...baseChrome.whatsappIntents.appointment_booking,
        ...whatsappIntentsLabels?.appointment_booking,
      },
      inquiry_quote: {
        ...baseChrome.whatsappIntents.inquiry_quote,
        ...whatsappIntentsLabels?.inquiry_quote,
      },
      reservation: {
        ...baseChrome.whatsappIntents.reservation,
        ...whatsappIntentsLabels?.reservation,
      },
    },
    resolvedWhatsappLabels: {
      ...baseChrome.whatsapp,
      ...whatsappLabels,
      modes: { ...baseChrome.whatsapp.modes, ...whatsappLabels?.modes },
    },
  }
}

export function StorefrontIntentSheet({
  chrome,
  initialAddress,
  initialCheckInOrDate,
  initialCompanyOrProject,
  initialCustomerName,
  initialErrors,
  initialFulfillmentMode,
  initialGuestCount,
  initialNotes,
  initialPickupPreferences,
  initialPreferredDate,
  initialPreferredTime,
  initialTableNumber,
  intakeLabels,
  labels,
  locale,
  onOpenChange,
  open,
  tenant,
  validationLabels,
  whatsappIntentsLabels,
  whatsappLabels,
}: StorefrontIntentSheetProps) {
  const intent = useOptionalStorefrontIntent()

  const resolvedOpen = open !== undefined ? open : (intent?.isSheetOpen ?? false)
  const resolvedTenant: StorefrontIntentSheetTenant = tenant ?? {
    name: intent?.tenant.name ?? '',
    brandingContent: intent?.tenant.brandingContent,
    defaultLocale: intent?.tenant.defaultLocale,
    fulfillmentModes: intent?.fulfillmentModes,
    phone: intent?.tenant.phone,
    slug: intent?.tenant.slug,
    transactionIntent: intent?.transactionIntent,
    waNumber: intent?.waNumber,
  }

  const baseChrome = useMemo(
    () => (chrome ? pickStorefrontIntentChrome(chrome) : (intent?.chrome ?? null)),
    [chrome, intent?.chrome],
  )

  const transactionIntent: TransactionIntent = resolvedTenant.transactionIntent ?? 'direct_order'
  const adapter = useMemo(
    () =>
      intent && intent.transactionIntent === transactionIntent
        ? intent.adapter
        : getTransactionIntentAdapter(transactionIntent),
    [intent, transactionIntent],
  )

  const {
    resolvedIntakeLabels,
    resolvedLabels,
    resolvedValidationLabels,
    resolvedWhatsappIntentsLabels,
    resolvedWhatsappLabels,
  } = resolveSheetLabelBundle({
    adapter,
    baseChrome,
    intakeLabels,
    labels,
    validationLabels,
    whatsappIntentsLabels,
    whatsappLabels,
  })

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
  const [preferredDate, setPreferredDate] = useState(() => initialPreferredDate ?? '')
  const [preferredTime, setPreferredTime] = useState(() => initialPreferredTime ?? '')
  const [companyOrProject, setCompanyOrProject] = useState(() => initialCompanyOrProject ?? '')
  const [checkInOrDate, setCheckInOrDate] = useState(() => initialCheckInOrDate ?? '')
  const [guestCount, setGuestCount] = useState(() => initialGuestCount ?? '')
  const [notes, setNotes] = useState(() => initialNotes ?? '')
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

  const clearFieldError = (field: string) => {
    if (errors[field]) {
      setErrors(prev => {
        const next = { ...prev }
        delete next[field]
        return next
      })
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

  const buildIntakePayload = (): unknown => {
    switch (transactionIntent) {
      case 'appointment_booking':
        return {
          customerName,
          preferredDate,
          preferredTime,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }
      case 'inquiry_quote':
        return {
          companyOrProject,
          customerName,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }
      case 'reservation':
        return {
          checkInOrDate,
          customerName,
          guestCount,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }
      case 'direct_order':
      default:
        switch (activeMode) {
          case 'DINE_IN':
            return { customerName, mode: 'DINE_IN', tableNumber }
          case 'TAKEAWAY':
          case 'PICKUP':
            return {
              customerName,
              mode: activeMode,
              ...(pickupPreferences.trim() ? { pickupPreferences: pickupPreferences.trim() } : {}),
            }
          case 'DELIVERY':
            return { address, customerName, mode: 'DELIVERY' }
          default:
            return { customerName, mode: activeMode }
        }
    }
  }

  const handleCheckout = (event?: { preventDefault?: () => void }) => {
    event?.preventDefault?.()
    if (!whatsappValid) {
      return
    }
    const resolvedLocale =
      locale ??
      intent?.locale ??
      (resolvedTenant.defaultLocale === 'en'
        ? 'en'
        : resolvedTenant.defaultLocale === 'id'
          ? 'id'
          : undefined)
    const result = adapter.submit({
      cartItems: items,
      intake: buildIntakePayload(),
      locale: resolvedLocale,
      tenant: resolvedTenant,
      validationLabels: resolvedValidationLabels,
      whatsappIntents: resolvedWhatsappIntentsLabels,
      whatsappLabels: resolvedWhatsappLabels,
    })

    if (!result.success) {
      setErrors(result.fieldErrors)
      return
    }

    setErrors({})
    trackEvent('checkout_complete', { ...result.analyticsMetadata }, resolvedTenant.slug)

    if (typeof window !== 'undefined' && window.open) {
      window.open(result.waUrl, '_blank')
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
            <Button
              aria-label={resolvedLabels.closeButtonLabel}
              className="text-secondary hover:text-primary absolute top-3 right-3 z-10 size-9 rounded-full after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2"
              size="icon-sm"
              variant="ghost"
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
              variant="default"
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
                      clearFieldError('customerName')
                    }}
                  />
                  <FieldError id="cart-customer-name-error">{errors.customerName}</FieldError>
                </div>

                {transactionIntent === 'direct_order' && (
                  <DirectOrderIntakeFields
                    activeMode={activeMode}
                    address={address}
                    availableModes={availableModes}
                    clearFieldError={clearFieldError}
                    errors={errors}
                    pickupPreferences={pickupPreferences}
                    resolvedLabels={resolvedLabels}
                    tableNumber={tableNumber}
                    onAddressChange={setAddress}
                    onModeChange={mode => {
                      setFulfillmentMode(mode)
                      setErrors({})
                    }}
                    onPickupPreferencesChange={setPickupPreferences}
                    onTableNumberChange={setTableNumber}
                  />
                )}

                {transactionIntent === 'appointment_booking' && (
                  <AppointmentBookingFields
                    clearFieldError={clearFieldError}
                    errors={errors}
                    notes={notes}
                    optionalBadge={resolvedLabels.optionalBadge}
                    preferredDate={preferredDate}
                    preferredTime={preferredTime}
                    resolvedIntakeLabels={resolvedIntakeLabels}
                    onNotesChange={setNotes}
                    onPreferredDateChange={setPreferredDate}
                    onPreferredTimeChange={setPreferredTime}
                  />
                )}

                {transactionIntent === 'inquiry_quote' && (
                  <InquiryQuoteFields
                    clearFieldError={clearFieldError}
                    companyOrProject={companyOrProject}
                    errors={errors}
                    notes={notes}
                    optionalBadge={resolvedLabels.optionalBadge}
                    resolvedIntakeLabels={resolvedIntakeLabels}
                    onCompanyOrProjectChange={setCompanyOrProject}
                    onNotesChange={setNotes}
                  />
                )}

                {transactionIntent === 'reservation' && (
                  <ReservationFields
                    checkInOrDate={checkInOrDate}
                    clearFieldError={clearFieldError}
                    errors={errors}
                    guestCount={guestCount}
                    notes={notes}
                    optionalBadge={resolvedLabels.optionalBadge}
                    resolvedIntakeLabels={resolvedIntakeLabels}
                    onCheckInOrDateChange={setCheckInOrDate}
                    onGuestCountChange={setGuestCount}
                    onNotesChange={setNotes}
                  />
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
                variant="default"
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
