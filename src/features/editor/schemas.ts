import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import { createTypeError } from '@/lib/schemas/errors'
import { buildStorefrontBlockSchema, buildStorefrontThemeSchema } from '@/lib/schemas/storefront'

export function buildSaveDraftSchema(tCommon: LocaleTranslator<'common'>) {
  const arrayError = createTypeError(tCommon, 'array')
  const objectError = createTypeError(tCommon, 'object')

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
