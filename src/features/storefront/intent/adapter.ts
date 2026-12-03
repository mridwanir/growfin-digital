import type { CartLineItem } from '../cart/domain'
import type {
  StorefrontChromeLabels,
  StorefrontIntentCopy,
  StorefrontValidationLabels,
  StorefrontWhatsAppIntentsLabels,
  StorefrontWhatsAppLabels,
} from '../i18n'
import type { FulfillmentMode } from '../utils/fulfillment'
import type {
  FulfillmentInput,
  ParsedTransactionIntakeResult,
  TenantContactInfo,
  TransactionIntakePayload,
} from '../utils/whatsapp-client'
import type { TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { DEFAULT_INTENTS_LABELS } from '../i18n'
import {
  buildOrderSummaryWithLabels,
  parseTransactionIntakeWithLabels,
} from '../utils/whatsapp-client'

export interface TransactionIntentAnalyticsMetadata {
  fulfillmentMode?: FulfillmentMode
  itemCount: number
  items: Array<{ productId: string; quantity: number }>
  transactionIntent: TransactionIntent
}

export interface TransactionIntentSubmitPayload {
  cartItems: CartLineItem[]
  intake: unknown
  tenant: TenantContactInfo
  locale?: AppLocale
  validationLabels?: Partial<StorefrontValidationLabels>
  whatsappIntents?: Partial<StorefrontWhatsAppIntentsLabels>
  whatsappLabels?: Partial<StorefrontWhatsAppLabels>
}

export interface TransactionIntentSubmitSuccess {
  analyticsMetadata: TransactionIntentAnalyticsMetadata
  data: TransactionIntakePayload
  message: string
  success: true
  waUrl: string
}

export interface TransactionIntentSubmitFailure {
  fieldErrors: Record<string, string>
  success: false
}

export type TransactionIntentSubmitResult =
  | TransactionIntentSubmitSuccess
  | TransactionIntentSubmitFailure

export interface TransactionIntentAdapter {
  readonly intent: TransactionIntent
  getActionLabel: (options: {
    chrome?: Pick<StorefrontChromeLabels, 'intents'>
    isCustomizable: boolean
  }) => string
  getSheetCopy: (chrome?: Pick<StorefrontChromeLabels, 'intents'>) => StorefrontIntentCopy
  getTrayLabel: (chrome?: Pick<StorefrontChromeLabels, 'intents'>) => string
  submit: (payload: TransactionIntentSubmitPayload) => TransactionIntentSubmitResult
  validate: (
    input: unknown,
    validationLabels?: Partial<StorefrontValidationLabels>,
  ) => ParsedTransactionIntakeResult
}

function createWhatsAppIntentAdapter(intent: TransactionIntent): TransactionIntentAdapter {
  return {
    intent,

    getActionLabel({ chrome, isCustomizable }) {
      const copy = chrome?.intents?.[intent] ?? DEFAULT_INTENTS_LABELS[intent]
      return isCustomizable ? copy.customizeActionLabel : copy.actionLabel
    },

    getSheetCopy(chrome) {
      return chrome?.intents?.[intent] ?? DEFAULT_INTENTS_LABELS[intent]
    },

    getTrayLabel(chrome) {
      return (chrome?.intents?.[intent] ?? DEFAULT_INTENTS_LABELS[intent]).trayLabel
    },
    validate(input, validationLabels) {
      return parseTransactionIntakeWithLabels(intent, input, validationLabels)
    },

    submit(payload) {
      const parseResult = parseTransactionIntakeWithLabels(
        intent,
        payload.intake,
        payload.validationLabels,
      )
      if (!parseResult.success) {
        const fieldErrors: Record<string, string> = {}
        for (const issue of parseResult.error.issues) {
          const field = issue.path[0]
          if (typeof field === 'string' && !fieldErrors[field]) {
            fieldErrors[field] = issue.message
          }
        }
        return { fieldErrors, success: false }
      }

      const { message, waUrl } = buildOrderSummaryWithLabels({
        cartItems: payload.cartItems,
        intake: parseResult.data,
        locale: payload.locale,
        messages: payload.whatsappLabels,
        tenant: payload.tenant,
        transactionIntent: intent,
        whatsappIntents: payload.whatsappIntents,
      })

      const itemCount = payload.cartItems.reduce((sum, item) => sum + item.quantity, 0)
      const items = payload.cartItems.slice(0, 100).map(item => ({
        productId: item.productId,
        quantity: item.quantity,
      }))

      const analyticsMetadata: TransactionIntentAnalyticsMetadata =
        intent === 'direct_order'
          ? {
              fulfillmentMode: (parseResult.data as FulfillmentInput).mode,
              itemCount,
              items,
              transactionIntent: intent,
            }
          : {
              itemCount,
              items,
              transactionIntent: intent,
            }

      return {
        analyticsMetadata,
        data: parseResult.data,
        message,
        success: true,
        waUrl,
      }
    },
  }
}

const ADAPTERS: Record<TransactionIntent, TransactionIntentAdapter> = {
  appointment_booking: createWhatsAppIntentAdapter('appointment_booking'),
  direct_order: createWhatsAppIntentAdapter('direct_order'),
  inquiry_quote: createWhatsAppIntentAdapter('inquiry_quote'),
  reservation: createWhatsAppIntentAdapter('reservation'),
}

export function getTransactionIntentAdapter(
  intent?: TransactionIntent | null,
): TransactionIntentAdapter {
  if (intent && intent in ADAPTERS) {
    return ADAPTERS[intent]
  }
  return ADAPTERS.direct_order
}
