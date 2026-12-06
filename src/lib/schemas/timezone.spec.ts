import { describe, expect, it } from 'vitest'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'
import { INDONESIAN_TIME_ZONES } from '@/lib/i18n/timezone'

import { buildIndonesianTimeZoneSchema, indonesianTimeZoneSchema } from './timezone'

describe('Indonesian timezone Zod leaf schema', () => {
  it('accepts all allowlisted Indonesian IANA timezones', () => {
    for (const tz of INDONESIAN_TIME_ZONES) {
      expect(indonesianTimeZoneSchema.parse(tz)).toBe(tz)
    }
  })

  it('rejects non-allowlisted zones and returns localized errors', () => {
    expect(indonesianTimeZoneSchema.safeParse('Asia/Pontianak').success).toBe(false)
    expect(indonesianTimeZoneSchema.safeParse('UTC').success).toBe(false)
    expect(indonesianTimeZoneSchema.safeParse('').success).toBe(false)

    const idSchema = buildIndonesianTimeZoneSchema(createTestLocaleTranslator('id', 'common'))
    const enSchema = buildIndonesianTimeZoneSchema(createTestLocaleTranslator('en', 'common'))

    const idResult = idSchema.safeParse('America/New_York')
    const enResult = enSchema.safeParse('America/New_York')

    expect(idResult.success).toBe(false)
    expect(enResult.success).toBe(false)
    expect(idResult.error?.issues[0]?.message).toBe('Pilihan tidak valid')
    expect(enResult.error?.issues[0]?.message).toBe('Invalid selection')
  })
})
