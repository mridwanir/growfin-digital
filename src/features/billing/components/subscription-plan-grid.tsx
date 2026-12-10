'use client'

import type { SelfServeSubscriptionTier } from '../plans'
import type { TenantEntitlementSource } from '../policy'
import type { CheckoutFeedbackState, CheckoutSettlementResult } from '../snap-client'

import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { useTranslations } from 'next-intl'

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
import { buildSupportWhatsAppUrl } from '@/lib/config/support'
import { formatCurrency } from '@/lib/i18n/format'
import { cn } from '@/lib/utils'

import { isSelfServeTier, PLAN_DEFINITIONS, SUBSCRIPTION_TIERS } from '../plans'
import { getCheckoutOffers, resolveTenantEntitlements, toTenantEntitlementInput } from '../policy'
import { DEFAULT_VERIFY_POLL_INTERVAL_MS } from '../snap-client'
import { useMidtransCheckout } from './use-midtrans-checkout'

const TIER_FEATURE_KEYS = ['f1', 'f2', 'f3', 'f4'] as const

function resolveSelfServeButtonVariant(options: {
  actionMode: 'checkout' | 'select'
  isFeatured: boolean
  isSelected: boolean
  isSolidAccentFeatured: boolean
}): 'default' | 'outline' | null {
  if (options.isSolidAccentFeatured) {
    return null
  }
  if (options.actionMode === 'select') {
    return options.isSelected ? 'default' : 'outline'
  }
  return options.isFeatured ? 'default' : 'outline'
}

function resolveCardClassName(options: {
  isFeatured: boolean
  isSelected: boolean
  isSolidAccentFeatured: boolean
}): string {
  if (options.isSolidAccentFeatured) {
    return 'border-accent-border/40 bg-accent-solid text-on-accent shadow-raised flex flex-col justify-between border-2'
  }
  if (options.isSelected) {
    return 'border-accent-solid bg-card shadow-raised flex flex-col justify-between border-2'
  }
  if (options.isFeatured) {
    return 'border-accent-solid bg-accent-subtle shadow-raised flex flex-col justify-between border-2'
  }
  return 'border-subtle bg-card flex flex-col justify-between'
}

export interface SubscriptionPlanTenant extends TenantEntitlementSource {
  name: string
  slug: string
}

export interface SubscriptionPlanGridProps {
  actionMode?: 'checkout' | 'select'
  className?: string
  featuredAppearance?: 'default' | 'solid-accent'
  midtransClientKey?: string
  midtransIsProduction?: boolean
  onPaymentError?: (error: { message: string; tier: SelfServeSubscriptionTier }) => void
  onPaymentPending?: (result: CheckoutSettlementResult) => void
  onPaymentSuccess?: (result: CheckoutSettlementResult) => void
  onSelectTier?: (tier: SelfServeSubscriptionTier) => void
  pendingTier?: SelfServeSubscriptionTier | null
  selectedBadgeLabel?: string
  selectedButtonLabel?: (planName: string) => string
  selectedTier?: SelfServeSubscriptionTier | null
  showFeedback?: boolean
  tenant: SubscriptionPlanTenant
  verifyPollIntervalMs?: number
}

function CheckoutSubscriptionPlanGrid(props: SubscriptionPlanGridProps) {
  const {
    midtransClientKey = '',
    midtransIsProduction = false,
    onPaymentError,
    onPaymentPending,
    onPaymentSuccess,
    pendingTier,
    verifyPollIntervalMs = DEFAULT_VERIFY_POLL_INTERVAL_MS,
  } = props
  const internalCheckout = useMidtransCheckout({
    midtransClientKey,
    midtransIsProduction,
    verifyPollIntervalMs,
    onError: onPaymentError,
    onPending: onPaymentPending,
    onSuccess: onPaymentSuccess,
  })

  return (
    <SubscriptionPlanGridContent
      {...props}
      internalFeedback={internalCheckout.feedback}
      pendingTier={pendingTier !== undefined ? pendingTier : internalCheckout.pendingTier}
      onStartCheckout={tier => {
        void internalCheckout.startCheckout(tier)
      }}
    />
  )
}

export function SubscriptionPlanGrid(props: SubscriptionPlanGridProps) {
  if (props.actionMode === 'select') {
    return <SubscriptionPlanGridContent {...props} internalFeedback={null} />
  }
  return <CheckoutSubscriptionPlanGrid {...props} />
}

interface SubscriptionPlanGridContentProps extends SubscriptionPlanGridProps {
  internalFeedback: CheckoutFeedbackState
  onStartCheckout?: (tier: SelfServeSubscriptionTier) => void
}

function SubscriptionPlanGridContent({
  actionMode = 'checkout',
  className,
  featuredAppearance = 'default',
  internalFeedback,
  onSelectTier,
  onStartCheckout,
  pendingTier,
  selectedBadgeLabel,
  selectedButtonLabel,
  selectedTier,
  showFeedback = false,
  tenant,
}: SubscriptionPlanGridContentProps) {
  const t = useTranslations('billing')
  const effectivePendingTier = pendingTier ?? null
  const entitlementInput = toTenantEntitlementInput(tenant)
  const entitlements = resolveTenantEntitlements(entitlementInput)

  const handleSelfServeAction = (tier: SelfServeSubscriptionTier) => {
    if (onSelectTier) {
      onSelectTier(tier)
      return
    }
    onStartCheckout?.(tier)
  }

  const currentTier = entitlements.tier
  const offers = getCheckoutOffers(entitlementInput)

  const renderEnterpriseAction = () => {
    if (currentTier === 'enterprise') {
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

  const resolveOfferLabel = (
    paymentKind: 'activation' | 'renewal' | 'upgrade',
    amountIdr: number,
    planName: string,
  ) => {
    if (paymentKind === 'upgrade') {
      return t('planBilling.upgradeFor', { amount: formatCurrency(amountIdr) })
    }
    if (paymentKind === 'renewal') {
      return t('planBilling.renewFor', { amount: formatCurrency(amountIdr) })
    }
    return t('planBilling.choosePlan', { tier: planName })
  }

  const renderTrialAction = () => (
    <Button
      disabled
      className="w-full"
      size="lg"
      variant={currentTier === 'trial' ? 'outline' : 'secondary'}
    >
      {currentTier === 'trial' ? t('planBilling.currentPlan') : t('planBilling.includedInPlan')}
    </Button>
  )

  const renderSelfServeAction = (
    tier: SelfServeSubscriptionTier,
    isSolidAccentFeatured: boolean,
  ) => {
    const plan = PLAN_DEFINITIONS[tier]
    const planName = t(`tierBadges.${tier}`)
    const offer = offers.find(candidate => candidate.tier === tier)
    if (!offer) {
      // No offer: this is the current plan (not renewable) or a plan below the current one.
      return (
        <Button
          disabled
          className="w-full"
          size="lg"
          variant={currentTier === tier ? 'outline' : 'secondary'}
        >
          {currentTier === tier ? t('planBilling.currentPlan') : t('planBilling.includedInPlan')}
        </Button>
      )
    }

    const isProcessing = effectivePendingTier === tier
    const isSelected = selectedTier === tier
    const baseLabel = resolveOfferLabel(offer.paymentKind, offer.amountIdr, planName)
    const buttonLabel =
      actionMode === 'select' && isSelected && selectedButtonLabel
        ? selectedButtonLabel(planName)
        : baseLabel

    const buttonVariant = resolveSelfServeButtonVariant({
      actionMode,
      isFeatured: plan.featured,
      isSelected,
      isSolidAccentFeatured,
    })

    return (
      <Button
        aria-pressed={actionMode === 'select' ? isSelected : undefined}
        disabled={effectivePendingTier !== null}
        size="lg"
        variant={buttonVariant}
        onClick={() => {
          handleSelfServeAction(tier)
        }}
        className={cn(
          'w-full',
          isSolidAccentFeatured && 'bg-card text-accent-text hover:bg-card-hover',
        )}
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
    <div className={cn('flex flex-col gap-4', className)}>
      {showFeedback && internalFeedback?.kind === 'success' && (
        <Alert className="border-success-border bg-success-subtle text-success-text">
          <CheckCircle2 className="size-4" />
          <AlertTitle className="font-semibold">{t('checkout.success')}</AlertTitle>
        </Alert>
      )}

      {showFeedback && internalFeedback?.kind === 'pending' && (
        <Alert className="border-warning-border bg-warning-subtle text-warning-text">
          <Clock className="size-4" />
          <AlertTitle className="font-semibold">
            {t('planBilling.paymentStatuses.pending')}
          </AlertTitle>
          <AlertDescription className="text-warning-text">
            {internalFeedback.message}
          </AlertDescription>
        </Alert>
      )}

      {showFeedback && internalFeedback?.kind === 'error' && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription>{internalFeedback.message}</AlertDescription>
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {SUBSCRIPTION_TIERS.map(tier => {
          const plan = PLAN_DEFINITIONS[tier]
          const isSelected = selectedTier === tier
          const isSolidAccentFeatured = featuredAppearance === 'solid-accent' && plan.featured

          const cardClassName = resolveCardClassName({
            isFeatured: plan.featured,
            isSelected,
            isSolidAccentFeatured,
          })
          return (
            <Card
              key={tier}
              className={cardClassName}
              data-selected={isSelected ? 'true' : undefined}
            >
              <CardHeader className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle
                    className={cn(
                      'font-heading text-lg font-bold',
                      isSolidAccentFeatured ? 'text-on-accent' : 'text-primary',
                    )}
                  >
                    {t(`tierBadges.${tier}`)}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isSelected && selectedBadgeLabel && (
                      <Badge
                        tone="accent"
                        className={cn(
                          isSolidAccentFeatured && 'bg-card text-accent-text border-transparent',
                        )}
                      >
                        <Check className="size-3" />
                        <span>{selectedBadgeLabel}</span>
                      </Badge>
                    )}
                    {plan.featured && (
                      <Badge
                        tone="accent"
                        className={cn(
                          isSolidAccentFeatured && 'bg-card text-accent-text border-transparent',
                        )}
                      >
                        <Sparkles className="size-3" />
                        <span>{t('planBilling.mostPopular')}</span>
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span
                    className={cn(
                      'font-heading text-2xl font-bold whitespace-nowrap tabular-nums',
                      isSolidAccentFeatured ? 'text-on-accent' : 'text-primary',
                    )}
                  >
                    {plan.priceIdr !== null
                      ? formatCurrency(plan.priceIdr)
                      : plan.billing === 'trial'
                        ? t('planBilling.trialPrice')
                        : t('planBilling.letsTalk')}
                  </span>
                  {plan.priceIdr !== null && (
                    <span
                      className={cn(
                        'text-xs font-medium whitespace-nowrap',
                        isSolidAccentFeatured ? 'text-accent-subtle' : 'text-secondary',
                      )}
                    >
                      {plan.billing === 'annual'
                        ? t('planBilling.perYear')
                        : t('planBilling.oneTime')}
                    </span>
                  )}
                </div>
                <CardDescription
                  className={cn(
                    'text-pretty',
                    isSolidAccentFeatured ? 'text-accent-subtle' : 'text-body',
                  )}
                >
                  {t(`planBilling.planDescriptions.${tier}`)}
                </CardDescription>
              </CardHeader>

              <CardContent className="flex-1">
                <ul className="flex flex-col gap-2 text-sm">
                  {[
                    ...TIER_FEATURE_KEYS.slice(0, 1),
                    'limits' as const,
                    ...TIER_FEATURE_KEYS.slice(1),
                  ].map(featureKey => (
                    <li
                      key={featureKey}
                      className={cn(
                        'flex items-start gap-2',
                        isSolidAccentFeatured ? 'text-on-accent' : 'text-body',
                      )}
                    >
                      <Check
                        className={cn(
                          'mt-0.5 size-4 shrink-0',
                          isSolidAccentFeatured ? 'text-on-accent' : 'text-accent-text',
                        )}
                      />
                      <span>
                        {featureKey === 'limits'
                          ? t('planBilling.limitsFeature', {
                              maxCategories: String(plan.capabilities.limits.maxCategories),
                              maxProducts: String(plan.capabilities.limits.maxProducts),
                            })
                          : t(`planBilling.features.${tier}.${featureKey}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>

              <CardFooter className="pt-2">
                {tier === 'enterprise' && renderEnterpriseAction()}
                {tier === 'trial' && renderTrialAction()}
                {isSelfServeTier(tier) && renderSelfServeAction(tier, isSolidAccentFeatured)}
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
