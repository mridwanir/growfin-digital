'use client'

import type { SelfServeSubscriptionTier } from '../plans'
import type { CheckoutFeedbackState, CheckoutSettlementResult } from '../snap-client'

import { useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import {
  DEFAULT_VERIFY_POLL_INTERVAL_MS,
  ensureMidtransSnapScript,
  MAX_VERIFY_ATTEMPTS,
  requestCheckoutSession,
  verifyCheckoutAttempt,
} from '../snap-client'

export interface UseMidtransCheckoutOptions {
  midtransClientKey: string
  midtransIsProduction: boolean
  onError?: (error: { message: string; tier: SelfServeSubscriptionTier }) => void
  onPending?: (result: CheckoutSettlementResult) => void
  onSuccess?: (result: CheckoutSettlementResult) => void
  verifyPollIntervalMs?: number
}

export function useMidtransCheckout({
  midtransClientKey,
  midtransIsProduction,
  onError,
  onPending,
  onSuccess,
  verifyPollIntervalMs = DEFAULT_VERIFY_POLL_INTERVAL_MS,
}: UseMidtransCheckoutOptions) {
  const t = useTranslations('billing')

  const [pendingTier, setPendingTier] = useState<SelfServeSubscriptionTier | null>(null)
  const [feedback, setFeedback] = useState<CheckoutFeedbackState>(null)
  const isMountedRef = useRef(true)
  const isCheckoutActiveRef = useRef(false)
  const callbacksRef = useRef({ onError, onPending, onSuccess })

  useEffect(() => {
    callbacksRef.current = { onError, onPending, onSuccess }
  })

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      isCheckoutActiveRef.current = false
    }
  }, [])

  useLayoutEffect(() => {
    return () => {
      setFeedback(null)
    }
  }, [])

  const verifyPaymentStatus = async (
    paymentId: string,
    tier: SelfServeSubscriptionTier,
    treatPendingAsInfo: boolean,
  ) => {
    let lastError: string | undefined
    let lastWasPending = false

    for (let attempt = 1; attempt <= MAX_VERIFY_ATTEMPTS; attempt++) {
      const outcome = await verifyCheckoutAttempt(paymentId)
      if (!isMountedRef.current) {
        return
      }

      if (outcome.kind === 'settled') {
        isCheckoutActiveRef.current = false
        setFeedback({ kind: 'success', message: t('checkout.success') })
        setPendingTier(null)
        callbacksRef.current.onSuccess?.({ paymentId, tier })
        return
      }

      if (outcome.kind === 'error') {
        isCheckoutActiveRef.current = false
        const message = outcome.message || t('planBilling.verifyError')
        setFeedback({ kind: 'error', message })
        setPendingTier(null)
        callbacksRef.current.onError?.({ message, tier })
        return
      }

      lastError = outcome.message
      lastWasPending = outcome.pending

      if (attempt < MAX_VERIFY_ATTEMPTS && verifyPollIntervalMs > 0) {
        const { promise, resolve } = Promise.withResolvers<void>()
        setTimeout(resolve, verifyPollIntervalMs)
        await promise
      }
    }

    if (!isMountedRef.current) {
      return
    }

    isCheckoutActiveRef.current = false
    setPendingTier(null)
    if (treatPendingAsInfo || lastWasPending) {
      setFeedback({ kind: 'pending', message: t('checkout.pending') })
      callbacksRef.current.onPending?.({ paymentId, tier })
      return
    }

    const message = lastError || t('planBilling.verifyError')
    setFeedback({ kind: 'error', message })
    callbacksRef.current.onError?.({ message, tier })
  }

  const startCheckout = async (tier: SelfServeSubscriptionTier) => {
    if (isCheckoutActiveRef.current || pendingTier !== null) {
      return
    }

    isCheckoutActiveRef.current = true
    setPendingTier(tier)
    setFeedback(null)
    try {
      const sessionResult = await requestCheckoutSession(tier)
      if (!isMountedRef.current) {
        return
      }

      if (!sessionResult.ok) {
        isCheckoutActiveRef.current = false
        const message = sessionResult.error || t('planBilling.checkoutError')
        setFeedback({ kind: 'error', message })
        setPendingTier(null)
        callbacksRef.current.onError?.({ message, tier })
        return
      }

      const { paymentId, token } = sessionResult
      const snap = await ensureMidtransSnapScript(
        midtransClientKey,
        midtransIsProduction,
        t('planBilling.snapLoadError'),
      )

      if (!isMountedRef.current) {
        return
      }

      snap.pay(token, {
        onClose: () => {
          isCheckoutActiveRef.current = false
          if (isMountedRef.current) {
            setPendingTier(null)
          }
        },
        onError: () => {
          isCheckoutActiveRef.current = false
          if (!isMountedRef.current) {
            return
          }
          const message = t('checkout.failed')
          setFeedback({ kind: 'error', message })
          setPendingTier(null)
          callbacksRef.current.onError?.({ message, tier })
        },
        onPending: () => {
          void verifyPaymentStatus(paymentId, tier, true)
        },
        onSuccess: () => {
          void verifyPaymentStatus(paymentId, tier, false)
        },
      })
    } catch (error: unknown) {
      isCheckoutActiveRef.current = false
      if (!isMountedRef.current) {
        return
      }
      const message =
        error instanceof Error && error.message ? error.message : t('planBilling.checkoutError')
      setFeedback({ kind: 'error', message })
      setPendingTier(null)
      callbacksRef.current.onError?.({ message, tier })
    }
  }

  return {
    feedback,
    pendingTier,
    startCheckout,
    clearFeedback: () => setFeedback(null),
  }
}
