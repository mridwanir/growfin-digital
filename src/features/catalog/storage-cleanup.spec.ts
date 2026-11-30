import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  collectRemovedProductStorageKeys,
  deleteProductStorageKeysBestEffort,
  extractManagedProductStorageKeys,
} from './storage-cleanup'

vi.mock('server-only', () => ({}))

const TENANT_A = '11111111-1111-4111-8111-111111111111'
const TENANT_B = '22222222-2222-4222-8222-222222222222'
const ENDPOINT = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/+$/, '') || 'https://s3.test.example'
const BUCKET = process.env.AWS_BUCKET_NAME || 'growfin-media'

describe('Catalog storage-cleanup helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('extracts only tenant-scoped managed keys and ignores external, traversal, and cross-tenant keys', () => {
    const validKey1 = `uploads/${TENANT_A}/products/main.webp`
    const validKey2 = `uploads/${TENANT_A}/products/gallery-1.jpg`
    const foreignKey = `uploads/${TENANT_B}/products/stolen.jpg`

    const keys = extractManagedProductStorageKeys(TENANT_A, {
      imageStorageKey: `uploads/${TENANT_A}/products/../escape.jpg`,
      imageUrl: `${ENDPOINT}/${BUCKET}/${validKey1}`,
      imageGallery: [
        `${ENDPOINT}/${BUCKET}/${validKey2}`,
        `${ENDPOINT}/${BUCKET}/${validKey1}`,
        `${ENDPOINT}/${BUCKET}/${foreignKey}`,
        `${ENDPOINT}/other-bucket/uploads/${TENANT_A}/products/wrong-bucket.jpg`,
        'https://images.unsplash.com/photo-123.jpg',
        `${ENDPOINT}/${BUCKET}/uploads/${TENANT_A}/products/%2e%2e/secret.jpg`,
      ],
    })

    expect(keys).toEqual([validKey1, validKey2])
  })

  it('collects only keys removed between before and after snapshots', () => {
    const keptKey = `uploads/${TENANT_A}/products/kept.jpg`
    const removedPrimary = `uploads/${TENANT_A}/products/removed-primary.jpg`
    const removedGallery = `uploads/${TENANT_A}/products/removed-gallery.jpg`

    const removed = collectRemovedProductStorageKeys(
      TENANT_A,
      {
        imageStorageKey: removedPrimary,
        imageUrl: `${ENDPOINT}/${BUCKET}/${removedPrimary}`,
        imageGallery: [
          `${ENDPOINT}/${BUCKET}/${keptKey}`,
          `${ENDPOINT}/${BUCKET}/${removedGallery}`,
        ],
      },
      {
        imageGallery: [],
        imageStorageKey: keptKey,
        imageUrl: `${ENDPOINT}/${BUCKET}/${keptKey}`,
      },
    )

    expect(removed).toEqual([removedPrimary, removedGallery])
  })

  it('deletes only valid tenant-scoped keys best-effort and never throws on S3 errors', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const validKey1 = `uploads/${TENANT_A}/products/a.jpg`
    const validKey2 = `uploads/${TENANT_A}/products/b.jpg`
    const foreignKey = `uploads/${TENANT_B}/products/c.jpg`

    const sendSpy = vi
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error('S3 network failure'))

    await expect(
      deleteProductStorageKeysBestEffort(TENANT_A, [
        validKey1,
        validKey2,
        foreignKey,
        `uploads/${TENANT_A}/products/../bad.jpg`,
      ]),
    ).resolves.toBeUndefined()

    expect(sendSpy).toHaveBeenCalledTimes(2)
    expect(sendSpy.mock.calls[0]?.[0]).toBeInstanceOf(DeleteObjectCommand)
    expect((sendSpy.mock.calls[0]?.[0] as DeleteObjectCommand).input.Key).toBe(validKey1)
    expect((sendSpy.mock.calls[1]?.[0] as DeleteObjectCommand).input.Key).toBe(validKey2)
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
  })
})
