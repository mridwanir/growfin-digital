import type { SubscriptionTier } from './plans'
import type { Tenant } from '@/db/schema/auth'
import type { subscriptionPayments } from '@/db/schema/subscription-payments'
import type { TenantContextResult } from '@/features/auth'
import type { AppLocale } from '@/lib/i18n/locales'

export class PaymentAmountMismatchError extends Error {
  readonly expectedAmount: number
  readonly paymentId: string
  readonly receivedAmount: number | null | undefined

  constructor(params: {
    expectedAmount: number
    paymentId: string
    receivedAmount: number | null | undefined
  }) {
    super(
      `Payment amount mismatch for payment ${params.paymentId}: expected ${params.expectedAmount}, received ${String(params.receivedAmount)}`,
    )
    this.name = 'PaymentAmountMismatchError'
    this.expectedAmount = params.expectedAmount
    this.paymentId = params.paymentId
    this.receivedAmount = params.receivedAmount
  }
}

export class InvalidSubscriptionTierError extends Error {
  readonly tier: unknown

  constructor(tier: unknown) {
    super(`Invalid subscription tier: ${String(tier)}`)
    this.name = 'InvalidSubscriptionTierError'
    this.tier = tier
  }
}

export type MidtransApiErrorCode =
  | 'EXPIRED'
  | 'NOT_FOUND'
  | 'TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'VALIDATION_ERROR'

export class MidtransApiError extends Error {
  readonly code: MidtransApiErrorCode
  readonly httpStatus?: number
  readonly upstreamStatusCode?: string

  constructor(
    params: {
      code: MidtransApiErrorCode
      httpStatus?: number
      message: string
      upstreamStatusCode?: string
    },
    options?: ErrorOptions,
  ) {
    super(params.message, options)
    this.name = 'MidtransApiError'
    this.code = params.code
    this.httpStatus = params.httpStatus
    this.upstreamStatusCode = params.upstreamStatusCode
  }
}

export interface CreateSnapTransactionParams {
  orderId: string
  grossAmount: number
  customerDetails?: {
    email?: string
    firstName?: string
    lastName?: string
    phone?: string
  }
}

export interface SnapTransactionResponse {
  token: string
  redirectUrl: string
}

export interface MidtransStatusResponse {
  status_code: string
  status_message?: string
  transaction_id?: string
  order_id: string
  gross_amount?: string
  payment_type?: string
  transaction_time?: string
  transaction_status: string
  fraud_status?: string
  signature_key?: string
}

export interface ActivateSubscriptionPaymentParams {
  paymentId: string
  paymentMethod?: string | null
  paymentGatewayRef?: string | null
  grossAmount?: number | null
}

export interface ActivationResult {
  payment: typeof subscriptionPayments.$inferSelect
  tenant: Tenant
  alreadyPaid: boolean
}

export interface InvoiceEmailParams {
  toEmail?: string
  userId?: string | null
  locale?: AppLocale | null
  businessName: string
  orderId: string
  paidAt?: Date
  amount: number
  packageTier?: string | null
  paymentMethod?: string | null
  slug: string
}

export interface CreateCheckoutSessionParams {
  packageTier: string
  tenantContext?: TenantContextResult
}

export type CreateCheckoutSessionResult =
  | {
      amount: number
      paymentId: string
      redirectUrl: string
      success: true
      token: string
    }
  | {
      error: string
      status: number
      success: false
    }

export type VerifyCheckoutResult =
  | {
      alreadyPaid?: boolean
      error?: string
      paymentGatewayRef: string | null
      paymentId: string
      paymentMethod: string | null
      status: string
      success: boolean
      tenantId: string
      tenantSlug: string
      tier: SubscriptionTier
    }
  | {
      error: string
      status: number
      success: false
    }
export interface MidtransNotificationPayload {
  order_id?: string
  status_code?: string
  gross_amount?: string
  signature_key?: string
  transaction_status?: string
  fraud_status?: string
  payment_type?: string
  transaction_id?: string
  [key: string]: unknown
}

export interface MidtransNotificationResult {
  message?: string
  error?: string
  fieldErrors?: Record<string, string[] | undefined>
  status: number
}

export type {
  PaymentKind,
  SubscriptionPayment,
  SubscriptionPaymentStatus,
} from '@/db/schema/subscription-payments'
export type { SubscriptionTier }
