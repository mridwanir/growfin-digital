import { describe, expect, it } from 'vitest'

import { generateStorageKey, isTenantStorageKey } from './s3'

describe('Storage key helpers', () => {
  describe('generateStorageKey', () => {
    it('prefixes keys with sanitized tenantId and folder', () => {
      const tenantId = 'tenant_123-abc'
      const key = generateStorageKey(tenantId, 'hero-banner.png', 'hero')
      expect(key).toMatch(new RegExp(`^uploads/${tenantId}/hero/[a-f0-9-]+\\.png$`))
    })

    it('defaults folder to media and sanitizes non-alphanumeric extensions', () => {
      const key = generateStorageKey('tenant-1', 'photo.webp')
      expect(key).toMatch(/^uploads\/tenant-1\/media\/[a-f0-9-]+\.webp$/)
    })

    it('throws when tenantId is empty after sanitization', () => {
      expect(() => generateStorageKey('!!!///', 'hero-banner.png', 'hero')).toThrow(/tenant id/i)
    })
  })

  describe('isTenantStorageKey', () => {
    it('returns true for keys scoped under the given tenant prefix', () => {
      expect(isTenantStorageKey('tenant-abc', 'uploads/tenant-abc/products/item.png')).toBe(true)
    })

    it('returns false for keys belonging to another tenant or unscoped paths', () => {
      expect(isTenantStorageKey('tenant-abc', 'uploads/tenant-xyz/products/item.png')).toBe(false)
      expect(isTenantStorageKey('tenant-abc', 'uploads/products/legacy.png')).toBe(false)
      expect(isTenantStorageKey('tenant-abc', 'uploads/tenant-abc-extra/file.png')).toBe(false)
    })

    it('returns false when tenantId is empty after sanitization', () => {
      expect(isTenantStorageKey('!!!///', 'uploads//file.png')).toBe(false)
      expect(isTenantStorageKey('', 'uploads//file.png')).toBe(false)
    })
  })
})
