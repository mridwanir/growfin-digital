export const BUSINESS_TYPES = [
  'fnb',
  'beauty_wellness',
  'services',
  'hospitality',
  'retail',
] as const
export type BusinessType = (typeof BUSINESS_TYPES)[number]

export const TRANSACTION_INTENTS = [
  'direct_order',
  'appointment_booking',
  'inquiry_quote',
  'reservation',
] as const
export type TransactionIntent = (typeof TRANSACTION_INTENTS)[number]

const BUSINESS_TYPE_SET: ReadonlySet<string> = new Set(BUSINESS_TYPES)
const TRANSACTION_INTENT_SET: ReadonlySet<string> = new Set(TRANSACTION_INTENTS)

export function isBusinessType(value: unknown): value is BusinessType {
  return typeof value === 'string' && BUSINESS_TYPE_SET.has(value)
}

export function isTransactionIntent(value: unknown): value is TransactionIntent {
  return typeof value === 'string' && TRANSACTION_INTENT_SET.has(value)
}
