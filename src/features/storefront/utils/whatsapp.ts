import type { CartLineItem } from '../cart/domain'
import type { AppLocale } from '@/lib/i18n/locales'
import type { AppMessages, LocaleTranslator } from '@/lib/i18n/messages'

import { createTranslator } from 'next-intl'
import { z } from 'zod'

import { formatCurrency } from '@/lib/i18n/format'
import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator, getMessagesForLocale } from '@/lib/i18n/messages'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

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
  const rawWa =
    socialLinks?.whatsapp?.url ||
    (branding.waNumber as string | undefined) ||
    (branding['waNumber'] as string | undefined) ||
    tenant.waNumber ||
    tenant.phone ||
    ''
  return normalizeWaNumber(rawWa)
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

export function createFulfillmentErrorMap(locale: AppLocale = DEFAULT_LOCALE) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale)
  return createZodErrorMap(t, {
    fieldMessages: {
      address: 'storefront.validation.addressMinLength',
      customerName: 'storefront.validation.customerNameRequired',
      tableNumber: 'storefront.validation.tableNumberRequired',
    },
  })
}

export function parseFulfillment(input: unknown, locale: AppLocale = DEFAULT_LOCALE) {
  return FulfillmentSchema.safeParse(input, {
    error: createFulfillmentErrorMap(locale),
  })
}
export type FulfillmentInput = z.infer<typeof FulfillmentSchema>
export type FulfillmentData = FulfillmentInput

export interface TenantContactInfo {
  name: string
  phone?: string | null
  waNumber?: string | null
}

export interface WhatsAppOrderMessages {
  addonsLabel: string
  addressLabel: string
  customerHeading: string
  customerNameLabel: string
  greeting: string
  modeLabel: string
  modes: {
    DELIVERY: string
    DINE_IN: string
    PICKUP: string
    TAKEAWAY: string
  }
  notesLabel: string
  preferencesLabel: string
  subtotalLabel: string
  tableNumberLabel: string
  totalLabel: string
  variantsLabel: string
}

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
  fulfillment: FulfillmentInput,
  tenant: TenantContactInfo,
): { message: string; waUrl: string }
export function buildOrderSummary(
  first: BuildOrderSummaryParams | CartInput,
  second?: FulfillmentInput,
  third?: TenantContactInfo,
): { message: string; waUrl: string } {
  const { cartItems, formatPrice, fulfillment, locale, messages, tenant } = resolveOrderSummaryArgs(
    first,
    second,
    third,
  )
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createWhatsAppTranslator(resolvedLocale, messages)
  const formatAmount = formatPrice ?? formatCurrency

  const lines: string[] = [t('whatsapp.greeting', { tenantName: tenant.name }), '']

  let orderTotal = 0

  if (cartItems.length > 0) {
    cartItems.forEach((item, idx) => {
      const itemSubtotal = typeof item.subtotal === 'number' ? item.subtotal : 0
      orderTotal += itemSubtotal

      lines.push(`${idx + 1}. *${item.name}* (x${item.quantity})`)

      const variantEntries = Object.entries(item.selectedVariants || {})
      if (variantEntries.length > 0) {
        const variantsText = variantEntries.map(([k, v]) => `${k}: ${v}`).join(', ')
        lines.push(`   ${t('whatsapp.variantsLabel', { variants: variantsText })}`)
      }

      if (item.selectedAddons && item.selectedAddons.length > 0) {
        lines.push(`   ${t('whatsapp.addonsLabel', { addons: item.selectedAddons.join(', ') })}`)
      }

      if (item.notes && item.notes.trim().length > 0) {
        lines.push(`   ${t('whatsapp.notesLabel', { notes: item.notes.trim() })}`)
      }

      lines.push(`   ${t('whatsapp.subtotalLabel', { subtotal: formatAmount(itemSubtotal) })}`, '')
    })
  }

  lines.push(
    t('whatsapp.totalLabel', { total: formatAmount(orderTotal) }),
    '',
    ...formatFulfillmentLines(fulfillment, t),
  )

  const message = lines.join('\n')
  const rawPhone = tenant.waNumber || tenant.phone || ''
  const normalizedPhone = normalizeWaNumber(rawPhone)
  const encodedText = encodeURIComponent(message)
  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`

  return { message, waUrl }
}

function createWhatsAppTranslator(
  locale: AppLocale,
  customMessages?: WhatsAppOrderMessages,
): LocaleTranslator<'storefront'> {
  if (!customMessages) {
    return createLocaleTranslator(locale, 'storefront')
  }
  const baseMessages = getMessagesForLocale(locale)
  return createTranslator({
    locale,
    namespace: 'storefront',
    messages: {
      ...baseMessages,
      storefront: {
        ...baseMessages.storefront,
        whatsapp: customMessages,
      },
    } as unknown as AppMessages,
  })
}

function resolveOrderSummaryArgs(
  first: BuildOrderSummaryParams | CartInput,
  second?: FulfillmentInput,
  third?: TenantContactInfo,
): {
  cartItems: CartLineItem[]
  fulfillment: FulfillmentInput
  locale?: AppLocale
  messages?: WhatsAppOrderMessages
  tenant: TenantContactInfo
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
  return {
    cartItems: obj.cartItems ?? obj.items ?? [],
    formatPrice: obj.formatPrice,
    fulfillment: obj.fulfillment,
    locale: obj.locale,
    messages: obj.messages,
    tenant: obj.tenant,
  }
}

function formatFulfillmentLines(
  fulfillment: FulfillmentInput,
  t: LocaleTranslator<'storefront'>,
): string[] {
  const lines: string[] = [
    t('whatsapp.customerHeading'),
    t('whatsapp.customerNameLabel', { customerName: fulfillment.customerName }),
  ]

  switch (fulfillment.mode) {
    case 'DINE_IN':
      lines.push(
        t('whatsapp.modeLabel', { mode: t('whatsapp.modes.DINE_IN') }),
        t('whatsapp.tableNumberLabel', { tableNumber: fulfillment.tableNumber }),
      )
      break
    case 'TAKEAWAY':
      lines.push(t('whatsapp.modeLabel', { mode: t('whatsapp.modes.TAKEAWAY') }))
      if (fulfillment.pickupPreferences && fulfillment.pickupPreferences.trim().length > 0) {
        lines.push(
          t('whatsapp.preferencesLabel', { preferences: fulfillment.pickupPreferences.trim() }),
        )
      }
      break
    case 'PICKUP':
      lines.push(t('whatsapp.modeLabel', { mode: t('whatsapp.modes.PICKUP') }))
      if (fulfillment.pickupPreferences && fulfillment.pickupPreferences.trim().length > 0) {
        lines.push(
          t('whatsapp.preferencesLabel', { preferences: fulfillment.pickupPreferences.trim() }),
        )
      }
      break
    case 'DELIVERY':
      lines.push(
        t('whatsapp.modeLabel', { mode: t('whatsapp.modes.DELIVERY') }),
        t('whatsapp.addressLabel', { address: fulfillment.address }),
      )
      break
  }

  return lines
}
