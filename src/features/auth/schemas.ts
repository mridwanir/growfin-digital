import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import { isIndonesianMobileNumber } from '@/features/storefront'
import { TENANT_SLUG_REGEX } from '@/lib/config/routing'
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales'

export const BUSINESS_TYPE_VALUES = [
  'fnb',
  'beauty_wellness',
  'services',
  'hospitality',
  'retail',
] as const satisfies readonly BusinessType[]

export const TRANSACTION_INTENT_VALUES = [
  'direct_order',
  'appointment_booking',
  'inquiry_quote',
  'reservation',
] as const satisfies readonly TransactionIntent[]

function createTypeError(
  tCommon: LocaleTranslator<'common'>,
  expected: string,
  requiredMessage?: string,
) {
  return (issue: { input?: unknown }) =>
    issue.input === undefined
      ? (requiredMessage ?? tCommon('validation.required'))
      : tCommon('validation.invalidType', { expected })
}

function buildGooglePlaceTypesSchema(tCommon: LocaleTranslator<'common'>) {
  const stringError = createTypeError(tCommon, 'string')
  const requiredMessage = tCommon('validation.required')

  return z.object(
    {
      primaryType: z.string({ error: stringError }).trim().min(1, requiredMessage).optional(),
      types: z.array(z.string({ error: stringError }).trim().min(1, requiredMessage), {
        error: createTypeError(tCommon, 'array'),
      }),
    },
    { error: createTypeError(tCommon, 'object') },
  )
}

function buildDailyScheduleSchema(tCommon: LocaleTranslator<'common'>) {
  const stringError = createTypeError(tCommon, 'string')
  const booleanError = createTypeError(tCommon, 'boolean')

  return z.object(
    {
      close: z.string({ error: stringError }).trim(),
      closed: z.boolean({ error: booleanError }).optional(),
      isOpen: z.boolean({ error: booleanError }).optional(),
      open: z.string({ error: stringError }).trim(),
      day: z
        .string({ error: stringError })
        .trim()
        .min(1, tCommon('validation.required'))
        .optional(),
    },
    { error: createTypeError(tCommon, 'object') },
  )
}

function buildOperatingHoursSchema(tCommon: LocaleTranslator<'common'>) {
  const stringError = createTypeError(tCommon, 'string')
  const booleanError = createTypeError(tCommon, 'boolean')
  const dailyScheduleSchema = buildDailyScheduleSchema(tCommon)

  return z.object(
    {
      closeTime: z.string({ error: stringError }).trim().optional(),
      friday: dailyScheduleSchema.optional(),
      isOpen: z.boolean({ error: booleanError }).optional(),
      monday: dailyScheduleSchema.optional(),
      openTime: z.string({ error: stringError }).trim().optional(),
      raw: z.string({ error: stringError }).trim().optional(),
      saturday: dailyScheduleSchema.optional(),
      sunday: dailyScheduleSchema.optional(),
      thursday: dailyScheduleSchema.optional(),
      tuesday: dailyScheduleSchema.optional(),
      wednesday: dailyScheduleSchema.optional(),
      schedules: z
        .array(dailyScheduleSchema, { error: createTypeError(tCommon, 'array') })
        .optional(),
    },
    { error: createTypeError(tCommon, 'object') },
  )
}

export function buildCreateStoreOnboardingSchema(
  tAuth: LocaleTranslator<'auth'>,
  tCommon: LocaleTranslator<'common'>,
) {
  const nameRequired = tAuth('onboarding.validation.nameRequired')
  const categoryRequired = tAuth('onboarding.validation.categoryRequired')
  const slugRequired = tAuth('onboarding.validation.slugRequired')
  const phoneRequired = tAuth('onboarding.validation.phoneRequired')
  const invalidStringError = createTypeError(tCommon, 'string')
  const invalidValueError = (issue: { input?: unknown }) =>
    issue.input === undefined ? tCommon('validation.required') : tCommon('validation.invalidValue')

  return z.object({
    name: z
      .string({ error: createTypeError(tCommon, 'string', nameRequired) })
      .trim()
      .min(1, nameRequired)
      .max(100, tAuth('onboarding.validation.nameMax')),
    businessType: z.enum(BUSINESS_TYPE_VALUES, { error: invalidValueError }).nullable().optional(),
    googlePlaceTypes: buildGooglePlaceTypesSchema(tCommon).nullable().optional(),
    locale: z.enum(SUPPORTED_LOCALES, { error: invalidValueError }).optional(),
    operatingHours: buildOperatingHoursSchema(tCommon).nullable().optional(),
    transactionIntent: z.enum(TRANSACTION_INTENT_VALUES, { error: invalidValueError }).optional(),
    address: z
      .string({ error: invalidStringError })
      .trim()
      .max(500, tCommon('validation.maxLength', { maximum: '500' }))
      .nullable()
      .optional(),
    category: z
      .string({ error: createTypeError(tCommon, 'string', categoryRequired) })
      .trim()
      .min(1, categoryRequired),
    city: z
      .string({ error: invalidStringError })
      .trim()
      .max(100, tCommon('validation.maxLength', { maximum: '100' }))
      .nullable()
      .optional(),
    googleMapsUrl: z
      .string({ error: invalidStringError })
      .trim()
      .refine(value => value === '' || z.url().safeParse(value).success, {
        error: tAuth('onboarding.validation.googleMapsUrlInvalid'),
      })
      .nullable()
      .optional(),
    googlePlaceId: z
      .string({ error: invalidStringError })
      .trim()
      .max(255, tCommon('validation.maxLength', { maximum: '255' }))
      .nullable()
      .optional(),
    phone: z
      .string({ error: createTypeError(tCommon, 'string', phoneRequired) })
      .trim()
      .min(1, phoneRequired)
      .max(32, tAuth('onboarding.validation.phoneMax'))
      .superRefine((value, ctx) => {
        if (value.length > 0 && !isIndonesianMobileNumber(value)) {
          ctx.addIssue({
            code: 'custom',
            message: tAuth('onboarding.validation.phoneInvalid'),
          })
        }
      }),
    slug: z
      .string({ error: createTypeError(tCommon, 'string', slugRequired) })
      .trim()
      .min(1, slugRequired)
      .max(50, tAuth('onboarding.validation.slugMax'))
      .regex(TENANT_SLUG_REGEX, tAuth('onboarding.validation.slugInvalid')),
  })
}

export type CreateStoreOnboardingInput = z.infer<
  ReturnType<typeof buildCreateStoreOnboardingSchema>
>

export function buildLoginSchema(tCommon: LocaleTranslator<'common'>) {
  const requiredMessage = tCommon('validation.required')

  return z.object({
    email: z
      .string({ error: createTypeError(tCommon, 'string', requiredMessage) })
      .trim()
      .min(1, requiredMessage)
      .pipe(z.email(tCommon('validation.invalidEmail'))),
    password: z
      .string({ error: createTypeError(tCommon, 'string', requiredMessage) })
      .min(1, requiredMessage),
  })
}

export interface LoginInput {
  email: string
  password: string
}

export function buildPasswordResetSchema(tAuth: LocaleTranslator<'auth'>) {
  const invalidEmailMessage = tAuth('login.resetInvalidEmail')

  return z.object({
    email: z.string({ error: invalidEmailMessage }).trim().pipe(z.email(invalidEmailMessage)),
  })
}

export interface PasswordResetInput {
  email: string
}

export function buildRegisterSchema(tAuth: LocaleTranslator<'auth'>) {
  const emailInvalidMessage = tAuth('register.errors.emailInvalid')
  const passwordMinMessage = tAuth('register.errors.passwordMin')
  const consentRequiredMessage = tAuth('register.consentRequired')

  return z.object({
    email: z.string({ error: emailInvalidMessage }).trim().pipe(z.email(emailInvalidMessage)),
    password: z.string({ error: passwordMinMessage }).min(8, passwordMinMessage),
    consentAccepted: z
      .boolean({ error: consentRequiredMessage })
      .refine(value => value === true, { error: consentRequiredMessage }),
  })
}

export interface RegisterInput {
  consentAccepted: boolean
  email: string
  password: string
}

const MAPS_PLACE_ID_REGEX = /^(?:ChIJ|GhIJ)[\w-]{5,}$/

function isValidMapsLookupInput(value: string): boolean {
  if (MAPS_PLACE_ID_REGEX.test(value)) {
    return true
  }

  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      url.hostname.includes('.') &&
      url.username === '' &&
      url.password === '' &&
      url.port === ''
    )
  } catch {
    return false
  }
}

export function buildMapsLookupSchema(tAuth: LocaleTranslator<'auth'>) {
  const invalidInputMessage = tAuth('onboarding.step1.errors.INVALID_INPUT')

  return z.object({
    mapsInput: z
      .string({ error: invalidInputMessage })
      .trim()
      .min(1, invalidInputMessage)
      .superRefine((value, ctx) => {
        if (value.length > 0 && !isValidMapsLookupInput(value)) {
          ctx.addIssue({
            code: 'custom',
            message: invalidInputMessage,
          })
        }
      }),
  })
}

export interface MapsLookupInput {
  mapsInput: string
}
