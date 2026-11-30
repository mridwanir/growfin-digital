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

  describe('dashboard optimistic edge gate', () => {
    it('redirects unauthenticated requests to /dashboard and /dashboard/products to /login without invoking next-intl', async () => {
      for (const path of ['/dashboard', '/dashboard/products']) {
        const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

        expect(response.status).toBeGreaterThanOrEqual(300)
        expect(response.status).toBeLessThan(400)
        expect(response.headers.get('location')).toBe('http://localhost:3000/login')
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
      }
    })

    it('passes /dashboard and /dashboard/products through without next-intl when Better Auth session cookie is present', async () => {
      for (const path of ['/dashboard', '/dashboard/products']) {
        const request = new NextRequest(`http://localhost:3000${path}`, {
          headers: {
            cookie: 'better-auth.session_token=test-token',
          },
        })
        const response = await proxy(request)

        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
      }
    })

    it('does not treat /dashboard-store as a /dashboard prefix and rewrites it to /site/dashboard-store', async () => {
      const response = await proxy(new NextRequest('http://localhost:3000/dashboard-store'))

      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
      expect(response.headers.get('x-middleware-rewrite')).toBe(
        'http://localhost:3000/site/dashboard-store',
      )
      expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
    })
  })

  describe('preview framing and indexing headers', () => {
    it.each(['/preview', '/preview/kopi-artisan'])(
      'passes %s through with CSP frame-ancestors, X-Robots-Tag noindex, and no next-intl or /site rewrite',
      async path => {
        const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
        expect(response.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'self'")
        expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
      },
    )

    it('rewrites /preview-store to /site/preview-store without preview security headers', async () => {
      const response = await proxy(new NextRequest('http://localhost:3000/preview-store'))

      expect(response.status).toBe(200)
      expect(response.headers.get('x-middleware-rewrite')).toBe(
        'http://localhost:3000/site/preview-store',
      )
      expect(response.headers.get('Content-Security-Policy')).toBeNull()
      expect(response.headers.get('X-Robots-Tag')).toBeNull()
    })
  })

  describe('bilingual marketing routing via next-intl', () => {
    it.each([
      { expectedRewritePath: '/id', path: '/' },
      { expectedRewritePath: '/id/help', path: '/help' },
      { expectedRewritePath: '/id/terms', path: '/terms' },
      { expectedRewritePath: '/id/privacy', path: '/privacy' },
    ])(
      'rewrites $path to $expectedRewritePath with localeDetection disabled and bidirectional hreflang headers',
      async ({ expectedRewritePath, path }) => {
        const response = await proxy(
          new NextRequest(`http://localhost:3000${path}`, {
            headers: {
              'accept-language': 'en-US,en;q=0.9',
              cookie: 'NEXT_LOCALE=en',
            },
          }),
        )

        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBe(
          `http://localhost:3000${expectedRewritePath}`,
        )
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBe('id')

        const linkHeader = response.headers.get('link')
        expect(linkHeader).toContain('hreflang="id"')
        expect(linkHeader).toContain('hreflang="en"')
      },
    )

    it.each(['/en', '/en/help', '/en/terms', '/en/privacy'])(
      'passes %s through with bidirectional hreflang headers and no rewrite',
      async path => {
        const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBe('en')

        const linkHeader = response.headers.get('link')
        expect(linkHeader).toContain('hreflang="id"')
        expect(linkHeader).toContain('hreflang="en"')
      },
    )

    it.each([
      { expectedLocationPath: '/', path: '/id' },
      { expectedLocationPath: '/help', path: '/id/help' },
      { expectedLocationPath: '/terms', path: '/id/terms' },
      { expectedLocationPath: '/privacy', path: '/id/privacy' },
    ])(
      'redirects explicit $path to unprefixed $expectedLocationPath with status 307',
      async ({ expectedLocationPath, path }) => {
        const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

        expect(response.status).toBe(307)
        expect(response.headers.get('location')).toBe(
          `http://localhost:3000${expectedLocationPath}`,
        )
      },
    )
  })

  describe('flat platform routes and single-segment tenant slugs', () => {
    it.each(['/login', '/register', '/onboarding', '/site/kopi-senja'])(
      'passes platform route %s through without rewrite or next-intl invocation',
      async path => {
        const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
      },
    )

    it.each([
      { expectedRewrite: '/site/kopi-senja?ref=ig', path: '/kopi-senja?ref=ig' },
      { expectedRewrite: '/site/id-kopi', path: '/id-kopi' },
      { expectedRewrite: '/site/en-kopi', path: '/en-kopi' },
    ])(
      'rewrites single-segment slug $path to $expectedRewrite while bypassing next-intl',
      async ({ expectedRewrite, path }) => {
        const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBe(
          `http://localhost:3000${expectedRewrite}`,
        )
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
      },
    )

    it.each(['/id', '/en'])('never rewrites reserved locale segment %s to /site/*', async path => {
      const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

      expect(response.headers.get('x-middleware-rewrite')).toBeNull()
    })
  })

  describe('unknown multi-segment and reserved root paths', () => {
    it.each([
      '/unknown/nested',
      '/UpperCase',
      '/en/unknown',
      '/en/dashboard',
      '/admin',
      '/auth',
      '/www',
      '/static',
    ])(
      'passes %s through via NextResponse.next() without rewrite, redirect, or next-intl headers',
      async path => {
        const response = await proxy(new NextRequest(`http://localhost:3000${path}`))

        expect(response.status).toBe(200)
        expect(response.headers.get('location')).toBeNull()
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
      },
    )
  })
})
