import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

function createTypeError(tCommon: LocaleTranslator<'common'>, expected: string) {
  return (issue: z.core.$ZodRawIssue) =>
    issue.input === undefined
      ? tCommon('validation.required')
      : tCommon('validation.invalidType', { expected })
}

export function buildGooglePlaceTypesSchema(tCommon?: LocaleTranslator<'common'>) {
  const stringError = tCommon ? createTypeError(tCommon, 'string') : undefined
  const arrayError = tCommon ? createTypeError(tCommon, 'array') : undefined
  const objectError = tCommon ? createTypeError(tCommon, 'object') : undefined
  const requiredMessage = tCommon ? tCommon('validation.required') : undefined

  return z.object(
    {
      primaryType: z.string({ error: stringError }).trim().min(1, requiredMessage).optional(),
      types: z.array(z.string({ error: stringError }).trim().min(1, requiredMessage), {
        error: arrayError,
      }),
    },
    { error: objectError },
  )
}

export const googlePlaceTypesSchema = buildGooglePlaceTypesSchema()

export type GooglePlaceTypesPayload = z.infer<typeof googlePlaceTypesSchema>
