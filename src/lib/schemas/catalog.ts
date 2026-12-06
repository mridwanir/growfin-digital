import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

function createTypeError(tCommon: LocaleTranslator<'common'>, expected: string) {
  return (issue: z.core.$ZodRawIssue) =>
    issue.input === undefined
      ? tCommon('validation.required')
      : tCommon('validation.invalidType', { expected })
}

export function buildSpecificationItemSchema(tCommon?: LocaleTranslator<'common'>) {
  const stringError = tCommon ? createTypeError(tCommon, 'string') : undefined
  const objectError = tCommon ? createTypeError(tCommon, 'object') : undefined
  const requiredMessage = tCommon ? tCommon('validation.required') : undefined

  return z.object(
    {
      label: z.string({ error: stringError }).trim().min(1, requiredMessage),
      value: z.string({ error: stringError }).trim().min(1, requiredMessage),
    },
    { error: objectError },
  )
}

export const specificationItemSchema = buildSpecificationItemSchema()

export const specificationsSchema = z.array(specificationItemSchema)

export type SpecificationItem = z.infer<typeof specificationItemSchema>
