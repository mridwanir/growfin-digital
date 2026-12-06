'use client'

import type { TenantSettingsData } from '../settings-client'
import type { PaymentKind, SubscriptionPaymentStatus, SubscriptionTier } from '@/features/billing'

import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Info,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  calculateCheckoutAmount,
  PLAN_DEFINITIONS,
  resolveTenantEntitlements,
  SUBSCRIPTION_TIERS,
  toTenantEntitlementInput,
} from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { buildSupportWhatsAppUrl } from '@/lib/config/support'
import { formatCurrency } from '@/lib/i18n/format'
import { getTimeZoneAbbreviation } from '@/lib/i18n/timezone'

import { resolveTenantStatusBadgeKey, resolveTenantTierBadgeKey } from '../labels'
import { TenantStatusBadge, TenantTierBadge } from '../tenant-badges'

interface MidtransSnapCallbacks {
  onClose?: () => void
  onError?: (result?: unknown) => void
  onPending?: (result?: unknown) => void
  onSuccess?: (result?: unknown) => void
}

interface MidtransSnap {
  pay: (token: string, callbacks?: MidtransSnapCallbacks) => void
}

declare global {
  interface Window {
    snap?: MidtransSnap
  }
}

export interface SubscriptionPaymentRecord {
  amount: number
  createdAt: Date
  id: string
  paidAt: Date | null
  paymentGatewayRef: string | null
  paymentKind: PaymentKind
  paymentMethod: string | null
  snapshotTier: SubscriptionTier
  status: SubscriptionPaymentStatus
}

export interface PlanBillingTabProps {
  baseDomain?: string
  categoryCount: number
  midtransClientKey: string
  midtransIsProduction: boolean
  payments: SubscriptionPaymentRecord[]
  productCount: number
  tenant: TenantSettingsData
  verifyPollIntervalMs?: number
}

const MIDTRANS_SANDBOX_SNAP_URL = 'https://app.sandbox.midtrans.com/snap/snap.js'
const MIDTRANS_PRODUCTION_SNAP_URL = 'https://app.midtrans.com/snap/snap.js'

const TIER_FEATURE_KEYS = ['f1', 'f2', 'f3', 'f4', 'f5'] as const

const DEFAULT_VERIFY_POLL_INTERVAL_MS = 1500
const MAX_VERIFY_ATTEMPTS = 4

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
type FeedbackState = { kind: 'error' | 'pending' | 'success'; message: string } | null

function ensureMidtransSnapScript(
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

function getQuotaBarClass(count: number, cap: number): string {
  if (cap <= 0 || count >= cap) {
    return 'bg-danger-solid'
  }
  if (count / cap >= 0.8) {
    return 'bg-warning-solid'
  }
  return 'bg-accent-solid'
}

function resolvePaymentStatusTone(
  status: SubscriptionPaymentStatus,
): 'danger' | 'neutral' | 'success' | 'warning' {
  switch (status) {
    case 'paid':
      return 'success'
    case 'pending':
      return 'warning'
    case 'failed':
      return 'danger'
    case 'expired':
      return 'neutral'
  }
}

type VerifyAttemptOutcome =
  | { kind: 'error'; message?: string }
  | { kind: 'retry'; message?: string; pending: boolean }
  | { kind: 'settled' }

async function verifyCheckoutAttempt(paymentId: string): Promise<VerifyAttemptOutcome> {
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

function QuotaProgressBar({
  cap,
  count,
  label,
  usageText,
}: {
  cap: number
  count: number
  label: string
  usageText: string
}) {
  const percent = cap > 0 ? Math.min(100, Math.round((count / cap) * 100)) : 0

  return (
    <div className="border-subtle flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-primary font-medium">{label}</span>
        <span className="text-secondary font-semibold tabular-nums">{usageText}</span>
      </div>
      <div
        aria-label={label}
        aria-valuemax={cap}
        aria-valuemin={0}
        aria-valuenow={count}
        className="bg-sunken h-2 w-full overflow-hidden rounded-full"
        role="progressbar"
      >
        <div
          className={`h-full rounded-full transition-all ${getQuotaBarClass(count, cap)}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

export function PlanBillingTab({
  baseDomain = DEFAULT_BASE_DOMAIN,
  categoryCount,
  midtransClientKey,
  midtransIsProduction,
  payments,
  productCount,
  tenant,
  verifyPollIntervalMs = DEFAULT_VERIFY_POLL_INTERVAL_MS,
}: PlanBillingTabProps) {
  const t = useTranslations('billing')
  const tDashboard = useTranslations('dashboard')
  const formatter = useFormatter()
  const router = useRouter()

  const [pendingTier, setPendingTier] = useState<SubscriptionTier | null>(null)
  const [feedback, setFeedback] = useState<FeedbackState>(null)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const tzAbbr = getTimeZoneAbbreviation(tenant.timeZone)
  const entitlementInput = toTenantEntitlementInput(tenant)
  const entitlements = resolveTenantEntitlements(entitlementInput)
  const currentPlanName =
    entitlements.isDraftPreview || !entitlements.tier
      ? t('tiers.draft')
      : PLAN_DEFINITIONS[entitlements.tier].name

  const formattedExpiryDate = tenant.siteActiveUntil
    ? formatter.dateTime(tenant.siteActiveUntil, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null

  const validityValue =
    entitlements.isDraftPreview && !formattedExpiryDate
      ? t('planBilling.draftValidity')
      : formattedExpiryDate
        ? entitlements.isPlanExpired
          ? t('planBilling.validityExpiredOn', { date: formattedExpiryDate })
          : t('planBilling.expiresOn', { date: formattedExpiryDate })
        : t('planBilling.lifetime')

  const maxProducts = entitlements.capabilities.maxProducts
  const maxCategories = entitlements.capabilities.maxCategories

  const verifyPaymentStatus = async (paymentId: string, treatPendingAsInfo: boolean) => {
    let lastError: string | undefined
    let lastWasPending = false

    for (let attempt = 1; attempt <= MAX_VERIFY_ATTEMPTS; attempt++) {
      const outcome = await verifyCheckoutAttempt(paymentId)
      if (!isMountedRef.current) {
        return
      }

      if (outcome.kind === 'settled') {
        setFeedback({ kind: 'success', message: t('checkout.success') })
        setPendingTier(null)
        router.refresh()
        return
      }

      if (outcome.kind === 'error') {
        setFeedback({ kind: 'error', message: outcome.message || t('planBilling.verifyError') })
        setPendingTier(null)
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

    setPendingTier(null)
    if (treatPendingAsInfo || lastWasPending) {
      setFeedback({ kind: 'pending', message: t('checkout.pending') })
      router.refresh()
      return
    }

    setFeedback({ kind: 'error', message: lastError || t('planBilling.verifyError') })
  }

  const handleSelfServeCheckout = async (tier: Exclude<SubscriptionTier, 'enterprise'>) => {
    if (pendingTier !== null) {
      return
    }

    setPendingTier(tier)
    setFeedback(null)

    try {
      const response = await fetch('/api/checkout', {
        body: JSON.stringify({ packageTier: tier }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })
      const rawData: unknown = await response.json().catch(() => null)
      const parsedData = checkoutResponseSchema.safeParse(rawData)
      const data = parsedData.success ? parsedData.data : {}
      if (!response.ok || !data.token || !data.paymentId) {
        setFeedback({
          kind: 'error',
          message: data.error || t('planBilling.checkoutError'),
        })
        setPendingTier(null)
        return
      }

      const paymentId = data.paymentId
      const snap = await ensureMidtransSnapScript(
        midtransClientKey,
        midtransIsProduction,
        t('planBilling.snapLoadError'),
      )

      snap.pay(data.token, {
        onClose: () => {
          setPendingTier(null)
        },
        onError: () => {
          setFeedback({ kind: 'error', message: t('checkout.failed') })
          setPendingTier(null)
        },
        onPending: () => {
          void verifyPaymentStatus(paymentId, true)
        },
        onSuccess: () => {
          void verifyPaymentStatus(paymentId, false)
        },
      })
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message ? error.message : t('planBilling.checkoutError')
      setFeedback({ kind: 'error', message })
      setPendingTier(null)
    }
  }

  const renderTierAction = (tier: SubscriptionTier) => {
    const plan = PLAN_DEFINITIONS[tier]

    if (tier === 'enterprise') {
      const isCurrentEnterprise =
        !entitlements.isDraftPreview &&
        !entitlements.isPlanExpired &&
        entitlements.tier === 'enterprise'
      if (isCurrentEnterprise) {
        return (
          <Button disabled className="w-full" size="lg" variant="outline">
            {t('planBilling.currentPlan')}
          </Button>
        )
      }

      const waUrl = buildSupportWhatsAppUrl(
        t('planBilling.enterpriseWhatsAppMessage', {
          name: tenant.name,
          slug: tenant.slug,
        }),
      )

      return (
        <a
          className={buttonVariants({ className: 'w-full', size: 'lg', variant: 'outline' })}
          href={waUrl}
          rel="noreferrer"
          target="_blank"
        >
          <span>{t('planBilling.contactSales')}</span>
          <ExternalLink className="size-4" />
        </a>
      )
    }

    const isActiveLifetimePlan =
      entitlements.tier !== null &&
      !entitlements.isDraftPreview &&
      !entitlements.isPlanExpired &&
      entitlementInput.siteActiveUntil === null
    if (isActiveLifetimePlan && entitlements.tier === tier) {
      return (
        <Button disabled className="w-full" size="lg" variant="outline">
          {t('planBilling.currentPlan')}
        </Button>
      )
    }

    const currentRank = entitlements.tier ? SUBSCRIPTION_TIERS.indexOf(entitlements.tier) : -1
    const targetRank = SUBSCRIPTION_TIERS.indexOf(tier)

    if (isActiveLifetimePlan && currentRank > targetRank) {
      return (
        <Button disabled className="w-full" size="lg" variant="secondary">
          {t('planBilling.includedInPlan')}
        </Button>
      )
    }

    const calc = calculateCheckoutAmount(entitlementInput, tier)
    const isProcessing = pendingTier === tier
    const buttonLabel =
      calc.success && calc.paymentKind === 'tier_upgrade'
        ? t('planBilling.upgradeFor', { amount: formatCurrency(calc.amountIdr) })
        : t('planBilling.choosePlan', { tier: plan.name })

    return (
      <Button
        className="w-full"
        disabled={pendingTier !== null}
        size="lg"
        variant={plan.featured ? 'default' : 'outline'}
        onClick={() => {
          void handleSelfServeCheckout(tier)
        }}
      >
        {isProcessing ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            <span>{t('checkout.processing')}</span>
          </>
        ) : (
          buttonLabel
        )}
      </Button>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {feedback?.kind === 'success' && (
        <Alert className="border-success-border bg-success-subtle text-success-text">
          <CheckCircle2 className="size-4" />
          <AlertTitle className="font-semibold">
            {tDashboard('settings.feedback.successTitle')}
          </AlertTitle>
          <AlertDescription className="text-success-text">{feedback.message}</AlertDescription>
        </Alert>
      )}

      {feedback?.kind === 'pending' && (
        <Alert className="border-warning-border bg-warning-subtle text-warning-text">
          <Clock className="size-4" />
          <AlertTitle className="font-semibold">
            {t('planBilling.paymentStatuses.pending')}
          </AlertTitle>
          <AlertDescription className="text-warning-text">{feedback.message}</AlertDescription>
        </Alert>
      )}

      {feedback?.kind === 'error' && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle className="font-semibold">
            {tDashboard('settings.feedback.errorTitle')}
          </AlertTitle>
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      {entitlements.isDraftPreview && (
        <Alert className="border-accent-border bg-accent-subtle text-primary">
          <Info className="text-accent-text size-4" />
          <AlertTitle className="text-primary font-semibold">
            {t('planBilling.draftBannerTitle')}
          </AlertTitle>
          <AlertDescription className="text-body">
            {t('planBilling.draftBannerDescription', {
              domain: `${tenant.slug}.${baseDomain}`,
            })}
          </AlertDescription>
        </Alert>
      )}

      {entitlements.isPlanExpired && formattedExpiryDate && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle className="font-semibold">{t('planBilling.expiredBannerTitle')}</AlertTitle>
          <AlertDescription>
            {t('planBilling.expiredBannerDescription', { date: formattedExpiryDate })}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <CreditCard className="text-accent-text size-5" />
                <CardTitle>{t('planBilling.currentPlanTitle')}</CardTitle>
              </div>
              <CardDescription>{t('planBilling.currentPlanDescription')}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TenantStatusBadge
                isPlanExpired={entitlements.isPlanExpired}
                status={tenant.status}
                label={t(
                  `statuses.${resolveTenantStatusBadgeKey(tenant.status, entitlements.isPlanExpired)}`,
                )}
              />
              <TenantTierBadge
                label={t(`tierBadges.${resolveTenantTierBadgeKey(entitlements.tier)}`)}
                tier={entitlements.tier}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="border-separator bg-page grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="text-secondary text-xs font-medium">
                {t('planBilling.currentPlanTitle')}
              </span>
              <span className="font-heading text-primary text-xl font-bold">{currentPlanName}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-secondary text-xs font-medium">
                {t('planBilling.validityLabel')}
              </span>
              <span className="text-primary text-sm font-semibold">{validityValue}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <QuotaProgressBar
              cap={maxProducts}
              count={productCount}
              label={t('planBilling.productsQuotaLabel')}
              usageText={t('planBilling.quotaUsage', {
                cap: String(maxProducts),
                count: String(productCount),
              })}
            />
            <QuotaProgressBar
              cap={maxCategories}
              count={categoryCount}
              label={t('planBilling.categoriesQuotaLabel')}
              usageText={t('planBilling.quotaUsage', {
                cap: String(maxCategories),
                count: String(categoryCount),
              })}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-primary text-lg font-bold tracking-tight text-balance">
            {t('planBilling.plansSectionTitle')}
          </h2>
          <p className="text-secondary text-sm text-pretty">
            {t('planBilling.plansSectionDescription')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {SUBSCRIPTION_TIERS.map(tier => {
            const plan = PLAN_DEFINITIONS[tier]
            return (
              <Card
                key={tier}
                className={
                  plan.featured
                    ? 'border-accent-solid bg-accent-subtle shadow-raised flex flex-col justify-between border-2'
                    : 'border-subtle bg-card flex flex-col justify-between'
                }
              >
                <CardHeader className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="font-heading text-primary text-lg font-bold">
                      {plan.name}
                    </CardTitle>
                    {plan.featured && (
                      <Badge tone="accent">
                        <Sparkles className="size-3" />
                        <span>{t('planBilling.mostPopular')}</span>
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="font-heading text-primary text-2xl font-bold whitespace-nowrap tabular-nums">
                      {plan.priceIdr !== null
                        ? formatCurrency(plan.priceIdr)
                        : t('planBilling.letsTalk')}
                    </span>
                    {plan.priceIdr !== null && (
                      <span className="text-secondary text-xs font-medium whitespace-nowrap">
                        / {t('planBilling.lifetime')}
                      </span>
                    )}
                  </div>
                  <CardDescription className="text-body text-pretty">
                    {t(`planBilling.planDescriptions.${tier}`)}
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex-1">
                  <ul className="flex flex-col gap-2 text-sm">
                    {TIER_FEATURE_KEYS.map(featureKey => (
                      <li key={featureKey} className="text-body flex items-start gap-2">
                        <Check className="text-accent-text mt-0.5 size-4 shrink-0" />
                        <span>{t(`planBilling.features.${tier}.${featureKey}`)}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>

                <CardFooter className="pt-2">{renderTierAction(tier)}</CardFooter>
              </Card>
            )
          })}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('planBilling.historyTitle')}</CardTitle>
          <CardDescription>{t('planBilling.historyDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-secondary py-6 text-center text-sm">
              {t('planBilling.historyEmpty')}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-xs font-medium"
                    scope="col"
                  >
                    {t('planBilling.historyHeaders.date')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-xs font-medium"
                    scope="col"
                  >
                    {t('planBilling.historyHeaders.planType')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-xs font-medium"
                    scope="col"
                  >
                    {t('planBilling.historyHeaders.method')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-right text-xs font-medium"
                    scope="col"
                  >
                    {t('planBilling.historyHeaders.amount')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-xs font-medium"
                    scope="col"
                  >
                    {t('planBilling.historyHeaders.status')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto px-0 py-3 text-xs font-medium"
                    scope="col"
                  >
                    {t('planBilling.historyHeaders.reference')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map(payment => {
                  const displayDate = payment.paidAt ?? payment.createdAt
                  const formattedDateTime = formatter.dateTime(displayDate, {
                    day: 'numeric',
                    hour: '2-digit',
                    hour12: false,
                    minute: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                  const planName =
                    PLAN_DEFINITIONS[payment.snapshotTier]?.name ?? payment.snapshotTier

                  return (
                    <TableRow key={payment.id} className="text-primary hover:bg-transparent">
                      <TableCell className="py-3 pr-4 pl-0 whitespace-nowrap tabular-nums">
                        {t('planBilling.paidAtValue', { dateTime: formattedDateTime, tzAbbr })}
                      </TableCell>
                      <TableCell className="py-3 pr-4 pl-0">
                        <div className="flex flex-col">
                          <span className="font-medium">{planName}</span>
                          <span className="text-secondary text-xs">
                            {t(`planBilling.paymentKinds.${payment.paymentKind}`)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-secondary py-3 pr-4 pl-0 whitespace-nowrap">
                        {payment.paymentMethod ?? '—'}
                      </TableCell>
                      <TableCell className="py-3 pr-4 pl-0 text-right font-semibold whitespace-nowrap tabular-nums">
                        {formatCurrency(payment.amount)}
                      </TableCell>
                      <TableCell className="py-3 pr-4 pl-0 whitespace-nowrap">
                        <Badge size="sm" tone={resolvePaymentStatusTone(payment.status)}>
                          {t(`planBilling.paymentStatuses.${payment.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-secondary px-0 py-3 font-mono text-xs whitespace-nowrap tabular-nums">
                        {payment.paymentGatewayRef ?? '—'}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
