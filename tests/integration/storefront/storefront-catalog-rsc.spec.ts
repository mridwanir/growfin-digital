import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { StorefrontBlock } from '@/features/storefront'
import type {
  CatalogGridContent,
  FeaturedCategoriesContent,
  GalleryBlockContent,
} from '@/features/storefront/types'

import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createElement, Fragment } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, describe, expect, it } from 'vitest'

import { db } from '@/db'
import { categories, products } from '@/db/schema/catalog'
import { CatalogGridBlock } from '@/features/storefront/blocks/catalog-grid'
import { FeaturedCategoriesBlock } from '@/features/storefront/blocks/featured-categories'
import { GalleryBlock } from '@/features/storefront/blocks/gallery'
import { getStorefrontChromeLabels, getStorefrontDataBySlug } from '@/features/storefront/server'

import { createTestTenant } from '../../fixtures/tenant-fixture'

const BLOCK_FILES = [
  'src/features/storefront/blocks/featured-categories.tsx',
  'src/features/storefront/blocks/catalog-grid.tsx',
  'src/features/storefront/blocks/catalog-card.tsx',
  'src/features/storefront/blocks/gallery.tsx',
]

describe('Storefront Catalog & Gallery Pure RSC Blocks (Ticket #139)', () => {
  const cleanups: Array<() => Promise<void>> = []

  afterAll(async () => {
    for (const cleanup of cleanups) {
      await cleanup()
    }
  })

  it('contains zero "use client" directives across the four pure RSC block files', async () => {
    for (const relativePath of BLOCK_FILES) {
      const fullPath = path.resolve(process.cwd(), relativePath)
      const source = await fs.readFile(fullPath, 'utf8')
      expect(source).not.toMatch(/['"]use client['"]/)
    }
  })

  it('renders only active products inside CatalogGridBlock with data-category-id, data-search-text, discount badge, and id/en Chrome', async () => {
    const fixture: TestTenantFixture = await createTestTenant({
      name: 'Kopi Origin Roastery',
      defaultLocale: 'id',
      packageTier: 'starter',
      status: 'published',
    })
    cleanups.push(fixture.cleanup)

    const espressoCatId = crypto.randomUUID()
    const pastryCatId = crypto.randomUUID()

    await db.insert(categories).values([
      {
        id: espressoCatId,
        name: 'Espresso Based',
        organizationId: fixture.tenantId,
        slug: 'espresso-based',
        sortOrder: 1,
      },
      {
        id: pastryCatId,
        name: 'Pastries',
        organizationId: fixture.tenantId,
        slug: 'pastries',
        sortOrder: 2,
      },
    ])

    await db.insert(products).values([
      {
        id: crypto.randomUUID(),
        name: 'Caramel Origin Latte',
        basePrice: 28000,
        categoryId: espressoCatId,
        description: 'Single origin caramel espresso',
        imageUrl: 'https://images.unsplash.com/photo-1511920170033-f8396924c348?w=400',
        organizationId: fixture.tenantId,
        originalPrice: 35000,
        sortOrder: 1,
        status: 'active',
      },
      {
        id: crypto.randomUUID(),
        name: 'Butter Croissant',
        basePrice: 24000,
        categoryId: pastryCatId,
        description: 'Flaky butter croissant',
        organizationId: fixture.tenantId,
        sortOrder: 2,
        status: 'active',
      },
      {
        id: crypto.randomUUID(),
        name: 'Secret Draft Blend',
        basePrice: 30000,
        categoryId: espressoCatId,
        organizationId: fixture.tenantId,
        sortOrder: 3,
        status: 'draft',
      },
      {
        id: crypto.randomUUID(),
        name: 'Archived Winter Roast',
        basePrice: 25000,
        categoryId: espressoCatId,
        organizationId: fixture.tenantId,
        sortOrder: 4,
        status: 'archived',
      },
    ])

    const storefrontData = await getStorefrontDataBySlug(fixture.slug)
    expect(storefrontData).not.toBeNull()

    const categoriesList = storefrontData!.categories
    const activeProducts = storefrontData!.products

    expect(storefrontData!.tenant.createdAt).toBeInstanceOf(Date)
    expect(storefrontData!.config.updatedAt).toBeInstanceOf(Date)
    expect(activeProducts[0]?.createdAt).toBeInstanceOf(Date)
    expect(activeProducts[0]?.updatedAt).toBeInstanceOf(Date)

    // Loader itself returns active products only
    expect(activeProducts.map(p => p.name)).toEqual(['Caramel Origin Latte', 'Butter Croissant'])

    // Also pass explicit draft/archived records to verify CatalogGridBlock guards status === 'active'
    const mixedDtoProducts = [
      ...activeProducts,
      {
        ...activeProducts[0]!,
        id: 'dto-draft-id',
        name: 'Direct DTO Draft Item',
        status: 'draft' as const,
      },
      {
        ...activeProducts[0]!,
        id: 'dto-archived-id',
        name: 'Direct DTO Archived Item',
        status: 'archived' as const,
      },
    ]

    const idChrome = getStorefrontChromeLabels('id')
    const enChrome = getStorefrontChromeLabels('en')

    const mainCatalogBlock: StorefrontBlock<CatalogGridContent> = {
      id: 'blk-catalog-main',
      type: 'catalog_grid',
      content: { cols: 3, showCategoryBar: true, showSearch: true },
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
    }

    const idMarkup = renderToStaticMarkup(
      createElement(CatalogGridBlock, {
        anchorId: 'catalog',
        block: mainCatalogBlock,
        categories: categoriesList,
        labels: idChrome.catalog,
        products: mixedDtoProducts,
        tenantSlug: fixture.slug,
      }),
    )

    expect(idMarkup).toContain('Katalog Produk')
    expect(idMarkup).toContain('Cari produk...')
    expect(idMarkup).toContain('Semua')
    expect(idMarkup).toContain('Caramel Origin Latte')
    expect(idMarkup).toContain('Butter Croissant')
    expect(idMarkup).not.toContain('Secret Draft Blend')
    expect(idMarkup).not.toContain('Archived Winter Roast')
    expect(idMarkup).not.toContain('Direct DTO Draft Item')
    expect(idMarkup).not.toContain('Direct DTO Archived Item')
    expect(idMarkup).toContain('data-catalog-card')
    expect(idMarkup).toContain(`data-category-id="${espressoCatId}"`)
    expect(idMarkup).toContain('data-search-text="caramel origin latte')
    expect(idMarkup).toContain('-20%')
    expect(idMarkup).toContain('Rp 28.000')
    expect(idMarkup).toContain('Rp 35.000')
    expect(idMarkup).toContain('tabular-nums')
    expect(idMarkup).toContain('#FBF8F3')

    const enMarkup = renderToStaticMarkup(
      createElement(CatalogGridBlock, {
        anchorId: 'catalog',
        block: mainCatalogBlock,
        categories: categoriesList,
        labels: enChrome.catalog,
        products: mixedDtoProducts,
        tenantSlug: fixture.slug,
      }),
    )
    expect(enMarkup).toContain('Product Catalog')
    expect(enMarkup).toContain('Search products...')
    expect(enMarkup).toContain('All')
    expect(enMarkup).toContain('aria-label="Category Filter"')
    expect(enMarkup).not.toContain('Filter Kategori')
    // Repeatable category-scoped CatalogGridBlock instances with unique DOM ids
    const espressoBlock: StorefrontBlock<CatalogGridContent> = {
      id: 'blk-catalog-espresso',
      type: 'catalog_grid',
      content: { categoryId: espressoCatId, cols: 3 },
      isVisible: true,
      region: 'sections',
      sortOrder: 2,
    }
    const pastryBlock: StorefrontBlock<CatalogGridContent> = {
      id: 'blk-catalog-pastry',
      type: 'catalog_grid',
      content: { categoryId: pastryCatId, cols: 3 },
      isVisible: true,
      region: 'sections',
      sortOrder: 3,
    }

    const repeatableMarkup = renderToStaticMarkup(
      createElement(
        Fragment,
        null,
        createElement(CatalogGridBlock, {
          block: espressoBlock,
          categories: categoriesList,
          labels: enChrome.catalog,
          products: mixedDtoProducts,
          tenantSlug: fixture.slug,
        }),
        createElement(CatalogGridBlock, {
          block: pastryBlock,
          categories: categoriesList,
          labels: enChrome.catalog,
          products: mixedDtoProducts,
          tenantSlug: fixture.slug,
        }),
      ),
    )

    expect(repeatableMarkup).toContain('id="catalog-blk-catalog-espresso"')
    expect(repeatableMarkup).toContain('id="catalog-blk-catalog-pastry"')
    expect(repeatableMarkup).toContain('Espresso Based')
    expect(repeatableMarkup).toContain('Pastries')
  })

  it('filters FeaturedCategoriesBlock by categoryIds and maxItems and renders FeaturedCategoryTrigger pills', async () => {
    const fixture = await createTestTenant({
      name: 'Category Showcase Roastery',
      defaultLocale: 'en',
      packageTier: 'starter',
      status: 'published',
    })
    cleanups.push(fixture.cleanup)

    const espressoId = crypto.randomUUID()
    const manualBrewId = crypto.randomUUID()
    const pastryId = crypto.randomUUID()

    await db.insert(categories).values([
      {
        id: espressoId,
        name: 'Espresso',
        organizationId: fixture.tenantId,
        slug: 'espresso',
        sortOrder: 1,
      },
      {
        id: manualBrewId,
        name: 'Manual Brew',
        organizationId: fixture.tenantId,
        slug: 'manual-brew',
        sortOrder: 2,
      },
      {
        id: pastryId,
        name: 'Pastry',
        organizationId: fixture.tenantId,
        slug: 'pastry',
        sortOrder: 3,
      },
    ])

    const storefrontData = await getStorefrontDataBySlug(fixture.slug)
    expect(storefrontData).not.toBeNull()
    const categoriesList = storefrontData!.categories

    const featuredBlock: StorefrontBlock<FeaturedCategoriesContent> = {
      id: 'blk-featured-1',
      type: 'featured_categories',
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
      content: {
        categoryIds: [espressoId, pastryId, manualBrewId],
        maxItems: 2,
      },
    }

    const markup = renderToStaticMarkup(
      createElement(FeaturedCategoriesBlock, {
        block: featuredBlock,
        categories: categoriesList,
        labels: { browseLabel: 'Browse', defaultTitle: 'Browse Categories' },
      }),
    )

    expect(markup).toContain('Browse Categories')
    expect(markup).toContain('#FBF8F3')
    expect(markup).toContain(`data-category-trigger="${espressoId}"`)
    expect(markup).toContain(`data-category-trigger="${manualBrewId}"`)
    expect(markup).not.toContain(`data-category-trigger="${pastryId}"`)
  })

  it('renders GalleryBlock with Roast Craft #FBF8F3 grid and id/en defaultTitle fallback', async () => {
    const idChrome = getStorefrontChromeLabels('id')
    const enChrome = getStorefrontChromeLabels('en')

    const galleryBlock: StorefrontBlock<GalleryBlockContent> = {
      id: 'blk-gallery-1',
      type: 'gallery',
      isVisible: true,
      region: 'sections',
      sortOrder: 4,
      content: {
        images: [
          {
            caption: 'Morning Pour Over',
            imageUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400',
          },
          'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=400',
        ],
      },
    }

    const idMarkup = renderToStaticMarkup(
      createElement(GalleryBlock, {
        block: galleryBlock,
        labels: idChrome.gallery,
      }),
    )
    expect(idMarkup).toContain('Galeri Foto')
    expect(idMarkup).toContain('#FBF8F3')
    expect(idMarkup).toContain('grid-cols-2')
    expect(idMarkup).toContain('md:grid-cols-4')
    expect(idMarkup).toContain('aspect-square')
    expect(idMarkup).toContain('rounded-lg')
    expect(idMarkup).toContain('Morning Pour Over')
    expect(idMarkup).toContain('Foto galeri 2')

    const enMarkup = renderToStaticMarkup(
      createElement(GalleryBlock, {
        block: galleryBlock,
        labels: enChrome.gallery,
        locale: 'en',
      }),
    )
    expect(enMarkup).toContain('Photo Gallery')
    expect(enMarkup).toContain('Gallery photo 2')

    const emptyGalleryBlock: StorefrontBlock<GalleryBlockContent> = {
      ...galleryBlock,
      content: {},
    }
    const defaultCaptionMarkup = renderToStaticMarkup(
      createElement(GalleryBlock, {
        block: emptyGalleryBlock,
        labels: enChrome.gallery,
        locale: 'en',
      }),
    )
    expect(defaultCaptionMarkup).toContain('Atmosphere photo 1')
  })
})
