import { describe, expect, it } from 'vitest'

import {
  FNB_FULFILLMENT_MODES,
  resolveFulfillmentModes,
  RETAIL_FULFILLMENT_MODES,
} from './fulfillment'

describe('resolveFulfillmentModes pure domain helper', () => {
  it('resolves F&B default modes [DINE_IN, TAKEAWAY, DELIVERY] for fnb businessType and presets', () => {
    expect(resolveFulfillmentModes({ businessType: 'fnb' })).toEqual(FNB_FULFILLMENT_MODES)
    expect(resolveFulfillmentModes('Coffee Shop & Roastery')).toEqual(FNB_FULFILLMENT_MODES)
    expect(resolveFulfillmentModes('Full-Service Restaurant')).toEqual(FNB_FULFILLMENT_MODES)
    expect(resolveFulfillmentModes('Bakery, Pastry & Dessert')).toEqual(FNB_FULFILLMENT_MODES)
  })

  it('resolves Retail default modes [PICKUP, DELIVERY] for non-F&B businessTypes and presets', () => {
    expect(resolveFulfillmentModes({ businessType: 'retail' })).toEqual(RETAIL_FULFILLMENT_MODES)
    expect(resolveFulfillmentModes({ businessType: 'beauty_wellness' })).toEqual(
      RETAIL_FULFILLMENT_MODES,
    )
    expect(resolveFulfillmentModes({ businessType: 'services' })).toEqual(RETAIL_FULFILLMENT_MODES)
    expect(resolveFulfillmentModes({ businessType: 'hospitality' })).toEqual(
      RETAIL_FULFILLMENT_MODES,
    )
    expect(resolveFulfillmentModes('Fashion, Beauty & Lifestyle Retail')).toEqual(
      RETAIL_FULFILLMENT_MODES,
    )
    expect(resolveFulfillmentModes('Other')).toEqual(RETAIL_FULFILLMENT_MODES)
  })

  it('returns custom fulfillment modes when configured in StorefrontTheme.fulfillmentModes', () => {
    const customModes = ['TAKEAWAY', 'DELIVERY'] as const
    expect(
      resolveFulfillmentModes('Coffee Shop & Roastery', {
        fulfillmentModes: customModes as unknown as string[],
      }),
    ).toEqual(customModes)
  })
})
