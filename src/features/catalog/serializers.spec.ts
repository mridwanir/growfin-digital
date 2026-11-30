import { describe, expect, it } from 'vitest'

import { serializeCategory, serializeProduct } from './serializers'

describe('Catalog DTO serializers (Ticket 108)', () => {
  it('serializes Product DB record with ISO timestamps, defaults, variants, and omits organizationId', () => {
    const createdAt = new Date('2026-11-30T08:15:30.000Z')
    const updatedAt = new Date('2026-11-30T09:45:00.000Z')

    const serialized = serializeProduct({
      id: 'prod-1',
      name: 'Kopi Susu Gula Aren',
      basePrice: 22000,
      category: { name: 'Minuman' },
      categoryId: 'cat-1',
      createdAt,
      description: 'Signature iced coffee',
      duration: null,
      imageGallery: null,
      imageStorageKey: 'uploads/org-1/products/kopi.jpg',
      imageUrl: 'https://cdn.example.com/kopi.jpg',
      lowStockThreshold: 15,
      organizationId: 'org-secret-1',
      originalPrice: 25000,
      sku: 'KOPI-001',
      sortOrder: 2,
      specifications: null,
      status: 'draft',
      stock: 40,
      updatedAt,
      variants: [
        {
          id: 'var-1',
          name: 'Ukuran',
          productId: 'prod-1',
          required: true,
          options: [
            {
              id: 'opt-1',
              label: 'Large',
              priceModifier: 5000,
              sortOrder: 1,
              variantId: 'var-1',
            },
          ],
        },
      ],
    })

    expect(serialized).toEqual({
      id: 'prod-1',
      name: 'Kopi Susu Gula Aren',
      basePrice: 22000,
      categoryId: 'cat-1',
      categoryName: 'Minuman',
      createdAt: '2026-11-30T08:15:30.000Z',
      description: 'Signature iced coffee',
      duration: null,
      imageGallery: [],
      imageStorageKey: 'uploads/org-1/products/kopi.jpg',
      imageUrl: 'https://cdn.example.com/kopi.jpg',
      lowStockThreshold: 15,
      originalPrice: 25000,
      sku: 'KOPI-001',
      sortOrder: 2,
      specifications: [],
      status: 'draft',
      stock: 40,
      updatedAt: '2026-11-30T09:45:00.000Z',
      variants: [
        {
          id: 'var-1',
          name: 'Ukuran',
          productId: 'prod-1',
          required: true,
          options: [
            {
              id: 'opt-1',
              label: 'Large',
              priceModifier: 5000,
              sortOrder: 1,
              variantId: 'var-1',
            },
          ],
        },
      ],
    })

    expect(typeof serialized.createdAt).toBe('string')
    expect(typeof serialized.updatedAt).toBe('string')
    expect('organizationId' in serialized).toBe(false)
    expect('tenantId' in serialized).toBe(false)
    expect('category' in serialized).toBe(false)
  })

  it('prefers explicit categoryName and copies array fields cleanly', () => {
    const gallery = ['https://cdn.example.com/1.jpg']
    const specs = [{ label: 'Origin', value: 'Gayo' }]

    const serialized = serializeProduct({
      id: 'prod-2',
      name: 'V60 Gayo',
      basePrice: 35000,
      category: { name: 'Ignored' },
      categoryId: null,
      categoryName: 'Filter',
      createdAt: new Date('2026-11-30T00:00:00.000Z'),
      description: null,
      duration: 15,
      imageGallery: gallery,
      imageStorageKey: null,
      imageUrl: null,
      lowStockThreshold: null,
      organizationId: 'org-1',
      originalPrice: null,
      sku: null,
      sortOrder: 0,
      specifications: specs,
      status: 'archived',
      stock: null,
      updatedAt: new Date('2026-11-30T00:00:00.000Z'),
    })

    expect(serialized.categoryName).toBe('Filter')
    expect(serialized.imageGallery).toEqual(['https://cdn.example.com/1.jpg'])
    expect(serialized.imageGallery).not.toBe(gallery)
    expect(serialized.specifications).toEqual([{ label: 'Origin', value: 'Gayo' }])
    expect(serialized.specifications).not.toBe(specs)
    expect(serialized.variants).toEqual([])
  })

  it('serializes Category DB record with productCount and omits organizationId', () => {
    const serialized = serializeCategory(
      {
        id: 'cat-1',
        name: 'Minuman Kopi',
        organizationId: 'org-secret-1',
        slug: 'minuman-kopi',
        sortOrder: 1,
      },
      12,
    )

    expect(serialized).toEqual({
      id: 'cat-1',
      name: 'Minuman Kopi',
      productCount: 12,
      slug: 'minuman-kopi',
      sortOrder: 1,
    })
    expect('organizationId' in serialized).toBe(false)
    expect('tenantId' in serialized).toBe(false)
  })
})
