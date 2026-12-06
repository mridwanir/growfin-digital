import type { BusinessType } from '@/db/schema/auth'
import type { StorefrontTheme } from '@/lib/schemas/storefront'

import { resolveBusinessTypeForCategory } from '@/lib/config/business-types'

export type FulfillmentMode = 'DELIVERY' | 'DINE_IN' | 'PICKUP' | 'TAKEAWAY'

export const FNB_FULFILLMENT_MODES: ReadonlyArray<FulfillmentMode> = [
  'DINE_IN',
  'TAKEAWAY',
  'DELIVERY',
]
export const RETAIL_FULFILLMENT_MODES: ReadonlyArray<FulfillmentMode> = ['PICKUP', 'DELIVERY']

export function resolveFulfillmentModes(
  input?:
    | {
        businessType?: BusinessType | null
        category?: string | null
      }
    | string
    | null,
  theme?: Record<string, unknown> | StorefrontTheme | null,
): ReadonlyArray<FulfillmentMode> {
  const rawModes = theme?.fulfillmentModes
  if (Array.isArray(rawModes) && rawModes.length > 0) {
    return rawModes as FulfillmentMode[]
  }
  const businessType =
    typeof input === 'string' || input == null
      ? resolveBusinessTypeForCategory(input)
      : (input.businessType ?? resolveBusinessTypeForCategory(input.category))
  return businessType === 'fnb' ? FNB_FULFILLMENT_MODES : RETAIL_FULFILLMENT_MODES
}
