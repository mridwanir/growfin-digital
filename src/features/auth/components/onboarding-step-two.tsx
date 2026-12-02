'use client'

import type { _Translator } from 'use-intl/core'
import type { z } from 'zod'

import type { CreateStoreOnboardingInput } from '../actions'
import type { BusinessType, OperatingHours, TransactionIntent } from '@/db/schema/auth'
import type { VerifiedBusinessProfile } from '@/features/generator'
import type { BusinessPresetKey } from '@/lib/config/business-types'
import type { NormalizedDailySchedule, WeekdayKey } from '@/lib/config/operating-hours'
import type { AppLocale } from '@/lib/i18n/locales'
import type { StrictAppMessages } from '@/lib/i18n/messages'

import { AlertCircle, CheckCircle2, Clock, MapPin, Plus, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SelectableCard } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { normalizeWaNumber, stripIndonesianPhonePrefix } from '@/features/storefront'
import { findBusinessPreset, OTHER_BUSINESS_CATEGORY } from '@/lib/config/business-types'
import {
  buildOperatingHoursPayload,
  hasStructuredWeeklySchedules,
  normalizeWeeklySchedules,
} from '@/lib/config/operating-hours'
import { TENANT_SLUG_REGEX } from '@/lib/config/routing'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import {
  createStoreOnboardingSchema,
  ONBOARDING_FIELD_MESSAGES,
  TRANSACTION_INTENT_VALUES,
} from '../schemas'
import { BusinessTypeCombobox } from './business-type-combobox'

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
  activeLocale: AppLocale
  address: string
  businessType: BusinessType | null
  category: string
  city: string
  entryMode: 'manual' | 'maps' | null
  fieldErrors: Record<string, string[]>
  googleMapsUrl: string | null
  googlePlaceId: string | null
  googlePlaceTypes: { primaryType?: string; types: string[] } | null
  importedProfile: VerifiedBusinessProfile | null
  isIntentManuallyEdited: boolean
  operatingHours: OperatingHours | null
  phoneDigits: string
  slug: string
  step2Notices: string[]
  storeName: string
  submitError: string | null
  submitLoading: boolean
  transactionIntent: TransactionIntent
  onAddressChange: (value: string) => void
  onBackToStep1: () => void
  onCategorySelect: (selection: {
    businessType: BusinessType | null
    category: string
    defaultIntent: TransactionIntent
  }) => void
  onCityChange: (value: string) => void
  onFieldErrorsChange: (errors: Record<string, string[]>) => void
  onOperatingHoursChange: (hours: OperatingHours | null) => void
  onPhoneDigitsChange: (digits: string) => void
  onSlugChange: (value: string) => void
  onStoreNameChange: (value: string) => void
  onSubmitValidPayload: (payload: CreateStoreOnboardingInput) => Promise<void>
  onTransactionIntentChange: (intent: TransactionIntent) => void
}

function getFieldErrorProps(errors: string[] | undefined, errorId: string) {
  const hasError = Boolean(errors?.length)
  return {
    'aria-describedby': hasError ? errorId : undefined,
    'aria-invalid': hasError ? true : undefined,
  }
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

type AuthTranslator = _Translator<StrictAppMessages, 'auth'>
type CommonTranslator = _Translator<StrictAppMessages, 'common'>

function translateCommonValidationKey(
  tCommon: CommonTranslator,
  commonKey: string,
  values?: Record<string, number | string>,
): string | undefined {
  const formatters: Record<string, () => string> = {
    'validation.fallback': () => tCommon('validation.fallback'),
    'validation.invalidInput': () => tCommon('validation.invalidInput'),
    'validation.invalidType': () =>
      tCommon('validation.invalidType', { expected: String(values?.expected ?? '') }),
    'validation.invalidValue': () => tCommon('validation.invalidValue'),
    'validation.maxLength': () =>
      tCommon('validation.maxLength', { maximum: String(values?.maximum ?? 0) }),
    'validation.minLength': () =>
      tCommon('validation.minLength', { minimum: String(values?.minimum ?? 0) }),
    'validation.required': () => tCommon('validation.required'),
  }
  return formatters[commonKey]?.()
}

function translateAuthValidationKey(t: AuthTranslator, authKey: string): string | undefined {
  const formatters: Record<string, () => string> = {
    'onboarding.validation.categoryRequired': () => t('onboarding.validation.categoryRequired'),
    'onboarding.validation.googleMapsUrlInvalid': () =>
      t('onboarding.validation.googleMapsUrlInvalid'),
    'onboarding.validation.nameMax': () => t('onboarding.validation.nameMax'),
    'onboarding.validation.nameRequired': () => t('onboarding.validation.nameRequired'),
    'onboarding.validation.phoneInvalid': () => t('onboarding.validation.phoneInvalid'),
    'onboarding.validation.phoneMax': () => t('onboarding.validation.phoneMax'),
    'onboarding.validation.phoneRequired': () => t('onboarding.validation.phoneRequired'),
    'onboarding.validation.slugInvalid': () => t('onboarding.validation.slugInvalid'),
    'onboarding.validation.slugMax': () => t('onboarding.validation.slugMax'),
    'onboarding.validation.slugRequired': () => t('onboarding.validation.slugRequired'),
  }
  return formatters[authKey]?.()
}

function createOnboardingClientErrorMap(t: AuthTranslator, tCommon: CommonTranslator) {
  return createZodErrorMap(
    (key: string, values?: Record<string, number | string>) => {
      if (key.startsWith('common.')) {
        return translateCommonValidationKey(tCommon, key.slice('common.'.length), values)
      }
      const authKey = key.startsWith('auth.') ? key.slice('auth.'.length) : key
      return translateAuthValidationKey(t, authKey)
    },
    { fieldMessages: ONBOARDING_FIELD_MESSAGES },
  )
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
  operatingHours,
  onOperatingHoursChange,
}: {
  disabled: boolean
  operatingHours: OperatingHours | null
  onOperatingHoursChange: (hours: OperatingHours | null) => void
}) {
  const t = useTranslations('auth')
  const hasHoursEditor = hasStructuredWeeklySchedules(operatingHours)
  const weeklySchedules = useMemo(
    () => (hasHoursEditor ? normalizeWeeklySchedules(operatingHours) : []),
    [hasHoursEditor, operatingHours],
  )

  const handleEnableOperatingHours = () => {
    const initial = normalizeWeeklySchedules(operatingHours)
    const raw = typeof operatingHours?.raw === 'string' ? operatingHours.raw : undefined
    onOperatingHoursChange(buildOperatingHoursPayload(initial, { isOpen: true, raw }))
  }

  const handleSchedulePatch = (
    dayKey: WeekdayKey,
    patch: Partial<Pick<NormalizedDailySchedule, 'close' | 'closed' | 'open'>>,
  ) => {
    const updated = weeklySchedules.map(row => (row.day === dayKey ? { ...row, ...patch } : row))
    const raw = typeof operatingHours?.raw === 'string' ? operatingHours.raw : undefined
    onOperatingHoursChange(
      buildOperatingHoursPayload(updated, {
        isOpen: operatingHours?.isOpen ?? true,
        raw,
      }),
    )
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
            onClick={() => onOperatingHoursChange(null)}
          >
            <Trash2 aria-hidden="true" className="mr-1.5 size-3.5" />
            {t('onboarding.step2.hours.clearButton')}
          </Button>
        )}
      </div>

      {hasHoursEditor ? (
        <div className="divide-separator border-subtle divide-y rounded-lg border">
          {weeklySchedules.map(row => {
            const dayLabel = t(getWeekdayLabelKey(row.day))
            return (
              <div
                key={row.day}
                className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center justify-between gap-3 sm:min-w-36 sm:justify-start">
                  <span className="text-primary w-24 text-xs font-medium">{dayLabel}</span>
                  <div className="flex items-center gap-1.5">
                    <Switch
                      aria-label={`${dayLabel} ${t('onboarding.step2.hours.closedDayLabel')}`}
                      checked={row.closed}
                      disabled={disabled}
                      id={`onboarding-closed-${row.day}`}
                      size="sm"
                      onCheckedChange={checked => handleSchedulePatch(row.day, { closed: checked })}
                    />
                    <Label
                      className="text-secondary cursor-pointer text-xs"
                      htmlFor={`onboarding-closed-${row.day}`}
                    >
                      {row.closed
                        ? t('onboarding.step2.hours.closedDayLabel')
                        : t('onboarding.step2.hours.openDayLabel')}
                    </Label>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Input
                    aria-label={`${dayLabel} ${t('onboarding.step2.hours.openLabel')}`}
                    className="h-9 w-full text-xs tabular-nums sm:w-28"
                    disabled={disabled || row.closed}
                    type="time"
                    value={row.open}
                    onChange={event => handleSchedulePatch(row.day, { open: event.target.value })}
                  />
                  <span className="text-secondary text-xs">-</span>
                  <Input
                    aria-label={`${dayLabel} ${t('onboarding.step2.hours.closeLabel')}`}
                    className="h-9 w-full text-xs tabular-nums sm:w-28"
                    disabled={disabled || row.closed}
                    type="time"
                    value={row.close}
                    onChange={event => handleSchedulePatch(row.day, { close: event.target.value })}
                  />
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="border-subtle bg-sunken flex flex-col gap-2.5 rounded-lg border p-3">
          {typeof operatingHours?.raw === 'string' && operatingHours.raw && (
            <p className="text-primary text-xs">
              <span className="font-medium">{t('onboarding.step2.hours.rawSummaryLabel')}:</span>{' '}
              {operatingHours.raw}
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
    </div>
  )
}

function getFirstErrorFieldId(errors: Record<string, string[]>): string | null {
  const fieldOrder: Array<[keyof CreateStoreOnboardingInput, string]> = [
    ['name', 'store-name'],
    ['slug', 'store-slug'],
    ['category', 'store-category'],
    ['phone', 'store-phone'],
    ['address', 'store-address'],
    ['city', 'store-city'],
  ]
  for (const [fieldKey, elementId] of fieldOrder) {
    if (errors[fieldKey]?.length) {
      return elementId
    }
  }
  return null
}

function resolveCategoryDisplayLabel(t: AuthTranslator, category: string): string {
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
      <div
        aria-labelledby="transaction-intent-label"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        role="radiogroup"
      >
        {TRANSACTION_INTENT_VALUES.map(intent => {
          const isSelected = transactionIntent === intent
          return (
            <SelectableCard key={intent} as="label" className="gap-1 p-3.5" selected={isSelected}>
              <input
                checked={isSelected}
                className="sr-only"
                disabled={disabled}
                name="transactionIntent"
                type="radio"
                value={intent}
                onChange={() => onTransactionIntentChange(intent)}
              />
              <span className="text-primary text-sm font-semibold">
                {t(`onboarding.step2.transactionIntents.${intent}.label`)}
              </span>
              <span className="text-secondary text-xs text-pretty">
                {t(`onboarding.step2.transactionIntents.${intent}.description`)}
              </span>
            </SelectableCard>
          )
        })}
      </div>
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

function validateStep2Payload(
  payload: CreateStoreOnboardingInput,
  isLandlineInline: boolean,
  landlinePrompt: string,
  zodErrorMap: z.core.$ZodErrorMap,
): Record<string, string[]> | null {
  const parsed = createStoreOnboardingSchema.safeParse(payload, { error: zodErrorMap })
  const nextErrors: Record<string, string[]> = parsed.success
    ? {}
    : (parsed.error.flatten().fieldErrors as Record<string, string[]>)

  if (isLandlineInline) {
    nextErrors.phone = [landlinePrompt]
  }

  if (!parsed.success || isLandlineInline) {
    return nextErrors
  }

  return null
}

export function OnboardingStepTwo({
  activeLocale,
  address,
  businessType,
  category,
  city,
  entryMode,
  fieldErrors,
  googleMapsUrl,
  googlePlaceId,
  googlePlaceTypes,
  importedProfile,
  isIntentManuallyEdited,
  operatingHours,
  phoneDigits,
  slug,
  step2Notices,
  storeName,
  submitError,
  submitLoading,
  transactionIntent,
  onAddressChange,
  onBackToStep1,
  onCategorySelect,
  onCityChange,
  onFieldErrorsChange,
  onOperatingHoursChange,
  onPhoneDigitsChange,
  onSlugChange,
  onStoreNameChange,
  onSubmitValidPayload,
  onTransactionIntentChange,
}: OnboardingStepTwoProps) {
  const t = useTranslations('auth')
  const tCommon = useTranslations('common')

  const [slugLookupResult, setSlugLookupResult] = useState<SlugAvailabilityState | null>(null)
  const zodErrorMap = useMemo(() => createOnboardingClientErrorMap(t, tCommon), [t, tCommon])

  const trimmedSlug = slug.trim().toLowerCase()
  const isSlugFormatValid = Boolean(
    trimmedSlug && trimmedSlug.length <= 50 && TENANT_SLUG_REGEX.test(trimmedSlug),
  )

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
  const isInProgressCountryPrefix = phoneDigits === '6' || phoneDigits === '62'
  const isLandlineInline =
    phoneDigits.length > 0 &&
    !isInProgressCountryPrefix &&
    !phoneDigits.startsWith('8') &&
    !phoneDigits.startsWith('628')
  const effectivePhoneErrors = isLandlineInline
    ? [t('onboarding.step2.phoneLandlinePrompt')]
    : fieldErrors.phone

  const isUnclassifiedPromptVisible =
    entryMode === 'maps' &&
    Boolean(importedProfile?.classification.isUnclassifiedNonMerchant) &&
    !category

  const selectedCategoryDisplay = useMemo(
    () => resolveCategoryDisplayLabel(t, category),
    [category, t],
  )

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    const normalizedPhone = phoneDigits.trim() ? normalizeWaNumber(phoneDigits.trim()) : ''
    const payload: CreateStoreOnboardingInput = {
      name: storeName.trim(),
      address: address.trim() || null,
      businessType,
      category: category.trim(),
      city: city.trim() || null,
      googleMapsUrl,
      googlePlaceId,
      googlePlaceTypes,
      locale: activeLocale,
      operatingHours,
      phone: normalizedPhone,
      slug: trimmedSlug,
      transactionIntent,
    }

    const validationErrors = validateStep2Payload(
      payload,
      isLandlineInline,
      t('onboarding.step2.phoneLandlinePrompt'),
      zodErrorMap,
    )

    if (validationErrors) {
      onFieldErrorsChange(validationErrors)
      const firstErrorFieldId = getFirstErrorFieldId(validationErrors)
      document.getElementById(firstErrorFieldId ?? '')?.focus()
      return
    }
    onFieldErrorsChange({})
    await onSubmitValidPayload(payload)
  }

  const submitLabel =
    entryMode === 'maps' ? t('onboarding.step2.submitConfirm') : t('onboarding.step2.submitManual')

  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={handleFormSubmit}>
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
        <Field data-invalid={fieldErrors.name ? true : undefined}>
          <FieldLabel htmlFor="store-name">{t('onboarding.step2.nameLabel')}</FieldLabel>
          <Input
            required
            autoComplete="organization"
            disabled={submitLoading}
            id="store-name"
            maxLength={100}
            name="name"
            placeholder={t('onboarding.step2.namePlaceholder')}
            value={storeName}
            onChange={event => onStoreNameChange(event.target.value)}
            {...getFieldErrorProps(fieldErrors.name, 'store-name-error')}
          />
          <FieldError id="store-name-error">{fieldErrors.name?.join(', ')}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.slug ? true : undefined}>
          <FieldLabel htmlFor="store-slug">{t('onboarding.step2.slugLabel')}</FieldLabel>
          <InputGroup>
            <InputGroupInput
              required
              autoComplete="off"
              className="font-mono"
              disabled={submitLoading}
              id="store-slug"
              maxLength={50}
              name="slug"
              placeholder={t('onboarding.step2.slugPlaceholder')}
              value={slug}
              onChange={event => onSlugChange(event.target.value)}
              {...getFieldErrorProps(fieldErrors.slug, 'store-slug-error')}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText className="font-mono">
                {t('onboarding.step2.slugDomainSuffix')}
              </InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <SlugAvailabilityFeedback availability={slugAvailability} />
          <FieldError id="store-slug-error">{fieldErrors.slug?.join(', ')}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.category ? true : undefined}>
          <FieldLabel htmlFor="store-category" id="store-category-label">
            {t('onboarding.step2.categoryLabel')}
          </FieldLabel>
          <BusinessTypeCombobox
            ariaDescribedBy={fieldErrors.category ? 'store-category-error' : undefined}
            ariaInvalid={Boolean(fieldErrors.category)}
            disabled={submitLoading}
            id="store-category"
            labelId="store-category-label"
            value={category}
            onSelect={onCategorySelect}
          />
          {isUnclassifiedPromptVisible ? (
            <p className="text-warning-text text-xs font-medium">
              {t('onboarding.step2.unclassifiedPrompt')}
            </p>
          ) : (
            <FieldDescription>{t('onboarding.step2.categoryHint')}</FieldDescription>
          )}
          <FieldError id="store-category-error">{fieldErrors.category?.join(', ')}</FieldError>
        </Field>

        <TransactionIntentSelector
          disabled={submitLoading}
          isIntentManuallyEdited={isIntentManuallyEdited}
          selectedCategoryDisplay={selectedCategoryDisplay}
          transactionIntent={transactionIntent}
          onTransactionIntentChange={onTransactionIntentChange}
        />

        <Field data-invalid={effectivePhoneErrors?.length ? true : undefined}>
          <FieldLabel htmlFor="store-phone">{t('onboarding.step2.phoneLabel')}</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <InputGroupText>+62</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              required
              autoComplete="tel-national"
              className="tabular-nums"
              disabled={submitLoading}
              id="store-phone"
              inputMode="numeric"
              name="phone"
              placeholder={t('onboarding.step2.phonePlaceholder')}
              type="tel"
              value={phoneDigits}
              onChange={event =>
                onPhoneDigitsChange(stripIndonesianPhonePrefix(event.target.value))
              }
              {...getFieldErrorProps(effectivePhoneErrors, 'store-phone-error')}
            />
          </InputGroup>
          <FieldDescription>{t('onboarding.step2.phoneHint')}</FieldDescription>
          <FieldError id="store-phone-error">{effectivePhoneErrors?.join(', ')}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.address ? true : undefined}>
          <FieldLabel htmlFor="store-address">{t('onboarding.step2.addressLabel')}</FieldLabel>
          <Input
            autoComplete="street-address"
            disabled={submitLoading}
            id="store-address"
            maxLength={500}
            name="address"
            placeholder={t('onboarding.step2.addressPlaceholder')}
            value={address}
            onChange={event => onAddressChange(event.target.value)}
            {...getFieldErrorProps(fieldErrors.address, 'store-address-error')}
          />
          <FieldError id="store-address-error">{fieldErrors.address?.join(', ')}</FieldError>
        </Field>

        <Field data-invalid={fieldErrors.city ? true : undefined}>
          <FieldLabel htmlFor="store-city">{t('onboarding.step2.cityLabel')}</FieldLabel>
          <Input
            autoComplete="address-level2"
            disabled={submitLoading}
            id="store-city"
            maxLength={100}
            name="city"
            placeholder={t('onboarding.step2.cityPlaceholder')}
            value={city}
            onChange={event => onCityChange(event.target.value)}
            {...getFieldErrorProps(fieldErrors.city, 'store-city-error')}
          />
          <FieldError id="store-city-error">{fieldErrors.city?.join(', ')}</FieldError>
        </Field>

        <Step2OperatingHoursSection
          disabled={submitLoading}
          operatingHours={operatingHours}
          onOperatingHoursChange={onOperatingHoursChange}
        />
      </FieldGroup>

      <Button className="w-full" disabled={submitLoading} size="lg" type="submit">
        {submitLoading ? (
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
