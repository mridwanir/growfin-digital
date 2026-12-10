import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { deleteMediaAsset } from '@/lib/storage'

import {
  collectRemovedProductStorageKeys,
  deleteProductStorageKeysBestEffort,
  extractManagedProductStorageKeys,
} from './storage-cleanup'

vi.mock('server-only', () => ({}))

// The reference check is exercised against a real database in tests/integration/storage.spec.ts.
vi.mock('@/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    }),
  },
}))

// The reference check is exercised against a real database in tests/integration/storage.spec.ts.
vi.mock('@/features/auth/server', () => ({ tenants: {} }))

vi.mock('@/lib/storage', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/storage')>()),
  deleteMediaAsset: vi.fn(async (key: string) => ({ key, success: true as const })),
}))

const TENANT_A = '11111111-1111-4111-8111-111111111111'
const TENANT_B = '22222222-2222-4222-8222-222222222222'
const PREFIX = 'meracikweb-test'

const keyFor = (tenantId: string, name: string) => `${PREFIX}/tenants/${tenantId}/products/${name}`
const urlFor = (key: string, extension = 'webp') =>
  `https://res.cloudinary.com/test-cloud/image/upload/f_auto/q_auto/v1/${key}.${extension}`

describe('Catalog storage-cleanup helpers', () => {
  beforeEach(() => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'test-cloud')
    vi.stubEnv('CLOUDINARY_API_KEY', 'test_cloudinary_key')
    vi.stubEnv('CLOUDINARY_API_SECRET', 'test_cloudinary_secret')
    vi.stubEnv('CLOUDINARY_UPLOAD_PREFIX', PREFIX)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.mocked(deleteMediaAsset).mockClear()
  })

  it('extracts only tenant-scoped managed ids and ignores external, other-cloud, traversal, and cross-tenant URLs (M12)', () => {
    const main = keyFor(TENANT_A, 'main')
    const gallery = keyFor(TENANT_A, 'gallery-1')
    const foreign = keyFor(TENANT_B, 'stolen')

    const keys = extractManagedProductStorageKeys(TENANT_A, {
      imageStorageKey: `${PREFIX}/tenants/${TENANT_A}/products/../escape`,
      imageUrl: urlFor(main),
      imageGallery: [
        urlFor(gallery, 'jpg'),
        urlFor(main),
        urlFor(foreign),
        `https://res.cloudinary.com/other-cloud/image/upload/v1/${keyFor(TENANT_A, 'wrong-cloud')}.jpg`,
        'https://images.unsplash.com/photo-123.jpg',
        `https://res.cloudinary.com/test-cloud/image/upload/v1/${PREFIX}/tenants/${TENANT_A}/%2e%2e/secret.jpg`,
        `https://s3.example.com/bucket/uploads/${TENANT_A}/products/legacy.jpg`,
      ],
    })

    expect(keys).toEqual([main, gallery])
  })

  it('uses the stored public id for the primary photo', () => {
    const main = keyFor(TENANT_A, 'primary')
    expect(extractManagedProductStorageKeys(TENANT_A, { imageStorageKey: main })).toEqual([main])
    expect(
      extractManagedProductStorageKeys(TENANT_A, { imageStorageKey: keyFor(TENANT_B, 'x') }),
    ).toEqual([])
  })

  it('collects only ids removed between before and after snapshots', () => {
    const kept = keyFor(TENANT_A, 'kept')
    const removedPrimary = keyFor(TENANT_A, 'removed-primary')
    const removedGallery = keyFor(TENANT_A, 'removed-gallery')

    const removed = collectRemovedProductStorageKeys(
      TENANT_A,
      {
        imageGallery: [urlFor(kept), urlFor(removedGallery)],
        imageStorageKey: removedPrimary,
        imageUrl: urlFor(removedPrimary),
      },
      { imageGallery: [], imageStorageKey: kept, imageUrl: urlFor(kept) },
    )

    expect(removed).toEqual([removedPrimary, removedGallery])
  })

  it('deletes only valid tenant-scoped ids best-effort and never throws on provider errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const first = keyFor(TENANT_A, 'a')
    const second = keyFor(TENANT_A, 'b')
    vi.mocked(deleteMediaAsset)
      .mockResolvedValueOnce({ key: first, success: true })
      .mockRejectedValueOnce(new Error('provider failure'))

    await expect(
      deleteProductStorageKeysBestEffort(TENANT_A, [
        first,
        second,
        keyFor(TENANT_B, 'c'),
        `${PREFIX}/tenants/${TENANT_A}/products/../bad`,
        `uploads/${TENANT_A}/products/legacy.jpg`,
      ]),
    ).resolves.toBeUndefined()

    expect(deleteMediaAsset).toHaveBeenCalledTimes(2)
    expect(vi.mocked(deleteMediaAsset).mock.calls.map(([key]) => key)).toEqual([first, second])
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
  })

  it('skips deletion entirely when Cloudinary is not configured (M8)', async () => {
    vi.stubEnv('CLOUDINARY_API_SECRET', '')

    await deleteProductStorageKeysBestEffort(TENANT_A, [keyFor(TENANT_A, 'a')])

    expect(deleteMediaAsset).not.toHaveBeenCalled()
  })
})
