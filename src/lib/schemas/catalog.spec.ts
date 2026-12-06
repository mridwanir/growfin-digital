import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import {
  buildSpecificationItemSchema,
  specificationItemSchema,
  specificationsSchema,
} from './catalog'

describe('catalog Zod v4 leaf schema', () => {
  it('validates and trims SpecificationItem and Specifications arrays', () => {
    expect(
      specificationItemSchema.parse({
        label: '  Origin  ',
        value: '  Aceh Gayo  ',
      }),
    ).toEqual({
      label: 'Origin',
      value: 'Aceh Gayo',
    })

    expect(specificationsSchema.parse([{ label: 'Weight', value: '250g' }])).toEqual([
      { label: 'Weight', value: '250g' },
    ])

    expect(specificationItemSchema.safeParse({ label: '', value: '250g' }).success).toBe(false)
  })

  it('produces localized validation messages with LocaleTranslator', () => {
    const idSchema = buildSpecificationItemSchema(createTestLocaleTranslator('id', 'common'))
    const enSchema = buildSpecificationItemSchema(createTestLocaleTranslator('en', 'common'))

    const idRes = idSchema.safeParse({ label: '   ', value: 123 })
    expect(idRes.success).toBe(false)
    expect(idRes.error ? z.flattenError(idRes.error).fieldErrors : undefined).toEqual({
      label: ['Wajib diisi'],
      value: ['Tipe data tidak sesuai (diharapkan string)'],
    })

    const enRes = enSchema.safeParse({ label: '', value: 'x' })
    expect(enRes.success).toBe(false)
    expect(enRes.error ? z.flattenError(enRes.error).fieldErrors : undefined).toEqual({
      label: ['This field is required'],
    })
  })
})
