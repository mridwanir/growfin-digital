import { describe, expect, it } from 'vitest'

import {
  MARKETING_PATHS,
  RESERVED_SLUGS,
  ROOT_PLATFORM_PREFIXES,
  STATIC_ASSET_EXTENSION_REGEX,
  TENANT_SLUG_REGEX,
} from './routing'

describe('routing registry', () => {
  it('defines all reserved platform and locale slugs', () => {
    expect(RESERVED_SLUGS).toEqual([
      'id',
      'en',
      'dashboard',
      'login',
      'register',
      'onboarding',
      'help',
      'terms',
      'privacy',
      'api',
      'site',
      'preview',
      'auth',
      'admin',
      'www',
      'images',
      'static',
    ])
    expect(RESERVED_SLUGS).not.toContain('kopi-senja')
    expect(RESERVED_SLUGS).not.toContain('api-kopi')
    expect(RESERVED_SLUGS).not.toContain('images-store')
  })

  it('defines flat root platform prefixes without retired routes', () => {
    expect(ROOT_PLATFORM_PREFIXES).toEqual([
      '/login',
      '/register',
      '/onboarding',
      '/dashboard',
      '/site',
      '/preview',
    ])
    expect(ROOT_PLATFORM_PREFIXES).not.toContain('/demo')
    expect(ROOT_PLATFORM_PREFIXES).not.toContain('/checkout')
  })

  it('defines unprefixed marketing paths', () => {
    expect(MARKETING_PATHS).toEqual(['/', '/help', '/terms', '/privacy'])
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
})
