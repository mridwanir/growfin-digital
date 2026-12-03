import type {
  CreateSnapTransactionParams,
  MidtransStatusResponse,
  SnapTransactionResponse,
} from './types'

import crypto from 'node:crypto'

import { env } from '@/lib/env'
import { fetchWithResilience, HttpTimeoutError, HttpUpstreamError } from '@/lib/http/client'

import { midtransSnapResponseSchema, midtransStatusResponseSchema } from './schemas'
import { MidtransApiError } from './types'

import 'server-only'

const MIDTRANS_SNAP_PRODUCTION_URL = 'https://app.midtrans.com/snap/v1/transactions'
const MIDTRANS_SNAP_SANDBOX_URL = 'https://app.sandbox.midtrans.com/snap/v1/transactions'

const MIDTRANS_STATUS_PRODUCTION_URL = 'https://api.midtrans.com/v2'
const MIDTRANS_STATUS_SANDBOX_URL = 'https://api.sandbox.midtrans.com/v2'

const MIDTRANS_SNAP_TIMEOUT_MS = 10_000
const MIDTRANS_STATUS_ATTEMPT_TIMEOUT_MS = 6_000
const MIDTRANS_STATUS_TOTAL_TIMEOUT_MS = 15_000

function getBasicAuthHeader(): string {
  const serverKey = env.MIDTRANS_SERVER_KEY
  const authBuffer = Buffer.from(`${serverKey}:`).toString('base64')
  return `Basic ${authBuffer}`
}

function isMidtransProduction(): boolean {
  const value: unknown = env.MIDTRANS_IS_PRODUCTION
  if (typeof value === 'boolean') {
    return value
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    return (
      normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on'
    )
  }
  return false
}

function mapTransportError(error: unknown, operation: 'Snap' | 'Status'): MidtransApiError {
  if (error instanceof MidtransApiError) {
    return error
  }
  if (error instanceof HttpTimeoutError) {
    console.error(`[Midtrans ${operation} Timeout]:`, error.message)
    return new MidtransApiError(
      {
        code: 'TIMEOUT',
        message: `Midtrans ${operation} request timed out`,
      },
      { cause: error },
    )
  }
  if (error instanceof HttpUpstreamError) {
    console.error(`[Midtrans ${operation} Error]:`, {
      body: error.bodyText,
      status: error.status,
    })
    return new MidtransApiError(
      {
        code: 'UPSTREAM_ERROR',
        httpStatus: error.status,
        message: `Midtrans ${operation} failed with status ${error.status}`,
      },
      { cause: error },
    )
  }
  console.error(`[Midtrans ${operation} Network Error]:`, error)
  return new MidtransApiError(
    {
      code: 'UPSTREAM_ERROR',
      message: `Midtrans ${operation} request failed`,
    },
    { cause: error },
  )
}

export async function createSnapTransaction(
  params: CreateSnapTransactionParams,
): Promise<SnapTransactionResponse> {
  const isProd = isMidtransProduction()
  const endpoint = isProd ? MIDTRANS_SNAP_PRODUCTION_URL : MIDTRANS_SNAP_SANDBOX_URL

  const payload = {
    customer_details: params.customerDetails,
    transaction_details: {
      gross_amount: Math.round(params.grossAmount),
      order_id: params.orderId,
    },
  }

  let rawJson: unknown
  let httpStatus: number
  try {
    const response = await fetchWithResilience(
      endpoint,
      {
        body: JSON.stringify(payload),
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: getBasicAuthHeader(),
          'Content-Type': 'application/json',
        },
      },
      {
        maxRetries: 0,
        perAttemptTimeoutMs: MIDTRANS_SNAP_TIMEOUT_MS,
        totalTimeoutMs: MIDTRANS_SNAP_TIMEOUT_MS,
      },
    )
    httpStatus = response.status
    try {
      rawJson = await response.json()
    } catch (parseError) {
      throw new MidtransApiError(
        {
          code: 'VALIDATION_ERROR',
          httpStatus,
          message: 'Midtrans Snap returned invalid JSON',
        },
        { cause: parseError },
      )
    }
  } catch (error) {
    throw mapTransportError(error, 'Snap')
  }

  const parsed = midtransSnapResponseSchema.safeParse(rawJson)
  if (!parsed.success) {
    console.error('[Midtrans Snap Validation Error]:', parsed.error.issues)
    throw new MidtransApiError({
      code: 'VALIDATION_ERROR',
      httpStatus,
      message: 'Midtrans Snap response failed schema validation',
    })
  }

  return {
    redirectUrl: parsed.data.redirect_url,
    token: parsed.data.token,
  }
}

export async function fetchMidtransStatus(orderId: string): Promise<MidtransStatusResponse> {
  const isProd = isMidtransProduction()
  const baseUrl = isProd ? MIDTRANS_STATUS_PRODUCTION_URL : MIDTRANS_STATUS_SANDBOX_URL
  const endpoint = `${baseUrl}/${encodeURIComponent(orderId)}/status`

  let rawJson: unknown
  let httpStatus: number
  try {
    const response = await fetchWithResilience(
      endpoint,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: getBasicAuthHeader(),
          'Content-Type': 'application/json',
        },
      },
      {
        maxRetries: 2,
        perAttemptTimeoutMs: MIDTRANS_STATUS_ATTEMPT_TIMEOUT_MS,
        retryMethods: ['GET'],
        totalTimeoutMs: MIDTRANS_STATUS_TOTAL_TIMEOUT_MS,
      },
    )
    httpStatus = response.status
    try {
      rawJson = await response.json()
    } catch (parseError) {
      throw new MidtransApiError(
        {
          code: 'VALIDATION_ERROR',
          httpStatus,
          message: 'Midtrans Status returned invalid JSON',
        },
        { cause: parseError },
      )
    }
  } catch (error) {
    throw mapTransportError(error, 'Status')
  }

  const parsed = midtransStatusResponseSchema.safeParse(rawJson)
  if (!parsed.success) {
    console.error('[Midtrans Status Validation Error]:', parsed.error.issues)
    throw new MidtransApiError({
      code: 'VALIDATION_ERROR',
      httpStatus,
      message: 'Midtrans Status response failed schema validation',
    })
  }

  const data = parsed.data
  if (data.status_code === '407') {
    throw new MidtransApiError({
      code: 'EXPIRED',
      httpStatus,
      message: data.status_message || 'Midtrans transaction expired',
      upstreamStatusCode: '407',
    })
  }

  if (data.status_code === '404') {
    throw new MidtransApiError({
      code: 'NOT_FOUND',
      httpStatus,
      message: data.status_message || 'Midtrans transaction not found',
      upstreamStatusCode: '404',
    })
  }

  const numericBodyStatus = Number(data.status_code)
  if (!Number.isFinite(numericBodyStatus) || numericBodyStatus >= 400) {
    console.error('[Midtrans Status Body Error]:', {
      statusCode: data.status_code,
      statusMessage: data.status_message,
    })
    throw new MidtransApiError({
      code: 'UPSTREAM_ERROR',
      httpStatus,
      message: data.status_message || `Midtrans Status returned status_code ${data.status_code}`,
      upstreamStatusCode: data.status_code,
    })
  }

  if (!data.order_id || !data.transaction_status) {
    throw new MidtransApiError({
      code: 'VALIDATION_ERROR',
      httpStatus,
      message: 'Midtrans Status response missing order_id or transaction_status',
    })
  }

  return {
    fraud_status: data.fraud_status,
    gross_amount: data.gross_amount !== undefined ? String(data.gross_amount) : undefined,
    order_id: data.order_id,
    payment_type: data.payment_type,
    signature_key: data.signature_key,
    status_code: data.status_code,
    status_message: data.status_message,
    transaction_id: data.transaction_id,
    transaction_status: data.transaction_status,
    transaction_time: data.transaction_time,
  }
}

export function verifyMidtransSignature({
  grossAmount,
  orderId,
  receivedSignature,
  serverKey = env.MIDTRANS_SERVER_KEY,
  statusCode,
}: {
  grossAmount: string
  orderId: string
  receivedSignature: string
  serverKey?: string
  statusCode: string
}): boolean {
  if (!orderId || !statusCode || !grossAmount || !receivedSignature) {
    return false
  }

  const rawPayload = `${orderId}${statusCode}${grossAmount}${serverKey}`
  const calculatedSignature = crypto.createHash('sha512').update(rawPayload).digest('hex')

  const receivedBuffer = Buffer.from(receivedSignature, 'hex')
  const calculatedBuffer = Buffer.from(calculatedSignature, 'hex')

  if (receivedBuffer.length !== calculatedBuffer.length) {
    return false
  }

  return crypto.timingSafeEqual(receivedBuffer, calculatedBuffer)
}

export function isSettlementOrAccept(status: {
  fraud_status?: string
  transaction_status: string
}): boolean {
  const { transaction_status, fraud_status } = status

  if (transaction_status === 'settlement') {
    return true
  }

  if (transaction_status === 'capture' && fraud_status === 'accept') {
    return true
  }

  return false
}
