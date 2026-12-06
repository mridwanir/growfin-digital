import type { TestTenantFixture } from '../fixtures/tenant-fixture'
import type { AuthSession } from '@/lib/auth/server'

import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { inArray } from 'drizzle-orm'
import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as deleteRouteHandler } from '@/app/api/storage/delete/route'
import { POST as uploadRouteHandler } from '@/app/api/storage/upload/route'
import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { auth } from '@/lib/auth/server'
import { resetRateLimitFallbackForTests } from '@/lib/rate-limit'
import { resetRedisClientForTests } from '@/lib/redis'

import { createMerchantSession, createUnauthenticatedSession } from '../fixtures/session-fixture'
import { createTestTenant } from '../fixtures/tenant-fixture'
import { server } from './setup'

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

      const formData = new FormData()
      formData.append(
        'file',
        new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' }),
      )

      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data).toEqual({ error: 'Unauthorized' })
    })

    it('returns 403 Forbidden when authenticated user has no active tenant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockNoTenantSession)

      const formData = new FormData()
      formData.append(
        'file',
        new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' }),
      )

      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data).toEqual({ error: 'Tenant not found or forbidden' })
    })

    it('returns 400 Bad Request when no file is provided', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const formData = new FormData()
      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toMatch(/file.*required/i)
      expect(data.fieldErrors?.file).toBeDefined()
    })

    it('returns 400 Bad Request when file is not an image', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const formData = new FormData()
      formData.append(
        'file',
        new File(['plain text data'], 'malicious.txt', { type: 'text/plain' }),
      )

      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toMatch(/invalid.*type|image/i)
      expect(data.fieldErrors?.file).toBeDefined()
    })

    it('returns 400 Bad Request when file exceeds size limit (e.g. > 5MB)', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const largeBuffer = new Uint8Array(6 * 1024 * 1024)
      const formData = new FormData()
      formData.append('file', new File([largeBuffer], 'giant.jpg', { type: 'image/jpeg' }))

      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toMatch(/size|exceed/i)
      expect(data.fieldErrors?.file).toBeDefined()
    })

    it('returns 400 with fieldErrors when folder contains invalid characters or exceeds 64 chars', async () => {
      const fileBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

      for (const badFolder of ['../escape', 'nested/path', 'bad folder!', 'a'.repeat(65)]) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
        const formData = new FormData()
        formData.append('file', new File([fileBytes], 'hero-banner.png', { type: 'image/png' }))
        formData.append('folder', badFolder)

        const request = new NextRequest('http://localhost:3000/api/storage/upload', {
          body: formData,
          method: 'POST',
        })

        const response = await uploadRouteHandler(request)
        expect(response.status).toBe(400)
        const data = await response.json()
        expect(data.error).toBeDefined()
        expect(data.fieldErrors).toBeDefined()
        expect(data.fieldErrors.folder).toBeDefined()
      }
    })

    it('defaults folder to media when folder is omitted or empty whitespace', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      vi.spyOn(S3Client.prototype, 'send').mockResolvedValueOnce({} as never)

      const fileBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
      const formData = new FormData()
      formData.append('file', new File([fileBytes], 'hero-banner.png', { type: 'image/png' }))
      formData.append('folder', '   ')

      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.key).toMatch(
        new RegExp(`^uploads/${tenantFixture.tenantId}/media/[a-f0-9-]+\\.png$`),
      )
    })

    it('uploads valid image to S3 bucket and returns url, key, and publicId', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValueOnce({} as any)

      const fileBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
      const formData = new FormData()
      formData.append('file', new File([fileBytes], 'hero-banner.png', { type: 'image/png' }))
      formData.append('folder', 'hero')

      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(201)
      const data = await response.json()

      expect(data.key).toMatch(
        new RegExp(`^uploads/${tenantFixture.tenantId}/hero/[a-f0-9-]+\\.png$`),
      )
      expect(data.publicId).toBe(data.key)
      expect(data.url).toContain(data.key)
      expect(data.contentType).toBe('image/png')

      expect(sendSpy).toHaveBeenCalledTimes(1)
      const s3Command = sendSpy.mock.calls[0][0]
      expect(s3Command).toBeInstanceOf(PutObjectCommand)
      expect((s3Command as PutObjectCommand).input.Key).toBe(data.key)
      expect((s3Command as PutObjectCommand).input.ContentType).toBe('image/png')
      expect((s3Command as PutObjectCommand).input.CacheControl).toContain('public')
    })

    it('returns 500 when S3 upload fails', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      vi.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(
        new Error('S3 connection timed out'),
      )

      const formData = new FormData()
      formData.append(
        'file',
        new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' }),
      )

      const request = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: formData,
        method: 'POST',
      })

      const response = await uploadRouteHandler(request)
      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toMatch(/failed to upload/i)
    })
  })

  describe('POST /api/storage/delete', () => {
    it('returns 401 Unauthorized when user is not authenticated', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: 'uploads/hero/test.png' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data).toEqual({ error: 'Unauthorized' })
    })

    it('returns 403 Forbidden when authenticated user has no active tenant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockNoTenantSession)
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: `uploads/${tenantFixture.tenantId}/products/sample.jpg` }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data).toEqual({ error: 'Tenant not found or forbidden' })
      expect(sendSpy).not.toHaveBeenCalled()
    })

    it('returns 400 when request body is malformed JSON', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: '{invalid-json',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: 'Invalid JSON request body' })
    })

    it('returns 400 with fieldErrors when unexpected extra keys are passed', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        body: JSON.stringify({
          key: `uploads/${tenantFixture.tenantId}/products/sample.jpg`,
          extraField: 'unexpected',
        }),
      })
      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBeDefined()
      expect(data.fieldErrors).toBeDefined()
    })

    it('returns 400 Bad Request when key or public_id is missing', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({}),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toMatch(/key.*required/i)
      expect(data.fieldErrors).toBeDefined()
    })

    it('returns 400 Bad Request when key contains path traversal characters', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: '../system/secret.key' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toMatch(/invalid.*key/i)
      expect(data.fieldErrors).toBeDefined()
    })

    it('returns 403 Forbidden and skips S3 delete when key belongs to another tenant', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)

      const otherTenantKey = `uploads/${otherTenantFixture.tenantId}/products/secret.jpg`
      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: otherTenantKey }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data).toEqual({ error: 'Forbidden' })
      expect(sendSpy).not.toHaveBeenCalled()
    })

    it('returns 403 Forbidden and skips S3 delete when key lacks active tenant prefix', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: 'uploads/products/legacy-unscoped.jpg' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data).toEqual({ error: 'Forbidden' })
      expect(sendSpy).not.toHaveBeenCalled()
    })

    it('deletes object from S3 bucket and returns success with deleted key', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValueOnce({} as any)

      const targetKey = `uploads/${tenantFixture.tenantId}/products/sample-123.jpg`
      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: targetKey }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data).toEqual({
        key: targetKey,
        success: true,
      })

      expect(sendSpy).toHaveBeenCalledTimes(1)
      const s3Command = sendSpy.mock.calls[0][0]
      expect(s3Command).toBeInstanceOf(DeleteObjectCommand)
      expect((s3Command as DeleteObjectCommand).input.Key).toBe(targetKey)
    })

    it('accepts legacy public_id or storageKey payload fields', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValueOnce({} as any)

      const targetKey = `uploads/${tenantFixture.tenantId}/logos/logo-abc.png`
      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ public_id: targetKey }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data).toEqual({
        key: targetKey,
        success: true,
      })
      expect((sendSpy.mock.calls[0][0] as DeleteObjectCommand).input.Key).toBe(targetKey)
    })

    it('returns 500 when S3 deletion fails', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)

      vi.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(new Error('S3 access denied'))

      const request = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: `uploads/${tenantFixture.tenantId}/products/bad.png` }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const response = await deleteRouteHandler(request)
      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toMatch(/failed to delete/i)
    })
  })

  describe('end-to-end S3 object lifecycle', () => {
    it('uploads a test image file, confirms S3 object persistence, and verifies clean deletion from storage', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(mockMerchantSession)

      const storageBucket = new Map<string, { body: Buffer; contentType: string }>()

      vi.spyOn(S3Client.prototype, 'send').mockImplementation(async (command: any) => {
        if (command instanceof PutObjectCommand) {
          storageBucket.set(command.input.Key!, {
            body: command.input.Body as Buffer,
            contentType: command.input.ContentType!,
          })
          return {} as any
        }
        if (command instanceof DeleteObjectCommand) {
          storageBucket.delete(command.input.Key!)
          return {} as any
        }
        return {} as any
      })

      const testImageBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      const uploadFormData = new FormData()
      uploadFormData.append(
        'file',
        new File([testImageBytes], 'product-photo.png', { type: 'image/png' }),
      )
      uploadFormData.append('folder', 'products')

      const uploadRequest = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: uploadFormData,
        method: 'POST',
      })

      const uploadResponse = await uploadRouteHandler(uploadRequest)
      expect(uploadResponse.status).toBe(201)
      const uploadResult = await uploadResponse.json()

      expect(uploadResult.key).toMatch(
        new RegExp(`^uploads/${tenantFixture.tenantId}/products/[a-f0-9-]+\\.png$`),
      )
      expect(storageBucket.has(uploadResult.key)).toBe(true)
      const persisted = storageBucket.get(uploadResult.key)!
      expect(persisted.contentType).toBe('image/png')
      expect(Buffer.from(testImageBytes).equals(persisted.body)).toBe(true)

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockOtherMerchantSession)
      const crossTenantDeleteRequest = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: uploadResult.key }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })
      const crossTenantDeleteResponse = await deleteRouteHandler(crossTenantDeleteRequest)
      expect(crossTenantDeleteResponse.status).toBe(403)
      expect(storageBucket.has(uploadResult.key)).toBe(true)
      const deleteRequest = new NextRequest('http://localhost:3000/api/storage/delete', {
        body: JSON.stringify({ key: uploadResult.key }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })

      const deleteResponse = await deleteRouteHandler(deleteRequest)
      expect(deleteResponse.status).toBe(200)
      const deleteResult = await deleteResponse.json()
      expect(deleteResult).toEqual({ key: uploadResult.key, success: true })

      expect(storageBucket.has(uploadResult.key)).toBe(false)
    })
  })

  describe('distributed rate limiting (30 req / 60s per Tenant)', () => {
    const UPSTASH_URL = 'https://mock-storage-redis.upstash.io'
    const UPSTASH_TOKEN = 'mock-storage-token'

    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)
    })

    it('enforces 30 req / 60s across upload and delete before buffering multipart formData, and fails open on Redis outage', async () => {
      vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)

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
        const formData = new FormData()
        formData.append(
          'file',
          new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' }),
        )
        const res = await uploadRouteHandler(
          new NextRequest('http://localhost:3000/api/storage/upload', {
            body: formData,
            method: 'POST',
          }),
        )
        expect(res.status).toBe(201)
      }

      // 30th request via delete shares the 30 req / 60s tenant quota
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const delete30 = await deleteRouteHandler(
        new NextRequest('http://localhost:3000/api/storage/delete', {
          body: JSON.stringify({ key: `uploads/${tenantFixture.tenantId}/products/logo.png` }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(delete30.status).toBe(200)

      // 31st upload request is throttled BEFORE request.formData()
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const blockedFormData = new FormData()
      blockedFormData.append(
        'file',
        new File([new Uint8Array([137, 80, 78, 71])], 'blocked.png', { type: 'image/png' }),
      )
      const blockedUploadReq = new NextRequest('http://localhost:3000/api/storage/upload', {
        body: blockedFormData,
        method: 'POST',
      })
      const formDataSpy = vi.spyOn(blockedUploadReq, 'formData')
      const blockedUploadRes = await uploadRouteHandler(blockedUploadReq)
      expect(blockedUploadRes.status).toBe(429)
      expect(Number(blockedUploadRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
      expect(await blockedUploadRes.json()).toEqual({ error: 'Too Many Requests' })
      expect(formDataSpy).not.toHaveBeenCalled()

      // 32nd delete request is also throttled
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const blockedDeleteRes = await deleteRouteHandler(
        new NextRequest('http://localhost:3000/api/storage/delete', {
          body: JSON.stringify({ key: `uploads/${tenantFixture.tenantId}/products/logo.png` }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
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
      const failOpenFormData = new FormData()
      failOpenFormData.append(
        'file',
        new File([new Uint8Array([137, 80, 78, 71])], 'failopen.png', { type: 'image/png' }),
      )
      const upload500Res = await uploadRouteHandler(
        new NextRequest('http://localhost:3000/api/storage/upload', {
          body: failOpenFormData,
          method: 'POST',
        }),
      )
      expect(upload500Res.status).toBe(201)

      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          await delay(1_250)
          return HttpResponse.json([{ result: [29, 30] }])
        }),
      )
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockMerchantSession)
      const deleteTimeoutRes = await deleteRouteHandler(
        new NextRequest('http://localhost:3000/api/storage/delete', {
          body: JSON.stringify({ key: `uploads/${tenantFixture.tenantId}/products/failopen.png` }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(deleteTimeoutRes.status).toBe(200)
    })
  })
})
