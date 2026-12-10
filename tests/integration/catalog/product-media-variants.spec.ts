import type { DeleteObjectCommand } from '@aws-sdk/client-s3'

import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { S3Client } from '@aws-sdk/client-s3'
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

const ENDPOINT = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/+$/, '') || 'https://s3.test.example'
const BUCKET = process.env.AWS_BUCKET_NAME || 'growfin-media'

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

describe('Product media swapping, deferred S3 cleanup, and atomic variant replacement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieStore.get.mockImplementation((name: string) =>
      name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
    )
  })

  it('swaps primary photo and deletes only removed managed S3 keys after updateProductAction commits', async () => {
    const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)

    try {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: tenantFixture.tenantId,
          userId: merchantUserId,
        }),
      )

      const primaryOldKey = `uploads/${tenantFixture.tenantId}/products/old-primary.webp`
      const gallery1Key = `uploads/${tenantFixture.tenantId}/products/gallery-1.webp`
      const gallery2Key = `uploads/${tenantFixture.tenantId}/products/gallery-2.webp`
      const externalUrl = 'https://images.unsplash.com/photo-coffee.jpg'

      const created = await createProductAction({
        name: 'Signature Pour Over',
        basePrice: 38000,
        imageStorageKey: primaryOldKey,
        imageUrl: `${ENDPOINT}/${BUCKET}/${primaryOldKey}`,
        status: 'active',
        imageGallery: [
          `${ENDPOINT}/${BUCKET}/${gallery1Key}`,
          `${ENDPOINT}/${BUCKET}/${gallery2Key}`,
          externalUrl,
        ],
      })

      expect(created.data).toBeDefined()
      if (created.data === undefined) return

      // Swap gallery-1 into primary (imageStorageKey: null as produced by MediaGalleryField for saved gallery items)
      // and keep all photos -> zero S3 deletions
      const swappedWithoutDelete = await updateProductAction({
        imageStorageKey: null,
        imageUrl: `${ENDPOINT}/${BUCKET}/${gallery1Key}`,
        productId: created.data.id,
        imageGallery: [
          `${ENDPOINT}/${BUCKET}/${primaryOldKey}`,
          `${ENDPOINT}/${BUCKET}/${gallery2Key}`,
          externalUrl,
        ],
      })

      expect(swappedWithoutDelete.data).toBeDefined()
      expect(sendSpy).not.toHaveBeenCalled()

      // Now remove old-primary and keep gallery-1 (primary), gallery-2, and externalUrl -> deletes ONLY old-primary
      const removedOldPrimary = await updateProductAction({
        imageGallery: [`${ENDPOINT}/${BUCKET}/${gallery2Key}`, externalUrl],
        imageStorageKey: null,
        imageUrl: `${ENDPOINT}/${BUCKET}/${gallery1Key}`,
        productId: created.data.id,
      })

      expect(removedOldPrimary.data).toBeDefined()
      if (removedOldPrimary.data === undefined) return
      expect(removedOldPrimary.data.imageUrl).toBe(`${ENDPOINT}/${BUCKET}/${gallery1Key}`)
      expect(removedOldPrimary.data.imageGallery).toEqual([
        `${ENDPOINT}/${BUCKET}/${gallery2Key}`,
        externalUrl,
      ])

      expect(sendSpy).toHaveBeenCalledTimes(1)
      expect((sendSpy.mock.calls[0]?.[0] as DeleteObjectCommand).input.Key).toBe(primaryOldKey)
    } finally {
      sendSpy.mockRestore()
    }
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
