import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import {
  buildDailyScheduleSchema,
  buildOperatingHoursSchema,
  dailyScheduleSchema,
  operatingHoursSchema,
  WEEKDAY_KEYS,
} from './operating-hours'

describe('operating-hours Zod v4 leaf schema', () => {
  it('accepts canonical OperatingHours payloads with schedules, isOpen, and raw fallback', () => {
    expect(operatingHoursSchema.parse({})).toEqual({})
    expect(operatingHoursSchema.parse({ isOpen: false })).toEqual({ isOpen: false })
    expect(operatingHoursSchema.parse({ raw: '  Mon-Fri 08:00-17:00  ' })).toEqual({
      raw: 'Mon-Fri 08:00-17:00',
    })

    const full = operatingHoursSchema.parse({
      isOpen: true,
      raw: 'Senin - Minggu: 08:00 - 21:00',
      schedules: [
        { close: '21:00', day: 'monday', isClosed: false, open: '08:00' },
        { close: '', day: 'sunday', isClosed: true, open: '' },
      ],
    })
    expect(full.schedules).toHaveLength(2)
    expect(full.schedules?.[0]?.isClosed).toBe(false)
    expect(full.schedules?.[1]?.isClosed).toBe(true)
    expect(WEEKDAY_KEYS).toEqual([
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
      'sunday',
    ])
  })

  it('rejects legacy OperatingHours shapes (monday..sunday, closed, item isOpen, openTime/closeTime, Indonesian weekday aliases)', () => {
    expect(
      operatingHoursSchema.safeParse({
        closeTime: '21:00',
        openTime: '08:00',
      }).success,
    ).toBe(false)

    expect(
      operatingHoursSchema.safeParse({
        monday: { close: '21:00', isClosed: false, open: '08:00' },
      }).success,
    ).toBe(false)

    expect(
      dailyScheduleSchema.safeParse({
        close: '21:00',
        closed: false,
        day: 'monday',
        open: '08:00',
      }).success,
    ).toBe(false)

    expect(
      dailyScheduleSchema.safeParse({
        close: '21:00',
        day: 'monday',
        isClosed: false,
        isOpen: true,
        open: '08:00',
      }).success,
    ).toBe(false)

    expect(
      dailyScheduleSchema.safeParse({
        close: '21:00',
        day: 'Senin',
        isClosed: false,
        open: '08:00',
      }).success,
    ).toBe(false)

    expect(
      dailyScheduleSchema.safeParse({
        close: '21:00',
        day: 'monday',
        open: '08:00',
      }).success,
    ).toBe(false)
  })

  it('produces localized validation messages when constructed with LocaleTranslator', () => {
    const idHours = buildOperatingHoursSchema(createTestLocaleTranslator('id', 'common'))
    const enSchedule = buildDailyScheduleSchema(createTestLocaleTranslator('en', 'common'))

    const badHours = idHours.safeParse({
      schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: 800 }],
    })
    expect(badHours.success).toBe(false)
    expect(
      badHours.error ? z.flattenError(badHours.error).fieldErrors.schedules : undefined,
    ).toEqual(['Tipe data tidak sesuai (diharapkan string)'])

    const badSchedule = enSchedule.safeParse({
      close: '22:00',
      day: 'invalid_day',
      isClosed: 'no',
      open: '08:00',
    })
    expect(badSchedule.success).toBe(false)
    expect(badSchedule.error ? z.flattenError(badSchedule.error).fieldErrors : undefined).toEqual({
      day: ['Invalid selection'],
      isClosed: ['Invalid value type (expected boolean)'],
    })
  })
})
