import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig } from '@/db/schema/storefront'
import type { ProductWithVariants } from '@/features/storefront'
import type { StorefrontBlock } from '@/features/storefront/types'

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import {
  createTestStorefrontChromeLabels,
  mockFnbCategories,
  mockFnbProduct,
  mockRetailProduct,
} from '../__fixtures__/storefront-fixtures'
import { StorefrontCartProvider } from '../cart/provider'
import { ROAST_CRAFT_MANIFEST } from '../theme/roast-craft'
import { normalizeStorefrontBlocks } from './normalize'
import { RoastCraftRenderer } from './renderer'
import { StorefrontConfigSchema } from './schema'

function createRendererTenant(overrides: Partial<Tenant> = {}): Tenant {
  return {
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
    packageTier: 'instan',
    phone: '081234567890',
    siteActiveUntil: null,
    slug: 'kopi-artisan-nusantara',
    status: 'published',
    timeZone: 'Asia/Jakarta',
    transactionIntent: 'direct_order',
    updatedAt: new Date(),
    operatingHours: {
      isOpen: true,
      schedules: [
        { close: '22:00', day: 'monday', isClosed: false, open: '08:00' },
        { close: '', day: 'sunday', isClosed: true, open: '' },
      ],
    },
    ...overrides,
  }
}

function renderStorefront({
  categories = [],
  config,
  locale = 'id',
  products = [],
  tenant,
}: {
  categories?: Category[]
  config?: StorefrontConfig
  locale?: 'id' | 'en'
  products?: ProductWithVariants[]
  tenant: Tenant
}) {
  return renderToStaticMarkup(
    React.createElement(
      StorefrontCartProvider,
      { tenantId: tenant.id },
      React.createElement(RoastCraftRenderer, {
        categories,
        config,
        locale,
        products,
        tenant,
        chrome: createTestStorefrontChromeLabels({
          locale,
          tenantName: tenant.name,
          timeZone: tenant.timeZone,
        }),
      }),
    ),
  )
}

describe('RoastCraftRenderer stateless engine rendering', () => {
  const fnbTenant = createRendererTenant()

  it('renders FnB tenant storefront using RoastCraftRenderer', () => {
    const markup = renderStorefront({
      categories: mockFnbCategories,
      products: [mockFnbProduct],
      tenant: fnbTenant,
    })

    expect(markup).toContain('Kopi Artisan Nusantara')
    expect(markup).toContain('Kopi Susu Gula Aren')
    expect(markup).toContain('data-slot="storefront-layout-shell"')
    expect(markup).toContain('data-theme="roast-craft"')
    expect(markup).toContain('08:00 - 22:00')
  })

  it('renders Retail tenant storefront using the same RoastCraftRenderer without businessType coupling', () => {
    const retailTenant = createRendererTenant({
      id: 'tenant-retail-1',
      name: 'Urban Streetwear Bandung',
      businessType: 'retail',
      category: 'Fashion & Clothing',
      slug: 'urban-streetwear-bandung',
    })
    const retailCategories: Category[] = [
      {
        id: 'cat-ret-1',
        name: 'Heavyweight Tees',
        archivedAt: null,
        organizationId: retailTenant.id,
        slug: 'heavyweight-tees',
        sortOrder: 0,
      },
    ]
    const blocks: StorefrontBlock[] = ROAST_CRAFT_MANIFEST.defaultBlocks
    const retailConfig: StorefrontConfig = {
      id: 'cfg-retail-1',
      blocks,
      organizationId: retailTenant.id,
      status: 'published',
      updatedAt: new Date(),
      theme: {
        layoutId: 'roast-craft',
        themeColor: '#C6936B',
      },
    }

    const markup = renderStorefront({
      categories: retailCategories,
      config: retailConfig,
      products: [mockRetailProduct],
      tenant: retailTenant,
    })

    expect(markup).toContain('Urban Streetwear Bandung')
    expect(markup).toContain('Overdose Boxy Tee')
    expect(markup).toContain('data-slot="storefront-layout-shell"')
    expect(markup).toContain('data-theme="roast-craft"')
  })

  it('normalizes legacy 6-section configs cleanly via normalizeStorefrontBlocks and StorefrontConfigSchema before rendering', () => {
    const legacySections = [
      {
        id: 'sec-hero',
        type: 'hero',
        content: { subtitle: 'Sejak 2019', title: 'Legacy Coffee Roasters' },
        isVisible: true,
        sortOrder: 1,
      },
      {
        id: 'sec-catalog',
        type: 'catalog',
        content: { searchPlaceholder: 'Cari kopi...' },
        isVisible: true,
        sortOrder: 2,
      },
      {
        id: 'sec-footer',
        type: 'footer',
        content: { tagline: 'Bandung Origin' },
        isVisible: true,
        sortOrder: 3,
      },
    ]

    const normalized = normalizeStorefrontBlocks(legacySections)
    const validated = StorefrontConfigSchema.parse({
      blocks: normalized,
      theme: { layoutId: 'modern', themeColor: '#C6936B' },
    })

    const legacyConfig: StorefrontConfig = {
      id: 'cfg-legacy-1',
      blocks: validated.blocks,
      organizationId: fnbTenant.id,
      status: 'published',
      theme: validated.theme,
      updatedAt: new Date(),
    }

    const markup = renderStorefront({
      categories: mockFnbCategories,
      config: legacyConfig,
      products: [mockFnbProduct],
      tenant: fnbTenant,
    })

    expect(markup).toContain('Legacy Coffee Roasters')
    expect(markup).toContain('Bandung Origin')
    expect(markup).toContain('Kopi Susu Gula Aren')
  })

  it('renders WITA and WIT operating hours timezone labels from tenant.timeZone', () => {
    const operatingHoursConfig: StorefrontConfig = {
      id: 'cfg-tz-1',
      organizationId: 'tenant-tz-1',
      status: 'published',
      theme: { layoutId: 'modern' },
      updatedAt: new Date(),
      blocks: [
        {
          id: 'blk-hours',
          type: 'operating_hours',
          content: {},
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
      ],
    }

    const witaIdMarkup = renderStorefront({
      config: operatingHoursConfig,
      locale: 'id',
      tenant: createRendererTenant({ id: 'tenant-tz-1', timeZone: 'Asia/Makassar' }),
    })
    expect(witaIdMarkup).toContain('Waktu Indonesia Tengah (WITA)')
    expect(witaIdMarkup).not.toContain('Waktu Indonesia Barat (WIB)')

    const witEnMarkup = renderStorefront({
      config: operatingHoursConfig,
      locale: 'en',
      tenant: createRendererTenant({ id: 'tenant-tz-1', timeZone: 'Asia/Jayapura' }),
    })
    expect(witEnMarkup).toContain('Eastern Indonesia Time (WIT)')
    expect(witEnMarkup).not.toContain('Western Indonesia Time (WIB)')
  })
})
