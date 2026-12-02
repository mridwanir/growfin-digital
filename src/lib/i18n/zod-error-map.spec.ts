import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createLocaleTranslator } from './messages'
import { createZodErrorMap } from './zod-error-map'

function getFieldErrors<T>(result: z.ZodSafeParseResult<T>) {
  expect(result.success).toBe(false)
  if (result.success) {
    throw new Error('Expected validation failure')
  }
  return z.flattenError(result.error).fieldErrors
}

describe('createZodErrorMap', () => {
  it('resolves localized string, number, and array size constraints in id and en', () => {
    const schema = z.object({
      name: z.string().trim().min(1).max(10),
      items: z.array(z.string()).min(1),
      price: z.number().int().min(0).max(1000),
      summary: z.string().trim().min(5),
    })

    const invalidInput = {
      name: '',
      items: [],
      price: -5,
      summary: 'abc',
    }

    const idFields = getFieldErrors(
      schema.safeParse(invalidInput, {
        error: createZodErrorMap(createLocaleTranslator('id')),
      }),
    )
    const enFields = getFieldErrors(
      schema.safeParse(invalidInput, {
        error: createZodErrorMap(createLocaleTranslator('en')),
      }),
    )

    expect(idFields.name).toEqual(['Wajib diisi'])
    expect(enFields.name).toEqual(['This field is required'])

    expect(idFields.summary).toEqual(['Minimal 5 karakter'])
    expect(enFields.summary).toEqual(['Must be at least 5 characters'])

    expect(idFields.price).toEqual(['Nilai minimal adalah 0'])
    expect(enFields.price).toEqual(['Value must be at least 0'])

    expect(idFields.items).toEqual(['Minimal 1 item diperlukan'])
    expect(enFields.items).toEqual(['At least 1 item is required'])

    const tooBigInput = {
      name: '12345678901',
      items: ['a'],
      price: 2000,
      summary: 'valid summary',
    }

    const idBigFields = getFieldErrors(
      schema.safeParse(tooBigInput, {
        error: createZodErrorMap(createLocaleTranslator('id')),
      }),
    )
    const enBigFields = getFieldErrors(
      schema.safeParse(tooBigInput, {
        error: createZodErrorMap(createLocaleTranslator('en')),
      }),
    )

    expect(idBigFields.name).toEqual(['Maksimal 10 karakter'])
    expect(enBigFields.name).toEqual(['Must be at most 10 characters'])
    expect(idBigFields.price).toEqual(['Nilai maksimal adalah 1000'])
    expect(enBigFields.price).toEqual(['Value must be at most 1000'])
  })

  it('resolves localized format, type, and enum validation errors', () => {
    const schema = z.object({
      id: z.uuid(),
      email: z.email(),
      mode: z.enum(['DINE_IN', 'DELIVERY']),
      slug: z.string().regex(/^[a-z0-9-]+$/),
    })

    const badInput = {
      id: 'not-a-uuid',
      email: 'not-an-email',
      mode: 'INVALID',
      slug: 'BAD SLUG!',
    }

    const idFields = getFieldErrors(
      schema.safeParse(badInput, {
        error: createZodErrorMap(createLocaleTranslator('id')),
      }),
    )
    const enFields = getFieldErrors(
      schema.safeParse(badInput, {
        error: createZodErrorMap(createLocaleTranslator('en')),
      }),
    )

    expect(idFields.email).toEqual(['Format email tidak valid'])
    expect(enFields.email).toEqual(['Invalid email format'])

    expect(idFields.id).toEqual(['Format UUID tidak valid'])
    expect(enFields.id).toEqual(['Invalid UUID format'])

    expect(idFields.mode).toEqual(['Pilihan tidak valid'])
    expect(enFields.mode).toEqual(['Invalid selection'])

    expect(idFields.slug).toEqual(['Format input tidak sesuai pola yang ditentukan'])
    expect(enFields.slug).toEqual(['Input format does not match the required pattern'])

    const idTypeFields = getFieldErrors(
      z
        .object({ count: z.number() })
        .safeParse({ count: 'wrong' }, { error: createZodErrorMap(createLocaleTranslator('id')) }),
    )
    const enTypeFields = getFieldErrors(
      z
        .object({ count: z.number() })
        .safeParse({ count: 'wrong' }, { error: createZodErrorMap(createLocaleTranslator('en')) }),
    )

    expect(idTypeFields.count).toEqual(['Tipe data tidak sesuai (diharapkan number)'])
    expect(enTypeFields.count).toEqual(['Invalid value type (expected number)'])
  })

  it('resolves custom i18nKey params and field-key overrides without prose in schemas', () => {
    const schema = z
      .object({
        customerName: z.string().trim().min(1),
        packageTier: z.string().optional(),
      })
      .superRefine((data, ctx) => {
        if (!data.packageTier) {
          ctx.addIssue({
            code: 'custom',
            params: { i18nKey: 'billing.validation.packageTierRequired' },
            path: ['packageTier'],
          })
        }
      })

    const fieldMessages = {
      customerName: 'storefront.validation.customerNameRequired',
    } as const

    const idFields = getFieldErrors(
      schema.safeParse(
        { customerName: '' },
        { error: createZodErrorMap(createLocaleTranslator('id'), { fieldMessages }) },
      ),
    )
    const enFields = getFieldErrors(
      schema.safeParse(
        { customerName: '' },
        { error: createZodErrorMap(createLocaleTranslator('en'), { fieldMessages }) },
      ),
    )

    expect(idFields).toEqual({
      customerName: ['Nama pemesan wajib diisi'],
      packageTier: ['Paket langganan wajib dipilih'],
    })
    expect(enFields).toEqual({
      customerName: ['Customer name is required'],
      packageTier: ['Subscription tier is required'],
    })
  })

  it('works with a common-scoped translator as well', () => {
    const schema = z.object({ name: z.string().min(1) })

    const idFields = getFieldErrors(
      schema.safeParse(
        { name: '' },
        { error: createZodErrorMap(createLocaleTranslator('id', 'common')) },
      ),
    )
    const enFields = getFieldErrors(
      schema.safeParse(
        { name: '' },
        { error: createZodErrorMap(createLocaleTranslator('en', 'common')) },
      ),
    )

    expect(idFields.name).toEqual(['Wajib diisi'])
    expect(enFields.name).toEqual(['This field is required'])
  })

  it('resolves billing.validation.invalidOrderId with a root translator in id and en', () => {
    const schema = z.object({
      orderId: z.string().superRefine((_, ctx) => {
        ctx.addIssue({
          code: 'custom',
          params: { i18nKey: 'billing.validation.invalidOrderId' },
        })
      }),
    })

    const idFields = getFieldErrors(
      schema.safeParse(
        { orderId: 'bad' },
        { error: createZodErrorMap(createLocaleTranslator('id')) },
      ),
    )
    const enFields = getFieldErrors(
      schema.safeParse(
        { orderId: 'bad' },
        { error: createZodErrorMap(createLocaleTranslator('en')) },
      ),
    )

    expect(idFields.orderId).toEqual(['Format ID pesanan tidak valid'])
    expect(enFields.orderId).toEqual(['Invalid order ID format'])
  })
})
