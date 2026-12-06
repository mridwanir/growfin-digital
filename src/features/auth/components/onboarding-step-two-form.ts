import type {
  FormValidateAsyncFn,
  ReactFormExtendedApi,
  StandardSchemaV1,
} from '@tanstack/react-form'

import type { CreateStoreOnboardingInput } from '../schemas'
import type { OperatingHours } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'
import type { FormServerErrors } from '@/lib/safe-action-client'

import { revalidateLogic, useForm } from '@tanstack/react-form'
import { useTranslations } from 'next-intl'
import { useLayoutEffect, useMemo, useRef } from 'react'

import { normalizeWaNumber } from '@/features/storefront'
import { hasStructuredWeeklySchedules, resolveWeeklySchedules } from '@/lib/config/operating-hours'
import { DEFAULT_TIME_ZONE } from '@/lib/i18n/timezone'
import { toFormFieldErrorsFromIssues } from '@/lib/safe-action-client'

import { buildCreateStoreOnboardingSchema } from '../schemas'

export type Step2OperatingHours = NonNullable<CreateStoreOnboardingInput['operatingHours']>

export type Step2SubmitOutcome =
  | { ok: true; preserveValues?: boolean }
  | {
      ok: false
      serverErrors?: FormServerErrors
    }

export type OnboardingStepTwoFormApi = ReactFormExtendedApi<
  CreateStoreOnboardingInput,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  StandardSchemaV1<CreateStoreOnboardingInput, CreateStoreOnboardingInput>,
  undefined,
  FormValidateAsyncFn<CreateStoreOnboardingInput>,
  never
>

export interface UseOnboardingStepTwoFormOptions {
  activeLocale: AppLocale
  defaultValues: CreateStoreOnboardingInput
  onSubmitPayload: (
    payload: CreateStoreOnboardingInput,
    mountedFields: ReadonlySet<string>,
  ) => Promise<Step2SubmitOutcome>
  onSubmitSuccess: () => void
}

export function createDefaultStep2Values(locale: AppLocale): CreateStoreOnboardingInput {
  return {
    name: '',
    address: '',
    businessType: null,
    category: '',
    city: '',
    googleMapsUrl: null,
    googlePlaceId: null,
    googlePlaceTypes: null,
    locale,
    operatingHours: null,
    phone: '',
    slug: '',
    timeZone: DEFAULT_TIME_ZONE,
    transactionIntent: 'direct_order',
  }
}

export function normalizeStep2OperatingHours(
  hours: OperatingHours | null | undefined,
): Step2OperatingHours | null {
  if (!hours) {
    return null
  }

  const raw = typeof hours.raw === 'string' && hours.raw.trim() ? hours.raw.trim() : undefined

  if (hasStructuredWeeklySchedules(hours)) {
    const schedules = resolveWeeklySchedules(hours)
    return {
      isOpen: hours.isOpen ?? true,
      ...(raw ? { raw } : {}),
      schedules: schedules.map(row => ({
        close: row.close,
        day: row.day,
        isClosed: row.isClosed,
        open: row.open,
      })),
    }
  }

  if (raw) {
    return { raw }
  }

  return null
}

export function isLandlineDigitsInput(phoneDigits: string): boolean {
  const isInProgressCountryPrefix = phoneDigits === '6' || phoneDigits === '62'
  return (
    phoneDigits.length > 0 &&
    !isInProgressCountryPrefix &&
    !phoneDigits.startsWith('8') &&
    !phoneDigits.startsWith('628')
  )
}

function focusFirstStep2ErrorField(
  hasError: (fieldKey: keyof CreateStoreOnboardingInput) => boolean,
): void {
  const fieldOrder: Array<[keyof CreateStoreOnboardingInput, string]> = [
    ['name', 'store-name'],
    ['slug', 'store-slug'],
    ['category', 'store-category'],
    ['phone', 'store-phone'],
    ['address', 'store-address'],
    ['city', 'store-city'],
  ]
  for (const [fieldKey, elementId] of fieldOrder) {
    if (hasError(fieldKey)) {
      document.getElementById(elementId)?.focus()
      return
    }
  }
}

export function useOnboardingStepTwoForm({
  activeLocale,
  defaultValues,
  onSubmitPayload,
  onSubmitSuccess,
}: UseOnboardingStepTwoFormOptions): OnboardingStepTwoFormApi {
  const t = useTranslations('auth')
  const tCommon = useTranslations('common')
  const activeLocaleRef = useRef(activeLocale)
  useLayoutEffect(() => {
    activeLocaleRef.current = activeLocale
  }, [activeLocale])
  const createStoreSchema = useMemo(
    () => buildCreateStoreOnboardingSchema(t, tCommon),
    [t, tCommon],
  )
  return useForm<
    CreateStoreOnboardingInput,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    StandardSchemaV1<CreateStoreOnboardingInput, CreateStoreOnboardingInput>,
    undefined,
    FormValidateAsyncFn<CreateStoreOnboardingInput>,
    never
  >({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: createStoreSchema,
    },
    onSubmit: async ({ value, formApi }) => {
      if (isLandlineDigitsInput(value.phone)) {
        document.getElementById('store-phone')?.focus()
        return
      }
      const currentLocale = activeLocaleRef.current
      const normalizedPhone = value.phone.trim() ? normalizeWaNumber(value.phone.trim()) : ''
      const candidatePayload: CreateStoreOnboardingInput = {
        name: value.name.trim(),
        address: value.address?.trim() || null,
        businessType: value.businessType,
        category: value.category.trim(),
        city: value.city?.trim() || null,
        googleMapsUrl: value.googleMapsUrl,
        googlePlaceId: value.googlePlaceId,
        googlePlaceTypes: value.googlePlaceTypes,
        locale: currentLocale,
        operatingHours: value.operatingHours,
        phone: normalizedPhone,
        slug: value.slug.trim().toLowerCase(),
        timeZone: value.timeZone ?? DEFAULT_TIME_ZONE,
        transactionIntent: value.transactionIntent,
      }
      const parsed = createStoreSchema.safeParse(candidatePayload)
      if (!parsed.success) {
        const fields = toFormFieldErrorsFromIssues(parsed.error.issues)
        formApi.setErrorMap({ onServer: { fields } })
        focusFirstStep2ErrorField(fieldKey => Boolean(fields[fieldKey]?.length))
        return
      }

      const mountedFields = new Set(Object.keys(formApi.fieldInfo))
      const outcome = await onSubmitPayload(parsed.data, mountedFields)
      if (!outcome.ok) {
        if (outcome.serverErrors) {
          formApi.setErrorMap({ onServer: outcome.serverErrors })
          focusFirstStep2ErrorField(fieldKey =>
            Boolean(outcome.serverErrors?.fields[fieldKey]?.length),
          )
        }
        return
      }

      if (!outcome.preserveValues) {
        formApi.reset(createDefaultStep2Values(currentLocale))
      }
      onSubmitSuccess()
    },
    onSubmitInvalid: ({ formApi }) => {
      focusFirstStep2ErrorField(fieldKey => Boolean(formApi.getFieldMeta(fieldKey)?.errors?.length))
    },
  })
}
