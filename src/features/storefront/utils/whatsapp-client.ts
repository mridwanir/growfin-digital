import type { CartLineItem } from '../cart/domain'
import type {
  StorefrontValidationLabels,
  StorefrontWhatsAppIntentsLabels,
  StorefrontWhatsAppLabels,
} from '../i18n'
import type { TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { z } from 'zod'

import { formatCurrency } from '@/lib/i18n/format'

import {
  DEFAULT_VALIDATION_LABELS,
  DEFAULT_WHATSAPP_INTENTS_LABELS,
  DEFAULT_WHATSAPP_LABELS,
  formatChromeTemplate,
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

/**
 * Strict Zod discriminated union schema for storefront checkout fulfillment details. Supports
 * DINE_IN, TAKEAWAY, PICKUP, and DELIVERY modes.
 */
export const FulfillmentSchema = z.discriminatedUnion('mode', [
  z.object({
    customerName: z.string().trim().min(1),
    mode: z.literal('DINE_IN'),
    tableNumber: z.string().trim().min(1),
  }),
  z.object({
    customerName: z.string().trim().min(1),
    mode: z.literal('TAKEAWAY'),
    pickupPreferences: z.string().trim().optional(),
  }),
  z.object({
    customerName: z.string().trim().min(1),
    mode: z.literal('PICKUP'),
    pickupPreferences: z.string().trim().optional(),
  }),
  z.object({
    address: z.string().trim().min(5),
    customerName: z.string().trim().min(1),
    mode: z.literal('DELIVERY'),
  }),
])

export type FulfillmentInput = z.infer<typeof FulfillmentSchema>
export type FulfillmentData = FulfillmentInput

export const AppointmentBookingIntakeSchema = z.object({
  customerName: z.string().trim().min(1),
  notes: z.string().trim().optional(),
  preferredDate: z.string().trim().min(1),
  preferredTime: z.string().trim().min(1),
})

export const InquiryQuoteIntakeSchema = z.object({
  companyOrProject: z.string().trim().min(1),
  customerName: z.string().trim().min(1),
  notes: z.string().trim().optional(),
})

export const ReservationIntakeSchema = z.object({
  checkInOrDate: z.string().trim().min(1),
  customerName: z.string().trim().min(1),
  guestCount: z.coerce.number().int().min(1),
  notes: z.string().trim().optional(),
})

export type AppointmentBookingIntake = z.infer<typeof AppointmentBookingIntakeSchema>
export type InquiryQuoteIntake = z.infer<typeof InquiryQuoteIntakeSchema>
export type ReservationIntake = z.infer<typeof ReservationIntakeSchema>

export type TransactionIntakePayload =
  | (FulfillmentInput & { intent?: 'direct_order' })
  | (AppointmentBookingIntake & { intent: 'appointment_booking' })
  | (InquiryQuoteIntake & { intent: 'inquiry_quote' })
  | (ReservationIntake & { intent: 'reservation' })

export interface TenantContactInfo {
  name: string
  phone?: string | null
  waNumber?: string | null
}

export type WhatsAppOrderMessages = StorefrontWhatsAppLabels

export interface BuildOrderSummaryParams {
  cartItems?: CartLineItem[]
  formatPrice?: (amount: number) => string
  fulfillment?: TransactionIntakePayload
  intake?: TransactionIntakePayload
  items?: CartLineItem[]
  locale?: AppLocale
  messages?: WhatsAppOrderMessages
  tenant: TenantContactInfo
  transactionIntent?: TransactionIntent
  whatsappIntents?: Partial<StorefrontWhatsAppIntentsLabels>
}

export type CartInput = CartLineItem[] | { items: CartLineItem[] } | { cartItems: CartLineItem[] }

export function createFulfillmentValidationErrorMap(
  validationLabels?: Partial<StorefrontValidationLabels>,
): z.core.$ZodErrorMap {
  const resolved = { ...DEFAULT_VALIDATION_LABELS, ...validationLabels }
  return (issue: z.core.$ZodRawIssue) => {
    const field = issue.path?.[0]
    switch (field) {
      case 'address':
        return { message: resolved.addressMinLength }
      case 'checkInOrDate':
        return { message: resolved.checkInOrDateRequired }
      case 'companyOrProject':
        return { message: resolved.companyOrProjectRequired }
      case 'customerName':
        return { message: resolved.customerNameRequired }
      case 'guestCount':
        return { message: resolved.guestCountMin }
      case 'preferredDate':
        return { message: resolved.preferredDateRequired }
      case 'preferredTime':
        return { message: resolved.preferredTimeRequired }
      case 'tableNumber':
        return { message: resolved.tableNumberRequired }
      default:
        return undefined
    }
  }
}

export function parseFulfillmentWithLabels(
  input: unknown,
  validationLabels?: Partial<StorefrontValidationLabels>,
) {
  return FulfillmentSchema.safeParse(input, {
    error: createFulfillmentValidationErrorMap(validationLabels),
  })
}

export type ParsedTransactionIntakeResult =
  | { data: TransactionIntakePayload; success: true }
  | { error: z.ZodError; success: false }

export function parseTransactionIntakeWithLabels(
  intent: TransactionIntent,
  input: unknown,
  validationLabels?: Partial<StorefrontValidationLabels>,
): ParsedTransactionIntakeResult {
  const error = createFulfillmentValidationErrorMap(validationLabels)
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

export function buildOrderSummaryWithLabels(params: {
  cartItems?: CartLineItem[]
  fulfillment?: TransactionIntakePayload
  intake?: TransactionIntakePayload
  items?: CartLineItem[]
  messages?: Partial<WhatsAppOrderMessages>
  tenant: TenantContactInfo
  transactionIntent?: TransactionIntent
  whatsappIntents?: Partial<StorefrontWhatsAppIntentsLabels>
  formatPrice?: (amount: number) => string
}): { message: string; waUrl: string } {
  const cartItems = params.cartItems ?? params.items ?? []
  const intake = params.intake ?? params.fulfillment
  if (!intake) {
    throw new Error('buildOrderSummaryWithLabels requires fulfillment or intake payload')
  }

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

  const resolvedIntent = resolveTransactionIntentFromIntake(intake, params.transactionIntent)
  const greetingTemplate =
    resolvedIntent === 'direct_order' ? messages.greeting : intentMessages[resolvedIntent].greeting

  const lines: string[] = [
    formatChromeTemplate(greetingTemplate, { tenantName: params.tenant.name }),
    '',
  ]

  let orderTotal = 0

  if (cartItems.length > 0) {
    cartItems.forEach((item, idx) => {
      const itemSubtotal = typeof item.subtotal === 'number' ? item.subtotal : 0
      orderTotal += itemSubtotal

      lines.push(`${idx + 1}. *${item.name}* (x${item.quantity})`)

      const variantEntries = Object.entries(item.selectedVariants || {})
      if (variantEntries.length > 0) {
        const variantsText = variantEntries.map(([k, v]) => `${k}: ${v}`).join(', ')
        lines.push(`   ${formatChromeTemplate(messages.variantsLabel, { variants: variantsText })}`)
      }

      if (item.selectedAddons && item.selectedAddons.length > 0) {
        lines.push(
          `   ${formatChromeTemplate(messages.addonsLabel, { addons: item.selectedAddons.join(', ') })}`,
        )
      }

      if (item.notes && item.notes.trim().length > 0) {
        lines.push(`   ${formatChromeTemplate(messages.notesLabel, { notes: item.notes.trim() })}`)
      }

      lines.push(
        `   ${formatChromeTemplate(messages.subtotalLabel, { subtotal: formatAmount(itemSubtotal) })}`,
        '',
      )
    })
  }

  lines.push(
    formatChromeTemplate(messages.totalLabel, { total: formatAmount(orderTotal) }),
    '',
    ...formatIntakeLinesWithLabels(intake, resolvedIntent, messages, intentMessages),
  )

  const message = lines.join('\n')
  const normalizedPhone = resolveTenantWhatsAppNumber(params.tenant)
  const encodedText = encodeURIComponent(message)
  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`

  return { message, waUrl }
}

function formatIntakeLinesWithLabels(
  intake: TransactionIntakePayload,
  resolvedIntent: TransactionIntent,
  messages: WhatsAppOrderMessages,
  intentMessages: StorefrontWhatsAppIntentsLabels,
): string[] {
  if (resolvedIntent === 'appointment_booking') {
    const booking = intake as AppointmentBookingIntake
    const bookingLabels = intentMessages.appointment_booking
    const lines: string[] = [
      bookingLabels.detailsHeading,
      formatChromeTemplate(messages.customerNameLabel, { customerName: booking.customerName }),
      formatChromeTemplate(bookingLabels.preferredDateLabel, {
        preferredDate: booking.preferredDate,
      }),
      formatChromeTemplate(bookingLabels.preferredTimeLabel, {
        preferredTime: booking.preferredTime,
      }),
    ]
    if (booking.notes && booking.notes.trim().length > 0) {
      lines.push(formatChromeTemplate(bookingLabels.notesLabel, { notes: booking.notes.trim() }))
    }
    return lines
  }

  if (resolvedIntent === 'inquiry_quote') {
    const inquiry = intake as InquiryQuoteIntake
    const inquiryLabels = intentMessages.inquiry_quote
    const lines: string[] = [
      inquiryLabels.detailsHeading,
      formatChromeTemplate(messages.customerNameLabel, { customerName: inquiry.customerName }),
      formatChromeTemplate(inquiryLabels.companyOrProjectLabel, {
        companyOrProject: inquiry.companyOrProject,
      }),
    ]
    if (inquiry.notes && inquiry.notes.trim().length > 0) {
      lines.push(formatChromeTemplate(inquiryLabels.notesLabel, { notes: inquiry.notes.trim() }))
    }
    return lines
  }

  if (resolvedIntent === 'reservation') {
    const reservation = intake as ReservationIntake
    const reservationLabels = intentMessages.reservation
    const lines: string[] = [
      reservationLabels.detailsHeading,
      formatChromeTemplate(messages.customerNameLabel, {
        customerName: reservation.customerName,
      }),
      formatChromeTemplate(reservationLabels.checkInOrDateLabel, {
        checkInOrDate: reservation.checkInOrDate,
      }),
      formatChromeTemplate(reservationLabels.guestCountLabel, {
        guestCount: reservation.guestCount,
      }),
    ]
    if (reservation.notes && reservation.notes.trim().length > 0) {
      lines.push(
        formatChromeTemplate(reservationLabels.notesLabel, { notes: reservation.notes.trim() }),
      )
    }
    return lines
  }

  return formatFulfillmentLinesWithLabels(intake as FulfillmentInput, messages)
}

function formatFulfillmentLinesWithLabels(
  fulfillment: FulfillmentInput,
  messages: WhatsAppOrderMessages,
): string[] {
  const lines: string[] = [
    messages.customerHeading,
    formatChromeTemplate(messages.customerNameLabel, { customerName: fulfillment.customerName }),
  ]

  switch (fulfillment.mode) {
    case 'DINE_IN':
      lines.push(
        formatChromeTemplate(messages.modeLabel, { mode: messages.modes.DINE_IN }),
        formatChromeTemplate(messages.tableNumberLabel, { tableNumber: fulfillment.tableNumber }),
      )
      break
    case 'TAKEAWAY':
      lines.push(formatChromeTemplate(messages.modeLabel, { mode: messages.modes.TAKEAWAY }))
      if (fulfillment.pickupPreferences && fulfillment.pickupPreferences.trim().length > 0) {
        lines.push(
          formatChromeTemplate(messages.preferencesLabel, {
            preferences: fulfillment.pickupPreferences.trim(),
          }),
        )
      }
      break
    case 'PICKUP':
      lines.push(formatChromeTemplate(messages.modeLabel, { mode: messages.modes.PICKUP }))
      if (fulfillment.pickupPreferences && fulfillment.pickupPreferences.trim().length > 0) {
        lines.push(
          formatChromeTemplate(messages.preferencesLabel, {
            preferences: fulfillment.pickupPreferences.trim(),
          }),
        )
      }
      break
    case 'DELIVERY':
      lines.push(
        formatChromeTemplate(messages.modeLabel, { mode: messages.modes.DELIVERY }),
        formatChromeTemplate(messages.addressLabel, { address: fulfillment.address }),
      )
      break
  }

  return lines
}
