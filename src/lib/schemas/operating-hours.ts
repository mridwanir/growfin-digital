import type { LocaleTranslator } from '@/lib/i18n/messages'

import { z } from 'zod'

export const WEEKDAY_KEYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const

export type Weekday = (typeof WEEKDAY_KEYS)[number]

function createTypeError(tCommon: LocaleTranslator<'common'>, expected: string) {
  return (issue: z.core.$ZodRawIssue) =>
    issue.input === undefined
      ? tCommon('validation.required')
      : tCommon('validation.invalidType', { expected })
}

export function buildDailyScheduleSchema(tCommon?: LocaleTranslator<'common'>) {
  const stringError = tCommon ? createTypeError(tCommon, 'string') : undefined
  const booleanError = tCommon ? createTypeError(tCommon, 'boolean') : undefined
  const objectError = tCommon ? createTypeError(tCommon, 'object') : undefined
  const invalidValueError = tCommon
    ? (issue: z.core.$ZodRawIssue) =>
        issue.input === undefined
          ? tCommon('validation.required')
          : tCommon('validation.invalidValue')
    : undefined

  return z.strictObject(
    {
      close: z.string({ error: stringError }).trim(),
      day: z.enum(WEEKDAY_KEYS, { error: invalidValueError }),
      isClosed: z.boolean({ error: booleanError }),
      open: z.string({ error: stringError }).trim(),
    },
    { error: objectError },
  )
}

export function buildOperatingHoursSchema(tCommon?: LocaleTranslator<'common'>) {
  const stringError = tCommon ? createTypeError(tCommon, 'string') : undefined
  const booleanError = tCommon ? createTypeError(tCommon, 'boolean') : undefined
  const arrayError = tCommon ? createTypeError(tCommon, 'array') : undefined
  const objectError = tCommon ? createTypeError(tCommon, 'object') : undefined
  const dailyScheduleSchema = buildDailyScheduleSchema(tCommon)

  return z.strictObject(
    {
      isOpen: z.boolean({ error: booleanError }).optional(),
      raw: z.string({ error: stringError }).trim().optional(),
      schedules: z.array(dailyScheduleSchema, { error: arrayError }).optional(),
    },
    { error: objectError },
  )
}

export const dailyScheduleSchema = buildDailyScheduleSchema()
export const operatingHoursSchema = buildOperatingHoursSchema()

export type DailySchedule = z.infer<typeof dailyScheduleSchema>
export type OperatingHours = z.infer<typeof operatingHoursSchema>
