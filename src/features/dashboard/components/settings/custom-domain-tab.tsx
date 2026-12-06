'use client'

import type { TenantSettingsData } from '../settings-client'
import type { SubscriptionTier, TenantEntitlements } from '@/features/billing'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Globe,
  Info,
  Lock,
  MessageCircle,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { buildSupportWhatsAppUrl } from '@/lib/config/support'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { serializeSettingsTabHref } from '../../search-params'

const DOMAIN_HOSTNAME_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/

type DomainValidationKey =
  | 'validationEmpty'
  | 'validationGrowthDotId'
  | 'validationGrowthTld'
  | 'validationInvalid'
  | 'validationScaleTld'

function validateRequestedDomain(
  normalizedDomain: string,
  tier: SubscriptionTier | null,
  allowedTlds: readonly string[],
): DomainValidationKey | null {
  if (!normalizedDomain) {
    return 'validationEmpty'
  }
  if (!DOMAIN_HOSTNAME_REGEX.test(normalizedDomain)) {
    return 'validationInvalid'
  }
  if (allowedTlds.includes('custom')) {
    return null
  }
  if (tier === 'growth') {
    if (normalizedDomain.endsWith('.id')) {
      return 'validationGrowthDotId'
    }
    return normalizedDomain.endsWith('.com') ? null : 'validationGrowthTld'
  }
  if (tier === 'scale') {
    return normalizedDomain.endsWith('.com') || normalizedDomain.endsWith('.id')
      ? null
      : 'validationScaleTld'
  }
  return null
}

function formatDomainActiveUntil(
  value: Date | null | undefined,
  locale: AppLocale,
  timeZone?: IndonesianTimeZone | null,
): string | null {
  if (!value || Number.isNaN(value.getTime())) {
    return null
  }
  return createLocaleFormatter(locale, timeZone).dateTime(value, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function shouldShowDomainValidation(
  normalizedDomain: string,
  tier: SubscriptionTier | null,
  hasAttemptedSubmit: boolean,
  isBlurred: boolean,
): boolean {
  if (hasAttemptedSubmit || isBlurred) {
    return true
  }
  if (!normalizedDomain) {
    return false
  }
  return /\s/.test(normalizedDomain) || (tier === 'growth' && normalizedDomain.endsWith('.id'))
}

function LockedCustomDomainCard({
  baseDomain,
  onUpgradeToBilling,
  slug,
}: {
  baseDomain: string
  slug: string
  onUpgradeToBilling?: () => void
}) {
  const t = useTranslations('dashboard')

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="text-warning-text size-5" />
            <CardTitle className="text-balance">{t('settings.customDomain.lockedTitle')}</CardTitle>
          </div>
          <Badge tone="warning">{t('settings.customDomain.lockedBadge')}</Badge>
        </div>
        <CardDescription className="text-pretty">
          {t('settings.customDomain.lockedDescription', {
            baseDomain,
            slug,
          })}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-4">
        <Link
          className={buttonVariants({ size: 'default', variant: 'default' })}
          href={serializeSettingsTabHref('billing')}
          onClick={event => {
            if (onUpgradeToBilling) {
              event.preventDefault()
              onUpgradeToBilling()
            }
          }}
        >
          <span>{t('settings.customDomain.lockedCta')}</span>
          <ArrowRight className="size-4" />
        </Link>
      </CardContent>
    </Card>
  )
}

const CLAIM_CARD_COPY_KEYS = {
  enterprise: {
    description: 'settings.customDomain.enterpriseDescription',
    heading: 'settings.customDomain.enterpriseTitle',
  },
  growth: {
    description: 'settings.customDomain.growthDescription',
    heading: 'settings.customDomain.growthTitle',
  },
  scale: {
    description: 'settings.customDomain.scaleDescription',
    heading: 'settings.customDomain.scaleTitle',
  },
} as const

function resolveClaimCopyKeys(tier: SubscriptionTier | null) {
  if (tier === 'scale' || tier === 'enterprise') {
    return CLAIM_CARD_COPY_KEYS[tier]
  }
  return CLAIM_CARD_COPY_KEYS.growth
}

function UnconnectedCustomDomainCard({
  baseDomain,
  entitlements,
  tenant,
}: {
  baseDomain: string
  entitlements: TenantEntitlements
  tenant: TenantSettingsData
}) {
  const t = useTranslations('dashboard')
  const claimCopy = resolveClaimCopyKeys(entitlements.tier)
  const [desiredDomain, setDesiredDomain] = useState('')
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false)
  const [isBlurred, setIsBlurred] = useState(false)

  const normalizedDomain = desiredDomain.trim().toLowerCase()
  const validationKey = validateRequestedDomain(
    normalizedDomain,
    entitlements.tier,
    entitlements.capabilities.allowedDomainTlds,
  )
  const showValidation =
    validationKey !== null &&
    shouldShowDomainValidation(normalizedDomain, entitlements.tier, hasAttemptedSubmit, isBlurred)
  const validationMessage = showValidation ? t(`settings.customDomain.${validationKey}`) : undefined

  const whatsappRequestUrl =
    validationKey === null
      ? buildSupportWhatsAppUrl(
          t('settings.customDomain.requestWhatsappMessage', {
            name: tenant.name,
            domain: normalizedDomain,
            plan: entitlements.plan?.name ?? 'Growth',
            slug: tenant.slug,
            tenantId: tenant.id,
          }),
        )
      : null

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="text-accent-text size-5" />
            <CardTitle className="text-balance">{t(claimCopy.heading)}</CardTitle>
          </div>
          {entitlements.plan && <Badge tone="accent">{entitlements.plan.name}</Badge>}
        </div>
        <CardDescription className="text-pretty">{t(claimCopy.description)}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="border-subtle bg-sunken flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
          <span className="text-secondary text-sm">
            {t('settings.customDomain.currentSubdomainLabel')}
          </span>
          <span className="text-primary font-mono text-sm font-medium">
            {`${tenant.slug}.${baseDomain}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-secondary text-sm">
            {t('settings.customDomain.allowedTldsLabel')}:
          </span>
          {entitlements.capabilities.allowedDomainTlds.map(tld => (
            <Badge key={tld} size="sm" tone="neutral">
              {tld}
            </Badge>
          ))}
        </div>

        <Field data-invalid={Boolean(validationMessage) || undefined}>
          <FieldLabel htmlFor="desiredCustomDomain">
            {t('settings.customDomain.domainInputLabel')}
          </FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <InputGroupText>https://</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              aria-invalid={Boolean(validationMessage)}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              id="desiredCustomDomain"
              placeholder={t('settings.customDomain.domainInputPlaceholder')}
              spellCheck={false}
              value={desiredDomain}
              onBlur={() => setIsBlurred(true)}
              onChange={event => {
                setDesiredDomain(event.target.value)
              }}
              aria-describedby={
                validationMessage ? 'desiredCustomDomain-error' : 'desiredCustomDomain-hint'
              }
            />
          </InputGroup>
          {validationMessage ? (
            <FieldError id="desiredCustomDomain-error">{validationMessage}</FieldError>
          ) : (
            <FieldDescription id="desiredCustomDomain-hint">
              {t('settings.customDomain.adminProvisionedNote')}
            </FieldDescription>
          )}
        </Field>

        {validationMessage && (
          <Alert className="border-info-border bg-info-subtle text-info-text">
            <Info className="size-4" />
            <AlertDescription className="text-info-text">
              {t('settings.customDomain.adminProvisionedNote')}
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {whatsappRequestUrl ? (
            <a
              className={buttonVariants({ size: 'default', variant: 'default' })}
              href={whatsappRequestUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <MessageCircle className="size-4" />
              <span>{t('settings.customDomain.requestWhatsappCta')}</span>
              <ExternalLink className="size-4" />
            </a>
          ) : (
            <Button type="button" variant="default" onClick={() => setHasAttemptedSubmit(true)}>
              <MessageCircle className="size-4" />
              <span>{t('settings.customDomain.requestWhatsappCta')}</span>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function ConnectedCustomDomainCard({
  activeLocale,
  baseDomain,
  connectedDomain,
  isDomainExpired,
  tenant,
}: {
  activeLocale: AppLocale
  baseDomain: string
  connectedDomain: string
  isDomainExpired: boolean
  tenant: TenantSettingsData
}) {
  const t = useTranslations('dashboard')
  const formattedExpiryDate = formatDomainActiveUntil(
    tenant.domainActiveUntil,
    activeLocale,
    tenant.timeZone,
  )
  const renewalWhatsappUrl = isDomainExpired
    ? buildSupportWhatsAppUrl(
        t('settings.customDomain.renewWhatsappMessage', {
          name: tenant.name,
          domain: connectedDomain,
          slug: tenant.slug,
          tenantId: tenant.id,
        }),
      )
    : null

  return (
    <div className="flex flex-col gap-6">
      {isDomainExpired && renewalWhatsappUrl && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle className="font-semibold">
            {t('settings.customDomain.expiredAlertTitle')}
          </AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>
              {t('settings.customDomain.expiredAlertDescription', {
                baseDomain,
                date: formattedExpiryDate ?? t('settings.customDomain.includedNoExpiry'),
                domain: connectedDomain,
                slug: tenant.slug,
              })}
            </span>
            <a
              className={buttonVariants({ variant: 'destructive' })}
              href={renewalWhatsappUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <MessageCircle className="size-4" />
              <span>{t('settings.customDomain.renewWhatsappCta')}</span>
              <ExternalLink className="size-4" />
            </a>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="text-accent-text size-5" />
              <CardTitle className="text-balance">
                {t('settings.customDomain.connectedTitle')}
              </CardTitle>
            </div>
            {isDomainExpired ? (
              <Badge tone="danger">
                <AlertCircle className="size-3.5" />
                <span>{t('settings.customDomain.expiredBadge')}</span>
              </Badge>
            ) : (
              <Badge tone="success">
                <CheckCircle2 className="size-3.5" />
                <span>{t('settings.customDomain.activeBadge')}</span>
              </Badge>
            )}
          </div>
          <CardDescription className="text-pretty">
            {t('settings.customDomain.connectedDescription', {
              baseDomain,
              slug: tenant.slug,
            })}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="connectedCustomDomain">
                {t('settings.customDomain.connectedDomainLabel')}
              </Label>
              <Input
                readOnly
                className="bg-sunken font-mono"
                id="connectedCustomDomain"
                value={connectedDomain}
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-primary text-sm font-medium">
                {t('settings.customDomain.activeUntilLabel')}
              </span>
              <div className="border-subtle bg-sunken text-primary flex h-11 items-center rounded-md border px-3.5 text-sm font-medium tabular-nums">
                {formattedExpiryDate ?? t('settings.customDomain.includedNoExpiry')}
              </div>
            </div>
          </div>

          <div className="border-subtle bg-card flex flex-col gap-3 rounded-lg border p-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-primary text-sm font-semibold text-balance">
                {t('settings.customDomain.cnameGuidanceTitle')}
              </h3>
              <p className="text-secondary text-xs text-pretty">
                {t('settings.customDomain.cnameGuidanceDescription')}
              </p>
            </div>

            <div className="border-subtle bg-sunken grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-secondary text-xs">
                  {t('settings.customDomain.cnameTypeLabel')}
                </span>
                <span className="text-primary font-mono text-sm font-semibold">
                  {t('settings.customDomain.cnameTypeValue')}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-secondary text-xs">
                  {t('settings.customDomain.cnameHostLabel')}
                </span>
                <span className="text-primary font-mono text-sm font-semibold">
                  {t('settings.customDomain.cnameHostValue')}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-secondary text-xs">
                  {t('settings.customDomain.cnameTargetLabel')}
                </span>
                <span className="text-primary font-mono text-sm font-semibold">
                  {t('settings.customDomain.cnameTargetValue')}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export interface CustomDomainTabProps {
  baseDomain?: string
  locale?: AppLocale
  onUpgradeToBilling?: () => void
  tenant: TenantSettingsData
}

export function CustomDomainTab({
  baseDomain = DEFAULT_BASE_DOMAIN,
  locale,
  onUpgradeToBilling,
  tenant,
}: CustomDomainTabProps) {
  const intlLocale = useLocale()
  const activeLocale = resolveSupportedLocale(locale ?? intlLocale)

  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))

  if (!entitlements.capabilities.customDomain) {
    return (
      <LockedCustomDomainCard
        baseDomain={baseDomain}
        slug={tenant.slug}
        onUpgradeToBilling={onUpgradeToBilling}
      />
    )
  }

  if (!tenant.customDomain) {
    return (
      <UnconnectedCustomDomainCard
        baseDomain={baseDomain}
        entitlements={entitlements}
        tenant={tenant}
      />
    )
  }

  return (
    <ConnectedCustomDomainCard
      activeLocale={activeLocale}
      baseDomain={baseDomain}
      connectedDomain={tenant.customDomain}
      isDomainExpired={entitlements.isDomainExpired}
      tenant={tenant}
    />
  )
}
