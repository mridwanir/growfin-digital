import type { SubscriptionTier } from './plans'

import { z } from 'zod'

export type SelfServeSubscriptionTier = Exclude<SubscriptionTier, 'enterprise'>

export interface MidtransSnapCallbacks {
  onClose?: () => void
  onError?: (result?: unknown) => void
  onPending?: (result?: unknown) => void
  onSuccess?: (result?: unknown) => void
}

export interface MidtransSnap {
  pay: (token: string, callbacks?: MidtransSnapCallbacks) => void
}

declare global {
  interface Window {
    snap?: MidtransSnap
  }
}

export const MIDTRANS_SANDBOX_SNAP_URL = 'https://app.sandbox.midtrans.com/snap/snap.js'
export const MIDTRANS_PRODUCTION_SNAP_URL = 'https://app.midtrans.com/snap/snap.js'

export const DEFAULT_VERIFY_POLL_INTERVAL_MS = 1500
export const MAX_VERIFY_ATTEMPTS = 4

export type CheckoutFeedbackState = {
  kind: 'error' | 'pending' | 'success'
  message: string
} | null

export interface CheckoutSettlementResult {
  paymentId: string
  tier: SelfServeSubscriptionTier
}

export type VerifyAttemptOutcome =
  | { kind: 'error'; message?: string }
  | { kind: 'retry'; message?: string; pending: boolean }
  | { kind: 'settled' }

const checkoutResponseSchema = z.object({
  error: z.string().optional(),
  paymentId: z.string().optional(),
  token: z.string().optional(),
})

const verifyResponseSchema = z.object({
  error: z.string().optional(),
  status: z.string().optional(),
  success: z.boolean().optional(),
})

export function ensureMidtransSnapScript(
  clientKey: string,
  isProduction: boolean,
  loadErrorMessage: string,
): Promise<MidtransSnap> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error(loadErrorMessage))
  }

  if (window.snap && typeof window.snap.pay === 'function') {
    return Promise.resolve(window.snap)
  }

  const scriptUrl = isProduction ? MIDTRANS_PRODUCTION_SNAP_URL : MIDTRANS_SANDBOX_SNAP_URL
  const { promise, reject, resolve } = Promise.withResolvers<MidtransSnap>()

  const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`)

  const handleLoad = () => {
    if (window.snap && typeof window.snap.pay === 'function') {
      resolve(window.snap)
      return
    }
    reject(new Error(loadErrorMessage))
  }

  const handleError = () => {
    reject(new Error(loadErrorMessage))
  }

  if (existingScript) {
    existingScript.addEventListener('load', handleLoad, { once: true })
    existingScript.addEventListener('error', handleError, { once: true })
    return promise
  }

  const script = document.createElement('script')
  script.src = scriptUrl
  script.async = true
  script.dataset.clientKey = clientKey
  script.dataset.midtransSnap = 'true'
  script.addEventListener('load', handleLoad, { once: true })
  script.addEventListener('error', handleError, { once: true })
  document.body.appendChild(script)

  return promise
}

export async function requestCheckoutSession(
  tier: SelfServeSubscriptionTier,
): Promise<{ ok: true; paymentId: string; token: string } | { error?: string; ok: false }> {
  const response = await fetch('/api/checkout', {
    body: JSON.stringify({ packageTier: tier }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
  const rawData: unknown = await response.json().catch(() => null)
  const parsedData = checkoutResponseSchema.safeParse(rawData)
  const data = parsedData.success ? parsedData.data : {}

  if (!response.ok || !data.token || !data.paymentId) {
    return { error: data.error, ok: false }
  }

  return { ok: true, paymentId: data.paymentId, token: data.token }
}

export async function verifyCheckoutAttempt(paymentId: string): Promise<VerifyAttemptOutcome> {
  try {
    const verifyResponse = await fetch('/api/checkout/verify', {
      body: JSON.stringify({ paymentId }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    const rawVerify: unknown = await verifyResponse.json().catch(() => null)
    const parsedVerify = verifyResponseSchema.safeParse(rawVerify)
    const verifyBody = parsedVerify.success ? parsedVerify.data : {}

    if (verifyResponse.ok && verifyBody.success) {
      return { kind: 'settled' }
    }

    const isPending = verifyBody.status === 'pending'
    const isNonRetryableClientError =
      verifyResponse.status >= 400 && verifyResponse.status < 500 && !isPending

    if (isNonRetryableClientError) {
      return { kind: 'error', message: verifyBody.error }
    }

    return { kind: 'retry', message: verifyBody.error, pending: isPending }
  } catch {
    return { kind: 'retry', pending: false }
  }
}
