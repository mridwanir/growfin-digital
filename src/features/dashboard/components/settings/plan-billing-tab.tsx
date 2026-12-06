'use client'

import type { TenantSettingsData } from '../settings-client'
import type { PaymentKind, SubscriptionPaymentStatus, SubscriptionTier } from '@/features/billing'

import { AlertCircle, AlertTriangle, CheckCircle2, Clock, CreditCard, Info } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DEFAULT_VERIFY_POLL_INTERVAL_MS,
  PLAN_DEFINITIONS,
  resolveTenantEntitlements,
  SubscriptionPlanGrid,
  toTenantEntitlementInput,
  useMidtransCheckout,
} from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { formatCurrency } from '@/lib/i18n/format'
import { getTimeZoneAbbreviation } from '@/lib/i18n/timezone'

import { resolveTenantStatusBadgeKey, resolveTenantTierBadgeKey } from '../labels'
import { TenantStatusBadge, TenantTierBadge } from '../tenant-badges'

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
  const { feedback, pendingTier, startCheckout } = useMidtransCheckout({
    midtransClientKey,
    midtransIsProduction,
    verifyPollIntervalMs,
    onPending: () => {
      router.refresh()
    },
    onSuccess: () => {
      router.refresh()
    },
  })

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

        <SubscriptionPlanGrid
          pendingTier={pendingTier}
          tenant={tenant}
          onSelectTier={tier => {
            void startCheckout(tier)
          }}
        />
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
