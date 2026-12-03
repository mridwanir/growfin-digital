import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig } from '@/db/schema/storefront'
import type { ProductWithVariants, StorefrontBlock } from '@/features/storefront'

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import {
  buildCartItemHash,
  buildFulfillmentSchema,
  buildOrderSummaryWithLabels,
  calculateItemSubtotal,
  createCartStore,
  formatCurrency,
  getThemeManifest,
  normalizeStorefrontBlocks,
  normalizeWaNumber,
  ROAST_CRAFT_MANIFEST,
  RoastCraftRenderer,
  StorefrontCartProvider,
  StorefrontConfigSchema,
} from '@/features/storefront'
import { createTestStorefrontChromeLabels } from '@/features/storefront/__fixtures__/chrome-labels'

// ---------------------------------------------------------------------------
// Relational Drizzle Fixtures
// ---------------------------------------------------------------------------

const mockFnbTenant: Tenant = {
  id: 'tenant-fnb-1',
  name: 'Kopi Artisan Nusantara',
  address: 'Jl. Riau No. 55',
  businessType: 'fnb',
  category: 'Coffee Shop & Cafe',
  city: 'Bandung',
  createdAt: new Date(),
  customDomain: null,
  defaultLocale: 'id',
  domainActiveUntil: null,
  googleMapsUrl: 'https://maps.google.com/?cid=123',
  googlePlaceId: null,
  googlePlaceTypes: null,
  logo: null,
  metadata: null,
  packageTier: 'starter',
  phone: '081234567890',
  siteActiveUntil: null,
  slug: 'kopi-artisan-nusantara',
  status: 'published',
  transactionIntent: 'direct_order',
  updatedAt: new Date(),
  operatingHours: {
    closeTime: '22:00',
    isOpen: true,
    openTime: '08:00',
  },
}

const mockFnbCategories: Category[] = [
  {
    id: 'cat-fnb-1',
    name: 'Signature Coffee',
    organizationId: 'tenant-fnb-1',
    slug: 'signature-coffee',
    sortOrder: 0,
  },
  {
    id: 'cat-fnb-2',
    name: 'Pastry',
    organizationId: 'tenant-fnb-1',
    slug: 'pastry',
    sortOrder: 1,
  },
]

const mockFnbProducts: ProductWithVariants[] = [
  {
    id: 'prod-fnb-1',
    name: 'Kopi Susu Aren',
    basePrice: 20000,
    categoryId: 'cat-fnb-1',
    description: 'Espresso dengan gula aren organik',
    duration: null,
    imageGallery: [],
    imageUrl: null,
    originalPrice: null,
    sortOrder: 0,
    specifications: [],
    status: 'active',
    stock: null,
    variants: [
      {
        id: 'var-1',
        name: 'Ukuran',
        productId: 'prod-fnb-1',
        required: true,
        options: [
          { id: 'opt-1', label: 'Regular', priceModifier: 0, sortOrder: 0, variantId: 'var-1' },
          { id: 'opt-2', label: 'Large', priceModifier: 5000, sortOrder: 1, variantId: 'var-1' },
        ],
      },
    ],
  },
]

const mockRetailTenant: Tenant = {
  ...mockFnbTenant,
  id: 'tenant-retail-1',
  name: 'Urban Streetwear Bandung',
  businessType: 'retail',
  category: 'Fashion & Clothing',
  slug: 'urban-streetwear-bandung',
}

const mockRetailCategories: Category[] = [
  {
    id: 'cat-ret-1',
    name: 'Heavyweight Tees',
    organizationId: 'tenant-retail-1',
    slug: 'heavyweight-tees',
    sortOrder: 0,
  },
]

const mockRetailProducts: ProductWithVariants[] = [
  {
    id: 'prod-ret-1',
    name: 'Overdose Boxy Tee',
    basePrice: 185000,
    categoryId: 'cat-ret-1',
    description: '280gsm combed cotton boxy fit',
    duration: null,
    imageGallery: [],
    imageUrl: null,
    originalPrice: null,
    sortOrder: 0,
    specifications: [],
    status: 'active',
    stock: 25,
    variants: [],
  },
]

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('storefront engine rendering, theme manifest & cart domain (seam 3)', () => {
  describe('cart math, variant stacking & pure domain logic', () => {
    it('calculates item subtotal accurately with variant price modifiers in integer IDR', () => {
      const basePrice = 20000
      expect(calculateItemSubtotal(basePrice, [0], [], 1)).toBe(20000)
      expect(calculateItemSubtotal(basePrice, [5000], [], 1)).toBe(25000)
      expect(calculateItemSubtotal(basePrice, [-3000], [], 1)).toBe(17000)
      expect(calculateItemSubtotal(basePrice, [5000], [{ price: 3000 }], 2)).toBe(56000)
    })

    it('generates deterministic composite hash for cart item stacking', () => {
      const hash1 = buildCartItemHash('prod-1', { Color: 'Black', Size: 'L' }, ['Box'])
      const hash2 = buildCartItemHash('prod-1', { Color: 'Black', Size: 'L' }, ['Box'])
      const hash3 = buildCartItemHash('prod-1', { Color: 'Black', Size: 'M' }, ['Box'])

      expect(hash1).toBe(hash2)
      expect(hash1).not.toBe(hash3)
    })

    it('stacks identical items and separates distinct variants in tenant cart store', () => {
      const store = createCartStore('test-tenant')

      store.getState().addItem({
        name: 'Kopi Susu Aren',
        basePrice: 20000,
        productId: 'prod-fnb-1',
        quantity: 1,
        selectedVariants: { Ukuran: 'Regular' },
        unitPrice: 20000,
      })
      expect(store.getState().items).toHaveLength(1)
      expect(store.getState().items[0]?.quantity).toBe(1)

      store.getState().addItem({
        name: 'Kopi Susu Aren',
        basePrice: 20000,
        productId: 'prod-fnb-1',
        quantity: 1,
        selectedVariants: { Ukuran: 'Regular' },
        unitPrice: 20000,
      })
      expect(store.getState().items).toHaveLength(1)
      expect(store.getState().items[0]?.quantity).toBe(2)

      store.getState().addItem({
        name: 'Kopi Susu Aren',
        basePrice: 20000,
        productId: 'prod-fnb-1',
        quantity: 1,
        selectedVariants: { Ukuran: 'Large' },
        unitPrice: 25000,
      })
      expect(store.getState().items).toHaveLength(2)
      expect(store.getState().items[1]?.quantity).toBe(1)
    })

    it('formats integer IDR prices accurately without floating-point artifacts', () => {
      expect(formatCurrency(25000)).toBe('Rp 25.000')
      expect(formatCurrency(1500000)).toBe('Rp 1.500.000')
      expect(formatCurrency(0)).toBe('Rp 0')
      expect(formatCurrency(-5000)).toBe('-Rp 5.000')
    })
  })

  describe('roast craft engine rendering independent of businessType', () => {
    it('renders FnB tenant storefront using RoastCraftRenderer and Variant B tokens', () => {
      const markup = renderToStaticMarkup(
        React.createElement(
          StorefrontCartProvider,
          { tenantId: mockFnbTenant.id },
          React.createElement(RoastCraftRenderer, {
            categories: mockFnbCategories,
            products: mockFnbProducts,
            tenant: mockFnbTenant,
            chrome: createTestStorefrontChromeLabels({
              locale: 'id',
              tenantName: mockFnbTenant.name,
            }),
          }),
        ),
      )

      expect(markup).toContain('Kopi Artisan Nusantara')
      expect(markup).toContain('Kopi Susu Aren')
      expect(markup).toContain('data-slot="storefront-layout-shell"')
      expect(markup).toContain('data-theme="roast-craft"')
      expect(markup).toContain('--storefront-accent:#C6936B')
      expect(markup).not.toContain('--brand-')
    })

    it('renders Retail tenant storefront using the same RoastCraftRenderer without businessType coupling', () => {
      const blocks: StorefrontBlock[] = ROAST_CRAFT_MANIFEST.defaultBlocks
      const retailConfig: StorefrontConfig = {
        id: 'cfg-retail-1',
        organizationId: mockRetailTenant.id,
        sections: blocks as unknown as StorefrontConfig['sections'],
        status: 'published',
        updatedAt: new Date(),
        theme: {
          layoutId: 'roast-craft',
          themeColor: '#C6936B',
        },
      }

      const markup = renderToStaticMarkup(
        React.createElement(
          StorefrontCartProvider,
          { tenantId: mockRetailTenant.id },
          React.createElement(RoastCraftRenderer, {
            categories: mockRetailCategories,
            config: retailConfig,
            products: mockRetailProducts,
            tenant: mockRetailTenant,
            chrome: createTestStorefrontChromeLabels({
              locale: 'id',
              tenantName: mockRetailTenant.name,
            }),
          }),
        ),
      )

      expect(markup).toContain('Urban Streetwear Bandung')
      expect(markup).toContain('Overdose Boxy Tee')
      expect(markup).toContain('data-slot="storefront-layout-shell"')
      expect(markup).toContain('data-theme="roast-craft"')
    })
  })

  it('normalizes legacy 6-section configs cleanly via normalizeStorefrontBlocks and StorefrontConfigSchema before rendering', () => {
    const legacySections = [
      {
        id: 'sec-hero',
        type: 'hero' as const,
        content: { subtitle: 'Sejak 2019', title: 'Legacy Coffee Roasters' },
        isVisible: true,
        sortOrder: 1,
      },
      {
        id: 'sec-catalog',
        type: 'catalog' as const,
        content: { searchPlaceholder: 'Cari kopi...' },
        isVisible: true,
        sortOrder: 2,
      },
      {
        id: 'sec-footer',
        type: 'footer' as const,
        content: { tagline: 'Bandung Origin' },
        isVisible: true,
        sortOrder: 3,
      },
    ]

    const normalized = normalizeStorefrontBlocks(legacySections)
    const validated = StorefrontConfigSchema.parse({
      sections: normalized,
      theme: { layoutId: 'modern', themeColor: '#C6936B' },
    })

    const legacyConfig: StorefrontConfig = {
      id: 'cfg-legacy-1',
      organizationId: mockFnbTenant.id,
      sections: validated.sections as StorefrontBlock[],
      status: 'published',
      theme: validated.theme,
      updatedAt: new Date(),
    }

    const markup = renderToStaticMarkup(
      React.createElement(
        StorefrontCartProvider,
        { tenantId: mockFnbTenant.id },
        React.createElement(RoastCraftRenderer, {
          categories: mockFnbCategories,
          config: legacyConfig,
          products: mockFnbProducts,
          tenant: mockFnbTenant,
          chrome: createTestStorefrontChromeLabels({
            locale: 'id',
            tenantName: mockFnbTenant.name,
          }),
        }),
      ),
    )

    expect(markup).toContain('Legacy Coffee Roasters')
    expect(markup).toContain('Bandung Origin')
    expect(markup).toContain('Kopi Susu Aren')
  })

  describe('theme manifest registry resolution', () => {
    it('resolves roast-craft, legacy layoutIds, and unknown IDs to ROAST_CRAFT_MANIFEST', () => {
      expect(getThemeManifest('roast-craft')).toBe(ROAST_CRAFT_MANIFEST)
      expect(getThemeManifest('modern')).toBe(ROAST_CRAFT_MANIFEST)
      expect(getThemeManifest('classic')).toBe(ROAST_CRAFT_MANIFEST)
      expect(getThemeManifest('unknown-layout-id')).toBe(ROAST_CRAFT_MANIFEST)
      expect(getThemeManifest(null)).toBe(ROAST_CRAFT_MANIFEST)
    })
  })

  describe('headless WhatsApp order generation & fulfillment validation', () => {
    it('normalizes local Indonesian phone numbers to clean international format', () => {
      expect(normalizeWaNumber('081234567890')).toBe('6281234567890')
      expect(normalizeWaNumber('+6281234567890')).toBe('6281234567890')
      expect(normalizeWaNumber('6281234567890')).toBe('6281234567890')
      expect(normalizeWaNumber('+62 0812-3456-7890')).toBe('6281234567890')
    })
    it('validates fulfillment payloads using discriminated union schema', () => {
      const idChrome = createTestStorefrontChromeLabels('id')
      const fulfillmentSchema = buildFulfillmentSchema(idChrome.validation)
      const validDineIn = fulfillmentSchema.safeParse({
        customerName: 'Budi',
        mode: 'DINE_IN',
        tableNumber: 'Meja 05',
      })
      expect(validDineIn.success).toBe(true)

      const invalidDineIn = fulfillmentSchema.safeParse({
        customerName: 'Budi',
        mode: 'DINE_IN',
        tableNumber: '',
      })
      expect(invalidDineIn.success).toBe(false)

      const validDelivery = fulfillmentSchema.safeParse({
        address: 'Jl. Riau No. 12, Bandung',
        customerName: 'Siti',
        mode: 'DELIVERY',
      })
      expect(validDelivery.success).toBe(true)
    })

    it('generates properly formatted WhatsApp ordering link with catalog items and fulfillment', () => {
      const idChrome = createTestStorefrontChromeLabels('id')
      const result = buildOrderSummaryWithLabels({
        messages: idChrome.whatsapp,
        whatsappIntents: idChrome.whatsappIntents,
        cartItems: [
          {
            id: 'item-1',
            name: 'Kopi Susu Aren',
            basePrice: 20000,
            productId: 'prod-1',
            quantity: 2,
            selectedVariants: { Ukuran: 'Large' },
            subtotal: 50000,
            unitPrice: 25000,
          },
        ],
        fulfillment: {
          customerName: 'Budi Santoso',
          mode: 'DINE_IN',
          tableNumber: 'Meja 07',
        },
        tenant: {
          name: mockFnbTenant.name,
          phone: mockFnbTenant.phone,
        },
      })

      expect(result.waUrl).toContain('https://wa.me/6281234567890?text=')
      expect(result.message).toContain('Kopi Artisan Nusantara')
      expect(result.message).toContain('Kopi Susu Aren')
      expect(result.message).toContain('Dine In')
      expect(result.message).toContain('Meja 07')
      expect(result.message).toContain('Rp 50.000')
    })
  })
})
