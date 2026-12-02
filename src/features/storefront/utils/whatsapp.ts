import type { _Translator } from 'use-intl/core'

import type { CartLineItem } from '../cart/domain'
import type { StorefrontWhatsAppIntentsLabels } from '../i18n'
import type {
  AppointmentBookingIntake,
  BuildOrderSummaryParams,
  CartInput,
  FulfillmentData,
  FulfillmentInput,
  InquiryQuoteIntake,
  ParsedTransactionIntakeResult,
  ReservationIntake,
  TenantContactInfo,
  TransactionIntakePayload,
  WhatsAppOrderMessages,
} from './whatsapp-client'
import type { TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { createTranslator } from 'use-intl/core'

import { createLocaleFormatter, formatCurrency } from '@/lib/i18n/format'
import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import enStorefront from '@/lib/i18n/messages/en/storefront.json'
import idStorefront from '@/lib/i18n/messages/id/storefront.json'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import {
  AppointmentBookingIntakeSchema,
  buildOrderSummaryWithLabels,
  createFulfillmentValidationErrorMap,
  FulfillmentSchema,
  INDONESIAN_MOBILE_REGEX,
  InquiryQuoteIntakeSchema,
  isIndonesianMobileNumber,
  normalizeWaNumber,
  parseFulfillmentWithLabels,
  parseTransactionIntakeWithLabels,
  ReservationIntakeSchema,
  resolveTenantWhatsAppNumber,
  resolveTransactionIntentFromIntake,
  stripIndonesianPhonePrefix,
} from './whatsapp-client'

export {
  type AppointmentBookingIntake,
  AppointmentBookingIntakeSchema,
  type BuildOrderSummaryParams,
  buildOrderSummaryWithLabels,
  type CartInput,
  createFulfillmentValidationErrorMap,
  type FulfillmentData,
  type FulfillmentInput,
  FulfillmentSchema,
  INDONESIAN_MOBILE_REGEX,
  type InquiryQuoteIntake,
  InquiryQuoteIntakeSchema,
  isIndonesianMobileNumber,
  normalizeWaNumber,
  type ParsedTransactionIntakeResult,
  parseFulfillmentWithLabels,
  parseTransactionIntakeWithLabels,
  type ReservationIntake,
  ReservationIntakeSchema,
  resolveTenantWhatsAppNumber,
  stripIndonesianPhonePrefix,
  type TenantContactInfo,
  type TransactionIntakePayload,
  type WhatsAppOrderMessages,
}

export function createFulfillmentErrorMap(locale: AppLocale = DEFAULT_LOCALE) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const storefrontCatalog = resolvedLocale === 'en' ? enStorefront : idStorefront
  const t = createTranslator({
    locale: resolvedLocale,
    messages: storefrontCatalog,
    namespace: 'validation',
  })
  return createZodErrorMap(
    (key: string) => {
      switch (key) {
        case 'addressMinLength':
          return t('addressMinLength')
        case 'checkInOrDateRequired':
          return t('checkInOrDateRequired')
        case 'companyOrProjectRequired':
          return t('companyOrProjectRequired')
        case 'customerNameRequired':
          return t('customerNameRequired')
        case 'guestCountMin':
          return t('guestCountMin')
        case 'preferredDateRequired':
          return t('preferredDateRequired')
        case 'preferredTimeRequired':
          return t('preferredTimeRequired')
        case 'tableNumberRequired':
          return t('tableNumberRequired')
        default:
          return undefined
      }
    },
    {
      fieldMessages: {
        address: 'addressMinLength',
        checkInOrDate: 'checkInOrDateRequired',
        companyOrProject: 'companyOrProjectRequired',
        customerName: 'customerNameRequired',
        guestCount: 'guestCountMin',
        preferredDate: 'preferredDateRequired',
        preferredTime: 'preferredTimeRequired',
        tableNumber: 'tableNumberRequired',
      },
    },
  )
}

export function parseFulfillment(input: unknown, locale: AppLocale = DEFAULT_LOCALE) {
  return FulfillmentSchema.safeParse(input, {
    error: createFulfillmentErrorMap(locale),
  })
}

export function parseTransactionIntake(
  intent: TransactionIntent,
  input: unknown,
  locale: AppLocale = DEFAULT_LOCALE,
): ParsedTransactionIntakeResult {
  const error = createFulfillmentErrorMap(locale)
  switch (intent) {
    case 'appointment_booking': {
      const parsed = AppointmentBookingIntakeSchema.safeParse(input, { error })
      return parsed.success
        ? { data: { ...parsed.data, intent: 'appointment_booking' }, success: true }
        : { error: parsed.error, success: false }
    }
    case 'inquiry_quote': {
      const parsed = InquiryQuoteIntakeSchema.safeParse(input, { error })
      return parsed.success
        ? { data: { ...parsed.data, intent: 'inquiry_quote' }, success: true }
        : { error: parsed.error, success: false }
    }
    case 'reservation': {
      const parsed = ReservationIntakeSchema.safeParse(input, { error })
      return parsed.success
        ? { data: { ...parsed.data, intent: 'reservation' }, success: true }
        : { error: parsed.error, success: false }
    }
    case 'direct_order':
    default: {
      const parsed = FulfillmentSchema.safeParse(input, { error })
      return parsed.success
        ? { data: { ...parsed.data, intent: 'direct_order' }, success: true }
        : { error: parsed.error, success: false }
    }
  }
}

/**
 * Compiles a formatted multi-line WhatsApp order summary and encodes a click-to-chat wa.me URL.
 * Supports both positional buildOrderSummary(cart, fulfillment, tenant) and single-object
 * buildOrderSummary({ cartItems, fulfillment, tenant }).
 */
export function buildOrderSummary(params: BuildOrderSummaryParams): {
  message: string
  waUrl: string
}
export function buildOrderSummary(
  cart: CartInput,
  fulfillment: TransactionIntakePayload,
  tenant: TenantContactInfo,
): { message: string; waUrl: string }
export function buildOrderSummary(
  first: BuildOrderSummaryParams | CartInput,
  second?: TransactionIntakePayload,
  third?: TenantContactInfo,
): { message: string; waUrl: string } {
  const {
    cartItems,
    formatPrice,
    fulfillment,
    locale,
    messages,
    tenant,
    transactionIntent,
    whatsappIntents,
  } = resolveOrderSummaryArgs(first, second, third)
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createWhatsAppTranslator(resolvedLocale, messages)
  const tIntent = createWhatsAppIntentsTranslator(resolvedLocale, whatsappIntents)
  const formatter = createLocaleFormatter(resolvedLocale)
  const formatAmount = formatPrice ?? formatCurrency

  const resolvedIntent = resolveTransactionIntentFromIntake(fulfillment, transactionIntent)
  const greeting =
    resolvedIntent === 'direct_order'
      ? t('greeting', { tenantName: tenant.name })
      : resolveIntentGreeting(resolvedIntent, tIntent, tenant.name)

  const lines: string[] = [greeting, '']

  let orderTotal = 0

  if (cartItems.length > 0) {
    cartItems.forEach((item, idx) => {
      const itemSubtotal = typeof item.subtotal === 'number' ? item.subtotal : 0
      orderTotal += itemSubtotal

      lines.push(`${idx + 1}. *${item.name}* (x${item.quantity})`)

      const variantEntries = Object.entries(item.selectedVariants || {})
      if (variantEntries.length > 0) {
        const variantsText = variantEntries.map(([k, v]) => `${k}: ${v}`).join(', ')
        lines.push(`   ${t('variantsLabel', { variants: variantsText })}`)
      }

      if (item.selectedAddons && item.selectedAddons.length > 0) {
        lines.push(`   ${t('addonsLabel', { addons: item.selectedAddons.join(', ') })}`)
      }

      if (item.notes && item.notes.trim().length > 0) {
        lines.push(`   ${t('notesLabel', { notes: item.notes.trim() })}`)
      }

      lines.push(`   ${t('subtotalLabel', { subtotal: formatAmount(itemSubtotal) })}`, '')
    })
  }

  lines.push(
    t('totalLabel', { total: formatAmount(orderTotal) }),
    '',
    ...formatIntakeLines(fulfillment, resolvedIntent, t, tIntent, formatter),
  )

  const message = lines.join('\n')
  const normalizedPhone = resolveTenantWhatsAppNumber(tenant)
  const encodedText = encodeURIComponent(message)
  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`

  return { message, waUrl }
}

type WhatsAppTranslator = _Translator<{ whatsapp: WhatsAppOrderMessages }, 'whatsapp'>
type WhatsAppIntentsTranslator = _Translator<
  { whatsappIntents: StorefrontWhatsAppIntentsLabels },
  'whatsappIntents'
>

function createWhatsAppTranslator(
  locale: AppLocale,
  customMessages?: WhatsAppOrderMessages,
): WhatsAppTranslator {
  const storefrontCatalog = locale === 'en' ? enStorefront : idStorefront
  const whatsappMessages = customMessages ?? storefrontCatalog.whatsapp
  return createTranslator({
    locale,
    messages: { whatsapp: whatsappMessages },
    namespace: 'whatsapp',
  })
}

function createWhatsAppIntentsTranslator(
  locale: AppLocale,
  customMessages?: Partial<StorefrontWhatsAppIntentsLabels>,
): WhatsAppIntentsTranslator {
  const storefrontCatalog = locale === 'en' ? enStorefront : idStorefront
  const base = storefrontCatalog.whatsappIntents
  const merged: StorefrontWhatsAppIntentsLabels = customMessages
    ? {
        appointment_booking: {
          ...base.appointment_booking,
          ...customMessages.appointment_booking,
        },
        inquiry_quote: {
          ...base.inquiry_quote,
          ...customMessages.inquiry_quote,
        },
        reservation: {
          ...base.reservation,
          ...customMessages.reservation,
        },
      }
    : base
  return createTranslator({
    locale,
    messages: { whatsappIntents: merged },
    namespace: 'whatsappIntents',
  })
}

function resolveIntentGreeting(
  intent: Exclude<TransactionIntent, 'direct_order'>,
  tIntent: WhatsAppIntentsTranslator,
  tenantName: string,
): string {
  switch (intent) {
    case 'appointment_booking':
      return tIntent('appointment_booking.greeting', { tenantName })
    case 'inquiry_quote':
      return tIntent('inquiry_quote.greeting', { tenantName })
    case 'reservation':
      return tIntent('reservation.greeting', { tenantName })
  }
}

function resolveOrderSummaryArgs(
  first: BuildOrderSummaryParams | CartInput,
  second?: TransactionIntakePayload,
  third?: TenantContactInfo,
): {
  cartItems: CartLineItem[]
  fulfillment: TransactionIntakePayload
  locale?: AppLocale
  messages?: WhatsAppOrderMessages
  tenant: TenantContactInfo
  transactionIntent?: TransactionIntent
  whatsappIntents?: Partial<StorefrontWhatsAppIntentsLabels>
  formatPrice?: (amount: number) => string
} {
  if (second !== undefined && third !== undefined) {
    let cartItems: CartLineItem[] = []
    if (Array.isArray(first)) {
      cartItems = first
    } else if (first && typeof first === 'object') {
      const candidate = first as Record<string, unknown>
      if (Array.isArray(candidate.cartItems)) {
        cartItems = candidate.cartItems as CartLineItem[]
      } else if (Array.isArray(candidate.items)) {
        cartItems = candidate.items as CartLineItem[]
      }
    }
    return { cartItems, fulfillment: second, tenant: third }
  }

  const obj = first as BuildOrderSummaryParams
  const fulfillment = obj.intake ?? obj.fulfillment
  if (!fulfillment) {
    throw new Error('buildOrderSummary requires fulfillment or intake payload')
  }
  return {
    cartItems: obj.cartItems ?? obj.items ?? [],
    formatPrice: obj.formatPrice,
    fulfillment,
    locale: obj.locale,
    messages: obj.messages,
    tenant: obj.tenant,
    transactionIntent: obj.transactionIntent,
    whatsappIntents: obj.whatsappIntents,
  }
}

interface LocaleNumberFormatter {
  number: (value: number) => string
}

function formatIntakeLines(
  intake: TransactionIntakePayload,
  resolvedIntent: TransactionIntent,
  t: WhatsAppTranslator,
  tIntent: WhatsAppIntentsTranslator,
  formatter: LocaleNumberFormatter,
): string[] {
  if (resolvedIntent === 'appointment_booking') {
    const booking = intake as AppointmentBookingIntake
    const lines: string[] = [
      tIntent('appointment_booking.detailsHeading'),
      t('customerNameLabel', { customerName: booking.customerName }),
      tIntent('appointment_booking.preferredDateLabel', {
        preferredDate: booking.preferredDate,
      }),
      tIntent('appointment_booking.preferredTimeLabel', {
        preferredTime: booking.preferredTime,
      }),
    ]
    if (booking.notes && booking.notes.trim().length > 0) {
      lines.push(tIntent('appointment_booking.notesLabel', { notes: booking.notes.trim() }))
    }
    return lines
  }

  if (resolvedIntent === 'inquiry_quote') {
    const inquiry = intake as InquiryQuoteIntake
    const lines: string[] = [
      tIntent('inquiry_quote.detailsHeading'),
      t('customerNameLabel', { customerName: inquiry.customerName }),
      tIntent('inquiry_quote.companyOrProjectLabel', {
        companyOrProject: inquiry.companyOrProject,
      }),
    ]
    if (inquiry.notes && inquiry.notes.trim().length > 0) {
      lines.push(tIntent('inquiry_quote.notesLabel', { notes: inquiry.notes.trim() }))
    }
    return lines
  }

  if (resolvedIntent === 'reservation') {
    const reservation = intake as ReservationIntake
    const lines: string[] = [
      tIntent('reservation.detailsHeading'),
      t('customerNameLabel', { customerName: reservation.customerName }),
      tIntent('reservation.checkInOrDateLabel', {
        checkInOrDate: reservation.checkInOrDate,
      }),
      tIntent('reservation.guestCountLabel', {
        guestCount: formatter.number(reservation.guestCount),
      }),
    ]
    if (reservation.notes && reservation.notes.trim().length > 0) {
      lines.push(tIntent('reservation.notesLabel', { notes: reservation.notes.trim() }))
    }
    return lines
  }

  return formatFulfillmentLines(intake as FulfillmentInput, t)
}

function formatFulfillmentLines(fulfillment: FulfillmentInput, t: WhatsAppTranslator): string[] {
  const lines: string[] = [
    t('customerHeading'),
    t('customerNameLabel', { customerName: fulfillment.customerName }),
  ]

  switch (fulfillment.mode) {
    case 'DINE_IN':
      lines.push(
        t('modeLabel', { mode: t('modes.DINE_IN') }),
        t('tableNumberLabel', { tableNumber: fulfillment.tableNumber }),
      )
      break
    case 'TAKEAWAY':
      lines.push(t('modeLabel', { mode: t('modes.TAKEAWAY') }))
      if (fulfillment.pickupPreferences && fulfillment.pickupPreferences.trim().length > 0) {
        lines.push(t('preferencesLabel', { preferences: fulfillment.pickupPreferences.trim() }))
      }
      break
    case 'PICKUP':
      lines.push(t('modeLabel', { mode: t('modes.PICKUP') }))
      if (fulfillment.pickupPreferences && fulfillment.pickupPreferences.trim().length > 0) {
        lines.push(t('preferencesLabel', { preferences: fulfillment.pickupPreferences.trim() }))
      }
      break
    case 'DELIVERY':
      lines.push(
        t('modeLabel', { mode: t('modes.DELIVERY') }),
        t('addressLabel', { address: fulfillment.address }),
      )
      break
  }

  return lines
}
