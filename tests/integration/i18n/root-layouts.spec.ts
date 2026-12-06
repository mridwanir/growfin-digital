import type { TestTenantFixture } from '../../fixtures/tenant-fixture'

import { NextIntlClientProvider, useMessages, useTimeZone } from 'next-intl'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { useQueryState } from 'nuqs'
import React from 'react'
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import AuthRootLayout from '@/app/(auth)/layout'
import { generateMetadata as generateLoginMetadata } from '@/app/(auth)/login/page'
import { generateMetadata as generateOnboardingMetadata } from '@/app/(auth)/onboarding/page'
import { generateMetadata as generateRegisterMetadata } from '@/app/(auth)/register/page'
import StorefrontEditorPage from '@/app/(dashboard)/dashboard/editor/page'
import DashboardRootLayout from '@/app/(dashboard)/layout'
import MarketingLocaleLayout, { generateStaticParams } from '@/app/(marketing)/[locale]/layout'
import MarketingHomePage, {
  generateMetadata as generateMarketingHomeMetadata,
} from '@/app/(marketing)/[locale]/page'
import { useToastManager } from '@/components/ui/toast'
import { NEXT_LOCALE_COOKIE } from '@/lib/i18n/locales'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

const mockRootLocale = vi.fn<() => Promise<string | undefined>>(async () => 'id')
const mockCookieGet = vi.fn<(name: string) => { name: string; value: string } | undefined>()
const mockCookies = vi.fn(async () => ({
  delete: vi.fn(),
  get: mockCookieGet,
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}))
const mockHeaders = vi.fn(async () => new Headers())
const mockSetRequestLocale = vi.fn()
let currentRequestLocale = 'id'

vi.mock('next/root-params', () => ({
  locale: () => mockRootLocale(),
}))

vi.mock('next/font/google', () => ({
  Bricolage_Grotesque: () => ({ variable: '--font-heading' }),
  DM_Sans: () => ({ variable: '--font-sans' }),
}))

vi.mock('next/headers', () => ({
  cookies: () => mockCookies(),
  headers: () => mockHeaders(),
}))

const mockNavigation = vi.hoisted(() => ({
  usePathname: vi.fn(() => '/'),
  useSearchParams: vi.fn(() => new URLSearchParams()),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  permanentRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${url}`)
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  })),
}))

vi.mock('next/navigation', () => mockNavigation)
vi.mock('next/navigation.js', () => mockNavigation)

vi.mock('next-intl/server', async () => {
  const { createLocaleTranslator } = await import('@/lib/i18n/messages')
  return {
    getLocale: vi.fn(async () => currentRequestLocale),
    getTranslations: vi.fn(
      async ({ locale, namespace }: { locale: 'id' | 'en'; namespace?: string }) =>
        createLocaleTranslator(locale, namespace as never),
    ),
    getRequestConfig: (fn: unknown) => fn,
    setRequestLocale: (locale: string) => {
      currentRequestLocale = locale
      mockSetRequestLocale(locale)
    },
  }
})

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  children?: React.ReactNode
  locale: 'en' | 'id'
  messages?: null
  timeZone: string
}>

describe('i18n Root Layouts, Global Not Found, and Proxy Routing', () => {
  const fixtures: TestTenantFixture[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    mockRootLocale.mockResolvedValue('id')
    currentRequestLocale = 'id'
    mockCookieGet.mockReturnValue(undefined)
  })

  afterAll(async () => {
    for (const fixture of fixtures) {
      await fixture.cleanup()
    }
  })

  describe('(marketing)/[locale]/layout.tsx', () => {
    it('exports generateStaticParams for id and en', () => {
      expect(generateStaticParams()).toEqual([{ locale: 'id' }, { locale: 'en' }])
    })

    it('renders <html lang="id"> and <html lang="en"> without calling setRequestLocale(), cookies(), or headers()', async () => {
      mockRootLocale.mockResolvedValueOnce('id')
      const idHtml = renderToStaticMarkup(
        await MarketingLocaleLayout({
          children: React.createElement('main', null, 'Beranda'),
        }),
      )
      expect(idHtml).toContain('<html')
      expect(idHtml).toContain('lang="id"')
      expect(idHtml).toContain('--font-sans')
      expect(idHtml).toContain('--font-heading')

      mockRootLocale.mockResolvedValueOnce('en')
      const enHtml = renderToStaticMarkup(
        await MarketingLocaleLayout({
          children: React.createElement('main', null, 'Home'),
        }),
      )
      expect(enHtml).toContain('lang="en"')
      expect(mockSetRequestLocale).not.toHaveBeenCalled()
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })

    it('invokes notFound() for unsupported locale params', async () => {
      mockRootLocale.mockResolvedValueOnce('fr')

      await expect(
        MarketingLocaleLayout({
          children: React.createElement('div', null, 'Test'),
        }),
      ).rejects.toThrow('NEXT_NOT_FOUND')
    })

    it('renders localized marketing home page and generateMetadata for id and en', async () => {
      const idMeta = await generateMarketingHomeMetadata({
        params: Promise.resolve({ locale: 'id' }),
      })
      const enMeta = await generateMarketingHomeMetadata({
        params: Promise.resolve({ locale: 'en' }),
      })
      expect(idMeta.alternates?.canonical).toBe('/')
      expect(enMeta.alternates?.canonical).toBe('/en')

      mockRootLocale.mockResolvedValue('id')
      const idStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await MarketingHomePage(),
        }),
      )
      await idStream.allReady
      const idHtml = await new Response(idStream).text()
      expect(idHtml).toContain('lang="id"')
      expect(idHtml).toContain('Buat dan pratinjau gratis')
      expect(idHtml).toContain('Dirancang untuk bisnis lokal di seluruh Indonesia')
      expect(idHtml).toContain('Rp 299.000')
      expect(idHtml).toContain('Pilih bahasa')

      mockRootLocale.mockResolvedValue('en')
      const enStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await MarketingHomePage(),
        }),
      )
      await enStream.allReady
      const enHtml = await new Response(enStream).text()
      expect(enHtml).toContain('lang="en"')
      expect(enHtml).toContain('Build and preview free')
      expect(enHtml).toContain('Built for local businesses across Indonesia')
      expect(enHtml).toContain('Rp 299.000')
      expect(enHtml).toContain('Select language')
      expect(mockSetRequestLocale).not.toHaveBeenCalled()
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })
  })

  describe('(auth)/layout.tsx', () => {
    it('exports instant = false, mounts Toaster without a global header, and resolves <html lang> from NEXT_LOCALE cookie with id fallback', async () => {
      const { default: AuthRootLayout, instant } = await import('@/app/(auth)/layout')
      expect(instant).toBe(false)

      function AuthToasterProbe() {
        const manager = useToastManager()
        return React.createElement(
          'div',
          null,
          typeof manager.add === 'function' ? 'toast-ready' : '',
        )
      }

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enHtml = renderToStaticMarkup(
        await AuthRootLayout({
          children: React.createElement(AuthToasterProbe),
        }),
      )
      expect(enHtml).toContain('lang="en"')
      expect(enHtml).toContain('toast-ready')
      expect(enHtml).not.toContain('<header')
      expect(enHtml).not.toContain('Select language')
      expect(mockSetRequestLocale).toHaveBeenCalledWith('en')

      mockCookieGet.mockReturnValue(undefined)
      const fallbackHtml = renderToStaticMarkup(
        await AuthRootLayout({
          children: React.createElement(AuthToasterProbe),
        }),
      )
      expect(fallbackHtml).toContain('lang="id"')
      expect(fallbackHtml).toContain('toast-ready')
      expect(fallbackHtml).not.toContain('<header')
      expect(fallbackHtml).not.toContain('Pilih bahasa')
      expect(mockSetRequestLocale).toHaveBeenCalledWith('id')
    })

    it('serializes only picked auth, billing, and common.validation sub-objects and Asia/Jakarta timeZone', async () => {
      function AuthPayloadProbe() {
        const messages = useMessages() as Record<string, Record<string, unknown>>
        const timeZone = useTimeZone()
        return React.createElement(
          'pre',
          { 'data-testid': 'auth-intl-probe' },
          JSON.stringify({
            authKeys: Object.keys(messages.auth ?? {}).sort(),
            billingKeys: Object.keys(messages.billing ?? {}).sort(),
            commonKeys: Object.keys(messages.common ?? {}).sort(),
            namespaces: Object.keys(messages).sort(),
            timeZone,
          }),
        )
      }

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const html = renderToStaticMarkup(
        await AuthRootLayout({
          children: React.createElement(AuthPayloadProbe),
        }),
      )
      const match = html.match(/<pre data-testid="auth-intl-probe">([^<]+)<\/pre>/)
      expect(match).not.toBeNull()
      const parsed = JSON.parse(match![1]!.replaceAll('&quot;', '"')) as {
        authKeys: string[]
        billingKeys: string[]
        commonKeys: string[]
        namespaces: string[]
        timeZone: string
      }

      expect(parsed.namespaces).toEqual(['auth', 'billing', 'common'])
      expect(parsed.authKeys).toEqual(['login', 'onboarding', 'register', 'shell'])
      expect(parsed.authKeys).not.toContain('emails')
      expect(parsed.billingKeys).toEqual([
        'checkout',
        'planBilling',
        'statuses',
        'tierBadges',
        'tiers',
      ])
      expect(parsed.billingKeys).not.toContain('invoice')
      expect(parsed.commonKeys).toEqual(['validation'])
      expect(parsed.timeZone).toBe('Asia/Jakarta')
    })

    it('generates localized metadata for login, register, and onboarding in id and en', async () => {
      mockCookieGet.mockReturnValue(undefined)
      const idLogin = await generateLoginMetadata()
      const idRegister = await generateRegisterMetadata()
      const idOnboarding = await generateOnboardingMetadata()

      expect(idLogin.title).toBe('Masuk ke MeracikWeb')
      expect(idRegister.title).toBe('Buat Akun MeracikWeb')
      expect(idOnboarding.title).toBe('Siapkan usaha Anda - MeracikWeb')

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enLogin = await generateLoginMetadata()
      const enRegister = await generateRegisterMetadata()
      const enOnboarding = await generateOnboardingMetadata()

      expect(enLogin.title).toBe('Sign in to MeracikWeb')
      expect(enRegister.title).toBe('Create your MeracikWeb account')
      expect(enOnboarding.title).toBe('Set up your business - MeracikWeb')
    })
  })

  describe('(dashboard)/layout.tsx', () => {
    it('exports instant = false and resolves <html lang> from NEXT_LOCALE cookie with id fallback', async () => {
      const { auth } = await import('@/lib/auth/server')
      const ownerUserId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Dashboard Layout Tenant',
        userId: ownerUserId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerUserId,
        }),
      )

      const { default: DashboardRootLayout, instant } = await import('@/app/(dashboard)/layout')
      expect(instant).toBe(false)

      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const enElement = await DashboardRootLayout({
        children: React.createElement('section', null, 'Dashboard Child'),
      })
      const enStream = await renderToReadableStream(enElement)
      await enStream.allReady
      const enHtml = await new Response(enStream).text()
      expect(enHtml).toContain('lang="en"')
      expect(enHtml).toContain('Dashboard Child')
      expect(mockSetRequestLocale).toHaveBeenCalledWith('en')

      mockCookieGet.mockReturnValue(undefined)
      const idElement = await DashboardRootLayout({
        children: React.createElement('section', null, 'Dashboard Child'),
      })
      const idStream = await renderToReadableStream(idElement)
      await idStream.allReady
      const idHtml = await new Response(idStream).text()
      expect(idHtml).toContain('lang="id"')
      expect(idHtml).toContain('Dashboard Child')
    }, 15000)
    it('mounts NuqsAdapter in (dashboard)/layout.tsx without wrapping (auth)/layout.tsx', async () => {
      const { auth } = await import('@/lib/auth/server')
      const ownerUserId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Nuqs Adapter Layout Tenant',
        userId: ownerUserId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerUserId,
        }),
      )

      function NuqsProbe() {
        const [query] = useQueryState('q', { defaultValue: 'all' })
        return React.createElement('span', null, `nuqs:${query}`)
      }

      const { default: DashboardRootLayout } = await import('@/app/(dashboard)/layout')
      const probeElement = await DashboardRootLayout({
        children: React.createElement(NuqsProbe),
      })
      const probeStream = await renderToReadableStream(probeElement)
      await probeStream.allReady
      const probeHtml = await new Response(probeStream).text()
      expect(probeHtml).toContain('nuqs:all')

      const { default: AuthRootLayout } = await import('@/app/(auth)/layout')
      const authElement = await AuthRootLayout({
        children: React.createElement(NuqsProbe),
      })
      expect(() => renderToStaticMarkup(authElement)).toThrow('NUQS-404')
    })

    it('sets messages={null} and timeZone="Asia/Jakarta" on (dashboard)/layout.tsx so nested providers inherit timezone without duplicating root messages', async () => {
      const { auth } = await import('@/lib/auth/server')
      const ownerUserId = crypto.randomUUID()
      const fixture = await createTestTenant({
        name: 'Timezone Inheritance Tenant',
        userId: ownerUserId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          userId: ownerUserId,
        }),
      )

      function DashboardTimezoneProbe() {
        const timeZone = useTimeZone()
        return React.createElement('span', null, `tz:${timeZone}`)
      }
      function DashboardMessagesProbe() {
        useMessages()
        return React.createElement('span', null, 'messages-present')
      }

      const rootElement = await DashboardRootLayout({
        children: React.createElement(DashboardTimezoneProbe),
      })
      const rootStream = await renderToReadableStream(rootElement)
      await rootStream.allReady
      const rootHtml = await new Response(rootStream).text()
      expect(rootHtml).toContain('tz:Asia/Jakarta')

      const messagesProbeElement = await DashboardRootLayout({
        children: React.createElement(DashboardMessagesProbe),
      })
      await expect(async () => {
        const stream = await renderToReadableStream(messagesProbeElement)
        await stream.allReady
      }).rejects.toThrow('No messages found')

      // Nested interactive route without explicit timeZone inherits Asia/Jakarta from parent provider
      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'en' } : undefined,
      )
      const editorElement = await StorefrontEditorPage()
      const nestedHtml = renderToStaticMarkup(
        React.createElement(
          IntlProvider,
          { locale: 'en', messages: null, timeZone: 'Asia/Jakarta' },
          editorElement,
        ),
      )
      expect(nestedHtml).toContain('Publish')
    })
  })

  describe('(storefront) layouts', () => {
    it('sets <html lang> on site/[slug]/layout.tsx without reading NEXT_LOCALE cookie or headers()', async () => {
      const fixture = await createTestTenant({ name: 'Storefront Layout Tenant' })
      fixtures.push(fixture)

      const { default: SiteLayout } = await import('@/app/(storefront)/site/[slug]/layout')
      const element = await SiteLayout({
        children: React.createElement('main', null, 'Storefront Content'),
        params: Promise.resolve({ slug: fixture.slug }),
      })
      const html = renderToStaticMarkup(element)

      expect(html).toContain('lang="id"')
      expect(html).toContain('Storefront Content')
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })

    it('exports instant = false and sets <html lang> on preview/[tenantSlug]/layout.tsx without reading NEXT_LOCALE cookie', async () => {
      const fixture = await createTestTenant({ name: 'Preview Layout Tenant' })
      fixtures.push(fixture)

      const { default: PreviewLayout, instant } =
        await import('@/app/(storefront)/preview/[tenantSlug]/layout')
      expect(instant).toBe(false)

      const element = await PreviewLayout({
        children: React.createElement('main', null, 'Preview Content'),
        params: Promise.resolve({ tenantSlug: fixture.slug }),
      })
      const html = renderToStaticMarkup(element)

      expect(html).toContain('lang="id"')
      expect(html).toContain('Preview Content')
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })

    it('renders <html lang="en"> on site/[slug]/layout.tsx and preview/[tenantSlug]/layout.tsx when organization.defaultLocale is "en" even if NEXT_LOCALE is "id"', async () => {
      mockCookieGet.mockImplementation(name =>
        name === NEXT_LOCALE_COOKIE ? { name, value: 'id' } : undefined,
      )

      const fixture = await createTestTenant({
        name: 'English Storefront Tenant',
        defaultLocale: 'en',
      })
      fixtures.push(fixture)

      const { default: SiteLayout } = await import('@/app/(storefront)/site/[slug]/layout')
      const siteHtml = renderToStaticMarkup(
        await SiteLayout({
          children: React.createElement('main', null, 'English Storefront'),
          params: Promise.resolve({ slug: fixture.slug }),
        }),
      )
      expect(siteHtml).toContain('lang="en"')

      const { default: PreviewLayout } =
        await import('@/app/(storefront)/preview/[tenantSlug]/layout')
      const previewHtml = renderToStaticMarkup(
        await PreviewLayout({
          children: React.createElement('main', null, 'English Preview'),
          params: Promise.resolve({ tenantSlug: fixture.slug }),
        }),
      )
      expect(previewHtml).toContain('lang="en"')
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })
  })

  describe('global-not-found.tsx', () => {
    it('renders <html lang="id"> with MeracikWeb branding and home link', async () => {
      const { default: GlobalNotFound } = await import('@/app/global-not-found')
      const html = renderToStaticMarkup(React.createElement(GlobalNotFound))

      expect(html).toContain('<html')
      expect(html).toContain('lang="id"')
      expect(html).toContain('--font-sans')
      expect(html).toContain('Meracik')
      expect(html).toContain('Halaman Tidak Ditemukan')
      expect(html).toContain('href="/"')
    })
  })

  describe('proxy marketing routing coordination', () => {
    it('rewrites / to /id with localeDetection: false, passes /en through, and redirects /id to /', async () => {
      const { default: proxy } = await import('@/proxy')

      const rootWithEnglishHeaders = new NextRequest('http://localhost:3000/', {
        headers: {
          'accept-language': 'en-US,en;q=0.9',
          cookie: 'NEXT_LOCALE=en',
        },
      })
      const rootResponse = await proxy(rootWithEnglishHeaders)
      expect(rootResponse.status).toBe(200)
      expect(rootResponse.headers.get('x-middleware-rewrite')).toContain('/id')
      expect(rootResponse.headers.get('x-middleware-rewrite')).not.toContain('/site/')

      const enRequest = new NextRequest('http://localhost:3000/en')
      const enResponse = await proxy(enRequest)
      expect(enResponse.status).toBe(200)
      expect(enResponse.headers.get('x-middleware-rewrite')).toBeNull()

      const idRequest = new NextRequest('http://localhost:3000/id')
      const idResponse = await proxy(idRequest)
      expect(idResponse.status).toBeGreaterThanOrEqual(300)
      expect(idResponse.status).toBeLessThan(400)
      expect(idResponse.headers.get('location')).toMatch(/\/$/)
    })

    it('bypasses next-intl on /dashboard, /login, /site/*, and tenant subdomains', async () => {
      const { default: proxy } = await import('@/proxy')

      const dashboardResponse = await proxy(new NextRequest('http://localhost:3000/dashboard'))
      expect(dashboardResponse.headers.get('location')).toContain('/login')
      expect(dashboardResponse.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()

      const loginResponse = await proxy(new NextRequest('http://localhost:3000/login'))
      expect(loginResponse.status).toBe(200)
      expect(loginResponse.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()

      const siteResponse = await proxy(new NextRequest('http://localhost:3000/site/kopi-senja'))
      expect(siteResponse.status).toBe(200)
      expect(siteResponse.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()

      const subdomainResponse = await proxy(
        new NextRequest('http://kopisenja.localhost:3000/', {
          headers: { host: 'kopisenja.localhost:3000' },
        }),
      )
      expect(subdomainResponse.headers.get('x-middleware-rewrite')).toContain('/site/kopisenja')
      expect(subdomainResponse.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
    })

    it('does not invoke handleMarketingI18n on /en/dashboard', async () => {
      const { default: proxy } = await import('@/proxy')

      const enDashboardResponse = await proxy(new NextRequest('http://localhost:3000/en/dashboard'))
      expect(enDashboardResponse.status).toBe(200)
      expect(enDashboardResponse.headers.get('location')).toBeNull()
      expect(enDashboardResponse.headers.get('x-middleware-rewrite')).toBeNull()
      expect(enDashboardResponse.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
    })
  })
})
