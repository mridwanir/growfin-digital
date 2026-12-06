import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import { buildStorefrontBlockSchema, buildStorefrontThemeSchema } from '@/lib/schemas/storefront'

function typeError(tCommon: LocaleTranslator<'common'>, expected: string) {
  return (issue: z.core.$ZodRawIssue) =>
    issue.input === undefined
      ? tCommon('validation.required')
      : tCommon('validation.invalidType', { expected })
}

export function buildSaveDraftSchema(tCommon: LocaleTranslator<'common'>) {
  const arrayError = typeError(tCommon, 'array')
  const objectError = typeError(tCommon, 'object')

  return z
    .object(
      {
        blocks: z.array(buildStorefrontBlockSchema(tCommon), { error: arrayError }).optional(),
        theme: buildStorefrontThemeSchema(tCommon).optional(),
      },
      { error: objectError },
    )
    .default({})
}
