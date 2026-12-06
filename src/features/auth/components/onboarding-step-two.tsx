'use client'

import type { OnboardingStepTwoFormApi } from './onboarding-step-two-form'
import type { IndonesianTimeZone, TransactionIntent } from '@/db/schema/auth'
import type { VerifiedBusinessProfile } from '@/features/generator'
import type { BusinessPresetKey } from '@/lib/config/business-types'
import type { WeekdayKey } from '@/lib/config/operating-hours'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { useSelector } from '@tanstack/react-form'
import { AlertCircle, CheckCircle2, Clock, MapPin, Plus, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { stripIndonesianPhonePrefix } from '@/features/storefront'
import { findBusinessPreset, OTHER_BUSINESS_CATEGORY } from '@/lib/config/business-types'
import {
  hasStructuredWeeklySchedules,
  isWeekday,
  resolveWeeklySchedules,
  WEEKDAY_KEYS,
} from '@/lib/config/operating-hours'
import { TENANT_SLUG_REGEX } from '@/lib/config/routing'
import {
  DEFAULT_TIME_ZONE,
  INDONESIAN_TIME_ZONES,
  resolveDefaultTimeZoneForLocation,
  resolveIndonesianTimeZone,
} from '@/lib/i18n/timezone'

import { TRANSACTION_INTENT_VALUES } from '../schemas'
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
  isIntentManuallyEdited: boolean
  isSlugManuallyEdited: boolean
  isTimeZoneManuallyEdited: boolean
  step2Notices: string[]
  submitError: string | null
  onBackToStep1: () => void
  onMarkIntentManuallyEdited: () => void
  onMarkSlugManuallyEdited: () => void
  onMarkTimeZoneManuallyEdited: () => void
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

function getPresetLabelKey(
  key: BusinessPresetKey,
): `onboarding.step2.businessPresets.${BusinessPresetKey}` {
  return `onboarding.step2.businessPresets.${key}`
}

function getWeekdayLabelKey(day: WeekdayKey): `onboarding.step2.hours.weekdays.${WeekdayKey}` {
  return `onboarding.step2.hours.weekdays.${day}`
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

  return (
    <div
      className="border-subtle bg-sunken flex flex-col gap-2 rounded-lg border p-3.5"
      data-testid="google-places-verified-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge size="sm" tone="info">
            <MapPin aria-hidden="true" className="size-3" />
            {t('onboarding.step2.verifiedNotice')}
          </Badge>
          {statusBadge && (
            <Badge size="sm" tone={statusBadge.tone}>
              {t(`onboarding.step2.statusBadges.${statusBadge.key}`)}
            </Badge>
          )}
        </div>
        <Button size="sm" type="button" variant="ghost" onClick={onBackToStep1}>
          {t('onboarding.step2.changeButton')}
        </Button>
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="text-primary text-sm font-semibold">{importedProfile.name}</p>
        {importedProfile.address && (
          <p className="text-secondary text-xs text-pretty">{importedProfile.address}</p>
        )}
      </div>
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

function Step2OperatingHoursSection({
  disabled,
  form,
}: {
  disabled: boolean
  form: OnboardingStepTwoFormApi
}) {
  const t = useTranslations('auth')

  return (
    <form.Field name="operatingHours">
      {operatingHoursField => {
        const operatingHours = operatingHoursField.state.value
        const hasHoursEditor = hasStructuredWeeklySchedules(operatingHours)
        const schedules = operatingHours?.schedules ?? []
        const rawSummary =
          typeof operatingHours?.raw === 'string' && operatingHours.raw.trim()
            ? operatingHours.raw.trim()
            : undefined

        const handleEnableOperatingHours = () => {
          const initial = resolveWeeklySchedules(operatingHours)
          operatingHoursField.handleChange({
            isOpen: operatingHours?.isOpen ?? true,
            ...(rawSummary ? { raw: rawSummary } : {}),
            schedules: initial.map(row => ({
              close: row.close,
              day: row.day,
              isClosed: row.isClosed,
              open: row.open,
            })),
          })
        }

        return (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Clock aria-hidden="true" className="text-secondary size-4" />
                <Label>{t('onboarding.step2.hours.label')}</Label>
              </div>
              {hasHoursEditor && (
                <Button
                  disabled={disabled}
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => operatingHoursField.handleChange(null)}
                >
                  <Trash2 aria-hidden="true" className="mr-1.5 size-3.5" />
                  {t('onboarding.step2.hours.clearButton')}
                </Button>
              )}
            </div>

            {hasHoursEditor ? (
              <div className="divide-separator border-subtle divide-y rounded-lg border">
                {schedules.map((row, index) => {
                  const weekdayKey = isWeekday(row.day)
                    ? row.day
                    : (WEEKDAY_KEYS[index] ?? 'monday')
                  const dayLabel = t(getWeekdayLabelKey(weekdayKey))
                  return (
                    <div
                      key={weekdayKey}
                      className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <form.Field name={`operatingHours.schedules[${index}].isClosed`}>
                        {closedField => {
                          const isClosed = Boolean(closedField.state.value)
                          return (
                            <>
                              <div className="flex items-center justify-between gap-3 sm:min-w-36 sm:justify-start">
                                <span className="text-primary w-24 text-xs font-medium">
                                  {dayLabel}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <Switch
                                    aria-label={`${dayLabel} ${t('onboarding.step2.hours.closedDayLabel')}`}
                                    checked={isClosed}
                                    disabled={disabled}
                                    id={`onboarding-closed-${weekdayKey}`}
                                    size="sm"
                                    onCheckedChange={checked => closedField.handleChange(checked)}
                                  />
                                  <Label
                                    className="text-secondary cursor-pointer text-xs"
                                    htmlFor={`onboarding-closed-${weekdayKey}`}
                                  >
                                    {isClosed
                                      ? t('onboarding.step2.hours.closedDayLabel')
                                      : t('onboarding.step2.hours.openDayLabel')}
                                  </Label>
                                </div>
                              </div>

                              <div className="flex items-start gap-1.5">
                                <form.Field name={`operatingHours.schedules[${index}].open`}>
                                  {openField => {
                                    const isOpenInvalid = openField.state.meta.errors.length > 0
                                    return (
                                      <Field
                                        className="flex-1 gap-1 sm:w-28 sm:flex-initial"
                                        data-invalid={isOpenInvalid ? true : undefined}
                                      >
                                        <Input
                                          aria-invalid={isOpenInvalid ? true : undefined}
                                          aria-label={`${dayLabel} ${t('onboarding.step2.hours.openLabel')}`}
                                          className="h-9 w-full text-xs tabular-nums sm:w-28"
                                          disabled={disabled || isClosed}
                                          name={openField.name}
                                          type="time"
                                          value={openField.state.value ?? ''}
                                          onBlur={openField.handleBlur}
                                          onChange={event =>
                                            openField.handleChange(event.target.value)
                                          }
                                          aria-describedby={
                                            isOpenInvalid
                                              ? `onboarding-open-${weekdayKey}-error`
                                              : undefined
                                          }
                                        />
                                        <FieldError
                                          errors={openField.state.meta.errors}
                                          id={`onboarding-open-${weekdayKey}-error`}
                                        />
                                      </Field>
                                    )
                                  }}
                                </form.Field>
                                <span className="text-secondary pt-2 text-xs">-</span>
                                <form.Field name={`operatingHours.schedules[${index}].close`}>
                                  {closeField => {
                                    const isCloseInvalid = closeField.state.meta.errors.length > 0
                                    return (
                                      <Field
                                        className="flex-1 gap-1 sm:w-28 sm:flex-initial"
                                        data-invalid={isCloseInvalid ? true : undefined}
                                      >
                                        <Input
                                          aria-invalid={isCloseInvalid ? true : undefined}
                                          aria-label={`${dayLabel} ${t('onboarding.step2.hours.closeLabel')}`}
                                          className="h-9 w-full text-xs tabular-nums sm:w-28"
                                          disabled={disabled || isClosed}
                                          name={closeField.name}
                                          type="time"
                                          value={closeField.state.value ?? ''}
                                          onBlur={closeField.handleBlur}
                                          onChange={event =>
                                            closeField.handleChange(event.target.value)
                                          }
                                          aria-describedby={
                                            isCloseInvalid
                                              ? `onboarding-close-${weekdayKey}-error`
                                              : undefined
                                          }
                                        />
                                        <FieldError
                                          errors={closeField.state.meta.errors}
                                          id={`onboarding-close-${weekdayKey}-error`}
                                        />
                                      </Field>
                                    )
                                  }}
                                </form.Field>
                              </div>
                            </>
                          )
                        }}
                      </form.Field>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="border-subtle bg-sunken flex flex-col gap-2.5 rounded-lg border p-3">
                {rawSummary && (
                  <p className="text-primary text-xs">
                    <span className="font-medium">
                      {t('onboarding.step2.hours.rawSummaryLabel')}:
                    </span>{' '}
                    {rawSummary}
                  </p>
                )}
                <p className="text-secondary text-xs text-pretty">
                  {t('onboarding.step2.hours.emptyNotice')}
                </p>
                <div>
                  <Button
                    disabled={disabled}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={handleEnableOperatingHours}
                  >
                    <Plus aria-hidden="true" className="mr-1.5 size-3.5" />
                    {t('onboarding.step2.hours.addButton')}
                  </Button>
                </div>
              </div>
            )}

            <FieldError errors={operatingHoursField.state.meta.errors} id="store-hours-error" />
          </div>
        )
      }}
    </form.Field>
  )
}

function resolveCategoryDisplayLabel(t: LocaleTranslator<'auth'>, category: string): string {
  if (!category) {
    return ''
  }
  if (category === OTHER_BUSINESS_CATEGORY) {
    return t('onboarding.step2.businessPresets.other')
  }
  const matched = findBusinessPreset(category)
  return matched ? t(getPresetLabelKey(matched.preset.key)) : category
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
  isIntentManuallyEdited,
  selectedCategoryDisplay,
  transactionIntent,
  onTransactionIntentChange,
}: {
  disabled: boolean
  isIntentManuallyEdited: boolean
  selectedCategoryDisplay: string
  transactionIntent: TransactionIntent
  onTransactionIntentChange: (intent: TransactionIntent) => void
}) {
  const t = useTranslations('auth')

  return (
    <div className="flex flex-col gap-2">
      <Label id="transaction-intent-label">{t('onboarding.step2.transactionIntentLabel')}</Label>
      <p className="text-secondary text-xs text-pretty">
        {!isIntentManuallyEdited && selectedCategoryDisplay
          ? t('onboarding.step2.transactionIntentAutoHelper', {
              category: selectedCategoryDisplay,
            })
          : t('onboarding.step2.transactionIntentDescription')}
      </p>
      <RadioGroup
        aria-labelledby="transaction-intent-label"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        disabled={disabled}
        name="transactionIntent"
        value={transactionIntent}
        onValueChange={nextValue => onTransactionIntentChange(nextValue as TransactionIntent)}
      >
        {TRANSACTION_INTENT_VALUES.map(intent => (
          <ChoiceCard
            key={intent}
            className="p-3.5"
            description={t(`onboarding.step2.transactionIntents.${intent}.description`)}
            title={t(`onboarding.step2.transactionIntents.${intent}.label`)}
            value={intent}
            variant="radio"
          />
        ))}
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
  isIntentManuallyEdited,
  isSlugManuallyEdited,
  isTimeZoneManuallyEdited,
  step2Notices,
  submitError,
  onBackToStep1,
  onMarkIntentManuallyEdited,
  onMarkSlugManuallyEdited,
  onMarkTimeZoneManuallyEdited,
}: OnboardingStepTwoProps) {
  const t = useTranslations('auth')

  const [slugLookupResult, setSlugLookupResult] = useState<SlugAvailabilityState | null>(null)

  const slug = useSelector(form.store, state => state.values.slug)
  const category = useSelector(form.store, state => state.values.category)
  const isSubmitting = useSelector(form.store, state => state.isSubmitting)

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

  const selectedCategoryDisplay = useMemo(
    () => resolveCategoryDisplayLabel(t, category),
    [category, t],
  )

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

      <FieldGroup>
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
              isIntentManuallyEdited={isIntentManuallyEdited}
              selectedCategoryDisplay={selectedCategoryDisplay}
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
                  onChange={event => field.handleChange(event.target.value)}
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
                    if (!isTimeZoneManuallyEdited) {
                      form.setFieldValue(
                        'timeZone',
                        resolveDefaultTimeZoneForLocation({
                          address: form.state.values.address,
                          city: nextCity,
                        }),
                      )
                    }
                  }}
                />
                <FieldError errors={field.state.meta.errors} id="store-city-error" />
              </Field>
            )
          }}
        </form.Field>

        <form.Field name="timeZone">
          {field => {
            const currentZone = resolveIndonesianTimeZone(field.state.value ?? DEFAULT_TIME_ZONE)
            const isInvalid = field.state.meta.errors.length > 0
            return (
              <Field data-invalid={isInvalid ? true : undefined}>
                <FieldLabel htmlFor="store-timezone" id="store-timezone-label">
                  {t('onboarding.step2.timeZoneLabel')}
                </FieldLabel>
                <Select
                  disabled={isSubmitting}
                  value={currentZone}
                  onValueChange={nextZone => {
                    if (!nextZone) return
                    onMarkTimeZoneManuallyEdited()
                    field.handleChange(nextZone as IndonesianTimeZone)
                  }}
                >
                  <SelectTrigger
                    aria-describedby={isInvalid ? 'store-timezone-error' : 'store-timezone-hint'}
                    aria-invalid={isInvalid ? true : undefined}
                    aria-labelledby="store-timezone-label"
                    className="w-full"
                    id="store-timezone"
                  >
                    <SelectValue>
                      {t(`onboarding.step2.timeZoneOptions.${currentZone}`)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {INDONESIAN_TIME_ZONES.map(zone => (
                      <SelectItem key={zone} value={zone}>
                        {t(`onboarding.step2.timeZoneOptions.${zone}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription id="store-timezone-hint">
                  {t('onboarding.step2.timeZoneHint')}
                </FieldDescription>
                <FieldError errors={field.state.meta.errors} id="store-timezone-error" />
              </Field>
            )
          }}
        </form.Field>
        <Step2OperatingHoursSection disabled={isSubmitting} form={form} />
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
