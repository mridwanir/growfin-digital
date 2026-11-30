import { z } from 'zod'

export const SELF_SERVE_TIERS = ['starter', 'growth', 'scale'] as const

export const paymentUuidSchema = z.string().uuid('Invalid payment ID format')

export const checkoutRequestSchema = z
  .object({
    packageTier: z.enum(SELF_SERVE_TIERS),
  })
  .strict()

export const verifyPaymentIdSchema = z
  .object({
    order_id: paymentUuidSchema.optional(),
    payment_id: paymentUuidSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.payment_id && !data.order_id) {
      ctx.addIssue({
        code: 'custom',
        message: 'Payment ID is required',
        path: ['payment_id'],
      })
    }
  })

export const verifyCheckoutBodySchema = z
  .object({
    paymentId: paymentUuidSchema,
  })
  .strict()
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
