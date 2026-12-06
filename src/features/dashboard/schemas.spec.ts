import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import { buildUpdateSettingsSchema } from './schemas'

describe('buildUpdateSettingsSchema', () => {
  it('validates and normalizes valid partial settings payloads', () => {
    const schema = buildUpdateSettingsSchema(
      createTestLocaleTranslator('id', 'dashboard'),
      createTestLocaleTranslator('id', 'common'),
    )

    const parsed = schema.safeParse({
      name: '  Kopi Senopati  ',
      address: '  Jl. Senopati No. 42  ',
      businessType: 'fnb',
      category: '  Coffee Shop  ',
      city: '  Jakarta Selatan  ',
      defaultLocale: 'en',
      phone: '08123456789',
      transactionIntent: 'direct_order',
      operatingHours: {
        isOpen: true,
        schedules: [{ close: '21:00', day: 'monday', isClosed: false, open: '08:00' }],
      },
    })

    expect(parsed.success).toBe(true)
    if (!parsed.success) {
      throw new Error('Expected valid dashboard settings payload to parse')
    }
    expect(parsed.data).toEqual({
      name: 'Kopi Senopati',
      address: 'Jl. Senopati No. 42',
      businessType: 'fnb',
      category: 'Coffee Shop',
      city: 'Jakarta Selatan',
      defaultLocale: 'en',
      phone: '628123456789',
      transactionIntent: 'direct_order',
      operatingHours: {
        isOpen: true,
        schedules: [{ close: '21:00', day: 'monday', isClosed: false, open: '08:00' }],
      },
    })
  })

  it('returns Indonesian validation messages for invalid dashboard settings fields', () => {
    const schema = buildUpdateSettingsSchema(
      createTestLocaleTranslator('id', 'dashboard'),
      createTestLocaleTranslator('id', 'common'),
    )

    const parsed = schema.safeParse({
      name: '   ',
      address: 123,
      businessType: 'invalid_type',
      category: '   ',
      city: 'x'.repeat(101),
      defaultLocale: 'fr',
      phone: '0215551234',
      transactionIntent: 'cash_only',
      operatingHours: {
        isOpen: 'yes',
      },
    })

    expect(parsed.success).toBe(false)
    if (parsed.success) {
      throw new Error('Expected invalid Indonesian dashboard settings payload to fail')
    }
    expect(z.flattenError(parsed.error).fieldErrors).toEqual({
      name: ['Wajib diisi'],
      address: ['Tipe data tidak sesuai (diharapkan string)'],
      businessType: ['Pilihan tidak valid'],
      category: ['Wajib diisi'],
      city: ['Maksimal 100 karakter'],
      defaultLocale: ['Pilihan tidak valid'],
      operatingHours: ['Tipe data tidak sesuai (diharapkan boolean)'],
      phone: ['Nomor HP Indonesia tidak valid'],
      transactionIntent: ['Pilihan tidak valid'],
    })
  })

  it('returns English validation messages for invalid dashboard settings fields', () => {
    const schema = buildUpdateSettingsSchema(
      createTestLocaleTranslator('en', 'dashboard'),
      createTestLocaleTranslator('en', 'common'),
    )

    const parsed = schema.safeParse({
      name: 'x'.repeat(101),
      address: 123,
      businessType: 'invalid_type',
      category: 'x'.repeat(121),
      city: 456,
      defaultLocale: 'fr',
      operatingHours: 'invalid',
      phone: '0812',
      transactionIntent: 'cash_only',
    })

    expect(parsed.success).toBe(false)
    if (parsed.success) {
      throw new Error('Expected invalid English dashboard settings payload to fail')
    }
    expect(z.flattenError(parsed.error).fieldErrors).toEqual({
      name: ['Must be at most 100 characters'],
      address: ['Invalid value type (expected string)'],
      businessType: ['Invalid selection'],
      category: ['Must be at most 120 characters'],
      city: ['Invalid value type (expected string)'],
      defaultLocale: ['Invalid selection'],
      operatingHours: ['Invalid value type (expected object)'],
      phone: ['Invalid Indonesian mobile number'],
      transactionIntent: ['Invalid selection'],
    })
  })

  it('rejects legacy OperatingHours keys (openTime, closeTime, monday..sunday, closed, item isOpen)', () => {
    const schema = buildUpdateSettingsSchema(
      createTestLocaleTranslator('en', 'dashboard'),
      createTestLocaleTranslator('en', 'common'),
    )

    expect(
      schema.safeParse({
        operatingHours: { closeTime: '21:00', openTime: '08:00' },
      }).success,
    ).toBe(false)
    expect(
      schema.safeParse({
        operatingHours: {
          schedules: [{ close: '21:00', closed: false, day: 'monday', open: '08:00' }],
        },
      }).success,
    ).toBe(false)
    expect(
      schema.safeParse({
        operatingHours: {
          schedules: [
            { close: '21:00', day: 'monday', isClosed: false, isOpen: true, open: '08:00' },
          ],
        },
      }).success,
    ).toBe(false)
  })

  it('validates allowlisted Indonesian timeZone values and rejects invalid zones', () => {
    const schema = buildUpdateSettingsSchema(
      createTestLocaleTranslator('en', 'dashboard'),
      createTestLocaleTranslator('en', 'common'),
    )

    const valid = schema.safeParse({ timeZone: 'Asia/Jayapura' })
    expect(valid.success).toBe(true)
    expect(valid.data?.timeZone).toBe('Asia/Jayapura')

    const invalid = schema.safeParse({ timeZone: 'Asia/Pontianak' })
    expect(invalid.success).toBe(false)
    expect(invalid.error ? z.flattenError(invalid.error).fieldErrors.timeZone : undefined).toEqual([
      'Invalid selection',
    ])
  })
})
