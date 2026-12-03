import { describe, expect, it } from 'vitest'

import { mockFnbProduct, mockSimpleProduct } from '../__fixtures__/storefront-fixtures'
import { hasProductCustomizations } from './helpers'

describe('hasProductCustomizations', () => {
  it('returns true when product has variants', () => {
    expect(
      hasProductCustomizations({
        ...mockSimpleProduct,
        variants: mockFnbProduct.variants,
      }),
    ).toBe(true)
  })

  it('returns true when product has addons without variants', () => {
    expect(
      hasProductCustomizations({
        ...mockSimpleProduct,
        addons: mockFnbProduct.addons,
        variants: [],
      }),
    ).toBe(true)
  })

  it('returns false when variants and addons are empty or omitted', () => {
    expect(hasProductCustomizations(mockSimpleProduct)).toBe(false)
    expect(
      hasProductCustomizations({
        ...mockSimpleProduct,
        addons: [],
        variants: [],
      }),
    ).toBe(false)
  })
})
