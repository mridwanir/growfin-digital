import type { CreateStoreOnboardingInput } from './schemas'

import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import { buildCreateStoreOnboardingSchema } from './schemas'

function makeValidPayload(
  overrides: Partial<CreateStoreOnboardingInput> = {},
): CreateStoreOnboardingInput {
  return {
    name: 'Kopi Senja',
    category: 'Coffee Shop & Roastery',
    phone: '081234567890',
    slug: 'kopi-senja',
    ...overrides,
  }
}

describe('buildCreateStoreOnboardingSchema', () => {
  it('accepts valid minimal and full onboarding payloads and trims string fields', () => {
    const schema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('en', 'auth'),
      createTestLocaleTranslator('en', 'common'),
    )

    const result = schema.safeParse({
      name: '  Kopi Senja  ',
      address: '  Jl. Senopati No. 12  ',
      businessType: 'fnb',
      category: '  Coffee Shop & Roastery  ',
      city: '  Jakarta Selatan  ',
      googleMapsUrl: 'https://maps.google.com/?cid=123456',
      googlePlaceId: 'ChIJ_kopi_senja',
      locale: 'en',
      phone: '081234567890',
      slug: 'kopi-senja',
      transactionIntent: 'direct_order',
      googlePlaceTypes: {
        primaryType: 'coffee_shop',
        types: ['coffee_shop', 'cafe'],
      },
      operatingHours: {
        schedules: [{ close: '22:00', closed: false, day: 'monday', open: '08:00' }],
      },
    })

    expect(result.success).toBe(true)
    expect(result.data?.name).toBe('Kopi Senja')
    expect(result.data?.address).toBe('Jl. Senopati No. 12')
    expect(result.data?.category).toBe('Coffee Shop & Roastery')
    expect(result.data?.city).toBe('Jakarta Selatan')
  })

  it('allows empty string and null for optional googleMapsUrl', () => {
    const schema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('id', 'auth'),
      createTestLocaleTranslator('id', 'common'),
    )

    expect(schema.safeParse(makeValidPayload({ googleMapsUrl: '' })).success).toBe(true)
    expect(schema.safeParse(makeValidPayload({ googleMapsUrl: null })).success).toBe(true)
  })

  it('returns Indonesian validation messages for required, length, and format errors', () => {
    const schema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('id', 'auth'),
      createTestLocaleTranslator('id', 'common'),
    )

    const emptyResult = schema.safeParse({
      name: '   ',
      category: '',
      googleMapsUrl: 'not-a-url',
      phone: '',
      slug: 'BAD SLUG!',
    })

    expect(emptyResult.success).toBe(false)
    expect(emptyResult.error ? z.flattenError(emptyResult.error).fieldErrors : undefined).toEqual({
      name: ['Nama usaha wajib diisi'],
      category: ['Tipe usaha wajib dipilih'],
      googleMapsUrl: ['Format tautan Google Maps tidak valid'],
      phone: ['Nomor WhatsApp wajib diisi'],
      slug: ['Format slug tidak valid (gunakan huruf kecil, angka, dan tanda hubung)'],
    })

    const overflowResult = schema.safeParse(
      makeValidPayload({
        name: 'a'.repeat(101),
        phone: '8'.repeat(33),
        slug: 'a'.repeat(51),
      }),
    )

    expect(overflowResult.success).toBe(false)
    expect(
      overflowResult.error ? z.flattenError(overflowResult.error).fieldErrors : undefined,
    ).toEqual({
      name: ['Nama usaha maksimal 100 karakter'],
      slug: ['Alamat link maksimal 50 karakter'],
      phone: [
        'Nomor WhatsApp maksimal 32 karakter',
        'Masukkan nomor HP Indonesia yang valid diawali angka 8 (contoh: 81234567890)',
      ],
    })
  })

  it('returns English validation messages for required, length, and format errors', () => {
    const schema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('en', 'auth'),
      createTestLocaleTranslator('en', 'common'),
    )

    const emptyResult = schema.safeParse({
      name: '',
      category: '   ',
      googleMapsUrl: 'not-a-url',
      phone: '',
      slug: 'BAD SLUG!',
    })

    expect(emptyResult.success).toBe(false)
    expect(emptyResult.error ? z.flattenError(emptyResult.error).fieldErrors : undefined).toEqual({
      name: ['Business name is required'],
      category: ['Business type is required'],
      googleMapsUrl: ['Invalid Google Maps URL format'],
      phone: ['WhatsApp number is required'],
      slug: ['Invalid slug format (use lowercase letters, numbers, and hyphens)'],
    })

    const overflowResult = schema.safeParse(
      makeValidPayload({
        name: 'a'.repeat(101),
        phone: '8'.repeat(33),
        slug: 'a'.repeat(51),
      }),
    )

    expect(overflowResult.success).toBe(false)
    expect(
      overflowResult.error ? z.flattenError(overflowResult.error).fieldErrors : undefined,
    ).toEqual({
      name: ['Business name must be at most 100 characters'],
      slug: ['Link slug must be at most 50 characters'],
      phone: [
        'WhatsApp number must be at most 32 characters',
        'Enter a valid Indonesian mobile number starting with 8 (for example: 81234567890)',
      ],
    })
  })

  it('returns localized common errors for enum, nested operatingHours, googlePlaceTypes, and optional text lengths', () => {
    const idSchema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('id', 'auth'),
      createTestLocaleTranslator('id', 'common'),
    )
    const enSchema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('en', 'auth'),
      createTestLocaleTranslator('en', 'common'),
    )

    const invalidInput = {
      name: 'Kopi Uji',
      address: 'a'.repeat(501),
      businessType: 'invalid_type',
      category: 'Retail',
      city: 'a'.repeat(101),
      googlePlaceId: 'a'.repeat(256),
      googlePlaceTypes: { types: [''] },
      locale: 'fr',
      phone: '0215551234',
      slug: 'kopi-uji',
      transactionIntent: 'invalid_intent',
      operatingHours: {
        schedules: [{ close: '22:00', day: 'monday', open: 800 }],
      },
    }

    const idResult = idSchema.safeParse(invalidInput)
    expect(idResult.success).toBe(false)
    expect(idResult.error ? z.flattenError(idResult.error).fieldErrors : undefined).toEqual({
      address: ['Maksimal 500 karakter'],
      businessType: ['Pilihan tidak valid'],
      city: ['Maksimal 100 karakter'],
      googlePlaceId: ['Maksimal 255 karakter'],
      googlePlaceTypes: ['Wajib diisi'],
      locale: ['Pilihan tidak valid'],
      operatingHours: ['Tipe data tidak sesuai (diharapkan string)'],
      phone: ['Masukkan nomor HP Indonesia yang valid diawali angka 8 (contoh: 81234567890)'],
      transactionIntent: ['Pilihan tidak valid'],
    })

    const enResult = enSchema.safeParse(invalidInput)
    expect(enResult.success).toBe(false)
    expect(enResult.error ? z.flattenError(enResult.error).fieldErrors : undefined).toEqual({
      address: ['Must be at most 500 characters'],
      businessType: ['Invalid selection'],
      city: ['Must be at most 100 characters'],
      googlePlaceId: ['Must be at most 255 characters'],
      googlePlaceTypes: ['This field is required'],
      locale: ['Invalid selection'],
      operatingHours: ['Invalid value type (expected string)'],
      phone: ['Enter a valid Indonesian mobile number starting with 8 (for example: 81234567890)'],
      transactionIntent: ['Invalid selection'],
    })
  })
})
