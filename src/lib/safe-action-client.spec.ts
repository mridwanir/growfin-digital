import { describe, expect, it } from 'vitest'

import {
  getActionErrorMessage,
  getActionFieldErrors,
  toBracketFieldPath,
  toFormFieldErrorsFromIssues,
  toFormServerErrors,
} from './safe-action-client'

describe('getActionErrorMessage', () => {
  it('prefers serverError over validationErrors and fallback', () => {
    expect(
      getActionErrorMessage(
        {
          serverError: 'Server failure',
          validationErrors: {
            fieldErrors: { slug: ['Slug taken'] },
            formErrors: ['Form invalid'],
          },
        },
        'Fallback error',
      ),
    ).toBe('Server failure')
  })

  it('returns first non-empty formError when serverError is absent', () => {
    expect(
      getActionErrorMessage(
        {
          validationErrors: {
            fieldErrors: { name: ['Name required'] },
            formErrors: ['', 'Form level error'],
          },
        },
        'Fallback error',
      ),
    ).toBe('Form level error')
  })

  it('falls back to first non-empty fieldError when formErrors are empty', () => {
    expect(
      getActionErrorMessage(
        {
          validationErrors: {
            formErrors: [],
            fieldErrors: {
              name: undefined,
              emptyField: [],
              slug: ['', 'Slug is already taken'],
            },
          },
        },
        'Fallback error',
      ),
    ).toBe('Slug is already taken')
  })

  it('returns fallback when result is nullish or has no error messages', () => {
    expect(getActionErrorMessage(undefined, 'Fallback error')).toBe('Fallback error')
    expect(getActionErrorMessage(null, 'Fallback error')).toBe('Fallback error')
    expect(
      getActionErrorMessage(
        {
          serverError: '',
          validationErrors: {
            fieldErrors: { name: [] },
            formErrors: [],
          },
        },
        'Fallback error',
      ),
    ).toBe('Fallback error')
  })
})

describe('getActionFieldErrors', () => {
  it('filters out undefined and empty field error arrays', () => {
    expect(
      getActionFieldErrors({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            name: ['', 'Name is required'],
            category: undefined,
            empty: [],
            slug: ['Slug taken'],
          },
        },
      }),
    ).toEqual({
      name: ['Name is required'],
      slug: ['Slug taken'],
    })
  })

  it('returns empty object when result or validationErrors is missing', () => {
    expect(getActionFieldErrors(undefined)).toEqual({})
    expect(getActionFieldErrors(null)).toEqual({})
    expect(getActionFieldErrors({ serverError: 'Failed' })).toEqual({})
  })
})

describe('toBracketFieldPath', () => {
  it('converts dot-separated array indices to TanStack Form bracket notation', () => {
    expect(toBracketFieldPath('slug')).toBe('slug')
    expect(toBracketFieldPath('variants.0.name')).toBe('variants[0].name')
    expect(toBracketFieldPath('variants.0.options.1.label')).toBe('variants[0].options[1].label')
    expect(toBracketFieldPath('specifications.0.value')).toBe('specifications[0].value')
    expect(toBracketFieldPath('operatingHours.schedules.2.open')).toBe(
      'operatingHours.schedules[2].open',
    )
    expect(toBracketFieldPath('matrix.0.1')).toBe('matrix[0][1]')
    expect(toBracketFieldPath('0.label')).toBe('[0].label')
    expect(toBracketFieldPath('variants[0].options[1].label')).toBe('variants[0].options[1].label')
    expect(toBracketFieldPath('')).toBe('')
  })
})

describe('toFormServerErrors', () => {
  it('maps nested fieldErrors to bracket paths with message objects and preserves form error', () => {
    expect(
      toFormServerErrors({
        serverError: 'Request failed',
        validationErrors: {
          formErrors: ['Form invalid'],
          fieldErrors: {
            empty: [],
            ignored: undefined,
            slug: ['Slug is already taken'],
            'variants.0.name': ['Variant name is required'],
            'variants.0.options.1.label': ['', 'Option label is required'],
          },
        },
      }),
    ).toEqual({
      form: 'Request failed',
      fields: {
        slug: [{ message: 'Slug is already taken' }],
        'variants[0].name': [{ message: 'Variant name is required' }],
        'variants[0].options[1].label': [{ message: 'Option label is required' }],
      },
    })
  })

  it('falls back to first non-empty formError when serverError is absent and omits form when none exist', () => {
    expect(
      toFormServerErrors({
        validationErrors: {
          formErrors: ['', 'Invalid submission'],
          fieldErrors: {
            'variants.0.options.0.priceModifier': ['Invalid price modifier'],
          },
        },
      }),
    ).toEqual({
      form: 'Invalid submission',
      fields: {
        'variants[0].options[0].priceModifier': [{ message: 'Invalid price modifier' }],
      },
    })

    expect(
      toFormServerErrors({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            email: ['Email already registered'],
          },
        },
      }),
    ).toEqual({
      fields: {
        email: [{ message: 'Email already registered' }],
      },
    })
  })

  it('returns empty fields object for nullish or error-free results', () => {
    expect(toFormServerErrors(undefined)).toEqual({ fields: {} })
    expect(toFormServerErrors(null)).toEqual({ fields: {} })
    expect(toFormServerErrors({ serverError: '', validationErrors: { formErrors: [] } })).toEqual({
      fields: {},
    })
  })
})

describe('toFormFieldErrorsFromIssues', () => {
  it('preserves nested array paths in TanStack Form bracket notation and skips root issues', () => {
    expect(
      toFormFieldErrorsFromIssues([
        { message: 'Root error', path: [] },
        { message: 'Invalid Monday open time', path: ['operatingHours', 'schedules', 0, 'open'] },
        { message: 'Option label is required', path: ['variants', 0, 'options', 1, 'label'] },
        { message: 'Another open error', path: ['operatingHours', 'schedules', 0, 'open'] },
      ]),
    ).toEqual({
      'variants[0].options[1].label': [{ message: 'Option label is required' }],
      'operatingHours.schedules[0].open': [
        { message: 'Invalid Monday open time' },
        { message: 'Another open error' },
      ],
    })
  })
})
