import { describe, expect, it } from 'vitest'

import {
  acquisitionSchema,
  ANALYTICS_EVENTS,
  analyticsEventDataSchema,
  analyticsTrackSchema,
} from './analytics'

describe('analytics Zod v4 leaf schema', () => {
  it('validates Acquisition payloads strictly and rejects blank or unexpected keys', () => {
    expect(
      acquisitionSchema.parse({
        campaign: '  ramadan  ',
        medium: 'social',
        referrer: 'https://instagram.com',
        source: 'instagram',
      }),
    ).toEqual({
      campaign: 'ramadan',
      medium: 'social',
      referrer: 'https://instagram.com',
      source: 'instagram',
    })

    expect(acquisitionSchema.safeParse({ source: '   ' }).success).toBe(false)
    expect(acquisitionSchema.safeParse({ extraField: 'nope' }).success).toBe(false)
  })

  it('validates AnalyticsEventData variants and analyticsTrackSchema events strictly', () => {
    const productId = '11111111-1111-4111-8111-111111111111'
    const categoryId = '22222222-2222-4222-8222-222222222222'

    expect(ANALYTICS_EVENTS).toEqual([
      'page_view',
      'product_click',
      'cart_add',
      'checkout_start',
      'checkout_complete',
    ])

    expect(
      analyticsEventDataSchema.parse({
        categoryId,
        productId,
      }),
    ).toEqual({ categoryId, productId })

    expect(
      analyticsTrackSchema.parse({
        event: 'checkout_complete',
        slug: 'kopi-senja',
        metadata: {
          fulfillmentMode: 'DINE_IN',
          itemCount: 2,
          items: [{ productId, quantity: 2 }],
          transactionIntent: 'direct_order',
        },
      }),
    ).toMatchObject({ event: 'checkout_complete', slug: 'kopi-senja' })

    expect(
      analyticsTrackSchema.safeParse({
        event: 'product_click',
        slug: 'kopi-senja',
        metadata: {
          categoryId: null,
          price: 25000,
          productId,
        },
      }).success,
    ).toBe(false)
  })
})
