import type { Acquisition, AnalyticsEventData } from '@/db/schema/analytics'

import { z } from 'zod'

export type { Acquisition, AnalyticsEventData }

export const ANALYTICS_EVENTS = [
  'page_view',
  'product_click',
  'cart_add',
  'checkout_start',
  'checkout_complete',
] as const

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number]
export type AnalyticsEvent = AnalyticsEventName

const slugSchema = z.string().trim().min(1, 'Slug is required')

const productClickMetadataSchema = z
  .object({
    categoryId: z.string().uuid().nullable(),
    productId: z.string().uuid(),
  })
  .strict()

const cartAddMetadataSchema = z
  .object({
    categoryId: z.string().uuid().nullable(),
    productId: z.string().uuid(),
    quantity: z.number().int().min(1).max(999),
  })
  .strict()

const checkoutCompleteMetadataSchema = z
  .object({
    fulfillmentMode: z.enum(['DINE_IN', 'TAKEAWAY', 'PICKUP', 'DELIVERY']).optional(),
    itemCount: z.number().int().min(1),
    items: z
      .array(
        z
          .object({
            productId: z.string().uuid(),
            quantity: z.number().int().min(1),
          })
          .strict(),
      )
      .max(100),
    transactionIntent: z.enum([
      'direct_order',
      'appointment_booking',
      'inquiry_quote',
      'reservation',
    ]),
  })
  .strict()

export const analyticsTrackSchema = z.discriminatedUnion('event', [
  z
    .object({
      event: z.literal('page_view'),
      metadata: z.null().optional(),
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('product_click'),
      metadata: productClickMetadataSchema,
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('cart_add'),
      metadata: cartAddMetadataSchema,
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('checkout_start'),
      metadata: z.null().optional(),
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('checkout_complete'),
      metadata: checkoutCompleteMetadataSchema,
      slug: slugSchema,
    })
    .strict(),
])

export type TrackEventPayload = z.infer<typeof analyticsTrackSchema>

export interface TenantAnalyticsMetrics {
  checkoutCompletes: number
  checkoutStarts: number
  conversionRate: number
  pageViews: number
  topSources: Array<{ count: number; source: string }>
  uniqueVisitors: number
}
