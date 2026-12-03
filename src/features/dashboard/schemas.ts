import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import { BUSINESS_TYPES, TRANSACTION_INTENTS } from '@/db/schema/auth'
import { INDONESIAN_MOBILE_REGEX, normalizeWaNumber } from '@/features/storefront'
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales'

function typeError(tCommon: LocaleTranslator<'common'>, expected: string) {
  return (issue: z.core.$ZodRawIssue) =>
    issue.input === undefined
      ? tCommon('validation.required')
      : tCommon('validation.invalidType', { expected })
}

export function buildUpdateSettingsSchema(
  tDashboard: LocaleTranslator<'dashboard'>,
  tCommon: LocaleTranslator<'common'>,
) {
  const required = tCommon('validation.required')
  const invalidValue = () => tCommon('validation.invalidValue')
  const stringError = typeError(tCommon, 'string')
  const booleanError = typeError(tCommon, 'boolean')
  const arrayError = typeError(tCommon, 'array')
  const objectError = typeError(tCommon, 'object')

  const dailyScheduleSchema = z.object(
    {
      close: z.string({ error: stringError }),
      closed: z.boolean({ error: booleanError }).optional(),
      day: z.string({ error: stringError }),
      open: z.string({ error: stringError }),
    },
    { error: objectError },
  )

  return z.object({
    name: z
      .string({ error: stringError })
      .trim()
      .min(1, required)
      .max(100, tCommon('validation.maxLength', { maximum: '100' }))
      .optional(),
    address: z.string({ error: stringError }).trim().nullable().optional(),
    businessType: z.enum(BUSINESS_TYPES, { error: invalidValue }).nullable().optional(),
    defaultLocale: z.enum(SUPPORTED_LOCALES, { error: invalidValue }).optional(),
    transactionIntent: z.enum(TRANSACTION_INTENTS, { error: invalidValue }).optional(),
    category: z
      .string({ error: stringError })
      .trim()
      .min(1, required)
      .max(120, tCommon('validation.maxLength', { maximum: '120' }))
      .nullable()
      .optional(),
    city: z
      .string({ error: stringError })
      .trim()
      .max(100, tCommon('validation.maxLength', { maximum: '100' }))
      .nullable()
      .optional(),
    operatingHours: z
      .object(
        {
          closeTime: z.string({ error: stringError }).optional(),
          isOpen: z.boolean({ error: booleanError }).optional(),
          openTime: z.string({ error: stringError }).optional(),
          raw: z.string({ error: stringError }).optional(),
          schedules: z.array(dailyScheduleSchema, { error: arrayError }).optional(),
        },
        { error: objectError },
      )
      .optional(),
    phone: z
      .string({ error: stringError })
      .nullable()
      .optional()
      .transform(value => {
        if (value === undefined) return undefined
        if (value === null) return null
        const trimmed = value.trim()
        if (!trimmed) return null
        return normalizeWaNumber(trimmed)
      })
      .refine(
        value => value === undefined || value === null || INDONESIAN_MOBILE_REGEX.test(value),
        { error: tDashboard('errors.invalidPhone') },
      ),
  })
}
