import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import {
  buildStorefrontThemeSchema,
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

  return z
    .object(
      {
        sections: z.array(rawSectionInputSchema, { error: arrayError }).optional(),
        theme: buildStorefrontThemeSchema(tCommon).optional(),
      },
      { error: objectError },
    )
    .default({})
}
