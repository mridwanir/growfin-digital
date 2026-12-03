import type { DashboardOverviewTenant } from '../dashboard-overview'
import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/db/schema/auth'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { isIndonesianMobileNumber } from '@/features/storefront'
import { findBusinessPreset, OTHER_BUSINESS_CATEGORY } from '@/lib/config/business-types'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { serializeSettingsTabHref } from '../../search-params'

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
  const profileRows = [
    { key: 'name', label: t('overview.profile.name'), value: tenant.name },
    {
      key: 'businessType',
      label: t('overview.profile.businessType'),
      value: combinedBusinessDisplay || t('overview.profile.notSet'),
    },
    {
      key: 'storefrontUrl',
      label: t('overview.profile.storefrontUrl'),
      value: resolvedStorefrontUrl,
    },
    {
      key: 'transactionIntent',
      label: t('overview.profile.transactionIntent'),
      value: intentLabel ?? t('overview.profile.notSet'),
    },
  ]
  const cityValue = tenant.city?.trim() || t('overview.profile.notSet')

  return (
    <Card className="h-full [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="font-heading text-h3 text-primary font-semibold">
          {t('overview.profile.readinessTitle')}
        </CardTitle>
        <Link
          className="text-accent-text hover:text-accent-text-active focus-visible:outline-focus inline-flex shrink-0 items-center gap-1 rounded-xs text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          href={serializeSettingsTabHref()}
        >
          {t('overview.profile.editInSettings')}
          <ArrowRight aria-hidden="true" className="size-3.5" />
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
                  href={serializeSettingsTabHref('general')}
                >
                  {t('overview.profile.whatsappFixLink')}
                </Link>
              </div>
            </AlertDescription>
          </Alert>
        )}

        <dl className="flex flex-col gap-3 text-sm">
          {profileRows.map(row => (
            <div
              key={row.key}
              className="bg-page border-subtle flex items-center justify-between gap-3 rounded-md border px-3.5 py-2.5"
            >
              <dt className="text-secondary shrink-0 font-medium">{row.label}</dt>
              <dd className="text-primary truncate text-right font-semibold">{row.value}</dd>
            </div>
          ))}

          <div className="bg-page border-subtle flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5">
            <dt className="text-secondary shrink-0 font-medium">
              {t('overview.profile.whatsapp')}
            </dt>
            <dd className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              {tenant.phone?.trim() && (
                <span className="text-primary font-semibold tabular-nums">
                  {tenant.phone.trim()}
                </span>
              )}
              {isWhatsAppValid ? (
                <Badge size="sm" tone="success">
                  <CheckCircle2 aria-hidden="true" className="size-3" />
                  {t('overview.profile.whatsappReady')}
                </Badge>
              ) : (
                <Badge size="sm" tone="warning">
                  {t('overview.profile.notSet')}
                </Badge>
              )}
            </dd>
          </div>

          <div className="bg-page border-subtle flex items-center justify-between gap-3 rounded-md border px-3.5 py-2.5">
            <dt className="text-secondary shrink-0 font-medium">{t('overview.profile.city')}</dt>
            <dd className="text-primary truncate font-semibold">{cityValue}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  )
}
