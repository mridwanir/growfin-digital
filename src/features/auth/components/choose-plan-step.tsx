'use client'

import type { RegisterablePlan } from '../utils'
import type {
  CheckoutSettlementResult,
  SelfServeSubscriptionTier,
  SubscriptionPlanTenant,
} from '@/features/billing'

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { BrandMark, MeracikWordmark } from '@/components/brand'
import { PlatformLocaleSwitcher } from '@/components/shared/platform-locale-switcher'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  calculateCheckoutAmount,
  DEFAULT_VERIFY_POLL_INTERVAL_MS,
  PLAN_DEFINITIONS,
  resolveTenantEntitlements,
  SELF_SERVE_TIERS,
  SubscriptionPlanGrid,
  toTenantEntitlementInput,
  useMidtransCheckout,
} from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { formatCurrency } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { clearSelectedPlan, persistSelectedPlan, useSelectedPlan } from '../onboarding-draft'
import { sanitizePlanHint } from '../utils'

const DEFAULT_SELECTED_TIER =
  SELF_SERVE_TIERS.find(tier => PLAN_DEFINITIONS[tier].featured) ?? SELF_SERVE_TIERS[0]

export interface ChoosePlanStepProps {
  baseDomain?: string
  initialPlan?: RegisterablePlan | null
  midtransClientKey: string
  midtransIsProduction: boolean
  tenant: SubscriptionPlanTenant
  userEmail?: string | null
  verifyPollIntervalMs?: number
}

export function ChoosePlanStep({
  baseDomain = DEFAULT_BASE_DOMAIN,
  initialPlan = null,
  midtransClientKey,
  midtransIsProduction,
  tenant,
  userEmail = null,
  verifyPollIntervalMs = DEFAULT_VERIFY_POLL_INTERVAL_MS,
}: ChoosePlanStepProps) {
  const t = useTranslations('auth')
  const tBilling = useTranslations('billing')
  const activeLocale = resolveSupportedLocale(useLocale())
  const sanitizedInitialPlan = sanitizePlanHint(initialPlan)
  const storedPlan = useSelectedPlan()
  const [manualTier, setManualTier] = useState<SelfServeSubscriptionTier | null>(null)
  const [publishedResult, setPublishedResult] = useState<CheckoutSettlementResult | null>(null)
  const [isLinkCopied, setIsLinkCopied] = useState(false)
  const copyTimerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (sanitizedInitialPlan) {
      persistSelectedPlan(sanitizedInitialPlan)
    }
  }, [sanitizedInitialPlan])

  useEffect(() => {
    return () => {
      window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const { clearFeedback, feedback, pendingTier, startCheckout } = useMidtransCheckout({
    midtransClientKey,
    midtransIsProduction,
    verifyPollIntervalMs,
    onSuccess: result => {
      clearSelectedPlan()
      setPublishedResult(result)
    },
  })

  const selectedTier: SelfServeSubscriptionTier =
    manualTier ?? sanitizedInitialPlan ?? storedPlan ?? DEFAULT_SELECTED_TIER

  const entitlementInput = toTenantEntitlementInput(tenant)
  const entitlements = resolveTenantEntitlements(entitlementInput)
  const activeCustomDomain = entitlements.hasActiveCustomDomain ? tenant.customDomain : null
  const storefrontHost = activeCustomDomain || `${tenant.slug}.${baseDomain}`
  const liveStorefrontUrl = `https://${storefrontHost}`

  const selectedPlan = PLAN_DEFINITIONS[selectedTier]
  const selectedPlanName = tBilling(`tierBadges.${selectedTier}`)
  const checkoutCalculation = calculateCheckoutAmount(entitlementInput, selectedTier)
  const payableAmountIdr = checkoutCalculation.success
    ? checkoutCalculation.amountIdr
    : (selectedPlan.priceIdr ?? 0)

  const handleSelectTier = (tier: SelfServeSubscriptionTier) => {
    setManualTier(tier)
    persistSelectedPlan(tier)
    clearFeedback()
  }

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard?.writeText(liveStorefrontUrl)
      setIsLinkCopied(true)
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        setIsLinkCopied(false)
      }, 2000)
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  if (publishedResult) {
    const publishedPlanName = tBilling(`tierBadges.${publishedResult.tier}`)
    const trimmedEmail = userEmail?.trim()
    const domainChecklistItem =
      publishedResult.tier === 'pro_advanced'
        ? t('onboarding.publish.published.checklistProAdvancedDomain')
        : publishedResult.tier === 'pro_basic'
          ? t('onboarding.publish.published.checklistProBasicDomain')
          : t('onboarding.publish.published.checklistInstanManage')

    return (
      <div className="bg-page flex min-h-dvh flex-col">
        <header
          className="bg-card border-separator flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 lg:px-8"
          data-testid="published-storefront-header"
        >
          <div className="flex shrink-0 items-center gap-2">
            <BrandMark className="h-[26px] w-auto" />
            <MeracikWordmark className="text-[18px] leading-6" size="md" />
          </div>
          <Badge size="md" tone="success">
            <CheckCircle2 aria-hidden="true" />
            <span>{t('onboarding.publish.published.badge')}</span>
          </Badge>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:py-12">
          <section
            className="bg-card border-subtle shadow-raised flex w-full max-w-[620px] flex-col gap-6 rounded-2xl border p-6 sm:p-10"
            data-testid="published-storefront-card"
          >
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="bg-success-subtle border-success-border flex size-14 items-center justify-center rounded-2xl border">
                <CheckCircle2 aria-hidden="true" className="text-success-text size-7" />
              </div>

              <Badge size="md" tone="success">
                {t('onboarding.publish.published.planActiveBadge', {
                  plan: publishedPlanName,
                })}
              </Badge>

              <div className="flex flex-col gap-2">
                <h1 className="font-heading text-primary text-2xl font-semibold tracking-tight text-balance sm:text-[32px] sm:leading-tight">
                  {t('onboarding.publish.published.title')}
                </h1>
                <p className="text-secondary text-sm text-pretty sm:text-base">
                  {t('onboarding.publish.published.subtitle', { name: tenant.name })}
                </p>
              </div>
            </div>

            <div className="bg-page border-control/60 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Link2 aria-hidden="true" className="text-primary size-4 shrink-0" />
                <span className="text-primary truncate text-sm font-semibold">
                  {liveStorefrontUrl}
                </span>
              </div>
              <Button
                className="shrink-0"
                size="default"
                type="button"
                variant="outline"
                onClick={() => {
                  void handleCopyLink()
                }}
              >
                {isLinkCopied ? (
                  <>
                    <Check aria-hidden="true" data-icon="inline-start" />
                    <span>{t('onboarding.publish.published.copiedLink')}</span>
                  </>
                ) : (
                  <span>{t('onboarding.publish.published.copyLink')}</span>
                )}
              </Button>
            </div>

            <ul
              aria-label={t('onboarding.publish.published.checklistLabel')}
              className="bg-page text-body flex flex-col gap-2.5 rounded-xl p-4 text-sm"
            >
              <li className="flex items-start gap-2.5">
                <Check aria-hidden="true" className="text-success-text mt-0.5 size-4 shrink-0" />
                <span>{t('onboarding.publish.published.checklistCatalogActive')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check aria-hidden="true" className="text-success-text mt-0.5 size-4 shrink-0" />
                <span>{domainChecklistItem}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check aria-hidden="true" className="text-success-text mt-0.5 size-4 shrink-0" />
                <span>
                  {trimmedEmail
                    ? t('onboarding.publish.published.checklistInvoiceSentTo', {
                        email: trimmedEmail,
                      })
                    : t('onboarding.publish.published.checklistInvoiceSentFallback')}
                </span>
              </li>
            </ul>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <a
                className={buttonVariants({ className: 'w-full', size: 'xl', variant: 'outline' })}
                href={liveStorefrontUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <span>{t('onboarding.publish.published.visitLiveStorefront')}</span>
                <ArrowUpRight aria-hidden="true" data-icon="inline-end" />
              </a>
              <Link
                className={buttonVariants({ className: 'w-full', size: 'xl', variant: 'default' })}
                href="/dashboard"
              >
                <span>{t('onboarding.publish.published.openDashboard')}</span>
                <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Link>
            </div>
          </section>
        </main>
      </div>
    )
  }

  return (
    <div className="bg-page flex min-h-dvh flex-col">
      <header
        className="bg-card border-separator flex min-h-14 shrink-0 items-center justify-between gap-1.5 border-b px-2.5 py-2 sm:h-16 sm:gap-2 sm:px-6 lg:px-8"
        data-testid="choose-plan-header"
      >
        <Link
          aria-label={t('onboarding.publish.backToPreview')}
          href="/onboarding/preview"
          className={buttonVariants({
            className: 'px-1.5 text-xs sm:px-3 sm:text-sm',
            size: 'default',
            variant: 'ghost',
          })}
        >
          <ArrowLeft aria-hidden="true" data-icon="inline-start" />
          <span className="hidden md:inline">{t('onboarding.publish.backToPreview')}</span>
          <span className="md:hidden">{t('onboarding.publish.backShort')}</span>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <BrandMark className="h-[22px] w-auto shrink-0 sm:h-[26px]" />
          <MeracikWordmark className="hidden text-[18px] leading-6 sm:inline-flex" size="md" />
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <PlatformLocaleSwitcher currentLocale={activeLocale} variant="pill" />
          <Link
            href="/dashboard"
            className={buttonVariants({
              className: 'px-2 text-xs sm:px-3 sm:text-sm',
              size: 'default',
              variant: 'outline',
            })}
          >
            {t('onboarding.publish.skipToDashboard')}
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1296px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:gap-8 lg:py-10">
        <div className="flex flex-col items-center gap-3 text-center">
          <Badge size="md" tone="accent">
            <Sparkles aria-hidden="true" />
            <span>{t('onboarding.publish.stepBadge')}</span>
          </Badge>
          <h1 className="font-heading text-primary text-2xl font-semibold tracking-tight text-balance wrap-anywhere sm:text-[32px] sm:leading-tight">
            {t('onboarding.publish.headline', { domain: storefrontHost })}
          </h1>
          <p className="text-secondary max-w-2xl text-sm text-pretty sm:text-base">
            {t('onboarding.publish.subhead')}
          </p>
        </div>

        {feedback?.kind === 'pending' && (
          <Alert className="border-warning-border bg-warning-subtle text-warning-text">
            <Clock className="size-4" />
            <AlertTitle className="font-semibold">
              {t('onboarding.publish.pendingTitle')}
            </AlertTitle>
            <AlertDescription className="text-warning-text flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{t('onboarding.publish.pendingDescription')}</span>
              <Link
                href="/dashboard"
                className={buttonVariants({
                  className: 'shrink-0 no-underline',
                  size: 'sm',
                  variant: 'outline',
                })}
              >
                <span>{t('onboarding.publish.openDashboard')}</span>
                <ArrowRight aria-hidden="true" data-icon="inline-end" />
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {feedback?.kind === 'error' && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle className="font-semibold">{t('onboarding.publish.errorTitle')}</AlertTitle>
            <AlertDescription>{feedback.message}</AlertDescription>
          </Alert>
        )}

        <SubscriptionPlanGrid
          actionMode="select"
          featuredAppearance="solid-accent"
          pendingTier={pendingTier}
          selectedBadgeLabel={t('onboarding.publish.selectedBadge')}
          selectedTier={selectedTier}
          tenant={tenant}
          onSelectTier={handleSelectTier}
          selectedButtonLabel={planName =>
            t('onboarding.publish.selectedButton', { plan: planName })
          }
        />

        <section
          aria-label={t('onboarding.publish.stepBadge')}
          className="bg-card border-subtle shadow-raised flex flex-col gap-4 rounded-2xl border p-4 sm:px-6 sm:py-4 lg:flex-row lg:items-center lg:justify-between"
          data-testid="midtrans-checkout-bar"
        >
          <div className="flex items-start gap-3 lg:items-center">
            <ShieldCheck
              aria-hidden="true"
              className="text-success-text mt-0.5 size-5 shrink-0 lg:mt-0"
            />
            <p className="text-secondary text-sm text-pretty">
              {t('onboarding.publish.checkoutGuarantee')}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:shrink-0 lg:gap-4">
            <span className="font-heading text-primary text-base font-semibold whitespace-nowrap tabular-nums">
              {t('onboarding.publish.selectedSummary', {
                amount: formatCurrency(payableAmountIdr),
                plan: selectedPlanName,
              })}
            </span>
            <Button
              className="w-full sm:w-auto"
              disabled={pendingTier !== null}
              size="lg"
              type="button"
              onClick={() => {
                void startCheckout(selectedTier)
              }}
            >
              {pendingTier !== null ? (
                <>
                  <Loader2 aria-hidden="true" className="animate-spin" data-icon="inline-start" />
                  <span>{tBilling('checkout.processing')}</span>
                </>
              ) : (
                <>
                  <span>{t('onboarding.publish.payAndPublish')}</span>
                  <ArrowRight aria-hidden="true" data-icon="inline-end" />
                </>
              )}
            </Button>
          </div>
        </section>
      </main>
    </div>
  )
}
