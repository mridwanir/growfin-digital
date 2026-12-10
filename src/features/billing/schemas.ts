import { z } from 'zod'

import { SELF_SERVE_TIERS } from './plans'

export const paymentUuidSchema = z.string().uuid('Invalid payment ID format')

export const checkoutRequestSchema = z
  .object({
    // Derived from PLAN_DEFINITIONS: legacy ids (starter, growth, scale) and trial/enterprise fail here.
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

export const midtransSnapResponseSchema = z.object({
  redirect_url: z.url(),
  token: z.string().min(1),
})

export const midtransStatusResponseSchema = z
  .object({
    fraud_status: z.string().optional(),
    gross_amount: z.union([z.string().trim().min(1), z.number().finite()]).optional(),
    order_id: z.string().trim().min(1).optional(),
    payment_type: z.string().optional(),
    signature_key: z.string().optional(),
    status_code: z.string().trim().min(1),
    status_message: z.string().optional(),
    transaction_id: z.string().optional(),
    transaction_status: z.string().trim().min(1).optional(),
    transaction_time: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const numericStatus = Number(data.status_code)
    const isSuccessBodyCode =
      Number.isFinite(numericStatus) && numericStatus >= 200 && numericStatus < 400
    if (isSuccessBodyCode && !data.order_id) {
      ctx.addIssue({
        code: 'custom',
        message: 'order_id is required for successful Midtrans status responses',
        path: ['order_id'],
      })
    }
    if (isSuccessBodyCode && !data.transaction_status) {
      ctx.addIssue({
        code: 'custom',
        message: 'transaction_status is required for successful Midtrans status responses',
        path: ['transaction_status'],
      })
    }
  })
