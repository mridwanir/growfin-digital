import type { DashboardOverviewTenant } from '../dashboard-overview'
import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { AlertTriangle, CheckCircle2, Settings } from 'lucide-react'
import Link from 'next/link'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/db/schema/auth'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { isIndonesianMobileNumber } from '@/features/storefront'
import { findBusinessPreset, OTHER_BUSINESS_CATEGORY } from '@/lib/config/business-types'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export interface StorefrontProfileCardProps {
  baseDomain?: string
  locale?: AppLocale
  storefrontUrl?: string
  tenant: DashboardOverviewTenant
}

function isBusinessType(value: string | null | undefined): value is BusinessType {
  return Boolean(value && (BUSINESS_TYPES as readonly string[]).includes(value))
}

function isTransactionIntent(value: string | null | undefined): value is TransactionIntent {
  return Boolean(value && (TRANSACTION_INTENTS as readonly string[]).includes(value))
}

export function StorefrontProfileCard({
  baseDomain = DEFAULT_BASE_DOMAIN,
  locale,
  storefrontUrl,
  tenant,
}: StorefrontProfileCardProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')

  const presetMatch = findBusinessPreset(tenant.category)
  const resolvedBusinessType = isBusinessType(tenant.businessType)
    ? tenant.businessType
    : (presetMatch?.businessType ?? null)

  const businessTypeLabel = resolvedBusinessType
    ? t(`settings.general.businessTypeGroups.${resolvedBusinessType}`)
    : null
  const categoryLabel = presetMatch
    ? t(`settings.general.businessPresets.${presetMatch.preset.key}`)
    : tenant.category === OTHER_BUSINESS_CATEGORY
      ? t('settings.general.businessPresets.other')
      : tenant.category?.trim() || null

  const combinedBusinessDisplay = [businessTypeLabel, categoryLabel].filter(Boolean).join(' · ')

  const resolvedStorefrontUrl =
    storefrontUrl ??
    (() => {
      const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
      const activeCustomDomain = !entitlements.isDomainExpired ? tenant.customDomain?.trim() : null
      return activeCustomDomain
        ? `https://${activeCustomDomain}`
        : `https://${tenant.slug}.${baseDomain}`
    })()
  const intentLabel = isTransactionIntent(tenant.transactionIntent)
    ? t(`settings.general.transactionIntents.${tenant.transactionIntent}.label`)
    : null

  const isWhatsAppValid = isIndonesianMobileNumber(tenant.phone)

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-base font-semibold">
            {t('overview.profile.readinessTitle')}
          </CardTitle>
          <CardDescription>{t('overview.profile.readinessDescription')}</CardDescription>
        </div>
        <Link
          className={buttonVariants({ size: 'sm', variant: 'outline' })}
          href="/dashboard/settings"
        >
          <Settings aria-hidden="true" className="size-3.5" />
          {t('overview.profile.editInSettings')}
        </Link>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {!isWhatsAppValid && (
          <Alert className="border-warning-border bg-warning-subtle text-primary p-3.5">
            <AlertTriangle aria-hidden="true" className="text-warning-text size-4" />
            <AlertTitle className="text-primary font-semibold">
              {t('overview.profile.whatsappMissingTitle')}
            </AlertTitle>
            <AlertDescription className="text-body flex flex-col gap-2">
              <p>{t('overview.profile.whatsappMissingDescription')}</p>
              <div>
                <Link
                  className="text-accent-text hover:text-accent-text-active text-xs font-semibold underline underline-offset-4"
                  href="/dashboard/settings?tab=general"
                >
                  {t('overview.profile.whatsappFixLink')}
                </Link>
              </div>
            </AlertDescription>
          </Alert>
        )}

        <dl className="flex flex-col gap-3 text-sm">
          <div className="border-separator flex items-center justify-between gap-3 border-b pb-2">
            <dt className="text-secondary shrink-0">{t('overview.profile.name')}</dt>
            <dd className="text-primary truncate font-medium">{tenant.name}</dd>
          </div>

          <div className="border-separator flex items-center justify-between gap-3 border-b pb-2">
            <dt className="text-secondary shrink-0">{t('overview.profile.businessType')}</dt>
            <dd className="text-primary truncate text-right font-medium">
              {combinedBusinessDisplay || t('overview.profile.notSet')}
            </dd>
          </div>

          <div className="border-separator flex items-center justify-between gap-3 border-b pb-2">
            <dt className="text-secondary shrink-0">{t('overview.profile.storefrontUrl')}</dt>
            <dd className="text-accent-text truncate font-mono text-xs">{resolvedStorefrontUrl}</dd>
          </div>

          <div className="border-separator flex items-center justify-between gap-3 border-b pb-2">
            <dt className="text-secondary shrink-0">{t('overview.profile.transactionIntent')}</dt>
            <dd className="text-primary truncate font-medium">
              {intentLabel ?? t('overview.profile.notSet')}
            </dd>
          </div>

          <div className="border-separator flex items-center justify-between gap-3 border-b pb-2">
            <dt className="text-secondary shrink-0">{t('overview.profile.whatsapp')}</dt>
            <dd className="flex items-center gap-2">
              {tenant.phone?.trim() && (
                <span className="text-primary tabular-nums">{tenant.phone.trim()}</span>
              )}
              {isWhatsAppValid ? (
                <Badge tone="success">
                  <CheckCircle2 aria-hidden="true" className="size-3" />
                  {t('overview.profile.whatsappReady')}
                </Badge>
              ) : (
                <Badge tone="warning">{t('overview.profile.notSet')}</Badge>
              )}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-3">
            <dt className="text-secondary shrink-0">{t('overview.profile.city')}</dt>
            <dd className="text-primary truncate">
              {tenant.city?.trim() || t('overview.profile.notSet')}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  )
}
