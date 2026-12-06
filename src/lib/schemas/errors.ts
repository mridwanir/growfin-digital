import type { z } from 'zod'

import type { LocaleTranslator } from '@/lib/i18n/messages'

export function createTypeError(
  tCommon: LocaleTranslator<'common'>,
  expected: string,
  requiredMessage?: string,
) {
  return (issue: z.core.$ZodRawIssue) =>
    issue.input === undefined
      ? (requiredMessage ?? tCommon('validation.required'))
      : tCommon('validation.invalidType', { expected })
}
