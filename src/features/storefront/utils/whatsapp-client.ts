import type { CartLineItem } from '../cart/domain'
import type { StorefrontValidationLabels, StorefrontWhatsAppLabels } from '../i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { z } from 'zod'

import { formatCurrency } from '@/lib/i18n/format'

import { DEFAULT_VALIDATION_LABELS, DEFAULT_WHATSAPP_LABELS, formatChromeTemplate } from '../i18n'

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

export interface TenantContactInfo {
  name: string
  phone?: string | null
  waNumber?: string | null
}

export type WhatsAppOrderMessages = StorefrontWhatsAppLabels

export interface BuildOrderSummaryParams {
  cartItems?: CartLineItem[]
  formatPrice?: (amount: number) => string
  fulfillment: FulfillmentInput
  items?: CartLineItem[]
  locale?: AppLocale
  messages?: WhatsAppOrderMessages
  tenant: TenantContactInfo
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
      case 'customerName':
        return { message: resolved.customerNameRequired }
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

export function buildOrderSummaryWithLabels(params: {
  cartItems?: CartLineItem[]
  fulfillment: FulfillmentInput
  items?: CartLineItem[]
  messages?: Partial<WhatsAppOrderMessages>
  tenant: TenantContactInfo
  formatPrice?: (amount: number) => string
}): { message: string; waUrl: string } {
  const cartItems = params.cartItems ?? params.items ?? []
  const formatAmount = params.formatPrice ?? formatCurrency
  const messages: WhatsAppOrderMessages = {
    ...DEFAULT_WHATSAPP_LABELS,
    ...params.messages,
    modes: {
      ...DEFAULT_WHATSAPP_LABELS.modes,
      ...params.messages?.modes,
    },
  }

  const lines: string[] = [
    formatChromeTemplate(messages.greeting, { tenantName: params.tenant.name }),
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
    ...formatFulfillmentLinesWithLabels(params.fulfillment, messages),
  )

  const message = lines.join('\n')
  const normalizedPhone = resolveTenantWhatsAppNumber(params.tenant)
  const encodedText = encodeURIComponent(message)
  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`

  return { message, waUrl }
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
