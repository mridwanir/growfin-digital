import type { _Translator } from 'use-intl/core'

import type { CartLineItem } from '../cart/domain'
import type {
  StorefrontValidationLabels,
  StorefrontWhatsAppIntentsLabels,
  StorefrontWhatsAppLabels,
} from '../i18n'
import type { TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { createTranslator } from 'use-intl/core'
import { z } from 'zod'

import { formatCurrency } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import {
  DEFAULT_VALIDATION_LABELS,
  DEFAULT_WHATSAPP_INTENTS_LABELS,
  DEFAULT_WHATSAPP_LABELS,
} from '../i18n'

export const INDONESIAN_MOBILE_REGEX = /^628\d{7,12}$/

export function isIndonesianMobileNumber(phone?: string | null): boolean {
  const normalized = normalizeWaNumber(phone)
  return INDONESIAN_MOBILE_REGEX.test(normalized)
}

export function stripIndonesianPhonePrefix(phone?: string | null): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('620')) {
    digits = digits.slice(3)
  } else if (digits.startsWith('62')) {
    digits = digits.slice(2)
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  return digits
}
/**
 * Normalizes phone numbers to international WhatsApp format without leading + sign or punctuation.
 * Converts local Indonesian formats (08..., +628..., 628..., +62 08...) to clean 628...
 * click-to-chat format.
 */
export function normalizeWaNumber(phone?: string | null): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (!digits) return ''

  // Edge case: redundant 0 following Indonesian country code (+62 08...)
  if (digits.startsWith('620')) {
    digits = `62${digits.slice(3)}`
  } else if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`
  }

  return digits
}

/**
 * Resolves and normalizes a tenant's WhatsApp contact number from branding content, explicit
 * waNumber, or fallback phone number.
 */
export function resolveTenantWhatsAppNumber(
  tenant?: {
    brandingContent?: unknown
    phone?: string | null
    waNumber?: string | null
  } | null,
): string {
  if (!tenant) return ''
  const branding = (tenant.brandingContent as Record<string, unknown> | null) || {}
  const socialLinks = branding.socialLinks as Record<string, { url?: string }> | undefined
  const candidates = [
    socialLinks?.whatsapp?.url,
    typeof branding.waNumber === 'string' ? branding.waNumber : undefined,
    tenant.waNumber,
    tenant.phone,
  ]
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue
    const normalized = normalizeWaNumber(candidate)
    if (INDONESIAN_MOBILE_REGEX.test(normalized)) {
      return normalized
    }
  }
  return ''
}

function resolveValidationLabels(
  validationLabels?: Partial<StorefrontValidationLabels>,
): StorefrontValidationLabels {
  return { ...DEFAULT_VALIDATION_LABELS, ...validationLabels }
}

/**
 * Zod v4 discriminated union schema factory for storefront checkout fulfillment details. Supports
 * DINE_IN, TAKEAWAY, PICKUP, and DELIVERY modes.
 */
export function buildFulfillmentSchema(validationLabels?: Partial<StorefrontValidationLabels>) {
  const resolved = resolveValidationLabels(validationLabels)

  return z.discriminatedUnion('mode', [
    z.object({
      mode: z.literal('DINE_IN'),
      customerName: z
        .string({ error: resolved.customerNameRequired })
        .trim()
        .min(1, { error: resolved.customerNameRequired }),
      tableNumber: z
        .string({ error: resolved.tableNumberRequired })
        .trim()
        .min(1, { error: resolved.tableNumberRequired }),
    }),
    z.object({
      mode: z.literal('TAKEAWAY'),
      pickupPreferences: z.string().trim().optional(),
      customerName: z
        .string({ error: resolved.customerNameRequired })
        .trim()
        .min(1, { error: resolved.customerNameRequired }),
    }),
    z.object({
      mode: z.literal('PICKUP'),
      pickupPreferences: z.string().trim().optional(),
      customerName: z
        .string({ error: resolved.customerNameRequired })
        .trim()
        .min(1, { error: resolved.customerNameRequired }),
    }),
    z.object({
      mode: z.literal('DELIVERY'),
      address: z
        .string({ error: resolved.addressMinLength })
        .trim()
        .min(5, { error: resolved.addressMinLength }),
      customerName: z
        .string({ error: resolved.customerNameRequired })
        .trim()
        .min(1, { error: resolved.customerNameRequired }),
    }),
  ])
}

export type FulfillmentInput =
  | { customerName: string; mode: 'DINE_IN'; tableNumber: string }
  | { customerName: string; mode: 'TAKEAWAY'; pickupPreferences?: string }
  | { customerName: string; mode: 'PICKUP'; pickupPreferences?: string }
  | { address: string; customerName: string; mode: 'DELIVERY' }

export type FulfillmentData = FulfillmentInput

export function buildAppointmentBookingIntakeSchema(
  validationLabels?: Partial<StorefrontValidationLabels>,
) {
  const resolved = resolveValidationLabels(validationLabels)

  return z.object({
    notes: z.string().trim().optional(),
    customerName: z
      .string({ error: resolved.customerNameRequired })
      .trim()
      .min(1, { error: resolved.customerNameRequired }),
    preferredDate: z
      .string({ error: resolved.preferredDateRequired })
      .trim()
      .min(1, { error: resolved.preferredDateRequired }),
    preferredTime: z
      .string({ error: resolved.preferredTimeRequired })
      .trim()
      .min(1, { error: resolved.preferredTimeRequired }),
  })
}

export function buildInquiryQuoteIntakeSchema(
  validationLabels?: Partial<StorefrontValidationLabels>,
) {
  const resolved = resolveValidationLabels(validationLabels)

  return z.object({
    notes: z.string().trim().optional(),
    companyOrProject: z
      .string({ error: resolved.companyOrProjectRequired })
      .trim()
      .min(1, { error: resolved.companyOrProjectRequired }),
    customerName: z
      .string({ error: resolved.customerNameRequired })
      .trim()
      .min(1, { error: resolved.customerNameRequired }),
  })
}

export function buildReservationIntakeSchema(
  validationLabels?: Partial<StorefrontValidationLabels>,
) {
  const resolved = resolveValidationLabels(validationLabels)

  return z.object({
    notes: z.string().trim().optional(),
    checkInOrDate: z
      .string({ error: resolved.checkInOrDateRequired })
      .trim()
      .min(1, { error: resolved.checkInOrDateRequired }),
    customerName: z
      .string({ error: resolved.customerNameRequired })
      .trim()
      .min(1, { error: resolved.customerNameRequired }),
    guestCount: z.coerce
      .number({ error: resolved.guestCountMin })
      .int({ error: resolved.guestCountMin })
      .min(1, { error: resolved.guestCountMin }),
  })
}

export interface AppointmentBookingIntake {
  customerName: string
  notes?: string
  preferredDate: string
  preferredTime: string
}

export interface InquiryQuoteIntake {
  companyOrProject: string
  customerName: string
  notes?: string
}

export interface ReservationIntake {
  checkInOrDate: string
  customerName: string
  guestCount: number
  notes?: string
}

export interface TenantContactInfo {
  name: string
  phone?: string | null
  waNumber?: string | null
}

export type TransactionIntakePayload =
  | (FulfillmentInput & { intent?: 'direct_order' })
  | (AppointmentBookingIntake & { intent: 'appointment_booking' })
  | (InquiryQuoteIntake & { intent: 'inquiry_quote' })
  | (ReservationIntake & { intent: 'reservation' })

export type WhatsAppOrderMessages = StorefrontWhatsAppLabels

export interface BuildOrderSummaryParams {
  cartItems?: CartLineItem[]
  formatPrice?: (amount: number) => string
  fulfillment?: TransactionIntakePayload
  intake?: TransactionIntakePayload
  items?: CartLineItem[]
  locale?: AppLocale
  messages?: Partial<WhatsAppOrderMessages>
  tenant: TenantContactInfo
  transactionIntent?: TransactionIntent
  whatsappIntents?: Partial<StorefrontWhatsAppIntentsLabels>
}

export type CartInput = CartLineItem[] | { items: CartLineItem[] } | { cartItems: CartLineItem[] }

export function parseFulfillmentWithLabels(
  input: unknown,
  validationLabels?: Partial<StorefrontValidationLabels>,
) {
  return buildFulfillmentSchema(validationLabels).safeParse(input)
}

export type ParsedTransactionIntakeResult =
  | { data: TransactionIntakePayload; success: true }
  | { error: z.ZodError; success: false }

export function parseTransactionIntakeWithLabels(
  intent: TransactionIntent,
  input: unknown,
  validationLabels?: Partial<StorefrontValidationLabels>,
): ParsedTransactionIntakeResult {
  switch (intent) {
    case 'appointment_booking': {
      const parsed = buildAppointmentBookingIntakeSchema(validationLabels).safeParse(input)
      return parsed.success
        ? { data: { ...parsed.data, intent: 'appointment_booking' }, success: true }
        : { error: parsed.error, success: false }
    }
    case 'inquiry_quote': {
      const parsed = buildInquiryQuoteIntakeSchema(validationLabels).safeParse(input)
      return parsed.success
        ? { data: { ...parsed.data, intent: 'inquiry_quote' }, success: true }
        : { error: parsed.error, success: false }
    }
    case 'reservation': {
      const parsed = buildReservationIntakeSchema(validationLabels).safeParse(input)
      return parsed.success
        ? { data: { ...parsed.data, intent: 'reservation' }, success: true }
        : { error: parsed.error, success: false }
    }
    case 'direct_order':
    default: {
      const parsed = buildFulfillmentSchema(validationLabels).safeParse(input)
      return parsed.success
        ? { data: { ...parsed.data, intent: 'direct_order' }, success: true }
        : { error: parsed.error, success: false }
    }
  }
}

export function resolveTransactionIntentFromIntake(
  intake: TransactionIntakePayload,
  explicitIntent?: TransactionIntent,
): TransactionIntent {
  if (intake.intent) {
    return intake.intent
  }
  if (explicitIntent) {
    return explicitIntent
  }
  return 'direct_order'
}

type WhatsAppTranslator = _Translator<{ whatsapp: WhatsAppOrderMessages }, 'whatsapp'>
type WhatsAppIntentsTranslator = _Translator<
  { whatsappIntents: StorefrontWhatsAppIntentsLabels },
  'whatsappIntents'
>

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

export function buildOrderSummaryWithLabels(params: BuildOrderSummaryParams): {
  message: string
  waUrl: string
} {
  const cartItems = params.cartItems ?? params.items ?? []
  const intake = params.intake ?? params.fulfillment
  if (!intake) {
    throw new Error('buildOrderSummaryWithLabels requires fulfillment or intake payload')
  }

  const resolvedLocale = resolveSupportedLocale(params.locale)
  const formatAmount = params.formatPrice ?? formatCurrency
  const messages: WhatsAppOrderMessages = {
    ...DEFAULT_WHATSAPP_LABELS,
    ...params.messages,
    modes: {
      ...DEFAULT_WHATSAPP_LABELS.modes,
      ...params.messages?.modes,
    },
  }
  const intentMessages: StorefrontWhatsAppIntentsLabels = {
    appointment_booking: {
      ...DEFAULT_WHATSAPP_INTENTS_LABELS.appointment_booking,
      ...params.whatsappIntents?.appointment_booking,
    },
    inquiry_quote: {
      ...DEFAULT_WHATSAPP_INTENTS_LABELS.inquiry_quote,
      ...params.whatsappIntents?.inquiry_quote,
    },
    reservation: {
      ...DEFAULT_WHATSAPP_INTENTS_LABELS.reservation,
      ...params.whatsappIntents?.reservation,
    },
  }

  const t = createTranslator({
    locale: resolvedLocale,
    messages: { whatsapp: messages },
    namespace: 'whatsapp',
  })
  const tIntent = createTranslator({
    locale: resolvedLocale,
    messages: { whatsappIntents: intentMessages },
    namespace: 'whatsappIntents',
  })

  const resolvedIntent = resolveTransactionIntentFromIntake(intake, params.transactionIntent)
  const greeting =
    resolvedIntent === 'direct_order'
      ? t('greeting', { tenantName: params.tenant.name })
      : resolveIntentGreeting(resolvedIntent, tIntent, params.tenant.name)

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
    ...formatIntakeLines(intake, resolvedIntent, t, tIntent),
  )

  const message = lines.join('\n')
  const normalizedPhone = resolveTenantWhatsAppNumber(params.tenant)
  const encodedText = encodeURIComponent(message)
  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`

  return { message, waUrl }
}

function formatIntakeLines(
  intake: TransactionIntakePayload,
  resolvedIntent: TransactionIntent,
  t: WhatsAppTranslator,
  tIntent: WhatsAppIntentsTranslator,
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
        guestCount: reservation.guestCount,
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
