import type { _Translator } from 'use-intl/core'

import type { CartLineItem } from '../cart/domain'
import type {
  BuildOrderSummaryParams,
  CartInput,
  FulfillmentData,
  FulfillmentInput,
  TenantContactInfo,
  WhatsAppOrderMessages,
} from './whatsapp-client'
import type { AppLocale } from '@/lib/i18n/locales'

import { createTranslator } from 'use-intl/core'

import { formatCurrency } from '@/lib/i18n/format'
import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import enStorefront from '@/lib/i18n/messages/en/storefront.json'
import idStorefront from '@/lib/i18n/messages/id/storefront.json'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import {
  buildOrderSummaryWithLabels,
  createFulfillmentValidationErrorMap,
  FulfillmentSchema,
  INDONESIAN_MOBILE_REGEX,
  isIndonesianMobileNumber,
  normalizeWaNumber,
  parseFulfillmentWithLabels,
  resolveTenantWhatsAppNumber,
  stripIndonesianPhonePrefix,
} from './whatsapp-client'

export {
  type BuildOrderSummaryParams,
  buildOrderSummaryWithLabels,
  type CartInput,
  createFulfillmentValidationErrorMap,
  type FulfillmentData,
  type FulfillmentInput,
  FulfillmentSchema,
  INDONESIAN_MOBILE_REGEX,
  isIndonesianMobileNumber,
  normalizeWaNumber,
  parseFulfillmentWithLabels,
  resolveTenantWhatsAppNumber,
  stripIndonesianPhonePrefix,
  type TenantContactInfo,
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
        case 'customerNameRequired':
          return t('customerNameRequired')
        case 'tableNumberRequired':
          return t('tableNumberRequired')
        default:
          return undefined
      }
    },
    {
      fieldMessages: {
        address: 'addressMinLength',
        customerName: 'customerNameRequired',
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

  const lines: string[] = [t('greeting', { tenantName: tenant.name }), '']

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
    ...formatFulfillmentLines(fulfillment, t),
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
