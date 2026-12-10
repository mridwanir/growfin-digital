import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { asc, eq } from 'drizzle-orm'
import crypto from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { productVariants, variantOptions } from '@/db/schema/catalog'
import { createProductAction, getProductById, updateProductAction } from '@/features/catalog/server'
import { auth } from '@/lib/auth/server'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'
import { cloudinaryMock, resetCloudinaryMock } from '../msw/handlers'

const mockCookieStore = {
  delete: vi.fn(),
  get: vi.fn((name: string) => (name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined)),
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME ?? 'test-cloud'
const UPLOAD_PREFIX = process.env.CLOUDINARY_UPLOAD_PREFIX ?? 'meracikweb'

/**
 * Cloudinary `public_id` of a tenant product asset: `<prefix>/tenants/<id>/products/<name>`.
 */
function assetKey(tenantId: string, name: string): string {
  return `${UPLOAD_PREFIX}/tenants/${tenantId}/products/${name}`
}

/**
 * Delivery URL the adapter stores for a managed asset.
 */
function assetUrl(key: string): string {
  return `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/f_auto/q_auto/v1/${key}.webp`
}

const merchantUserId = crypto.randomUUID()
let tenantFixture: TestTenantFixture

beforeAll(async () => {
  tenantFixture = await createTestTenant({
    name: 'Media & Variants Test Store',
    packageTier: 'pro_advanced',
    status: 'published',
    userId: merchantUserId,
  })
})

afterAll(async () => {
  await tenantFixture?.cleanup()
  await db.delete(user).where(eq(user.id, merchantUserId))
})

describe('Product media swapping, deferred storage cleanup, and atomic variant replacement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetCloudinaryMock()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('swaps primary photo and deletes only removed managed storage keys after updateProductAction commits', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({
        activeOrganizationId: tenantFixture.tenantId,
        userId: merchantUserId,
      }),
    )

    const primaryOldKey = assetKey(tenantFixture.tenantId, 'old-primary')
    const gallery1Key = assetKey(tenantFixture.tenantId, 'gallery-1')
    const gallery2Key = assetKey(tenantFixture.tenantId, 'gallery-2')
    const externalUrl = 'https://images.unsplash.com/photo-coffee.jpg'

    const created = await createProductAction({
      name: 'Signature Pour Over',
      basePrice: 38000,
      imageGallery: [assetUrl(gallery1Key), assetUrl(gallery2Key), externalUrl],
      imageStorageKey: primaryOldKey,
      imageUrl: assetUrl(primaryOldKey),
      status: 'active',
    })

    expect(created.data).toBeDefined()
    if (created.data === undefined) return

    // Swap gallery-1 into primary (imageStorageKey: null as produced by MediaGalleryField for saved gallery items)
    // and keep all photos -> zero deletions
    const swappedWithoutDelete = await updateProductAction({
      imageGallery: [assetUrl(primaryOldKey), assetUrl(gallery2Key), externalUrl],
      imageStorageKey: null,
      imageUrl: assetUrl(gallery1Key),
      productId: created.data.id,
    })

    expect(swappedWithoutDelete.data).toBeDefined()
    expect(cloudinaryMock.destroys).toHaveLength(0)

    // Now remove old-primary and keep gallery-1 (primary), gallery-2, and externalUrl -> deletes ONLY old-primary
    const removedOldPrimary = await updateProductAction({
      imageGallery: [assetUrl(gallery2Key), externalUrl],
      imageStorageKey: null,
      imageUrl: assetUrl(gallery1Key),
      productId: created.data.id,
    })

    expect(removedOldPrimary.data).toBeDefined()
    if (removedOldPrimary.data === undefined) return
    expect(removedOldPrimary.data.imageUrl).toBe(assetUrl(gallery1Key))
    expect(removedOldPrimary.data.imageGallery).toEqual([assetUrl(gallery2Key), externalUrl])

    expect(cloudinaryMock.destroys).toHaveLength(1)
    expect(cloudinaryMock.destroys[0]?.publicId).toBe(primaryOldKey)
  })

  it('replaces variant groups and negative/zero/positive priceModifier options atomically inside db.transaction', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({
        activeOrganizationId: tenantFixture.tenantId,
        userId: merchantUserId,
      }),
    )

    const created = await createProductAction({
      name: 'Artisan Matcha',
      basePrice: 32000,
      status: 'active',
      variants: [
        {
          name: 'Size',
          required: true,
          options: [
            { label: 'Regular', priceModifier: 0, sortOrder: 0 },
            { label: 'Large', priceModifier: 6000, sortOrder: 1 },
          ],
        },
        {
          name: 'Ice Level',
          options: [{ label: 'Less Ice', priceModifier: 0, sortOrder: 0 }],
          required: false,
        },
      ],
    })

    expect(created.data).toBeDefined()
    if (created.data === undefined) return

    const oldVariantIds = created.data.variants.map(v => v.id)
    expect(oldVariantIds).toHaveLength(2)

    // Invalid update (missing categoryId) rolls back variants atomically
    const failedUpdate = await updateProductAction({
      categoryId: crypto.randomUUID(),
      productId: created.data.id,
      variants: [
        {
          name: 'Should Roll Back',
          options: [{ label: 'Only', priceModifier: 1000, sortOrder: 0 }],
          required: false,
        },
      ],
    })
    expect(failedUpdate.data).toBeUndefined()
    expect(failedUpdate.validationErrors?.fieldErrors?.categoryId).toEqual([
      'Category does not exist',
    ])
    const afterRollback = await getProductById(
      tenantFixture.tenantId,
      merchantUserId,
      created.data.id,
    )
    expect(afterRollback?.variants.map(v => v.id)).toEqual(oldVariantIds)

    // Replace variants with negative, zero, and positive integer priceModifier options
    const replaced = await updateProductAction({
      productId: created.data.id,
      variants: [
        {
          name: 'Cup Size',
          required: true,
          options: [
            { label: 'Small', priceModifier: -5000, sortOrder: 0 },
            { label: 'Regular', priceModifier: 0, sortOrder: 1 },
            { label: 'Large', priceModifier: 5000, sortOrder: 2 },
          ],
        },
        {
          name: 'Milk',
          options: [{ label: 'Oat Milk', priceModifier: 8000, sortOrder: 0 }],
          required: false,
        },
      ],
    })

    expect(replaced.data).toBeDefined()
    if (replaced.data === undefined) return

    expect(replaced.data.variants).toHaveLength(2)
    expect(replaced.data.variants[0]).toMatchObject({
      name: 'Cup Size',
      required: true,
      options: [
        { label: 'Small', priceModifier: -5000, sortOrder: 0 },
        { label: 'Regular', priceModifier: 0, sortOrder: 1 },
        { label: 'Large', priceModifier: 5000, sortOrder: 2 },
      ],
    })
    expect(replaced.data.variants[1]).toMatchObject({
      name: 'Milk',
      options: [{ label: 'Oat Milk', priceModifier: 8000, sortOrder: 0 }],
      required: false,
    })

    // A5 (v1.1.0): old variant rows are archived, never deleted; only new rows are active.
    const dbVariants = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, created.data.id))
    expect(dbVariants).toHaveLength(oldVariantIds.length + 2)
    const archivedIds = dbVariants.filter(v => v.archivedAt !== null).map(v => v.id)
    expect(archivedIds.toSorted()).toEqual(oldVariantIds.toSorted())
    expect(dbVariants.filter(v => v.archivedAt === null)).toHaveLength(2)

    const cupOptions = await db
      .select()
      .from(variantOptions)
      .where(eq(variantOptions.variantId, replaced.data.variants[0].id))
      .orderBy(asc(variantOptions.sortOrder))
    expect(cupOptions.map(o => ({ label: o.label, priceModifier: o.priceModifier }))).toEqual([
      { label: 'Small', priceModifier: -5000 },
      { label: 'Regular', priceModifier: 0 },
      { label: 'Large', priceModifier: 5000 },
    ])

    // Clearing all variants via variants: [] archives every variant row, none stay active
    const cleared = await updateProductAction({ productId: created.data.id, variants: [] })
    expect(cleared.data).toBeDefined()
    if (cleared.data === undefined) return
    expect(cleared.data.variants).toEqual([])

    const remainingDbVariants = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, created.data.id))
    expect(remainingDbVariants).toHaveLength(oldVariantIds.length + 2)
    expect(remainingDbVariants.every(v => v.archivedAt !== null)).toBe(true)
  })
})
