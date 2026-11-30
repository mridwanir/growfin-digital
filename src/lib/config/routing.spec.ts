import { describe, expect, it } from 'vitest'

import {
  DEFAULT_BASE_DOMAIN,
  extractHostnameWithoutPort,
  isLoopbackHost,
  isReservedSlug,
  MARKETING_PATHS,
  ROOT_PLATFORM_PREFIXES,
  STATIC_ASSET_EXTENSION_REGEX,
  TENANT_SLUG_REGEX,
} from './routing'

describe('routing registry', () => {
  it('blocks every non-root marketing path segment, root platform prefix, and locale/system slug via isReservedSlug', () => {
    const marketingSegments = MARKETING_PATHS.filter(path => path !== '/').map(path =>
      path.slice(1),
    )
    const platformSegments = ROOT_PLATFORM_PREFIXES.map(prefix => prefix.slice(1))
    const systemSegments = ['id', 'en', 'api', 'auth', 'admin', 'www', 'images', 'static']

    for (const segment of [...marketingSegments, ...platformSegments, ...systemSegments]) {
      expect(isReservedSlug(segment)).toBe(true)
      expect(TENANT_SLUG_REGEX.test(segment)).toBe(true)
    }

    for (const allowedSlug of ['kopi-senja', 'api-kopi', 'images-store', 'demo', 'checkout']) {
      expect(isReservedSlug(allowedSlug)).toBe(false)
      expect(TENANT_SLUG_REGEX.test(allowedSlug)).toBe(true)
    }
  })

  it('excludes retired prefixes from ROOT_PLATFORM_PREFIXES', () => {
    expect(ROOT_PLATFORM_PREFIXES).not.toContain('/demo')
    expect(ROOT_PLATFORM_PREFIXES).not.toContain('/checkout')
    expect(MARKETING_PATHS).toContain('/')
  })

  it('exposes DEFAULT_BASE_DOMAIN as a bare lowercase domain', () => {
    expect(DEFAULT_BASE_DOMAIN).toBe('meracikweb.id')
    expect(DEFAULT_BASE_DOMAIN).not.toMatch(/^https?:\/\//)
    expect(DEFAULT_BASE_DOMAIN.startsWith('.')).toBe(false)
  })

  it('validates single-label tenant slugs via TENANT_SLUG_REGEX', () => {
    for (const valid of ['a', 'kopi', 'kopi-senja', 'toko-123', 'api-kopi', 'images-store']) {
      expect(TENANT_SLUG_REGEX.test(valid)).toBe(true)
    }

    for (const invalid of [
      '',
      'Kopi-Senja',
      '-kopi',
      'kopi-',
      'kopi--senja',
      'kopi_senja',
      'kopi.senja',
      'kopi/senja',
      'kopi senja',
    ]) {
      expect(TENANT_SLUG_REGEX.test(invalid)).toBe(false)
    }
  })

  it('matches static asset extensions case-insensitively at path end', () => {
    for (const assetPath of [
      '/hero.png',
      '/ICON.SVG',
      '/photo.jpg',
      '/photo.jpeg',
      '/anim.gif',
      '/pic.webp',
      '/pic.avif',
      '/favicon.ico',
      '/font.woff',
      '/font.woff2',
      '/font.ttf',
      '/styles.css',
      '/chunk.js',
      '/chunk.js.map',
      '/robots.txt',
      '/sitemap.xml',
      '/manifest.webmanifest',
    ]) {
      expect(STATIC_ASSET_EXTENSION_REGEX.test(assetPath)).toBe(true)
    }

    for (const nonAssetPath of [
      '/kopi-senja',
      '/api-kopi',
      '/images-store',
      '/hero.png/detail',
      '/wp-login.php',
      '/.env',
    ]) {
      expect(STATIC_ASSET_EXTENSION_REGEX.test(nonAssetPath)).toBe(false)
    }
  })

  describe('extractHostnameWithoutPort', () => {
    it('normalizes casing, ports, trailing DNS dots, and IPv6 loopback brackets', () => {
      expect(extractHostnameWithoutPort('  KopiSenja.MERACIKWEB.ID.:443  ')).toBe(
        'kopisenja.meracikweb.id',
      )
      expect(extractHostnameWithoutPort('localhost:3000')).toBe('localhost')
      expect(extractHostnameWithoutPort('[::1]:3000')).toBe('::1')
      expect(extractHostnameWithoutPort('[::1]')).toBe('::1')
      expect(extractHostnameWithoutPort('::1')).toBe('::1')
      expect(extractHostnameWithoutPort('.meracikweb.id')).toBe('.meracikweb.id')
    })

    it('returns null for empty hosts, malformed brackets, or non-numeric ports', () => {
      for (const invalid of [
        '',
        '   ',
        '[::1',
        '[]',
        '[::1]:abc',
        '[::1]extra',
        'localhost:abc',
        'localhost:',
        'a:b:3000',
        '.',
      ]) {
        expect(extractHostnameWithoutPort(invalid)).toBeNull()
      }
    })
  })

  describe('isLoopbackHost', () => {
    it('identifies loopback hosts including .localhost subdomains and IPv6 loopback', () => {
      for (const loopback of [
        'localhost',
        'LOCALHOST:3000',
        'kopisenja.localhost',
        '127.0.0.1',
        '::1',
        '[::1]:3000',
      ]) {
        expect(isLoopbackHost(loopback)).toBe(true)
      }
    })

    it('returns false for public domains and invalid hosts', () => {
      for (const nonLoopback of [
        'meracikweb.id',
        'kopisenja.com',
        'localhost.meracikweb.id',
        '127.0.0.2',
        '',
      ]) {
        expect(isLoopbackHost(nonLoopback)).toBe(false)
      }
    })
  })
})
