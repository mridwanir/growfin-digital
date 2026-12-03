import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import {
  LEGACY_SECTION_TYPES,
  STOREFRONT_BLOCK_TYPES,
  STOREFRONT_REGIONS,
} from '@/features/storefront'

export type LegacySectionType = (typeof LEGACY_SECTION_TYPES)[number]

function typeError(tCommon: LocaleTranslator<'common'>, expected: string) {
  return (issue: z.core.$ZodRawIssue) =>
    issue.input === undefined
      ? tCommon('validation.required')
      : tCommon('validation.invalidType', { expected })
}

function translateTooSmallIssue(
  issue: Extract<z.core.$ZodIssue | z.core.$ZodRawIssue, { code: 'too_small' }>,
  tCommon: LocaleTranslator<'common'>,
): string {
  const minimum = String(issue.minimum)
  if (issue.exact && issue.origin === 'string') {
    return tCommon('validation.exactLength', { minimum })
  }
  if (issue.origin === 'string') {
    return Number(issue.minimum) === 1 && issue.inclusive !== false
      ? tCommon('validation.required')
      : tCommon('validation.minLength', { minimum })
  }
  if (issue.origin === 'array' || issue.origin === 'set') {
    return tCommon('validation.minItems', { minimum })
  }
  if (issue.origin === 'number' || issue.origin === 'int' || issue.origin === 'bigint') {
    return tCommon('validation.minNumber', { minimum })
  }
  return tCommon('validation.fallback')
}

function translateTooBigIssue(
  issue: Extract<z.core.$ZodIssue | z.core.$ZodRawIssue, { code: 'too_big' }>,
  tCommon: LocaleTranslator<'common'>,
): string {
  const maximum = String(issue.maximum)
  if (issue.origin === 'string') {
    return tCommon('validation.maxLength', { maximum })
  }
  if (issue.origin === 'array' || issue.origin === 'set') {
    return tCommon('validation.maxItems', { maximum })
  }
  if (issue.origin === 'number' || issue.origin === 'int' || issue.origin === 'bigint') {
    return tCommon('validation.maxNumber', { maximum })
  }
  return tCommon('validation.fallback')
}

function translateInvalidFormatIssue(
  issue: Extract<z.core.$ZodIssue | z.core.$ZodRawIssue, { code: 'invalid_format' }>,
  tCommon: LocaleTranslator<'common'>,
): string {
  switch (issue.format) {
    case 'email':
      return tCommon('validation.invalidEmail')
    case 'url':
      return tCommon('validation.invalidUrl')
    case 'uuid':
    case 'uuidv4':
    case 'uuidv6':
    case 'guid':
      return tCommon('validation.invalidUuid')
    case 'regex':
      return tCommon('validation.invalidRegex')
    default:
      return tCommon('validation.invalidInput')
  }
}

export function translateCommonZodIssue(
  issue: z.core.$ZodIssue | z.core.$ZodRawIssue,
  tCommon: LocaleTranslator<'common'>,
): string {
  switch (issue.code) {
    case 'too_small':
      return translateTooSmallIssue(issue, tCommon)
    case 'too_big':
      return translateTooBigIssue(issue, tCommon)
    case 'invalid_format':
      return translateInvalidFormatIssue(issue, tCommon)
    case 'invalid_type':
      return issue.input === undefined
        ? tCommon('validation.required')
        : tCommon('validation.invalidType', { expected: String(issue.expected) })
    case 'invalid_value':
      return tCommon('validation.invalidValue')
    case 'custom':
      return tCommon('validation.invalidInput')
    default:
      return tCommon('validation.fallback')
  }
}

export function buildSaveDraftSchema(tCommon: LocaleTranslator<'common'>) {
  const required = tCommon('validation.required')
  const fallback = tCommon('validation.fallback')
  const invalidValue = () => tCommon('validation.invalidValue')
  const stringError = typeError(tCommon, 'string')
  const booleanError = typeError(tCommon, 'boolean')
  const numberError = typeError(tCommon, 'number')
  const intError = typeError(tCommon, 'int')
  const arrayError = typeError(tCommon, 'array')
  const objectError = typeError(tCommon, 'object')
  const recordError = typeError(tCommon, 'record')

  const rawSectionInputSchema = z.object(
    {
      id: z.string({ error: stringError }).min(1, required),
      type: z.union([z.enum(STOREFRONT_BLOCK_TYPES), z.enum(LEGACY_SECTION_TYPES)], {
        error: issue => (issue.input === undefined ? required : fallback),
      }),
      isVisible: z.boolean({ error: booleanError }).default(true),
      region: z.enum(STOREFRONT_REGIONS, { error: invalidValue }).optional(),
      sortOrder: z.number({ error: numberError }).int({ error: intError }),
      content: z
        .record(z.string({ error: stringError }), z.unknown(), { error: recordError })
        .default({}),
    },
    { error: objectError },
  )

  const themeSchema = z
    .object(
      {
        fontFamily: z.string({ error: stringError }).optional(),
        layoutId: z.string({ error: stringError }).optional(),
        themeColor: z.string({ error: stringError }).optional(),
        colorPalette: z
          .union(
            [
              z.string({ error: stringError }),
              z.record(z.string({ error: stringError }), z.unknown(), { error: recordError }),
            ],
            { error: () => fallback },
          )
          .optional(),
        fbType: z
          .enum(['DINE_IN', 'QUICK_SERVICE', 'PRE_ORDER'], { error: invalidValue })
          .optional(),
        fulfillmentModes: z
          .array(z.string({ error: stringError }), { error: arrayError })
          .optional(),
        heroSecondaryAction: z
          .enum(['whatsapp', 'cart', 'gallery'], { error: invalidValue })
          .optional(),
      },
      { error: objectError },
    )
    .passthrough()

  return z
    .object(
      {
        sections: z.array(rawSectionInputSchema, { error: arrayError }).optional(),
        theme: themeSchema.optional(),
      },
      { error: objectError },
    )
    .default({})
}
