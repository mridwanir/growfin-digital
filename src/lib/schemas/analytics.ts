import { z } from 'zod'

export const ANALYTICS_EVENTS = [
  'page_view',
  'product_click',
  'cart_add',
  'checkout_start',
  'checkout_complete',
] as const

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number]

export const acquisitionSchema = z
  .object({
    campaign: z.string().trim().min(1).optional(),
    medium: z.string().trim().min(1).optional(),
    referrer: z.string().trim().min(1).optional(),
    source: z.string().trim().min(1).optional(),
  })
  .strict()

export type Acquisition = z.infer<typeof acquisitionSchema>

export const productClickEventDataSchema = z
  .object({
    categoryId: z.string().uuid().nullable(),
    productId: z.string().uuid(),
  })
  .strict()

export type ProductClickEventData = z.infer<typeof productClickEventDataSchema>

export const cartAddEventDataSchema = z
  .object({
    categoryId: z.string().uuid().nullable(),
    productId: z.string().uuid(),
    quantity: z.number().int().min(1).max(999),
  })
  .strict()

export type CartAddEventData = z.infer<typeof cartAddEventDataSchema>

export const checkoutCompleteEventDataSchema = z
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

export type CheckoutCompleteEventData = z.infer<typeof checkoutCompleteEventDataSchema>

export const analyticsEventDataSchema = z.union([
  productClickEventDataSchema,
  cartAddEventDataSchema,
  checkoutCompleteEventDataSchema,
])

export type AnalyticsEventData = z.infer<typeof analyticsEventDataSchema>

const slugSchema = z.string().trim().min(1, 'Slug is required')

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
      metadata: productClickEventDataSchema,
      slug: slugSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal('cart_add'),
      metadata: cartAddEventDataSchema,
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
      metadata: checkoutCompleteEventDataSchema,
      slug: slugSchema,
    })
    .strict(),
])

export type TrackEventPayload = z.infer<typeof analyticsTrackSchema>
