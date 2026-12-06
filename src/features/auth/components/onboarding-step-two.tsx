'use client'

import type { ComponentType } from 'react'

import type { OnboardingStepTwoFormApi } from './onboarding-step-two-form'
import type { TransactionIntent } from '@/db/schema/auth'
import type { VerifiedBusinessProfile } from '@/features/generator'

import { useSelector } from '@tanstack/react-form'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  FileText,
  MapPin,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useState } from 'react'

import { ChoiceCard } from '@/components/shared/choice-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { RadioGroup } from '@/components/ui/radio-group'
import { Spinner } from '@/components/ui/spinner'
import { stripIndonesianPhonePrefix } from '@/features/storefront'
import { hasStructuredWeeklySchedules } from '@/lib/config/operating-hours'
import { TENANT_SLUG_REGEX } from '@/lib/config/routing'
import { resolveDefaultTimeZoneForLocation } from '@/lib/i18n/timezone'
import { isTransactionIntent, TRANSACTION_INTENTS } from '@/lib/schemas/tenant'

import { generateSlug } from '../utils'
import { BusinessTypeCombobox } from './business-type-combobox'
import { isLandlineDigitsInput } from './onboarding-step-two-form'

type SlugAvailabilityState =
  | { slug: string; status: 'available' }
  | { slug: string; status: 'checking' }
  | { slug: string; status: 'error' }
  | { slug: string; status: 'reserved' }
  | { slug: string; status: 'taken' }
  | { status: 'idle' }
  | { status: 'invalid' }

interface SlugAvailabilityResponse {
  available: boolean
  reason?: 'invalid' | 'reserved' | 'taken' | null
  slug?: string
}

export interface OnboardingStepTwoProps {
  entryMode: 'manual' | 'maps' | null
  form: OnboardingStepTwoFormApi
  importedProfile: VerifiedBusinessProfile | null
  isExternalSubmitting?: boolean
  isIntentManuallyEdited: boolean
  isSlugManuallyEdited: boolean
  step2Notices: string[]
  submitError: string | null
  onBackToStep1: () => void
  onMarkIntentManuallyEdited: () => void
  onMarkSlugManuallyEdited: () => void
}

function getBusinessStatusBadgeTone(businessStatus: string | null | undefined): {
  key: 'CLOSED_PERMANENTLY' | 'CLOSED_TEMPORARILY' | 'OPERATIONAL'
  tone: 'danger' | 'success' | 'warning'
} | null {
  if (businessStatus === 'CLOSED_PERMANENTLY') {
    return { key: 'CLOSED_PERMANENTLY', tone: 'danger' }
  }
  if (businessStatus === 'CLOSED_TEMPORARILY') {
    return { key: 'CLOSED_TEMPORARILY', tone: 'warning' }
  }
  if (businessStatus === 'OPERATIONAL') {
    return { key: 'OPERATIONAL', tone: 'success' }
  }
  return null
}

const TRANSACTION_INTENT_ICONS: Record<
  TransactionIntent,
  ComponentType<{ 'aria-hidden'?: boolean; className?: string }>
> = {
  appointment_booking: CalendarClock,
  direct_order: ShoppingBag,
  inquiry_quote: FileText,
  reservation: UtensilsCrossed,
}

function VerifiedPlaceCard({
  importedProfile,
  onBackToStep1,
}: {
  importedProfile: VerifiedBusinessProfile
  onBackToStep1: () => void
}) {
  const t = useTranslations('auth')
  const statusBadge = getBusinessStatusBadgeTone(importedProfile.businessStatus)
  const hasImportedOperatingHours =
    hasStructuredWeeklySchedules(importedProfile.operatingHours) ||
    Boolean(importedProfile.operatingHours?.raw?.trim())

  return (
    <div
      className="border-success-border bg-success-subtle flex items-center justify-between gap-3 rounded-lg border px-4 py-3"
      data-testid="google-places-verified-card"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="border-success-border bg-card flex size-9 shrink-0 items-center justify-center rounded-sm border">
          <MapPin aria-hidden="true" className="text-success-solid size-4" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" tone="info">
              {t('onboarding.step2.verifiedNotice')}
            </Badge>
            {statusBadge && (
              <Badge size="sm" tone={statusBadge.tone}>
                {t(`onboarding.step2.statusBadges.${statusBadge.key}`)}
              </Badge>
            )}
          </div>
          <p className="text-primary font-heading text-base font-semibold">
            {importedProfile.name}
          </p>
          {importedProfile.address && (
            <p className="text-secondary text-xs text-pretty">{importedProfile.address}</p>
          )}
          {hasImportedOperatingHours && (
            <p className="text-success-text text-xs font-medium">
              {t('onboarding.step2.importedHoursNotice')}
            </p>
          )}
        </div>
      </div>
      <Button
        className="text-accent-text hover:text-accent-text-active shrink-0"
        size="sm"
        type="button"
        variant="ghost"
        onClick={onBackToStep1}
      >
        {t('onboarding.step2.changeButton')}
      </Button>
    </div>
  )
}

function SlugAvailabilityFeedback({ availability }: { availability: SlugAvailabilityState }) {
  const t = useTranslations('auth')

  if (availability.status === 'idle') {
    return <div aria-live="polite" className="min-h-5 text-xs" role="status" />
  }

  return (
    <div aria-live="polite" className="min-h-5 text-xs" role="status">
      {availability.status === 'checking' && (
        <span className="text-secondary inline-flex items-center gap-1.5">
          <Spinner aria-hidden="true" className="size-3" />
          {t('onboarding.step2.slugStatus.checking')}
        </span>
      )}
      {availability.status === 'available' && (
        <span className="text-success-text inline-flex items-center gap-1.5 font-medium">
          <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" />
          {t('onboarding.step2.slugStatus.available', { slug: availability.slug })}
        </span>
      )}
      {availability.status === 'reserved' && (
        <span className="text-danger-text inline-flex items-center gap-1.5 font-medium">
          <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
          {t('onboarding.step2.slugStatus.reserved')}
        </span>
      )}
      {availability.status === 'taken' && (
        <span className="text-danger-text inline-flex items-center gap-1.5 font-medium">
          <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
          {t('onboarding.step2.slugStatus.taken')}
        </span>
      )}
      {availability.status === 'invalid' && (
        <span className="text-danger-text inline-flex items-center gap-1.5 font-medium">
          <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
          {t('onboarding.step2.slugStatus.invalid')}
        </span>
      )}
      {availability.status === 'error' && (
        <span className="text-secondary inline-flex items-center gap-1.5">
          <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
          {t('onboarding.step2.slugStatus.error')}
        </span>
      )}
    </div>
  )
}

async function fetchSlugAvailabilityStatus(
  trimmedSlug: string,
  signal: AbortSignal,
): Promise<SlugAvailabilityState> {
  try {
    const response = await fetch(
      `/api/onboarding/slug-availability?slug=${encodeURIComponent(trimmedSlug)}`,
      { signal },
    )
    if (!response.ok) {
      return { slug: trimmedSlug, status: 'error' }
    }
    const data = (await response.json()) as SlugAvailabilityResponse
    if (data.available) {
      return { slug: trimmedSlug, status: 'available' }
    }
    if (data.reason === 'reserved') {
      return { slug: trimmedSlug, status: 'reserved' }
    }
    if (data.reason === 'invalid') {
      return { status: 'invalid' }
    }
    return { slug: trimmedSlug, status: 'taken' }
  } catch {
    return { slug: trimmedSlug, status: 'error' }
  }
}

function TransactionIntentSelector({
  disabled,
  transactionIntent,
  onTransactionIntentChange,
}: {
  disabled: boolean
  transactionIntent: TransactionIntent
  onTransactionIntentChange: (intent: TransactionIntent) => void
}) {
  const t = useTranslations('auth')

  return (
    <div className="flex flex-col gap-2">
      <Label id="transaction-intent-label">{t('onboarding.step2.transactionIntentLabel')}</Label>
      <RadioGroup
        aria-labelledby="transaction-intent-label"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        disabled={disabled}
        name="transactionIntent"
        value={transactionIntent}
        onValueChange={nextValue => {
          if (isTransactionIntent(nextValue)) {
            onTransactionIntentChange(nextValue)
          }
        }}
      >
        {TRANSACTION_INTENTS.map(intent => {
          const IntentIcon = TRANSACTION_INTENT_ICONS[intent]
          return (
            <ChoiceCard
              key={intent}
              className="p-3"
              contentClassName="items-center gap-3"
              description={t(`onboarding.step2.transactionIntents.${intent}.description`)}
              title={t(`onboarding.step2.transactionIntents.${intent}.label`)}
              value={intent}
              variant="radio"
              leading={
                <span
                  aria-hidden="true"
                  className="border-subtle bg-sunken text-secondary group-has-data-checked/field-label:border-accent-border group-has-data-checked/field-label:bg-card group-has-data-checked/field-label:text-accent-solid flex size-9 shrink-0 items-center justify-center rounded-sm border transition-colors"
                >
                  <IntentIcon aria-hidden={true} className="size-4.5" />
                </span>
              }
            />
          )
        })}
      </RadioGroup>
    </div>
  )
}

function computeSlugAvailabilityState(
  trimmedSlug: string,
  isSlugFormatValid: boolean,
  slugLookupResult: SlugAvailabilityState | null,
): SlugAvailabilityState {
  if (!trimmedSlug) {
    return { status: 'idle' }
  }
  if (!isSlugFormatValid) {
    return { status: 'invalid' }
  }
  if (slugLookupResult && 'slug' in slugLookupResult && slugLookupResult.slug === trimmedSlug) {
    return slugLookupResult
  }
  return { slug: trimmedSlug, status: 'checking' }
}

export function OnboardingStepTwo({
  entryMode,
  form,
  importedProfile,
  isExternalSubmitting = false,
  isIntentManuallyEdited,
  isSlugManuallyEdited,
  step2Notices,
  submitError,
  onBackToStep1,
  onMarkIntentManuallyEdited,
  onMarkSlugManuallyEdited,
}: OnboardingStepTwoProps) {
  const t = useTranslations('auth')

  const [slugLookupResult, setSlugLookupResult] = useState<SlugAvailabilityState | null>(null)

  const slug = useSelector(form.store, state => state.values.slug)
  const category = useSelector(form.store, state => state.values.category)
  const formSubmitting = useSelector(form.store, state => state.isSubmitting)
  const isSubmitting = formSubmitting || isExternalSubmitting
  const trimmedSlug = slug.trim().toLowerCase()
  const isSlugFormatValid = Boolean(
    trimmedSlug && trimmedSlug.length <= 50 && TENANT_SLUG_REGEX.test(trimmedSlug),
  )

  useLayoutEffect(() => {
    return () => {
      setSlugLookupResult(null)
    }
  }, [])

  useEffect(() => {
    if (!isSlugFormatValid) {
      return
    }

    const abortController = new AbortController()
    const timerId = window.setTimeout(async () => {
      const nextStatus = await fetchSlugAvailabilityStatus(trimmedSlug, abortController.signal)
      if (!abortController.signal.aborted) {
        setSlugLookupResult(nextStatus)
      }
    }, 150)

    return () => {
      window.clearTimeout(timerId)
      abortController.abort()
    }
  }, [isSlugFormatValid, trimmedSlug])

  const slugAvailability = computeSlugAvailabilityState(
    trimmedSlug,
    isSlugFormatValid,
    slugLookupResult,
  )

  const isUnclassifiedPromptVisible =
    entryMode === 'maps' &&
    Boolean(importedProfile?.classification.isUnclassifiedNonMerchant) &&
    !category

  const submitLabel =
    entryMode === 'maps' ? t('onboarding.step2.submitConfirm') : t('onboarding.step2.submitManual')

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={event => {
        event.preventDefault()
        event.stopPropagation()
        form.setErrorMap({ onServer: { fields: {} } })
        void form.handleSubmit()
      }}
    >
      {submitError && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" className="size-4" />
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      )}

      {entryMode === 'maps' && importedProfile && (
        <VerifiedPlaceCard importedProfile={importedProfile} onBackToStep1={onBackToStep1} />
      )}

      {step2Notices.map(notice => (
        <Alert key={notice}>
          <AlertCircle aria-hidden="true" className="size-4" />
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ))}

      <FieldGroup className="gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,268fr)_minmax(0,316fr)]">
          <form.Field name="name">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <FieldLabel htmlFor="store-name">{t('onboarding.step2.nameLabel')}</FieldLabel>
                  <Input
                    required
                    aria-describedby={isInvalid ? 'store-name-error' : undefined}
                    aria-invalid={isInvalid ? true : undefined}
                    autoComplete="organization"
                    disabled={isSubmitting}
                    id="store-name"
                    maxLength={100}
                    name={field.name}
                    placeholder={t('onboarding.step2.namePlaceholder')}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={event => {
                      const nextName = event.target.value
                      field.handleChange(nextName)
                      if (!isSlugManuallyEdited) {
                        form.setFieldValue('slug', generateSlug(nextName))
                      }
                    }}
                  />
                  <FieldError errors={field.state.meta.errors} id="store-name-error" />
                </Field>
              )
            }}
          </form.Field>

          <form.Field name="slug">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <FieldLabel htmlFor="store-slug">{t('onboarding.step2.slugLabel')}</FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      required
                      aria-describedby={isInvalid ? 'store-slug-error' : undefined}
                      aria-invalid={isInvalid ? true : undefined}
                      autoComplete="off"
                      className="font-mono"
                      disabled={isSubmitting}
                      id="store-slug"
                      maxLength={50}
                      name={field.name}
                      placeholder={t('onboarding.step2.slugPlaceholder')}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={event => {
                        onMarkSlugManuallyEdited()
                        if (field.state.meta.errorMap?.onServer) {
                          form.setErrorMap({ onServer: { fields: {} } })
                        }
                        field.handleChange(
                          event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                        )
                      }}
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText className="font-mono">
                        {t('onboarding.step2.slugDomainSuffix')}
                      </InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                  <SlugAvailabilityFeedback availability={slugAvailability} />
                  <FieldError errors={field.state.meta.errors} id="store-slug-error" />
                </Field>
              )
            }}
          </form.Field>
        </div>
        <form.Field name="category">
          {field => {
            const isInvalid = field.state.meta.errors.length > 0
            return (
              <Field data-invalid={isInvalid ? true : undefined}>
                <FieldLabel htmlFor="store-category" id="store-category-label">
                  {t('onboarding.step2.categoryLabel')}
                </FieldLabel>
                <BusinessTypeCombobox
                  ariaDescribedBy={isInvalid ? 'store-category-error' : undefined}
                  ariaInvalid={isInvalid}
                  disabled={isSubmitting}
                  id="store-category"
                  labelId="store-category-label"
                  value={field.state.value}
                  onSelect={selection => {
                    field.handleChange(selection.category)
                    form.setFieldValue('businessType', selection.businessType)
                    if (!isIntentManuallyEdited) {
                      form.setFieldValue('transactionIntent', selection.defaultIntent)
                    }
                  }}
                />
                {isUnclassifiedPromptVisible ? (
                  <p className="text-warning-text text-xs font-medium">
                    {t('onboarding.step2.unclassifiedPrompt')}
                  </p>
                ) : (
                  <FieldDescription>{t('onboarding.step2.categoryHint')}</FieldDescription>
                )}
                <FieldError errors={field.state.meta.errors} id="store-category-error" />
              </Field>
            )
          }}
        </form.Field>

        <form.Field name="transactionIntent">
          {field => (
            <TransactionIntentSelector
              disabled={isSubmitting}
              transactionIntent={field.state.value ?? 'direct_order'}
              onTransactionIntentChange={intent => {
                onMarkIntentManuallyEdited()
                field.handleChange(intent)
              }}
            />
          )}
        </form.Field>

        <form.Field name="phone">
          {field => {
            const phoneDigits = field.state.value
            const isLandlineInline = isLandlineDigitsInput(phoneDigits)
            const effectivePhoneErrors = isLandlineInline
              ? [{ message: t('onboarding.step2.phoneLandlinePrompt') }]
              : field.state.meta.errors
            const isInvalid = effectivePhoneErrors.length > 0

            return (
              <Field data-invalid={isInvalid ? true : undefined}>
                <FieldLabel htmlFor="store-phone">{t('onboarding.step2.phoneLabel')}</FieldLabel>
                <InputGroup>
                  <InputGroupAddon align="inline-start">
                    <InputGroupText>+62</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    required
                    aria-describedby={isInvalid ? 'store-phone-error' : undefined}
                    aria-invalid={isInvalid ? true : undefined}
                    autoComplete="tel-national"
                    className="tabular-nums"
                    disabled={isSubmitting}
                    id="store-phone"
                    inputMode="numeric"
                    name={field.name}
                    placeholder={t('onboarding.step2.phonePlaceholder')}
                    type="tel"
                    value={phoneDigits}
                    onBlur={field.handleBlur}
                    onChange={event =>
                      field.handleChange(stripIndonesianPhonePrefix(event.target.value))
                    }
                  />
                </InputGroup>
                <FieldDescription>{t('onboarding.step2.phoneHint')}</FieldDescription>
                <FieldError errors={effectivePhoneErrors} id="store-phone-error" />
              </Field>
            )
          }}
        </form.Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <form.Field name="address">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <FieldLabel htmlFor="store-address">
                    {t('onboarding.step2.addressLabel')}
                  </FieldLabel>
                  <Input
                    aria-describedby={isInvalid ? 'store-address-error' : undefined}
                    aria-invalid={isInvalid ? true : undefined}
                    autoComplete="street-address"
                    disabled={isSubmitting}
                    id="store-address"
                    maxLength={500}
                    name={field.name}
                    placeholder={t('onboarding.step2.addressPlaceholder')}
                    value={field.state.value ?? ''}
                    onBlur={field.handleBlur}
                    onChange={event => {
                      const nextAddress = event.target.value
                      field.handleChange(nextAddress)
                      form.setFieldValue(
                        'timeZone',
                        resolveDefaultTimeZoneForLocation({
                          address: nextAddress,
                          city: form.state.values.city,
                        }),
                      )
                    }}
                  />
                  <FieldError errors={field.state.meta.errors} id="store-address-error" />
                </Field>
              )
            }}
          </form.Field>

          <form.Field name="city">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <FieldLabel htmlFor="store-city">{t('onboarding.step2.cityLabel')}</FieldLabel>
                  <Input
                    aria-describedby={isInvalid ? 'store-city-error' : undefined}
                    aria-invalid={isInvalid ? true : undefined}
                    autoComplete="address-level2"
                    disabled={isSubmitting}
                    id="store-city"
                    maxLength={100}
                    name={field.name}
                    placeholder={t('onboarding.step2.cityPlaceholder')}
                    value={field.state.value ?? ''}
                    onBlur={field.handleBlur}
                    onChange={event => {
                      const nextCity = event.target.value
                      field.handleChange(nextCity)
                      form.setFieldValue(
                        'timeZone',
                        resolveDefaultTimeZoneForLocation({
                          address: form.state.values.address,
                          city: nextCity,
                        }),
                      )
                    }}
                  />
                  <FieldError errors={field.state.meta.errors} id="store-city-error" />
                </Field>
              )
            }}
          </form.Field>
        </div>
      </FieldGroup>

      <Button className="w-full" disabled={isSubmitting} size="lg" type="submit">
        {isSubmitting ? (
          <>
            <Spinner aria-hidden="true" className="mr-2" />
            {t('onboarding.step2.submitting')}
          </>
        ) : (
          <>
            <CheckCircle2 aria-hidden="true" className="mr-2 size-4" />
            {submitLabel}
          </>
        )}
      </Button>
    </form>
  )
}
