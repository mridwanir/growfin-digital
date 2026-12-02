import { describe, expect, it } from 'vitest'

import { getActionErrorMessage, getActionFieldErrors } from './safe-action-client'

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
