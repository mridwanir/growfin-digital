import type { CreateStoreOnboardingInput } from './schemas'

import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import {
  buildCreateStoreOnboardingSchema,
  buildLoginSchema,
  buildMapsLookupSchema,
  buildPasswordResetSchema,
  buildRegisterSchema,
} from './schemas'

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
        schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: '08:00' }],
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
      phone: ['Nomor telepon wajib diisi'],
      slug: [
        'Format alamat web etalase tidak valid (gunakan huruf kecil, angka, dan tanda hubung)',
      ],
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
      slug: ['Alamat web etalase maksimal 50 karakter'],
      phone: [
        'Nomor telepon maksimal 32 karakter',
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
      phone: ['Phone number is required'],
      slug: ['Invalid storefront web address format (use lowercase letters, numbers, and hyphens)'],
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
      slug: ['Storefront web address must be at most 50 characters'],
      phone: [
        'Phone number must be at most 32 characters',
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
        schedules: [{ close: '22:00', day: 'monday', isClosed: false, open: 800 }],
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

  it('rejects legacy OperatingHours shapes (monday..sunday, openTime/closeTime, closed, item isOpen, Indonesian day)', () => {
    const schema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('en', 'auth'),
      createTestLocaleTranslator('en', 'common'),
    )

    expect(
      schema.safeParse(
        makeValidPayload({
          operatingHours: { closeTime: '21:00', openTime: '08:00' } as never,
        }),
      ).success,
    ).toBe(false)
    expect(
      schema.safeParse(
        makeValidPayload({
          operatingHours: {
            monday: { close: '21:00', isClosed: false, open: '08:00' },
          } as never,
        }),
      ).success,
    ).toBe(false)
    expect(
      schema.safeParse(
        makeValidPayload({
          operatingHours: {
            schedules: [{ close: '21:00', closed: false, day: 'monday', open: '08:00' }],
          } as never,
        }),
      ).success,
    ).toBe(false)
    expect(
      schema.safeParse(
        makeValidPayload({
          operatingHours: {
            schedules: [{ close: '21:00', day: 'Senin', isClosed: false, open: '08:00' }],
          } as never,
        }),
      ).success,
    ).toBe(false)
  })

  it('accepts allowlisted Indonesian timeZone values and rejects invalid zones', () => {
    const schema = buildCreateStoreOnboardingSchema(
      createTestLocaleTranslator('en', 'auth'),
      createTestLocaleTranslator('en', 'common'),
    )

    const valid = schema.safeParse(makeValidPayload({ timeZone: 'Asia/Makassar' }))
    expect(valid.success).toBe(true)
    expect(valid.data?.timeZone).toBe('Asia/Makassar')

    const invalid = schema.safeParse(makeValidPayload({ timeZone: 'UTC' as never }))
    expect(invalid.success).toBe(false)
    expect(invalid.error ? z.flattenError(invalid.error).fieldErrors.timeZone : undefined).toEqual([
      'Invalid selection',
    ])
  })
})

describe('buildLoginSchema', () => {
  it('accepts valid credentials, trims email, and leaves password untrimmed', () => {
    const schema = buildLoginSchema(createTestLocaleTranslator('en', 'common'))

    const result = schema.safeParse({
      email: '  merchant@example.com  ',
      password: '  Secret123!  ',
    })

    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      email: 'merchant@example.com',
      password: '  Secret123!  ',
    })
  })

  it('returns localized errors across Indonesian and English locales', () => {
    const idSchema = buildLoginSchema(createTestLocaleTranslator('id', 'common'))
    const enSchema = buildLoginSchema(createTestLocaleTranslator('en', 'common'))

    const idEmpty = idSchema.safeParse({ email: '   ', password: '' })
    expect(idEmpty.success).toBe(false)
    expect(idEmpty.error ? z.flattenError(idEmpty.error).fieldErrors : undefined).toEqual({
      email: ['Wajib diisi'],
      password: ['Wajib diisi'],
    })

    const idBadEmail = idSchema.safeParse({ email: 'bukan-email', password: 'secret' })
    expect(idBadEmail.success).toBe(false)
    expect(idBadEmail.error ? z.flattenError(idBadEmail.error).fieldErrors : undefined).toEqual({
      email: ['Format email tidak valid'],
    })

    const enEmpty = enSchema.safeParse({ email: '', password: '' })
    expect(enEmpty.success).toBe(false)
    expect(enEmpty.error ? z.flattenError(enEmpty.error).fieldErrors : undefined).toEqual({
      email: ['This field is required'],
      password: ['This field is required'],
    })

    const enBadEmail = enSchema.safeParse({ email: 'invalid-email', password: 'secret' })
    expect(enBadEmail.success).toBe(false)
    expect(enBadEmail.error ? z.flattenError(enBadEmail.error).fieldErrors : undefined).toEqual({
      email: ['Invalid email format'],
    })
  })
})

describe('buildPasswordResetSchema', () => {
  it('trims valid email and rejects invalid or blank emails with localized resetInvalidEmail', () => {
    const idSchema = buildPasswordResetSchema(createTestLocaleTranslator('id', 'auth'))
    const enSchema = buildPasswordResetSchema(createTestLocaleTranslator('en', 'auth'))

    expect(enSchema.safeParse({ email: '  owner@kopisenja.id  ' }).data).toEqual({
      email: 'owner@kopisenja.id',
    })

    const idInvalid = idSchema.safeParse({ email: 'not-valid' })
    expect(idInvalid.success).toBe(false)
    expect(idInvalid.error ? z.flattenError(idInvalid.error).fieldErrors : undefined).toEqual({
      email: ['Masukkan alamat email yang valid untuk mengatur ulang kata sandi.'],
    })

    const enEmpty = enSchema.safeParse({ email: '   ' })
    expect(enEmpty.success).toBe(false)
    expect(enEmpty.error ? z.flattenError(enEmpty.error).fieldErrors : undefined).toEqual({
      email: ['Enter a valid email address to reset your password.'],
    })
  })
})

describe('buildRegisterSchema', () => {
  it('accepts valid registration inputs and trims email', () => {
    const schema = buildRegisterSchema(createTestLocaleTranslator('en', 'auth'))

    const result = schema.safeParse({
      consentAccepted: true,
      email: '  siti@warungmaju.id  ',
      password: 'Password123!',
    })

    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      consentAccepted: true,
      email: 'siti@warungmaju.id',
      password: 'Password123!',
    })
  })

  it('returns localized email, password, and consent errors in Indonesian and English', () => {
    const idSchema = buildRegisterSchema(createTestLocaleTranslator('id', 'auth'))
    const enSchema = buildRegisterSchema(createTestLocaleTranslator('en', 'auth'))

    const idResult = idSchema.safeParse({
      consentAccepted: false,
      email: 'salah',
      password: 'short',
    })
    expect(idResult.success).toBe(false)
    expect(idResult.error ? z.flattenError(idResult.error).fieldErrors : undefined).toEqual({
      email: ['Format email tidak valid.'],
      password: ['Kata sandi minimal 8 karakter.'],
      consentAccepted: [
        'Anda harus menyetujui Syarat & Ketentuan serta Kebijakan Privasi untuk melanjutkan.',
      ],
    })

    const enResult = enSchema.safeParse({
      consentAccepted: false,
      email: '',
      password: '123',
    })
    expect(enResult.success).toBe(false)
    expect(enResult.error ? z.flattenError(enResult.error).fieldErrors : undefined).toEqual({
      consentAccepted: ['You must accept the Terms and Privacy Policy to continue.'],
      email: ['Please enter a valid email address.'],
      password: ['Password must be at least 8 characters.'],
    })
  })
})

describe('buildMapsLookupSchema', () => {
  it('accepts valid HTTPS Google Maps URLs and ChIJ/GhIJ Place IDs while trimming whitespace', () => {
    const schema = buildMapsLookupSchema(createTestLocaleTranslator('en', 'auth'))

    expect(schema.safeParse({ mapsInput: '  https://maps.app.goo.gl/kopisenja  ' })).toEqual({
      data: { mapsInput: 'https://maps.app.goo.gl/kopisenja' },
      success: true,
    })
    expect(schema.safeParse({ mapsInput: 'https://www.google.com/maps/place/Kopi+Senja' })).toEqual(
      {
        data: { mapsInput: 'https://www.google.com/maps/place/Kopi+Senja' },
        success: true,
      },
    )
    expect(schema.safeParse({ mapsInput: '  ChIJ_kopi_senja  ' })).toEqual({
      data: { mapsInput: 'ChIJ_kopi_senja' },
      success: true,
    })
    expect(schema.safeParse({ mapsInput: 'GhIJQWDl0CIeQUARxks3icF9U8A' })).toEqual({
      data: { mapsInput: 'GhIJQWDl0CIeQUARxks3icF9U8A' },
      success: true,
    })
  })

  it('returns localized errors for empty and malformed Google Maps inputs in id and en', () => {
    const idSchema = buildMapsLookupSchema(createTestLocaleTranslator('id', 'auth'))
    const enSchema = buildMapsLookupSchema(createTestLocaleTranslator('en', 'auth'))

    const expectedIdMessage =
      'Masukkan tautan Google Maps atau Place ID yang valid, atau isi detail usaha secara manual.'
    const expectedEnMessage =
      'Enter a valid Google Maps link or Place ID, or enter your business details manually.'

    for (const badInput of [
      '',
      '   ',
      'not a valid maps link',
      'ChIJ',
      'http://maps.google.com/?cid=123',
      'javascript:alert(1)',
      'https://user:pass@maps.google.com/?cid=123',
      'https://maps.google.com:8443/?cid=123',
    ]) {
      const idResult = idSchema.safeParse({ mapsInput: badInput })
      expect(idResult.success).toBe(false)
      expect(idResult.error ? z.flattenError(idResult.error).fieldErrors : undefined).toEqual({
        mapsInput: [expectedIdMessage],
      })

      const enResult = enSchema.safeParse({ mapsInput: badInput })
      expect(enResult.success).toBe(false)
      expect(enResult.error ? z.flattenError(enResult.error).fieldErrors : undefined).toEqual({
        mapsInput: [expectedEnMessage],
      })
    }
  })
})
