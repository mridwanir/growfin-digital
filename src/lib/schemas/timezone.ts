import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

import { INDONESIAN_TIME_ZONES } from '@/lib/i18n/timezone'

export function buildIndonesianTimeZoneSchema(tCommon?: LocaleTranslator<'common'>) {
  const invalidValue = tCommon
    ? (issue: { input?: unknown }) =>
        issue.input === undefined
          ? tCommon('validation.required')
          : tCommon('validation.invalidValue')
    : undefined

  return z.enum(INDONESIAN_TIME_ZONES, invalidValue ? { error: invalidValue } : undefined)
}

export const indonesianTimeZoneSchema = buildIndonesianTimeZoneSchema()
