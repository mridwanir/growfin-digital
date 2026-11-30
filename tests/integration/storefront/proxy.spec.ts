import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'

import proxy, { config } from '@/proxy'

describe('Next.js Proxy Authentication Route Protection', () => {
  describe('config.matcher exclusions', () => {
    const matcherRegex = new RegExp(`^${config.matcher[0]}$`)

    it.each([
      '/api',
      '/api/storage/upload',
      '/_next/static/chunk.js',
      '/_next/image',
      '/images/logo.png',
      '/favicon.ico',
      '/robots.txt',
      '/sitemap.xml',
      '/manifest.webmanifest',
      '/hero.png',
      '/icon.svg',
      '/font.woff2',
    ])('excludes static or API path %s from proxy matcher', path => {
      expect(matcherRegex.test(path)).toBe(false)
    })

    it.each(['/api-kopi', '/images-store', '/kopi-senja', '/'])(
      'matches storefront or platform path %s in proxy matcher',
      path => {
        expect(matcherRegex.test(path)).toBe(true)
      },
    )
  })

  describe('mirrored early pass-through guards', () => {
    it('passes /api/* through untouched on root, subdomain, and custom domain', async () => {
      const requests = [
        new NextRequest('http://localhost:3000/api'),
        new NextRequest('http://localhost:3000/api/storage/upload'),
        new NextRequest('http://localhost:3000/api/generate'),
        new NextRequest('http://kopisenja.meracikweb.id/api/analytics/track', {
          headers: { host: 'kopisenja.meracikweb.id' },
        }),
        new NextRequest('https://kopisenja.com/api/analytics/track', {
          headers: { host: 'kopisenja.com' },
        }),
      ]

      for (const request of requests) {
        const response = await proxy(request)
        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
      }
    })

    it.each([
      '/_next/static/chunk.js',
      '/_next/image',
      '/images/logo.png',
      '/images',
      '/favicon.ico',
      '/robots.txt',
      '/sitemap.xml',
      '/manifest.webmanifest',
      '/hero.png',
      '/icon.svg',
      '/font.woff2',
      '/.env',
      '/wp-login.php',
    ])('passes static asset or dotted probe %s directly via NextResponse.next()', async path => {
      const response = await proxy(new NextRequest(`http://localhost:3000${path}`))
      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
      expect(response.headers.get('x-middleware-rewrite')).toBeNull()
    })

    it('rewrites /api-kopi and /images-store as tenant slugs instead of excluding them', async () => {
      const apiKopiResponse = await proxy(new NextRequest('http://localhost:3000/api-kopi'))
      expect(apiKopiResponse.headers.get('x-middleware-rewrite')).toContain('/site/api-kopi')

      const imagesStoreResponse = await proxy(new NextRequest('http://localhost:3000/images-store'))
      expect(imagesStoreResponse.headers.get('x-middleware-rewrite')).toContain(
        '/site/images-store',
      )
    })
  })

  it('redirects unauthenticated requests to /dashboard and /dashboard/products to /login', async () => {
    for (const path of ['/dashboard', '/dashboard/products']) {
      const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

      expect(response.status).toBeGreaterThanOrEqual(300)
      expect(response.status).toBeLessThan(400)
      expect(response.headers.get('location')).toContain('/login')
    }
  })

  it('allows /dashboard requests when Better Auth session cookie is present', async () => {
    const request = new NextRequest('http://localhost:3000/dashboard', {
      headers: {
        cookie: 'better-auth.session_token=test-token',
      },
    })
    const response = await proxy(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('does not rewrite reserved /admin to /site/admin and does not redirect to /login', async () => {
    const response = await proxy(new NextRequest('http://localhost:3000/admin'))

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('allows access to public routes like /, /login, /register, /onboarding, and sets CSP on /preview/*', async () => {
    for (const path of ['/login', '/register', '/onboarding', '/']) {
      const response = await proxy(new NextRequest(`http://localhost:3000${path}`))
      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
    }

    const previewResponse = await proxy(
      new NextRequest('http://localhost:3000/preview/kopi-artisan'),
    )
    expect(previewResponse.status).toBe(200)
    expect(previewResponse.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'self'")
  })
})
