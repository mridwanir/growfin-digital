import type { TestTenantFixture } from '../fixtures/tenant-fixture'
import type { AuthSession } from '@/lib/auth/server'

import { eq, inArray } from 'drizzle-orm'
import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as deleteRouteHandler } from '@/app/api/storage/delete/route'
import { POST as uploadRouteHandler } from '@/app/api/storage/upload/route'
import { db } from '@/db'
import { organization, user } from '@/db/schema/auth'
import { products } from '@/db/schema/catalog'
import { storefrontConfigs } from '@/db/schema/storefront'
import { deleteProductStorageKeysBestEffort } from '@/features/catalog/storage-cleanup'
import { auth } from '@/lib/auth/server'
import { resetRateLimitFallbackForTests } from '@/lib/rate-limit'
import { resetRedisClientForTests } from '@/lib/redis'
import { MAX_UPLOAD_FILE_SIZE_BYTES } from '@/lib/storage/constants'

import { createMerchantSession, createUnauthenticatedSession } from '../fixtures/session-fixture'
import { createTestTenant } from '../fixtures/tenant-fixture'
import {
  cloudinaryMock,
  mockHttpError,
  mockNetworkError,
  resetCloudinaryMock,
} from './msw/handlers'
import { server } from './setup'

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const KEY_PREFIX = 'meracikweb-test'

function imageFile(bytes: Uint8Array, name = 'photo.png', type = 'image/png'): File {
  return new File([bytes as BlobPart], name, { type })
}

function uploadRequest(file: File, folder?: string, headers?: Record<string, string>) {
  const formData = new FormData()
  formData.append('file', file)
  if (folder !== undefined) {
    formData.append('folder', folder)
  }
  return new NextRequest('http://localhost:3000/api/storage/upload', {
    body: formData,
    headers,
    method: 'POST',
  })
}

function deleteRequest(payload: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/storage/delete', {
    body: JSON.stringify(payload),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
}

function ownedKey(tenantId: string, folder = 'products') {
  return `${KEY_PREFIX}/tenants/${tenantId}/${folder}/${crypto.randomUUID()}`
}

function tenantKeyPattern(tenantId: string, folder: string) {
  return new RegExp(`^${KEY_PREFIX}/tenants/${tenantId}/${folder}/[a-f0-9-]+$`)
}

describe('Storage API Seam (/api/storage)', () => {
  const merchantUserId = crypto.randomUUID()
  const otherUserId = crypto.randomUUID()
  const noTenantUserId = crypto.randomUUID()

  let tenantFixture: TestTenantFixture
  let otherTenantFixture: TestTenantFixture
  let mockMerchantSession: AuthSession
  let mockOtherMerchantSession: AuthSession
  let mockNoTenantSession: AuthSession

  beforeAll(async () => {
    tenantFixture = await createTestTenant({ userId: merchantUserId })
    otherTenantFixture = await createTestTenant({ userId: otherUserId })

    await db.insert(user).values({
      id: noTenantUserId,
      name: 'No Tenant User',
      email: `no-tenant-${noTenantUserId}@growfin.test`,
      emailVerified: true,
    })

    mockMerchantSession = createMerchantSession({
      name: 'Merchant User',
      activeOrganizationId: tenantFixture.tenantId,
      email: `${merchantUserId}@growfin.test`,
      userId: merchantUserId,
    })

    mockOtherMerchantSession = createMerchantSession({
      name: 'Other Merchant',
      activeOrganizationId: otherTenantFixture.tenantId,
      email: `${otherUserId}@growfin.test`,
      userId: otherUserId,
    })

    mockNoTenantSession = createMerchantSession({
      name: 'No Tenant User',
      email: `no-tenant-${noTenantUserId}@growfin.test`,
      userId: noTenantUserId,
    })
  })

  beforeEach(() => {
    vi.restoreAllMocks()
    resetCloudinaryMock()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
  })

  afterAll(async () => {
    await tenantFixture?.cleanup()
    await otherTenantFixture?.cleanup()
    await db.delete(user).where(inArray(user.id, [merchantUserId, otherUserId, noTenantUserId]))
  })

  describe('POST /api/storage/upload', () => {
    it('returns 401 Unauthorized when user is not authenticated', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES)))
      expect(response.status).toBe(401)
      expect(await response.json()).toEqual({ error: 'Unauthorized' })
      expect(cloudinaryMock.uploads).toHaveLength(0)
    })

    it('returns 403 Forbidden when authenticated user has no active tenant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockNoTenantSession)

      const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES)))
      expect(response.status).toBe(403)
      expect(await response.json()).toEqual({ error: 'Tenant not found or forbidden' })
      expect(cloudinaryMock.uploads).toHaveLength(0)
    })

    it('returns 400 Bad Request when no file is provided', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await uploadRouteHandler(
        new NextRequest('http://localhost:3000/api/storage/upload', {
          body: new FormData(),
          method: 'POST',
        }),
      )
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toMatch(/file.*required/i)
      expect(data.fieldErrors?.file).toBeDefined()
    })

    it('rejects non-image, SVG, GIF, and spoofed MIME types with 415 before calling Cloudinary (M3)', async () => {
      const text = (value: string) => new TextEncoder().encode(value)
      const cases: [string, Uint8Array, string][] = [
        ['malicious.txt', text('plain text data'), 'text/plain'],
        ['logo.svg', text('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml'],
        // An SVG that claims to be a PNG: the declared type must not be trusted.
        ['fake.png', text('<svg><script>alert(1)</script></svg>'), 'image/png'],
        ['anim.gif', text('GIF89a'), 'image/gif'],
        ['html.jpg', text('<html><script>1</script></html>'), 'image/jpeg'],
      ]

      for (const [name, bytes, declaredType] of cases) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const response = await uploadRouteHandler(
          uploadRequest(new File([bytes as BlobPart], name, { type: declaredType })),
        )
        expect(response.status).toBe(415)
        expect(await response.json()).toEqual({
          code: 'unsupported_type',
          error: 'Only JPEG, PNG, and WebP images are allowed',
        })
      }
      expect(cloudinaryMock.uploads).toHaveLength(0)
    })

    it('rejects files above 1 MB with 413 file_too_large before calling Cloudinary (M2)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const oversized = new Uint8Array(MAX_UPLOAD_FILE_SIZE_BYTES + 1)
      oversized.set(PNG_BYTES)
      const response = await uploadRouteHandler(
        uploadRequest(new File([oversized], 'giant.png', { type: 'image/png' })),
      )

      expect(response.status).toBe(413)
      expect(await response.json()).toEqual({
        code: 'file_too_large',
        error: 'File size exceeds the 1 MB limit',
      })
      expect(cloudinaryMock.uploads).toHaveLength(0)
    })

    it('refuses a request whose declared body is far above the limit before buffering it (M2)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const request = uploadRequest(imageFile(PNG_BYTES), undefined, {
        'content-length': String(5 * 1024 * 1024),
      })
      const formDataSpy = vi.spyOn(request, 'formData')
      const response = await uploadRouteHandler(request)

      expect(response.status).toBe(413)
      expect(formDataSpy).not.toHaveBeenCalled()
    })

    it('accepts a file of exactly 1 MB', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const exact = new Uint8Array(MAX_UPLOAD_FILE_SIZE_BYTES)
      exact.set(JPEG_BYTES)
      const response = await uploadRouteHandler(
        uploadRequest(new File([exact], 'exact.jpg', { type: 'image/jpeg' })),
      )

      expect(response.status).toBe(201)
      expect(cloudinaryMock.uploads).toHaveLength(1)
    })

    it('returns 400 with fieldErrors when folder contains invalid characters or exceeds 64 chars', async () => {
      for (const badFolder of ['../escape', 'nested/path', 'bad folder!', 'a'.repeat(65)]) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES), badFolder))
        expect(response.status).toBe(400)
        const data = await response.json()
        expect(data.error).toBeDefined()
        expect(data.fieldErrors.folder).toBeDefined()
      }
      expect(cloudinaryMock.uploads).toHaveLength(0)
    })

    it('defaults folder to media when folder is omitted or empty whitespace', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES), '   '))
      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.key).toMatch(tenantKeyPattern(tenantFixture.tenantId, 'media'))
    })

    it('sends a signed, tenant-scoped upload and returns a f_auto/q_auto delivery URL (M14, M4)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES), 'hero'))
      expect(response.status).toBe(201)
      const data = await response.json()

      expect(data.key).toMatch(tenantKeyPattern(tenantFixture.tenantId, 'hero'))
      expect(data.publicId).toBe(data.key)
      expect(data.contentType).toBe('image/png')
      expect(data.url).toBe(
        `https://res.cloudinary.com/test-cloud/image/upload/f_auto/q_auto/v1700000000/${data.key}.png`,
      )

      // The mock handler already rejected any request with a bad signature.
      expect(cloudinaryMock.uploads).toHaveLength(1)
      const [upload] = cloudinaryMock.uploads
      expect(upload.cloudName).toBe('test-cloud')
      expect(upload.publicId).toBe(data.key)
      expect(upload.fields).toMatchObject({
        allowed_formats: 'jpg,png,webp',
        api_key: 'test_cloudinary_key',
        overwrite: 'false',
        unique_filename: 'false',
      })
      expect(upload.fields.signature).toMatch(/^[a-f0-9]{40}$/)
      expect(JSON.stringify(data)).not.toContain('test_cloudinary_secret')
    })

    it('records the detected type, not the declared one', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await uploadRouteHandler(
        uploadRequest(new File([JPEG_BYTES], 'photo.png', { type: 'image/png' })),
      )
      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.contentType).toBe('image/jpeg')
      expect(data.url).toMatch(/\.jpg$/)
    })

    it('returns 503 media_not_configured without Cloudinary credentials (M8)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      vi.stubEnv('CLOUDINARY_CLOUD_NAME', '')
      vi.stubEnv('CLOUDINARY_API_KEY', '')
      vi.stubEnv('CLOUDINARY_API_SECRET', '')

      const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES)))
      expect(response.status).toBe(503)
      expect(await response.json()).toEqual({
        code: 'media_not_configured',
        error: 'Media storage is not configured',
      })
      expect(cloudinaryMock.uploads).toHaveLength(0)
    })

    it('returns 502 upload_failed without upstream detail when Cloudinary fails, and never retries the upload (M13)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      let calls = 0
      server.use(
        http.post(/api\.cloudinary\.com\/v1_1\/[^/]+\/image\/upload$/, () => {
          calls += 1
          return HttpResponse.json(
            { error: { message: 'secret internal detail' } },
            { status: 500 },
          )
        }),
      )

      const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES)))
      expect(response.status).toBe(502)
      const text = await response.text()
      expect(JSON.parse(text)).toEqual({
        code: 'upload_failed',
        error: 'Failed to upload media asset',
      })
      expect(text).not.toContain('secret internal detail')
      expect(calls).toBe(1)
    })

    it('returns 502 upload_failed on a network error (M13)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      server.use(mockNetworkError(/api\.cloudinary\.com\/v1_1\/[^/]+\/image\/upload$/, 'post'))

      const response = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES)))
      expect(response.status).toBe(502)
      expect((await response.json()).code).toBe('upload_failed')
    })
  })

  describe('POST /api/storage/delete', () => {
    it('returns 401 Unauthorized when user is not authenticated', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      const response = await deleteRouteHandler(deleteRequest({ key: 'meracikweb-test/x' }))
      expect(response.status).toBe(401)
      expect(await response.json()).toEqual({ error: 'Unauthorized' })
    })

    it('returns 403 Forbidden when authenticated user has no active tenant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockNoTenantSession)

      const response = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId) }),
      )
      expect(response.status).toBe(403)
      expect(await response.json()).toEqual({ error: 'Tenant not found or forbidden' })
      expect(cloudinaryMock.destroys).toHaveLength(0)
    })

    it('returns 400 when request body is malformed JSON', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await deleteRouteHandler(
        new NextRequest('http://localhost:3000/api/storage/delete', {
          body: '{invalid-json',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: 'Invalid JSON request body' })
    })

    it('returns 400 with fieldErrors when unexpected extra keys are passed', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId), extraField: 'unexpected' }),
      )
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBeDefined()
      expect(data.fieldErrors).toBeDefined()
    })

    it('returns 400 Bad Request when key or public_id is missing', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await deleteRouteHandler(deleteRequest({}))
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toMatch(/key.*required/i)
      expect(data.fieldErrors).toBeDefined()
    })

    it('returns 400 Bad Request when key contains traversal characters', async () => {
      for (const key of ['../system/secret.key', 'a/%2e%2e/b', 'a\\b']) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const response = await deleteRouteHandler(deleteRequest({ key }))
        expect(response.status).toBe(400)
        expect((await response.json()).error).toMatch(/invalid.*key/i)
      }
      expect(cloudinaryMock.destroys).toHaveLength(0)
    })

    it('returns 403 forbidden and skips destroy for another website, legacy S3 keys, and unscoped ids (M6)', async () => {
      const foreign = [
        ownedKey(otherTenantFixture.tenantId),
        `uploads/${tenantFixture.tenantId}/products/legacy-s3.jpg`,
        'meracikweb-test/products/unscoped',
        `other-prefix/tenants/${tenantFixture.tenantId}/products/wrong-prefix`,
      ]
      for (const key of foreign) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const response = await deleteRouteHandler(deleteRequest({ key }))
        expect(response.status).toBe(403)
        expect(await response.json()).toEqual({ code: 'forbidden', error: 'Forbidden' })
      }
      expect(cloudinaryMock.destroys).toHaveLength(0)
    })

    it('destroys an unreferenced asset with invalidate and returns success with the key', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const key = ownedKey(tenantFixture.tenantId)
      cloudinaryMock.store.add(key)

      const response = await deleteRouteHandler(deleteRequest({ key }))
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ key, success: true })

      expect(cloudinaryMock.destroys).toHaveLength(1)
      expect(cloudinaryMock.destroys[0].publicId).toBe(key)
      expect(cloudinaryMock.destroys[0].fields.invalidate).toBe('true')
      expect(cloudinaryMock.store.has(key)).toBe(false)
    })

    it('treats an asset that Cloudinary no longer has as already deleted', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const response = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId) }),
      )
      expect(response.status).toBe(200)
      expect(cloudinaryMock.destroys).toHaveLength(1)
    })

    it('accepts legacy public_id or storageKey payload fields', async () => {
      const key = ownedKey(tenantFixture.tenantId)
      for (const field of ['public_id', 'storageKey']) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const response = await deleteRouteHandler(deleteRequest({ [field]: key }))
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ key, success: true })
      }
    })

    it('returns 409 asset_in_use while a product, archived product, logo, or storefront block references the asset (M11)', async () => {
      const tenantId = tenantFixture.tenantId
      const urlFor = (key: string) =>
        `https://res.cloudinary.com/test-cloud/image/upload/f_auto/q_auto/v1/${key}.jpg`
      const primaryKey = ownedKey(tenantId)
      const galleryKey = ownedKey(tenantId)
      const logoKey = ownedKey(tenantId)
      const publishedKey = ownedKey(tenantId)
      const draftKey = ownedKey(tenantId)

      const productRows = await db
        .insert(products)
        .values([
          {
            name: 'Active product',
            basePrice: 1000,
            imageStorageKey: primaryKey,
            imageUrl: urlFor(primaryKey),
            organizationId: tenantId,
            status: 'active',
          },
          {
            name: 'Archived product',
            basePrice: 1000,
            imageGallery: [urlFor(galleryKey)],
            organizationId: tenantId,
            status: 'archived',
          },
        ])
        .returning({ id: products.id })
      const [originalOrg] = await db
        .select({ logo: organization.logo })
        .from(organization)
        .where(eq(organization.id, tenantId))
      await db
        .update(organization)
        .set({ logo: urlFor(logoKey) })
        .where(eq(organization.id, tenantId))
      const publishedBlocks = tenantFixture.publishedConfig.blocks
      const draftBlocks = tenantFixture.draftConfig.blocks
      await db
        .update(storefrontConfigs)
        .set({ blocks: [{ heroImageUrl: urlFor(publishedKey) }] as never })
        .where(eq(storefrontConfigs.id, tenantFixture.publishedConfig.id))
      await db
        .update(storefrontConfigs)
        .set({ blocks: [{ heroImageUrl: urlFor(draftKey) }] as never })
        .where(eq(storefrontConfigs.id, tenantFixture.draftConfig.id))

      try {
        for (const key of [primaryKey, galleryKey, logoKey, publishedKey, draftKey]) {
          cloudinaryMock.store.add(key)
          vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
          const response = await deleteRouteHandler(deleteRequest({ key }))
          expect(response.status).toBe(409)
          expect(await response.json()).toEqual({
            code: 'asset_in_use',
            error: 'Media asset is still in use',
          })
        }
        expect(cloudinaryMock.destroys).toHaveLength(0)

        // Once the reference is gone the same asset can be deleted.
        await db.delete(products).where(
          inArray(
            products.id,
            productRows.map(row => row.id),
          ),
        )
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const released = await deleteRouteHandler(deleteRequest({ key: primaryKey }))
        expect(released.status).toBe(200)
      } finally {
        await db.delete(products).where(
          inArray(
            products.id,
            productRows.map(row => row.id),
          ),
        )
        await db
          .update(organization)
          .set({ logo: originalOrg?.logo ?? null })
          .where(eq(organization.id, tenantId))
        await db
          .update(storefrontConfigs)
          .set({ blocks: publishedBlocks })
          .where(eq(storefrontConfigs.id, tenantFixture.publishedConfig.id))
        await db
          .update(storefrontConfigs)
          .set({ blocks: draftBlocks })
          .where(eq(storefrontConfigs.id, tenantFixture.draftConfig.id))
      }
    })

    it('does not treat another website’s reference as in use', async () => {
      const key = ownedKey(tenantFixture.tenantId)
      const [foreignProduct] = await db
        .insert(products)
        .values({
          name: 'Other website product',
          basePrice: 1000,
          imageStorageKey: key,
          organizationId: otherTenantFixture.tenantId,
        })
        .returning({ id: products.id })

      try {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const response = await deleteRouteHandler(deleteRequest({ key }))
        expect(response.status).toBe(200)
      } finally {
        await db.delete(products).where(eq(products.id, foreignProduct.id))
      }
    })

    it('returns 502 without upstream detail when Cloudinary fails to destroy', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      server.use(
        mockHttpError(
          /api\.cloudinary\.com\/v1_1\/[^/]+\/image\/destroy$/,
          401,
          { error: { message: 'Invalid Signature secret detail' } },
          'post',
        ),
      )

      const response = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId) }),
      )
      expect(response.status).toBe(502)
      const text = await response.text()
      expect(text).not.toContain('secret detail')
      expect(JSON.parse(text).code).toBe('upload_failed')
    })

    it('returns 503 media_not_configured and never reaches Cloudinary without credentials (M8)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      vi.stubEnv('CLOUDINARY_CLOUD_NAME', '')
      vi.stubEnv('CLOUDINARY_API_KEY', '')
      vi.stubEnv('CLOUDINARY_API_SECRET', '')

      const response = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId) }),
      )
      expect(response.status).toBe(503)
      expect((await response.json()).code).toBe('media_not_configured')
      expect(cloudinaryMock.destroys).toHaveLength(0)
    })
  })

  describe('end-to-end media lifecycle', () => {
    it('uploads an image, refuses a cross-website delete, then deletes it from the owner website', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(mockMerchantSession)

      const uploadResponse = await uploadRouteHandler(
        uploadRequest(imageFile(PNG_BYTES, 'product-photo.png'), 'products'),
      )
      expect(uploadResponse.status).toBe(201)
      const uploadResult = await uploadResponse.json()
      expect(uploadResult.key).toMatch(tenantKeyPattern(tenantFixture.tenantId, 'products'))
      expect(cloudinaryMock.store.has(uploadResult.key)).toBe(true)

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockOtherMerchantSession)
      const crossTenant = await deleteRouteHandler(deleteRequest({ key: uploadResult.key }))
      expect(crossTenant.status).toBe(403)
      expect(cloudinaryMock.store.has(uploadResult.key)).toBe(true)

      const deleteResponse = await deleteRouteHandler(deleteRequest({ key: uploadResult.key }))
      expect(deleteResponse.status).toBe(200)
      expect(await deleteResponse.json()).toEqual({ key: uploadResult.key, success: true })
      expect(cloudinaryMock.store.has(uploadResult.key)).toBe(false)
    })
  })

  describe('catalog storage cleanup (M5, M11)', () => {
    it('destroys a replaced asset that nothing references, and keeps one a product still uses (M5)', async () => {
      const tenantId = tenantFixture.tenantId
      const oldKey = ownedKey(tenantId)
      const sharedKey = ownedKey(tenantId)
      cloudinaryMock.store.add(oldKey)
      cloudinaryMock.store.add(sharedKey)
      const [shared] = await db
        .insert(products)
        .values({
          name: 'Shared photo product',
          basePrice: 1000,
          imageStorageKey: sharedKey,
          organizationId: tenantId,
          status: 'archived',
        })
        .returning({ id: products.id })

      try {
        await deleteProductStorageKeysBestEffort(tenantId, [oldKey, sharedKey])

        expect(cloudinaryMock.destroys.map(call => call.publicId)).toEqual([oldKey])
        expect(cloudinaryMock.store.has(oldKey)).toBe(false)
        expect(cloudinaryMock.store.has(sharedKey)).toBe(true)
      } finally {
        await db.delete(products).where(eq(products.id, shared.id))
      }
    })

    it('never destroys ids from another website or the legacy S3 namespace', async () => {
      await deleteProductStorageKeysBestEffort(tenantFixture.tenantId, [
        ownedKey(otherTenantFixture.tenantId),
        `uploads/${tenantFixture.tenantId}/products/legacy.jpg`,
      ])

      expect(cloudinaryMock.destroys).toHaveLength(0)
    })
  })

  describe('distributed rate limiting (30 req / 60s per Tenant)', () => {
    const UPSTASH_URL = 'https://mock-storage-redis.upstash.io'
    const UPSTASH_TOKEN = 'mock-storage-token'

    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)
    })

    it('enforces 30 req / 60s across upload and delete before buffering multipart formData, and fails open on Redis outage (M9)', async () => {
      const counters = new Map<string, number>()
      server.use(
        http.post(`${UPSTASH_URL}/pipeline`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(`Bearer ${UPSTASH_TOKEN}`)
          const commands = (await request.json()) as Array<Array<string | number>>
          const results = commands.map(cmd => {
            const key = String(cmd[3] ?? 'default')
            const limit = Number(cmd[5] ?? 30)
            const next = (counters.get(key) ?? 0) + 1
            counters.set(key, next)
            return { result: [limit - next, limit] }
          })
          return HttpResponse.json(results)
        }),
      )

      for (let i = 0; i < 29; i++) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const res = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES)))
        expect(res.status).toBe(201)
      }

      // 30th request via delete shares the 30 req / 60s tenant quota
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const delete30 = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId) }),
      )
      expect(delete30.status).toBe(200)

      // 31st upload request is throttled BEFORE request.formData()
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const blockedUploadReq = uploadRequest(imageFile(PNG_BYTES, 'blocked.png'))
      const formDataSpy = vi.spyOn(blockedUploadReq, 'formData')
      const blockedUploadRes = await uploadRouteHandler(blockedUploadReq)
      expect(blockedUploadRes.status).toBe(429)
      expect(Number(blockedUploadRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
      expect(await blockedUploadRes.json()).toEqual({ error: 'Too Many Requests' })
      expect(formDataSpy).not.toHaveBeenCalled()

      // 32nd delete request is also throttled
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const blockedDeleteRes = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId) }),
      )
      expect(blockedDeleteRes.status).toBe(429)
      expect(Number(blockedDeleteRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)

      // Fail open on Redis 500 for upload and timeout for delete
      server.use(
        http.post(`${UPSTASH_URL}/*`, () =>
          HttpResponse.json({ error: 'Redis 500' }, { status: 500 }),
        ),
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const upload500Res = await uploadRouteHandler(uploadRequest(imageFile(PNG_BYTES, 'open.png')))
      expect(upload500Res.status).toBe(201)

      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          await delay(1_250)
          return HttpResponse.json([{ result: [29, 30] }])
        }),
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const deleteTimeoutRes = await deleteRouteHandler(
        deleteRequest({ key: ownedKey(tenantFixture.tenantId) }),
      )
      expect(deleteTimeoutRes.status).toBe(200)
    })
  })
})
