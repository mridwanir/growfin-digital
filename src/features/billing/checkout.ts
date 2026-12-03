import type {
  CreateCheckoutSessionParams,
  CreateCheckoutSessionResult,
  MidtransNotificationResult,
  VerifyCheckoutResult,
} from './types'
import type { TenantContextResult } from '@/features/auth'

import { and, eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@/db'
import { subscriptionPayments } from '@/db/schema/subscription-payments'
import { resolveActiveTenantContext } from '@/features/auth/server'

import { activateSubscriptionPayment, markSubscriptionPaymentFailedOrExpired } from './activation'
import {
  createSnapTransaction,
  fetchMidtransStatus,
  isSettlementOrAccept,
  verifyMidtransSignature,
} from './midtrans-client'
import { calculateCheckoutAmount } from './policy'
import { midtransNotificationSchema, paymentUuidSchema } from './schemas'
import { MidtransApiError, PaymentAmountMismatchError } from './types'

import 'server-only'

async function handleSnapCheckoutError(
  error: unknown,
  paymentId: string,
): Promise<CreateCheckoutSessionResult> {
  if (error instanceof MidtransApiError) {
    if (error.code === 'TIMEOUT') {
      return {
        error: 'Payment gateway timed out. Please try again.',
        status: 504,
        success: false,
      }
    }
    if (error.httpStatus !== undefined && error.httpStatus >= 400 && error.httpStatus < 500) {
      await markSubscriptionPaymentFailedOrExpired({
        paymentId,
        status: 'failed',
      })
    }
    return {
      error: 'Payment gateway is temporarily unavailable. Please try again.',
      status: 502,
      success: false,
    }
  }

  console.error('[Checkout Snap Unexpected Error]:', error)
  return {
    error: 'Payment gateway is temporarily unavailable. Please try again.',
    status: 502,
    success: false,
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

  const pricingResult = calculateCheckoutAmount(currentTenant, params.packageTier)
  if (!pricingResult.success) {
    return {
      error: pricingResult.error,
      status: pricingResult.status,
      success: false,
    }
  }

  const [newPayment] = await db
    .insert(subscriptionPayments)
    .values({
      amount: pricingResult.amountIdr,
      fromTier: pricingResult.fromTier,
      organizationId: currentTenant.id,
      paymentKind: pricingResult.paymentKind,
      snapshotTier: pricingResult.targetTier,
      status: 'pending',
      userId: session.user.id,
    })
    .returning()

  try {
    const snapResult = await createSnapTransaction({
      grossAmount: pricingResult.amountIdr,
      orderId: newPayment.id,
      customerDetails: {
        firstName: currentTenant.name,
      },
    })

    return {
      amount: pricingResult.amountIdr,
      paymentId: newPayment.id,
      redirectUrl: snapResult.redirectUrl,
      success: true,
      token: snapResult.token,
    }
  } catch (error) {
    return handleSnapCheckoutError(error, newPayment.id)
  }
}

async function resolveAuthorizedCheckoutPayment(
  paymentId: string,
  providedTenantContext?: TenantContextResult,
) {
  const tenantContext = providedTenantContext ?? (await resolveActiveTenantContext())

  if (tenantContext.status === 'unauthenticated') {
    return {
      ok: false as const,
      response: {
        error: 'Unauthorized',
        status: 401 as const,
        success: false as const,
      },
    }
  }

  if (tenantContext.status === 'no_tenant') {
    return {
      ok: false as const,
      response: {
        error: 'Tenant not found or forbidden',
        status: 403 as const,
        success: false as const,
      },
    }
  }

  if (!paymentId) {
    return {
      ok: false as const,
      response: {
        error: 'Payment ID is required',
        status: 400 as const,
        success: false as const,
      },
    }
  }

  if (!paymentUuidSchema.safeParse(paymentId).success) {
    return {
      ok: false as const,
      response: {
        error: 'Invalid payment ID format',
        status: 400 as const,
        success: false as const,
      },
    }
  }

  const { currentTenant } = tenantContext

  const [payment] = await db
    .select()
    .from(subscriptionPayments)
    .where(
      and(
        eq(subscriptionPayments.id, paymentId),
        eq(subscriptionPayments.organizationId, currentTenant.id),
      ),
    )

  if (!payment) {
    return {
      ok: false as const,
      response: {
        error: 'Payment not found',
        status: 404 as const,
        success: false as const,
      },
    }
  }

  return { currentTenant, ok: true as const, payment }
}

export async function getCheckoutPaymentStatus(
  paymentId: string,
  providedTenantContext?: TenantContextResult,
) {
  const authorized = await resolveAuthorizedCheckoutPayment(paymentId, providedTenantContext)
  if (!authorized.ok) {
    return authorized.response
  }

  const { payment } = authorized
  const alreadyPaid = payment.status === 'paid'

  return {
    alreadyPaid,
    paymentGatewayRef: payment.paymentGatewayRef,
    paymentId: payment.id,
    paymentMethod: payment.paymentMethod,
    status: payment.status,
    success: alreadyPaid,
    tier: payment.snapshotTier,
  }
}

async function handleVerifyMidtransError(
  error: unknown,
  payment: {
    id: string
    paymentGatewayRef: string | null
    paymentMethod: string | null
    snapshotTier: typeof subscriptionPayments.$inferSelect.snapshotTier
    status: string
  },
  currentTenant: { id: string; slug: string },
): Promise<VerifyCheckoutResult> {
  if (!(error instanceof MidtransApiError)) {
    console.error('[Checkout Verify Unexpected Error]:', error)
    return {
      error: 'Payment gateway is temporarily unavailable. Please try again.',
      status: 502,
      success: false,
    }
  }

  if (error.code === 'NOT_FOUND') {
    return {
      error: 'Payment has not been initiated at gateway yet',
      paymentGatewayRef: payment.paymentGatewayRef,
      paymentId: payment.id,
      paymentMethod: payment.paymentMethod,
      status: payment.status === 'pending' ? 'pending' : payment.status,
      success: false,
      tenantId: currentTenant.id,
      tenantSlug: currentTenant.slug,
      tier: payment.snapshotTier,
    }
  }

  if (error.code === 'EXPIRED') {
    await markSubscriptionPaymentFailedOrExpired({
      paymentId: payment.id,
      status: 'expired',
    })
    return {
      error: 'Payment transaction has expired',
      paymentGatewayRef: payment.paymentGatewayRef,
      paymentId: payment.id,
      paymentMethod: payment.paymentMethod,
      status: 'expired',
      success: false,
      tenantId: currentTenant.id,
      tenantSlug: currentTenant.slug,
      tier: payment.snapshotTier,
    }
  }

  if (error.code === 'TIMEOUT') {
    return {
      error: 'Payment gateway timed out. Please try again.',
      status: 504,
      success: false,
    }
  }

  return {
    error: 'Payment gateway is temporarily unavailable. Please try again.',
    status: 502,
    success: false,
  }
}

export async function verifyCheckoutPayment({
  paymentId,
  tenantContext: providedTenantContext,
}: {
  paymentId: string
  tenantContext?: TenantContextResult
}): Promise<VerifyCheckoutResult> {
  const authorized = await resolveAuthorizedCheckoutPayment(paymentId, providedTenantContext)
  if (!authorized.ok) {
    return authorized.response
  }

  const { currentTenant, payment } = authorized
  if (payment.status === 'paid') {
    return {
      alreadyPaid: true,
      paymentGatewayRef: payment.paymentGatewayRef,
      paymentId: payment.id,
      paymentMethod: payment.paymentMethod,
      status: 'paid',
      success: true,
      tenantId: currentTenant.id,
      tenantSlug: currentTenant.slug,
      tier: payment.snapshotTier,
    }
  }

  let midtransStatus
  try {
    midtransStatus = await fetchMidtransStatus(payment.id)
  } catch (error) {
    return handleVerifyMidtransError(error, payment, currentTenant)
  }
  if (isSettlementOrAccept(midtransStatus)) {
    const rawGrossAmount = midtransStatus.gross_amount
    const grossAmount =
      rawGrossAmount !== undefined &&
      rawGrossAmount !== null &&
      String(rawGrossAmount).trim() !== ''
        ? Number(rawGrossAmount)
        : null

    try {
      const activation = await activateSubscriptionPayment({
        grossAmount,
        paymentGatewayRef: midtransStatus.transaction_id || null,
        paymentId: payment.id,
        paymentMethod: midtransStatus.payment_type || null,
      })

      return {
        alreadyPaid: activation.alreadyPaid,
        paymentGatewayRef: activation.payment.paymentGatewayRef,
        paymentId: activation.payment.id,
        paymentMethod: activation.payment.paymentMethod,
        status: activation.payment.status,
        success: true,
        tenantId: activation.tenant.id,
        tenantSlug: activation.tenant.slug,
        tier: activation.payment.snapshotTier,
      }
    } catch (error) {
      const mismatchResponse = handleActivationMismatch(error, 'Verification')
      if (mismatchResponse) {
        return mismatchResponse
      }
      throw error
    }
  }

  return {
    error: `Payment status not accepted: ${midtransStatus.transaction_status}`,
    paymentGatewayRef: midtransStatus.transaction_id || null,
    paymentId: payment.id,
    paymentMethod: midtransStatus.payment_type || null,
    status: midtransStatus.transaction_status,
    success: false,
    tenantId: currentTenant.id,
    tenantSlug: currentTenant.slug,
    tier: payment.snapshotTier,
  }
}

function handleActivationMismatch(
  error: unknown,
  source: 'Verification' | 'Webhook',
): { error: string; status: 400; success: false } | null {
  if (!(error instanceof PaymentAmountMismatchError)) {
    return null
  }
  console.error(`[Midtrans Integrity Alert] ${source} payment amount mismatch:`, {
    expectedAmount: error.expectedAmount,
    paymentId: error.paymentId,
    receivedAmount: error.receivedAmount,
  })
  return {
    error: 'Payment amount mismatch',
    status: 400,
    success: false,
  }
}

export async function handleMidtransNotification(
  payload: unknown,
): Promise<MidtransNotificationResult> {
  const parsed = midtransNotificationSchema.safeParse(payload)
  if (!parsed.success) {
    return {
      error: 'Missing or invalid required notification fields',
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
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

  const paymentIdParsed = paymentUuidSchema.safeParse(order_id)
  if (!paymentIdParsed.success) {
    return {
      error: 'Invalid payment ID format',
      fieldErrors: { order_id: ['Invalid payment ID format'] },
      status: 400,
    }
  }

  const [payment] = await db
    .select()
    .from(subscriptionPayments)
    .where(eq(subscriptionPayments.id, paymentIdParsed.data))
  if (!payment) {
    return {
      error: 'Payment not found',
      status: 404,
    }
  }

  if (payment.status === 'paid') {
    return {
      message: 'Payment already processed',
      status: 200,
    }
  }

  if (isSettlementOrAccept({ fraud_status, transaction_status })) {
    const parsedGrossAmount = String(gross_amount).trim() === '' ? Number.NaN : Number(gross_amount)

    try {
      await activateSubscriptionPayment({
        grossAmount: parsedGrossAmount,
        paymentGatewayRef: transaction_id || null,
        paymentId: payment.id,
        paymentMethod: payment_type || null,
      })
    } catch (error) {
      const mismatchResponse = handleActivationMismatch(error, 'Webhook')
      if (mismatchResponse) {
        return mismatchResponse
      }
      throw error
    }

    return {
      message: 'Payment successfully verified and storefront published',
      status: 200,
    }
  }

  if (transaction_status === 'cancel' || transaction_status === 'deny') {
    await markSubscriptionPaymentFailedOrExpired({
      paymentId: payment.id,
      status: 'failed',
    })
    return {
      message: 'Notification processed: payment failed',
      status: 200,
    }
  }

  if (transaction_status === 'expire') {
    await markSubscriptionPaymentFailedOrExpired({
      paymentId: payment.id,
      status: 'expired',
    })
    return {
      message: 'Notification processed: payment expired',
      status: 200,
    }
  }

  return {
    message: `Notification processed: payment status ${transaction_status}`,
    status: 200,
  }
}
