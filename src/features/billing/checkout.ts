import type {
  CreateCheckoutSessionParams,
  CreateCheckoutSessionResult,
  MidtransNotificationResult,
  ServerCheckoutPricingResult,
  VerifyCheckoutResult,
} from './types'
import type { TenantContextResult } from '@/features/auth'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { orders } from '@/db/schema/orders'
import { resolveActiveTenantContext } from '@/features/auth/server'
import { siteConfig } from '@/lib/site-config'

import { activateOrderAndTenant, markOrderFailedOrExpired } from './activation'
import {
  createSnapTransaction,
  fetchMidtransStatus,
  isSettlementOrAccept,
  verifyMidtransSignature,
} from './midtrans-client'
import { normalizePackageTier } from './tier'
import { PaymentAmountMismatchError } from './types'

import 'server-only'

const SELF_SERVE_TIER_TO_PRICING_ID: Record<string, string> = {
  instan: 'instan',
  instant: 'instan',
  pro: 'pro-basic',
  'pro-advanced': 'pro-advanced',
  'pro-basic': 'pro-basic',
}

const uuidSchema = z.string().uuid('Invalid order ID format')

const midtransNotificationSchema = z.object({
  fraud_status: z.string().optional(),
  gross_amount: z.union([z.string().trim().min(1), z.number().finite()]),
  order_id: z.string().trim().min(1),
  payment_type: z.string().optional(),
  signature_key: z.string().trim().min(1),
  status_code: z.string().trim().min(1),
  transaction_id: z.string().optional(),
  transaction_status: z.string().trim().min(1),
})

export function resolveServerCheckoutPricing(
  packageTier?: string | null,
): ServerCheckoutPricingResult {
  if (typeof packageTier !== 'string' || !packageTier.trim()) {
    return {
      error: 'Package tier is required',
      success: false,
    }
  }

  const normalizedInput = packageTier.trim()
  if (normalizedInput === 'enterprise') {
    return {
      error: 'Enterprise tier is not available for self-serve checkout',
      success: false,
    }
  }

  const pricingId = Object.hasOwn(SELF_SERVE_TIER_TO_PRICING_ID, normalizedInput)
    ? SELF_SERVE_TIER_TO_PRICING_ID[normalizedInput]
    : undefined
  if (!pricingId) {
    return {
      error: `Unsupported package tier: ${normalizedInput}`,
      success: false,
    }
  }

  const matchedPricing = siteConfig.pricing.find(p => p.id === pricingId)
  if (!matchedPricing || typeof matchedPricing.priceNumeric !== 'number') {
    return {
      error: `Pricing configuration not found for tier: ${normalizedInput}`,
      success: false,
    }
  }

  return {
    amount: Math.round(matchedPricing.priceNumeric),
    pricingId: matchedPricing.id,
    success: true,
    targetTier: normalizePackageTier(matchedPricing.id),
  }
}

export async function createCheckoutSession(
  params: CreateCheckoutSessionParams,
): Promise<CreateCheckoutSessionResult> {
  const tenantContext = params.tenantContext ?? (await resolveActiveTenantContext())

  if (tenantContext.status === 'unauthenticated') {
    return {
      error: 'Unauthorized',
      status: 401,
      success: false,
    }
  }

  if (tenantContext.status === 'no_tenant') {
    return {
      error: 'Tenant not found or forbidden',
      status: 403,
      success: false,
    }
  }

  const { currentTenant, session } = tenantContext

  if (params.slug !== undefined && params.slug !== currentTenant.slug) {
    return {
      error: 'Tenant not found or forbidden',
      status: 403,
      success: false,
    }
  }

  if (params.amount !== undefined) {
    return {
      error: 'Client-supplied amount is not allowed',
      status: 400,
      success: false,
    }
  }

  const pricingResult = resolveServerCheckoutPricing(params.packageTier)
  if (!pricingResult.success) {
    return {
      error: pricingResult.error,
      status: 400,
      success: false,
    }
  }

  const [newOrder] = await db
    .insert(orders)
    .values({
      amount: pricingResult.amount,
      organizationId: currentTenant.id,
      snapshotTier: pricingResult.targetTier,
      status: 'pending',
      userId: session.user.id,
    })
    .returning()

  const snapResult = await createSnapTransaction({
    grossAmount: pricingResult.amount,
    orderId: newOrder.id,
    customerDetails: {
      firstName: currentTenant.name,
    },
  })

  return {
    amount: pricingResult.amount,
    orderId: newOrder.id,
    redirectUrl: snapResult.redirectUrl,
    success: true,
    token: snapResult.token,
  }
}

export async function getCheckoutOrderStatus(
  orderId: string,
  providedTenantContext?: TenantContextResult,
) {
  const tenantContext = providedTenantContext ?? (await resolveActiveTenantContext())

  if (tenantContext.status === 'unauthenticated') {
    return {
      error: 'Unauthorized',
      status: 401,
      success: false as const,
    }
  }

  if (tenantContext.status === 'no_tenant') {
    return {
      error: 'Tenant not found or forbidden',
      status: 403,
      success: false as const,
    }
  }

  if (!orderId) {
    return {
      error: 'Order ID is required',
      status: 400,
      success: false as const,
    }
  }

  if (!uuidSchema.safeParse(orderId).success) {
    return {
      error: 'Invalid order ID format',
      status: 400,
      success: false as const,
    }
  }

  const { currentTenant } = tenantContext

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.organizationId, currentTenant.id)))

  if (!order) {
    return {
      error: 'Order not found',
      status: 404,
      success: false as const,
    }
  }

  if (order.status === 'paid') {
    return {
      alreadyPaid: true,
      orderId: order.id,
      paymentGatewayRef: order.paymentGatewayRef,
      paymentMethod: order.paymentMethod,
      status: 'paid',
      success: true as const,
      tenantId: currentTenant.id,
      tenantSlug: currentTenant.slug,
    }
  }

  return {
    orderId: order.id,
    paymentGatewayRef: order.paymentGatewayRef,
    paymentMethod: order.paymentMethod,
    status: order.status,
    success: false as const,
  }
}

export async function verifyCheckoutOrder({
  orderId,
  paymentGatewayRef,
  paymentMethod,
  tenantContext: providedTenantContext,
}: {
  orderId: string
  paymentGatewayRef?: string | null
  paymentMethod?: string | null
  tenantContext?: TenantContextResult
}): Promise<VerifyCheckoutResult> {
  const tenantContext = providedTenantContext ?? (await resolveActiveTenantContext())

  if (tenantContext.status === 'unauthenticated') {
    return {
      error: 'Unauthorized',
      status: 401,
      success: false,
    }
  }

  if (tenantContext.status === 'no_tenant') {
    return {
      error: 'Tenant not found or forbidden',
      status: 403,
      success: false,
    }
  }

  if (!orderId) {
    return {
      error: 'Order ID is required',
      status: 400,
      success: false,
    }
  }

  if (!uuidSchema.safeParse(orderId).success) {
    return {
      error: 'Invalid order ID format',
      status: 400,
      success: false,
    }
  }

  const { currentTenant } = tenantContext

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.organizationId, currentTenant.id)))

  if (!order) {
    return {
      error: 'Order not found',
      status: 404,
      success: false,
    }
  }

  if (order.status === 'paid') {
    return {
      alreadyPaid: true,
      orderId: order.id,
      paymentGatewayRef: order.paymentGatewayRef,
      paymentMethod: order.paymentMethod,
      status: 'paid',
      success: true,
      tenantId: currentTenant.id,
      tenantSlug: currentTenant.slug,
    }
  }

  const midtransStatus = await fetchMidtransStatus(order.id)

  if (isSettlementOrAccept(midtransStatus)) {
    const rawGrossAmount = midtransStatus.gross_amount
    const grossAmount =
      rawGrossAmount !== undefined &&
      rawGrossAmount !== null &&
      String(rawGrossAmount).trim() !== ''
        ? Number(rawGrossAmount)
        : null

    try {
      const activation = await activateOrderAndTenant({
        grossAmount,
        orderId: order.id,
        paymentGatewayRef: midtransStatus.transaction_id || paymentGatewayRef,
        paymentMethod: midtransStatus.payment_type || paymentMethod,
      })

      return {
        alreadyPaid: activation.alreadyPaid,
        orderId: activation.order.id,
        paymentGatewayRef: activation.order.paymentGatewayRef,
        paymentMethod: activation.order.paymentMethod,
        status: activation.order.status,
        success: true,
        tenantId: activation.tenant.id,
        tenantSlug: activation.tenant.slug,
      }
    } catch (error) {
      if (error instanceof PaymentAmountMismatchError) {
        console.error('[Midtrans Integrity Alert] Verification payment amount mismatch:', {
          expectedAmount: error.expectedAmount,
          orderId: error.orderId,
          receivedAmount: error.receivedAmount,
        })
        return {
          error: 'Payment amount mismatch',
          status: 400,
          success: false,
        }
      }
      throw error
    }
  }

  return {
    error: `Payment status not accepted: ${midtransStatus.transaction_status}`,
    orderId: order.id,
    paymentGatewayRef: midtransStatus.transaction_id || paymentGatewayRef,
    paymentMethod: midtransStatus.payment_type || paymentMethod,
    status: midtransStatus.transaction_status,
    success: false,
    tenantId: currentTenant.id,
    tenantSlug: currentTenant.slug,
  }
}

export async function handleMidtransNotification(
  payload: unknown,
): Promise<MidtransNotificationResult> {
  const parsed = midtransNotificationSchema.safeParse(payload)
  if (!parsed.success) {
    return {
      error: 'Missing or invalid required notification fields',
      fieldErrors: parsed.error.flatten().fieldErrors,
      status: 400,
    }
  }

  const {
    fraud_status,
    gross_amount,
    order_id,
    payment_type,
    signature_key,
    status_code,
    transaction_id,
    transaction_status,
  } = parsed.data

  const isSignatureValid = verifyMidtransSignature({
    grossAmount: String(gross_amount),
    orderId: order_id,
    receivedSignature: signature_key,
    statusCode: status_code,
  })

  if (!isSignatureValid) {
    console.warn('[Midtrans Webhook] Invalid signature rejected:', { order_id })
    return {
      error: 'Invalid signature',
      status: 401,
    }
  }

  const orderIdParsed = uuidSchema.safeParse(order_id)
  if (!orderIdParsed.success) {
    return {
      error: 'Invalid order ID format',
      fieldErrors: { order_id: ['Invalid order ID format'] },
      status: 400,
    }
  }

  const [order] = await db.select().from(orders).where(eq(orders.id, orderIdParsed.data))
  if (!order) {
    return {
      error: 'Order not found',
      status: 404,
    }
  }

  if (order.status === 'paid') {
    return {
      message: 'Order already processed',
      status: 200,
    }
  }

  if (isSettlementOrAccept({ fraud_status, transaction_status })) {
    const parsedGrossAmount = String(gross_amount).trim() === '' ? Number.NaN : Number(gross_amount)

    try {
      await activateOrderAndTenant({
        grossAmount: parsedGrossAmount,
        orderId: order.id,
        paymentGatewayRef: transaction_id || null,
        paymentMethod: payment_type || null,
      })
    } catch (error) {
      if (error instanceof PaymentAmountMismatchError) {
        console.error('[Midtrans Integrity Alert] Webhook payment amount mismatch:', {
          expectedAmount: error.expectedAmount,
          orderId: error.orderId,
          receivedAmount: error.receivedAmount,
        })
        return {
          error: 'Payment amount mismatch',
          status: 400,
        }
      }
      throw error
    }

    return {
      message: 'Payment successfully verified and business published',
      status: 200,
    }
  }

  if (transaction_status === 'cancel' || transaction_status === 'deny') {
    await markOrderFailedOrExpired({
      orderId: order.id,
      status: 'failed',
    })
    return {
      message: 'Notification processed: order failed',
      status: 200,
    }
  }

  if (transaction_status === 'expire') {
    await markOrderFailedOrExpired({
      orderId: order.id,
      status: 'expired',
    })
    return {
      message: 'Notification processed: order expired',
      status: 200,
    }
  }

  return {
    message: `Notification processed: order status ${transaction_status}`,
    status: 200,
  }
}
