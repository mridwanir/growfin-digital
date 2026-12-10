import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  buildDeliveryUrl,
  extractManagedAssetId,
  generateStorageKey,
  isMediaConfigured,
  isTenantStorageKey,
  signCloudinaryParams,
} from './cloudinary'

vi.mock('server-only', () => ({}))

const TENANT_A = '11111111-1111-4111-8111-111111111111'
const TENANT_B = '22222222-2222-4222-8222-222222222222'

describe('Cloudinary adapter helpers', () => {
  beforeEach(() => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo-cloud')
    vi.stubEnv('CLOUDINARY_API_KEY', 'key')
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret')
    vi.stubEnv('CLOUDINARY_UPLOAD_PREFIX', 'meracikweb-dev')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe('signCloudinaryParams (M14)', () => {
    it('matches the official Cloudinary signature example', () => {
      // https://cloudinary.com/documentation/authentication_signatures
      const signature = signCloudinaryParams(
        {
          eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
          public_id: 'sample_image',
          timestamp: 1315060510,
        },
        'abcd',
      )
      expect(signature).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e')
    })

    it('sorts parameters alphabetically and ignores file and empty values', () => {
      const sorted = signCloudinaryParams({ a: '1', b: '2', empty: '', file: 'x' }, 's')
      const manual = signCloudinaryParams({ a: '1', b: '2' }, 's')
      expect(sorted).toBe(manual)
    })

    it('supports SHA-256 signatures', () => {
      expect(signCloudinaryParams({ a: '1' }, 's', 'sha256')).toMatch(/^[a-f0-9]{64}$/)
    })
  })

  describe('isMediaConfigured', () => {
    it('is true only when cloud name, API key, and API secret are all present', () => {
      expect(isMediaConfigured()).toBe(true)
      vi.stubEnv('CLOUDINARY_API_SECRET', '')
      expect(isMediaConfigured()).toBe(false)
    })
  })

  describe('generateStorageKey', () => {
    it('namespaces keys by prefix, tenant, and folder', () => {
      const key = generateStorageKey(TENANT_A, 'Hero')
      expect(key).toMatch(new RegExp(`^meracikweb-dev/tenants/${TENANT_A}/hero/[a-f0-9-]{36}$`))
    })

    it('defaults the folder to media and the prefix to meracikweb', () => {
      vi.stubEnv('CLOUDINARY_UPLOAD_PREFIX', '')
      expect(generateStorageKey('tenant-1')).toMatch(/^meracikweb\/tenants\/tenant-1\/media\//)
    })

    it('throws when the tenant id is empty after sanitization', () => {
      expect(() => generateStorageKey('!!!///', 'hero')).toThrow(/tenant id/i)
    })
  })

  describe('isTenantStorageKey', () => {
    it('accepts only ids inside the tenant namespace', () => {
      expect(isTenantStorageKey(TENANT_A, `meracikweb-dev/tenants/${TENANT_A}/products/a`)).toBe(
        true,
      )
      expect(isTenantStorageKey(TENANT_A, `meracikweb-dev/tenants/${TENANT_B}/products/a`)).toBe(
        false,
      )
      expect(isTenantStorageKey(TENANT_A, `uploads/${TENANT_A}/products/legacy.jpg`)).toBe(false)
      expect(isTenantStorageKey(TENANT_A, `other/tenants/${TENANT_A}/products/a`)).toBe(false)
    })

    it('rejects traversal and encoded dots', () => {
      const base = `meracikweb-dev/tenants/${TENANT_A}`
      expect(isTenantStorageKey(TENANT_A, `${base}/../${TENANT_B}/a`)).toBe(false)
      expect(isTenantStorageKey(TENANT_A, `${base}/%2e%2e/a`)).toBe(false)
      expect(isTenantStorageKey(TENANT_A, `${base}\\a`)).toBe(false)
      expect(isTenantStorageKey('', `${base}/a`)).toBe(false)
    })
  })

  describe('buildDeliveryUrl (M4)', () => {
    it('adds f_auto/q_auto so the CDN picks WebP or AVIF per request', () => {
      expect(
        buildDeliveryUrl({ cloudName: 'demo-cloud', format: 'jpg', publicId: 'a/b', version: 12 }),
      ).toBe('https://res.cloudinary.com/demo-cloud/image/upload/f_auto/q_auto/v12/a/b.jpg')
    })
  })

  describe('extractManagedAssetId (M12)', () => {
    const id = `meracikweb-dev/tenants/${TENANT_A}/products/abc`

    it('derives the public_id from our delivery URL, with or without transformations', () => {
      const base = 'https://res.cloudinary.com/demo-cloud/image/upload'
      expect(extractManagedAssetId(`${base}/f_auto/q_auto/v123/${id}.webp`)).toBe(id)
      expect(extractManagedAssetId(`${base}/v123/${id}.jpg`)).toBe(id)
      expect(extractManagedAssetId(`${base}/${id}.jpg`)).toBe(id)
    })

    it('ignores other clouds, hosts, resource types, and malformed URLs', () => {
      expect(
        extractManagedAssetId(`https://res.cloudinary.com/other-cloud/image/upload/v1/${id}.jpg`),
      ).toBeNull()
      expect(
        extractManagedAssetId(`https://example.com/demo-cloud/image/upload/v1/${id}.jpg`),
      ).toBeNull()
      expect(
        extractManagedAssetId(`http://res.cloudinary.com/demo-cloud/image/upload/v1/${id}.jpg`),
      ).toBeNull()
      expect(
        extractManagedAssetId(`https://res.cloudinary.com/demo-cloud/video/upload/v1/${id}.mp4`),
      ).toBeNull()
      expect(extractManagedAssetId('https://images.unsplash.com/photo-1.jpg')).toBeNull()
      expect(extractManagedAssetId('not a url')).toBeNull()
      expect(extractManagedAssetId('')).toBeNull()
    })

    it('rejects encoded dots, and a dot-segment escape never lands inside another tenant namespace', () => {
      const base = 'https://res.cloudinary.com/demo-cloud/image/upload/v1'
      expect(extractManagedAssetId(`${base}/meracikweb-dev/%2e%2e/x.jpg`)).toBeNull()

      // The URL parser resolves dot segments, so the id that comes out is the one the CDN serves.
      const escaped = extractManagedAssetId(
        `${base}/meracikweb-dev/tenants/${TENANT_A}/../${TENANT_B}/x.jpg`,
      )
      expect(escaped).toBe(`meracikweb-dev/tenants/${TENANT_B}/x`)
      expect(isTenantStorageKey(TENANT_A, escaped ?? '')).toBe(false)
    })

    it('returns null when Cloudinary is not configured', () => {
      vi.stubEnv('CLOUDINARY_CLOUD_NAME', '')
      expect(
        extractManagedAssetId(`https://res.cloudinary.com/demo-cloud/image/upload/v1/${id}.jpg`),
      ).toBeNull()
    })
  })
})
