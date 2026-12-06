import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import { buildGooglePlaceTypesSchema, googlePlaceTypesSchema } from './auth-place-types'

describe('auth-place-types Zod v4 leaf schema', () => {
  it('accepts valid GooglePlaceTypesPayload with optional primaryType and trimmed types', () => {
    expect(
      googlePlaceTypesSchema.parse({
        primaryType: '  coffee_shop  ',
        types: [' coffee_shop ', 'cafe'],
      }),
    ).toEqual({
      primaryType: 'coffee_shop',
      types: ['coffee_shop', 'cafe'],
    })

    expect(googlePlaceTypesSchema.parse({ types: [] })).toEqual({ types: [] })
  })

  it('rejects empty string items and provides localized validation errors', () => {
    const idSchema = buildGooglePlaceTypesSchema(createTestLocaleTranslator('id', 'common'))
    const enSchema = buildGooglePlaceTypesSchema(createTestLocaleTranslator('en', 'common'))

    const idResult = idSchema.safeParse({ primaryType: ' ', types: [''] })
    expect(idResult.success).toBe(false)
    expect(idResult.error ? z.flattenError(idResult.error).fieldErrors : undefined).toEqual({
      primaryType: ['Wajib diisi'],
      types: ['Wajib diisi'],
    })

    const enResult = enSchema.safeParse({ types: [123] })
    expect(enResult.success).toBe(false)
    expect(enResult.error ? z.flattenError(enResult.error).fieldErrors : undefined).toEqual({
      types: ['Invalid value type (expected string)'],
    })
  })
})
