'use client'

import type { TenantSettingsData } from '../settings-client'
import type { StoreStatus } from '@/db/schema/auth'
import type { PaymentKind, SubscriptionPaymentStatus, SubscriptionTier } from '@/features/billing'
import type { AppLocale } from '@/lib/i18n/locales'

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
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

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
  calculateCheckoutAmount,
  isSubscriptionTier,
  PLAN_DEFINITIONS,
  resolveTenantEntitlements,
  SUBSCRIPTION_TIERS,
} from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { buildSupportWhatsAppUrl } from '@/lib/config/support'
import { formatCurrency } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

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

export interface SerializedSubscriptionPayment {
  amount: number
  createdAt: Date | string
  fromTier: SubscriptionTier | null
  id: string
  organizationId: string
  paidAt: Date | string | null
  paymentGatewayRef: string | null
  paymentKind: PaymentKind
  paymentMethod: string | null
  snapshotTier: SubscriptionTier
  status: SubscriptionPaymentStatus
  updatedAt: Date | string
  userId: string | null
}

export interface PlanBillingTabProps {
  baseDomain?: string
  categoryCount: number
  midtransClientKey: string
  midtransIsProduction: boolean
  payments: SerializedSubscriptionPayment[]
  productCount: number
  tenant: TenantSettingsData
}

const MIDTRANS_SANDBOX_SNAP_URL = 'https://app.sandbox.midtrans.com/snap/snap.js'
const MIDTRANS_PRODUCTION_SNAP_URL = 'https://app.midtrans.com/snap/snap.js'

const TIER_FEATURE_KEYS = ['f1', 'f2', 'f3', 'f4', 'f5'] as const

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

export function PlanBillingTab({
  baseDomain = DEFAULT_BASE_DOMAIN,
  categoryCount,
  midtransClientKey,
  midtransIsProduction,
  payments,
  productCount,
  tenant,
}: PlanBillingTabProps) {
  const t = useTranslations('billing')
  const tDashboard = useTranslations('dashboard')
  const formatter = useFormatter()
  const locale = resolveSupportedLocale(useLocale()) as AppLocale
  const router = useRouter()

  const [pendingTier, setPendingTier] = useState<SubscriptionTier | null>(null)
  const [feedback, setFeedback] = useState<FeedbackState>(null)

  const entitlementInput = {
    customDomain: tenant.customDomain ?? null,
    domainActiveUntil: tenant.domainActiveUntil ?? null,
    packageTier: isSubscriptionTier(tenant.packageTier) ? tenant.packageTier : null,
    siteActiveUntil: tenant.siteActiveUntil ?? null,
    status: (tenant.status as StoreStatus) ?? 'draft',
  }
  const entitlements = resolveTenantEntitlements(entitlementInput)

  const currentPlanName =
    entitlements.isDraftPreview || !entitlements.tier
      ? t('tiers.draft')
      : PLAN_DEFINITIONS[entitlements.tier].name

  const formattedExpiryDate = tenant.siteActiveUntil
    ? formatter.dateTime(new Date(tenant.siteActiveUntil), {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null

  const validityValue =
    entitlements.isDraftPreview && !formattedExpiryDate
      ? t('planBilling.draftValidity')
      : formattedExpiryDate
        ? t('planBilling.expiresOn', { date: formattedExpiryDate })
        : t('planBilling.lifetime')

  const maxProducts = entitlements.capabilities.maxProducts
  const maxCategories = entitlements.capabilities.maxCategories
  const productPercent =
    maxProducts > 0 ? Math.min(100, Math.round((productCount / maxProducts) * 100)) : 0
  const categoryPercent =
    maxCategories > 0 ? Math.min(100, Math.round((categoryCount / maxCategories) * 100)) : 0

  const verifyPaymentStatus = async (paymentId: string, treatPendingAsInfo: boolean) => {
    try {
      const verifyResponse = await fetch('/api/checkout/verify', {
        body: JSON.stringify({ paymentId }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })
      const verifyBody = (await verifyResponse.json().catch(() => ({}))) as {
        error?: string
        status?: string
        success?: boolean
      }

      if (verifyResponse.ok && verifyBody.success) {
        setFeedback({ kind: 'success', message: t('checkout.success') })
        setPendingTier(null)
        router.refresh()
        return
      }

      if (treatPendingAsInfo) {
        setFeedback({ kind: 'pending', message: t('checkout.pending') })
        setPendingTier(null)
        router.refresh()
        return
      }

      setFeedback({
        kind: 'error',
        message: verifyBody.error || t('planBilling.verifyError'),
      })
      setPendingTier(null)
    } catch {
      setFeedback({
        kind: treatPendingAsInfo ? 'pending' : 'error',
        message: treatPendingAsInfo ? t('checkout.pending') : t('planBilling.verifyError'),
      })
      setPendingTier(null)
    }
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
      const data = (await response.json().catch(() => ({}))) as {
        error?: string
        paymentId?: string
        token?: string
      }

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

    const isActivePaidPlan = !entitlements.isDraftPreview && !entitlements.isPlanExpired
    if (isActivePaidPlan && entitlements.tier === tier) {
      return (
        <Button disabled className="w-full" size="lg" variant="outline">
          {t('planBilling.currentPlan')}
        </Button>
      )
    }

    const currentRank = entitlements.tier ? SUBSCRIPTION_TIERS.indexOf(entitlements.tier) : -1
    const targetRank = SUBSCRIPTION_TIERS.indexOf(tier)

    if (isActivePaidPlan && currentRank > targetRank) {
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
        variant={plan.featured ? 'primary' : 'outline'}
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
                locale={locale}
                status={tenant.status}
              />
              <TenantTierBadge locale={locale} tier={entitlements.tier} />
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
            <div className="border-subtle flex flex-col gap-2 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-primary font-medium">
                  {t('planBilling.productsQuotaLabel')}
                </span>
                <span className="text-secondary font-semibold tabular-nums">
                  {t('planBilling.quotaUsage', {
                    cap: String(maxProducts),
                    count: String(productCount),
                  })}
                </span>
              </div>
              <div
                aria-label={t('planBilling.productsQuotaLabel')}
                aria-valuemax={maxProducts}
                aria-valuemin={0}
                aria-valuenow={productCount}
                className="bg-sunken h-2 w-full overflow-hidden rounded-full"
                role="progressbar"
              >
                <div
                  className={`h-full rounded-full transition-all ${getQuotaBarClass(productCount, maxProducts)}`}
                  style={{ width: `${productPercent}%` }}
                />
              </div>
            </div>

            <div className="border-subtle flex flex-col gap-2 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-primary font-medium">
                  {t('planBilling.categoriesQuotaLabel')}
                </span>
                <span className="text-secondary font-semibold tabular-nums">
                  {t('planBilling.quotaUsage', {
                    cap: String(maxCategories),
                    count: String(categoryCount),
                  })}
                </span>
              </div>
              <div
                aria-label={t('planBilling.categoriesQuotaLabel')}
                aria-valuemax={maxCategories}
                aria-valuemin={0}
                aria-valuenow={categoryCount}
                className="bg-sunken h-2 w-full overflow-hidden rounded-full"
                role="progressbar"
              >
                <div
                  className={`h-full rounded-full transition-all ${getQuotaBarClass(categoryCount, maxCategories)}`}
                  style={{ width: `${categoryPercent}%` }}
                />
              </div>
            </div>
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
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-heading text-primary text-2xl font-bold tabular-nums">
                      {plan.priceIdr !== null
                        ? formatCurrency(plan.priceIdr)
                        : t('planBilling.letsTalk')}
                    </span>
                    {plan.priceIdr !== null && (
                      <span className="text-secondary text-xs font-medium">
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
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-separator text-secondary border-b text-xs font-medium">
                    <th className="py-3 pr-4">{t('planBilling.historyHeaders.date')}</th>
                    <th className="py-3 pr-4">{t('planBilling.historyHeaders.planType')}</th>
                    <th className="py-3 pr-4">{t('planBilling.historyHeaders.method')}</th>
                    <th className="py-3 pr-4 text-right">
                      {t('planBilling.historyHeaders.amount')}
                    </th>
                    <th className="py-3 pr-4">{t('planBilling.historyHeaders.status')}</th>
                    <th className="py-3">{t('planBilling.historyHeaders.reference')}</th>
                  </tr>
                </thead>
                <tbody className="divide-separator divide-y">
                  {payments.map(payment => {
                    const displayDate = new Date(payment.paidAt ?? payment.createdAt)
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
                      <tr key={payment.id} className="text-primary">
                        <td className="py-3 pr-4 whitespace-nowrap tabular-nums">
                          {t('planBilling.paidAtValue', { dateTime: formattedDateTime })}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-col">
                            <span className="font-medium">{planName}</span>
                            <span className="text-secondary text-xs">
                              {t(`planBilling.paymentKinds.${payment.paymentKind}`)}
                            </span>
                          </div>
                        </td>
                        <td className="text-secondary py-3 pr-4 whitespace-nowrap">
                          {payment.paymentMethod ?? '—'}
                        </td>
                        <td className="py-3 pr-4 text-right font-semibold whitespace-nowrap tabular-nums">
                          {formatCurrency(payment.amount)}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <Badge size="sm" tone={resolvePaymentStatusTone(payment.status)}>
                            {t(`planBilling.paymentStatuses.${payment.status}`)}
                          </Badge>
                        </td>
                        <td className="text-secondary py-3 font-mono text-xs whitespace-nowrap tabular-nums">
                          {payment.paymentGatewayRef ?? '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
