import { z } from 'zod'

export const SELF_SERVE_TIERS = [
  'starter',
  'growth',
  'scale',
  'instan',
  'instant',
  'pro',
  'pro-basic',
  'pro-advanced',
] as const

export const orderUuidSchema = z.string().uuid('Invalid order ID format')

export const checkoutRequestSchema = z
  .object({
    package_tier: z.enum(SELF_SERVE_TIERS).optional(),
    packageTier: z.enum(SELF_SERVE_TIERS).optional(),
    slug: z.string().trim().min(1).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.packageTier && !data.package_tier) {
      ctx.addIssue({
        code: 'custom',
        message: 'Package tier is required',
        path: ['packageTier'],
      })
    }
  })

const verifyOrderIdBaseSchema = z.object({
  order_id: orderUuidSchema.optional(),
  orderId: orderUuidSchema.optional(),
})

function refineVerifyOrderId(data: { order_id?: string; orderId?: string }, ctx: z.RefinementCtx) {
  if (!data.order_id && !data.orderId) {
    ctx.addIssue({
      code: 'custom',
      message: 'Order ID is required',
      path: ['orderId'],
    })
  }
}

export const verifyOrderIdSchema = verifyOrderIdBaseSchema.superRefine(refineVerifyOrderId)

export const verifyCheckoutBodySchema = verifyOrderIdBaseSchema
  .strict()
  .superRefine(refineVerifyOrderId)

export const midtransNotificationSchema = z.object({
  fraud_status: z.string().optional(),
  gross_amount: z.union([z.string().trim().min(1), z.number().finite()]),
  order_id: z.string().trim().min(1),
  payment_type: z.string().optional(),
  signature_key: z.string().trim().min(1),
  status_code: z.string().trim().min(1),
  transaction_id: z.string().optional(),
  transaction_status: z.string().trim().min(1),
})
