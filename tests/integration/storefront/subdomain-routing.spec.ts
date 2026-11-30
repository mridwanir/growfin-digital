import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { env } from '@/lib/env'
import defaultProxy from '@/proxy'

async function loadProxyWithBaseDomain(baseDomain?: string) {
  vi.resetModules()
  vi.doMock('@/lib/env', () => ({
    env: {
      NEXT_PUBLIC_BASE_DOMAIN: baseDomain,
    },
  }))
  // Re-evaluate @/proxy after vi.doMock('@/lib/env') so module-scoped env bindings reload cleanly.
  const { default: proxy } = await import('@/proxy')
  return proxy
}

describe('stateless subdomain, host canonicalization & custom domain routing (edge seam)', () => {
  const configuredBaseDomain = env.NEXT_PUBLIC_BASE_DOMAIN

  afterEach(() => {
    vi.doUnmock('@/lib/env')
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  describe('baseDomain fallback & www apex redirect', () => {
    it('falls back to meracikweb.id when NEXT_PUBLIC_BASE_DOMAIN is unset or empty', async () => {
      for (const emptyValue of [undefined, '']) {
        const proxy = await loadProxyWithBaseDomain(emptyValue)

        const rootSlugResponse = await proxy(
          new NextRequest('https://meracikweb.id/kopisenja', {
            headers: { host: 'meracikweb.id' },
          }),
        )
        expect(rootSlugResponse.status).toBe(200)
        expect(rootSlugResponse.headers.get('x-middleware-rewrite')).toBe(
          'https://meracikweb.id/site/kopisenja',
        )

        const subdomainResponse = await proxy(
          new NextRequest('https://kopisenja.meracikweb.id/', {
            headers: { host: 'kopisenja.meracikweb.id' },
          }),
        )
        expect(subdomainResponse.status).toBe(200)
        expect(subdomainResponse.headers.get('x-middleware-rewrite')).toBe(
          'https://kopisenja.meracikweb.id/site/kopisenja',
        )

        const wwwResponse = await proxy(
          new NextRequest('https://www.meracikweb.id/help?tab=billing', {
            headers: { host: 'www.meracikweb.id' },
          }),
        )
        expect(wwwResponse.status).toBe(308)
        expect(wwwResponse.headers.get('location')).toBe('https://meracikweb.id/help?tab=billing')
      }
    })

    it('issues HTTP 308 redirect from www.meracikweb.id to apex preserving pathname and search', async () => {
      const proxy = await loadProxyWithBaseDomain('')

      const httpResponse = await proxy(
        new NextRequest('http://www.meracikweb.id/products?sort=asc&page=2', {
          headers: { host: 'www.meracikweb.id' },
        }),
      )
      expect(httpResponse.status).toBe(308)
      expect(httpResponse.headers.get('location')).toBe(
        'http://meracikweb.id/products?sort=asc&page=2',
      )

      const httpsResponse = await proxy(
        new NextRequest('https://www.meracikweb.id/en/terms?v=1', {
          headers: { host: 'www.meracikweb.id' },
        }),
      )
      expect(httpsResponse.status).toBe(308)
      expect(httpsResponse.headers.get('location')).toBe('https://meracikweb.id/en/terms?v=1')
    })

    it('forces https protocol on www redirect when NODE_ENV is production', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      const proxy = await loadProxyWithBaseDomain('')

      const response = await proxy(
        new NextRequest('http://www.meracikweb.id/kopisenja?ref=ig', {
          headers: { host: 'www.meracikweb.id' },
        }),
      )
      expect(response.status).toBe(308)
      expect(response.headers.get('location')).toBe('https://meracikweb.id/kopisenja?ref=ig')
    })

    it('issues HTTP 308 redirect from www.<baseDomain> to configured baseDomain', async () => {
      const response = await defaultProxy(
        new NextRequest(`https://www.${configuredBaseDomain}/menu?q=kopi`, {
          headers: { host: `www.${configuredBaseDomain}` },
        }),
      )
      expect(response.status).toBe(308)
      expect(response.headers.get('location')).toBe(`https://${configuredBaseDomain}/menu?q=kopi`)
    })
  })

  describe('subdomain rewrites', () => {
    it('rewrites single-label <slug>.meracikweb.id and <slug>.<baseDomain> to /site/<slug>', async () => {
      const proxy = await loadProxyWithBaseDomain('')

      const rootResponse = await proxy(
        new NextRequest('https://kopisenja.meracikweb.id/', {
          headers: { host: 'kopisenja.meracikweb.id' },
        }),
      )
      expect(rootResponse.status).toBe(200)
      expect(rootResponse.headers.get('x-middleware-rewrite')).toBe(
        'https://kopisenja.meracikweb.id/site/kopisenja',
      )

      const nestedResponse = await proxy(
        new NextRequest('https://kopisenja.meracikweb.id/products?category=coffee', {
          headers: { host: 'kopisenja.meracikweb.id' },
        }),
      )
      expect(nestedResponse.status).toBe(200)
      expect(nestedResponse.headers.get('x-middleware-rewrite')).toBe(
        'https://kopisenja.meracikweb.id/site/kopisenja/products?category=coffee',
      )

      const configuredResponse = await defaultProxy(
        new NextRequest(`http://kopisenja.${configuredBaseDomain}/menu?q=latte`, {
          headers: { host: `kopisenja.${configuredBaseDomain}` },
        }),
      )
      expect(configuredResponse.status).toBe(200)
      expect(configuredResponse.headers.get('x-middleware-rewrite')).toBe(
        `http://kopisenja.${configuredBaseDomain}/site/kopisenja/menu?q=latte`,
      )
    })

    it('rewrites single-label <slug>.localhost with and without port to /site/<slug>', async () => {
      const noPortResponse = await defaultProxy(
        new NextRequest('http://kopisenja.localhost/', {
          headers: { host: 'kopisenja.localhost' },
        }),
      )
      expect(noPortResponse.status).toBe(200)
      expect(noPortResponse.headers.get('x-middleware-rewrite')).toBe(
        'http://kopisenja.localhost/site/kopisenja',
      )

      const withPortResponse = await defaultProxy(
        new NextRequest('http://kopisenja.localhost:3000/menu?ref=qr', {
          headers: { host: 'kopisenja.localhost:3000' },
        }),
      )
      expect(withPortResponse.status).toBe(200)
      expect(withPortResponse.headers.get('x-middleware-rewrite')).toBe(
        'http://kopisenja.localhost:3000/site/kopisenja/menu?ref=qr',
      )
    })

    it('rewrites <slug>.meracikweb.id/en and <customDomain>/en without invoking next-intl', async () => {
      const proxy = await loadProxyWithBaseDomain('')

      const subdomainEnResponse = await proxy(
        new NextRequest('https://kopisenja.meracikweb.id/en', {
          headers: { host: 'kopisenja.meracikweb.id' },
        }),
      )
      expect(subdomainEnResponse.status).toBe(200)
      expect(subdomainEnResponse.headers.get('x-middleware-rewrite')).toBe(
        'https://kopisenja.meracikweb.id/site/kopisenja/en',
      )
      expect(subdomainEnResponse.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()

      const customEnResponse = await proxy(
        new NextRequest('https://kopisenja.com/en', {
          headers: { host: 'kopisenja.com' },
        }),
      )
      expect(customEnResponse.status).toBe(200)
      expect(customEnResponse.headers.get('x-middleware-rewrite')).toBe(
        'https://kopisenja.com/site/kopisenja.com/en',
      )
      expect(customEnResponse.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
    })

    it('normalizes uppercase host and single trailing DNS dot on subdomain requests', async () => {
      const proxy = await loadProxyWithBaseDomain('')

      const response = await proxy(
        new NextRequest('https://kopisenja.meracikweb.id/', {
          headers: { host: 'KopiSenja.MERACIKWEB.ID.:443' },
        }),
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('x-middleware-rewrite')).toBe(
        'https://kopisenja.meracikweb.id/site/kopisenja',
      )
    })
  })

  describe('multi-level, reserved, and invalid subdomain rejections', () => {
    it.each([
      'www.kopisenja.meracikweb.id',
      'a.b.meracikweb.id',
      'admin.meracikweb.id',
      'api.meracikweb.id',
      'bad-.meracikweb.id',
    ])('returns HTTP 404 for %s', async host => {
      const proxy = await loadProxyWithBaseDomain('')

      const response = await proxy(
        new NextRequest(`https://${host}/`, {
          headers: { host },
        }),
      )
      expect(response.status).toBe(404)
      expect(response.headers.get('x-middleware-rewrite')).toBeNull()
      expect(response.headers.get('location')).toBeNull()
    })

    it.each(['a.b.localhost', 'www.localhost', 'a.b.localhost:3000'])(
      'returns HTTP 404 for localhost subdomain %s',
      async host => {
        const response = await defaultProxy(
          new NextRequest(`http://${host}/`, {
            headers: { host },
          }),
        )
        expect(response.status).toBe(404)
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('location')).toBeNull()
      },
    )
  })

  describe('custom domain rewrites', () => {
    it('rewrites custom apex domain preserving path and search', async () => {
      const response = await defaultProxy(
        new NextRequest('https://kopisenja.com/menu?promo=1', {
          headers: { host: 'kopisenja.com' },
        }),
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
      expect(response.headers.get('x-middleware-rewrite')).toBe(
        'https://kopisenja.com/site/kopisenja.com/menu?promo=1',
      )
    })

    it('strips leading www. internally on custom domain with no redirect', async () => {
      const response = await defaultProxy(
        new NextRequest('https://www.kopisenja.com/products?tag=beans', {
          headers: { host: 'www.kopisenja.com' },
        }),
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()
      expect(response.headers.get('x-middleware-rewrite')).toBe(
        'https://www.kopisenja.com/site/kopisenja.com/products?tag=beans',
      )
    })
  })

  describe('host header parsing, IPv6 loopback, and spoofing protection', () => {
    it.each([
      'bad host',
      'foo@bar',
      'foo..bar',
      '-bad.com',
      'bad.com-',
      '[::1',
      'localhost:abc',
      '',
    ])('returns HTTP 400 for malformed host header %j', async host => {
      const response = await defaultProxy(
        new NextRequest('http://localhost:3000/', {
          headers: { host },
        }),
      )
      expect(response.status).toBe(400)
      expect(response.headers.get('x-middleware-rewrite')).toBeNull()
      expect(response.headers.get('location')).toBeNull()
    })

    it('routes IPv6 loopback [::1]:3000 and [::1] as root domain', async () => {
      const slugResponse = await defaultProxy(
        new NextRequest('http://[::1]:3000/kopisenja', {
          headers: { host: '[::1]:3000' },
        }),
      )
      expect(slugResponse.status).toBe(200)
      expect(slugResponse.headers.get('x-middleware-rewrite')).toContain('/site/kopisenja')
      expect(slugResponse.headers.get('x-middleware-rewrite')).not.toContain('/site/[')

      const dashboardResponse = await defaultProxy(
        new NextRequest('http://[::1]/dashboard', {
          headers: { host: '[::1]' },
        }),
      )
      expect(dashboardResponse.status).toBeGreaterThanOrEqual(300)
      expect(dashboardResponse.status).toBeLessThan(400)
      expect(dashboardResponse.headers.get('location')).toContain('/login')
    })

    it('ignores spoofed x-forwarded-host header', async () => {
      const rootResponse = await defaultProxy(
        new NextRequest('http://localhost:3000/kopisenja', {
          headers: {
            host: 'localhost:3000',
            'x-forwarded-host': 'evil.com',
          },
        }),
      )
      expect(rootResponse.status).toBe(200)
      expect(rootResponse.headers.get('x-middleware-rewrite')).toBe(
        'http://localhost:3000/site/kopisenja',
      )
      const proxy = await loadProxyWithBaseDomain('')
      const subdomainResponse = await proxy(
        new NextRequest('https://kopisenja.meracikweb.id/', {
          headers: {
            host: 'kopisenja.meracikweb.id',
            'x-forwarded-host': 'other.com',
          },
        }),
      )
      expect(subdomainResponse.status).toBe(200)
      expect(subdomainResponse.headers.get('x-middleware-rewrite')).toBe(
        'https://kopisenja.meracikweb.id/site/kopisenja',
      )
    })
  })

  describe('root domain routing behavior', () => {
    it('rewrites single-segment root slug to /site/[slug]', async () => {
      const response = await defaultProxy(
        new NextRequest(`https://${configuredBaseDomain}/kopisenja?ref=bio`, {
          headers: { host: configuredBaseDomain },
        }),
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('x-middleware-rewrite')).toBe(
        `https://${configuredBaseDomain}/site/kopisenja?ref=bio`,
      )
    })

    it('passes retired /demo/kopisenja, /checkout/verify, and multi-segment root paths through without /site rewrite', async () => {
      for (const path of ['/demo/kopisenja', '/checkout/verify', '/unknown/nested']) {
        const response = await defaultProxy(
          new NextRequest(`https://${configuredBaseDomain}${path}`, {
            headers: { host: configuredBaseDomain },
          }),
        )
        expect(response.status).toBe(200)
        expect(response.headers.get('x-middleware-rewrite')).toBeNull()
        expect(response.headers.get('location')).toBeNull()
      }
    })

    it('does not rewrite /dashboard or /onboarding and routes root homepage to marketing locale', async () => {
      const dashboardResponse = await defaultProxy(
        new NextRequest(`https://${configuredBaseDomain}/dashboard`, {
          headers: { host: configuredBaseDomain },
        }),
      )
      expect(dashboardResponse.status).toBeGreaterThanOrEqual(300)
      expect(dashboardResponse.status).toBeLessThan(400)
      expect(dashboardResponse.headers.get('location')).toContain('/login')

      const onboardingResponse = await defaultProxy(
        new NextRequest(`https://${configuredBaseDomain}/onboarding`, {
          headers: { host: configuredBaseDomain },
        }),
      )
      expect(onboardingResponse.status).toBe(200)
      expect(onboardingResponse.headers.get('x-middleware-rewrite')).toBeNull()

      const homeResponse = await defaultProxy(
        new NextRequest(`https://${configuredBaseDomain}/`, {
          headers: { host: configuredBaseDomain },
        }),
      )
      expect(homeResponse.status).toBe(200)
      expect(homeResponse.headers.get('x-middleware-rewrite')).toContain('/id')
      expect(homeResponse.headers.get('x-middleware-rewrite')).not.toContain('/site/')
    })
  })
})
