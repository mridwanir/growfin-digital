import { NextRequest } from 'next/server'
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import HelpPage from '@/app/(marketing)/[locale]/help/page'
import MarketingLocaleLayout from '@/app/(marketing)/[locale]/layout'
import MarketingHomePage from '@/app/(marketing)/[locale]/page'
import PrivacyPage from '@/app/(marketing)/[locale]/privacy/page'
import TermsPage from '@/app/(marketing)/[locale]/terms/page'
import { PLAN_DEFINITIONS } from '@/features/billing'
import { buildMarketingMetadata } from '@/features/marketing'
import { auth } from '@/lib/auth/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { buildSupportWhatsAppUrl, SUPPORT_EMAIL } from '@/lib/config/support'
import { env } from '@/lib/env'
import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'
import proxy from '@/proxy'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'

const mockRootLocale = vi.fn<() => Promise<string | undefined>>(async () => 'id')
const mockCookies = vi.fn(async () => ({
  delete: vi.fn(),
  get: vi.fn(),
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

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/'),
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

vi.mock('next/cache', () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}))

vi.mock('next-intl/server', async () => {
  // Dynamic import required inside hoisted vi.mock factory before module evaluation.
  const { createLocaleTranslator, getMessagesForLocale } = await import('@/lib/i18n/messages')
  return {
    getLocale: async () => currentRequestLocale,
    getMessages: async () => getMessagesForLocale(currentRequestLocale === 'en' ? 'en' : 'id'),
    getTranslations: async (opts?: { locale?: string; namespace?: string }) => {
      const locale = opts?.locale === 'en' ? 'en' : 'id'
      if (opts?.namespace) {
        return createLocaleTranslator(locale, opts.namespace as 'marketing')
      }
      return createLocaleTranslator(locale)
    },
    setRequestLocale: (locale: string) => {
      currentRequestLocale = locale
      mockSetRequestLocale(locale)
    },
  }
})

async function renderStreamToString(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let html = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    html += decoder.decode(value, { stream: true })
  }
  return html
}

function escapeHtmlText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll("'", '&#x27;')
}

describe('Public Marketing Routes, Static RSC, Metadata, and Proxy Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    mockRootLocale.mockResolvedValue('id')
    currentRequestLocale = 'id'
  })

  describe('static marketing pages (/, /en, /terms, /en/terms, /privacy, /en/privacy)', () => {
    it('renders full 9-section landing page on / and /en without calling cookies() or headers()', async () => {
      mockRootLocale.mockResolvedValue('id')
      const idHtml = renderToStaticMarkup(
        await MarketingLocaleLayout({
          children: await MarketingHomePage(),
        }),
      )

      expect(idHtml).toContain('lang="id"')
      expect(idHtml).toContain('id="features"')
      expect(idHtml).toContain('id="themes"')
      expect(idHtml).toContain('id="pricing"')
      expect(idHtml).toContain('id="faq"')
      expect(idHtml).toContain(escapeHtmlText(idMarketing.pricing.headline))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.pricing.mostPopular))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.pricing.enterprisePrice))
      expect(idHtml).toContain(PLAN_DEFINITIONS.starter.priceDisplay)
      expect(idHtml).toContain(PLAN_DEFINITIONS.growth.priceDisplay)
      expect(idHtml).toContain(PLAN_DEFINITIONS.scale.priceDisplay)
      expect(idHtml).toContain('href="/register?plan=starter"')
      expect(idHtml).toContain('href="/register?plan=growth"')
      expect(idHtml).toContain('href="/register?plan=scale"')
      expect(idHtml).toContain(escapeHtmlText(idMarketing.faq.headline))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.faq.items['faq-1'].question))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.faq.items['faq-5'].question))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.finalCta.headline))
      expect(idHtml).toContain('cta-storefront-editor-3d.png')
      expect(idHtml).toContain('href="/help#editor"')
      expect(idHtml).toContain('href="/help#google-maps"')
      expect(idHtml).toContain('href="/terms"')
      expect(idHtml).toContain('href="/privacy"')
      expect(idHtml).toContain(`mailto:${SUPPORT_EMAIL}`)
      expect(idHtml).toContain(buildSupportWhatsAppUrl())
      expect(idHtml).toContain(idMarketing.footer.copyright)
      expect(idHtml).not.toMatch(/8 tema|gratis selamanya|mulai gratis/i)

      mockRootLocale.mockResolvedValue('en')
      const enHtml = renderToStaticMarkup(
        await MarketingLocaleLayout({
          children: await MarketingHomePage(),
        }),
      )

      expect(enHtml).toContain('lang="en"')
      expect(enHtml).toContain(escapeHtmlText(enMarketing.pricing.headline))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.pricing.mostPopular))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.pricing.enterprisePrice))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.faq.headline))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.faq.items['faq-4'].question))
      expect(enHtml).toContain('curated themes')
      expect(enHtml).toContain(escapeHtmlText(enMarketing.finalCta.headline))
      expect(enHtml).toContain('href="/en/help#editor"')
      expect(enHtml).toContain('href="/en/help#google-maps"')
      expect(enHtml).toContain('href="/en/terms"')
      expect(enHtml).toContain('href="/en/privacy"')
      expect(enHtml).not.toMatch(/8 themes|free forever|start free/i)

      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })

    it('renders unified Footer on /terms, /en/terms, /privacy, and /en/privacy without cookies() or headers()', async () => {
      mockRootLocale.mockResolvedValue('id')
      const termsIdHtml = renderToStaticMarkup(
        await MarketingLocaleLayout({ children: await TermsPage() }),
      )
      expect(termsIdHtml).toContain('href="/#features"')
      expect(termsIdHtml).toContain('href="/#pricing"')
      expect(termsIdHtml).toContain('href="/help#editor"')
      expect(termsIdHtml).toContain('href="/help#google-maps"')
      expect(termsIdHtml).toContain(buildSupportWhatsAppUrl())
      expect(termsIdHtml).toContain('aria-hidden="true"')

      mockRootLocale.mockResolvedValue('en')
      const privacyEnHtml = renderToStaticMarkup(
        await MarketingLocaleLayout({ children: await PrivacyPage() }),
      )
      expect(privacyEnHtml).toContain('href="/en#features"')
      expect(privacyEnHtml).toContain('href="/en#pricing"')
      expect(privacyEnHtml).toContain('href="/en/help#editor"')
      expect(privacyEnHtml).toContain('href="/en/help#google-maps"')
      expect(privacyEnHtml).toContain(buildSupportWhatsAppUrl())

      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })
  })

  describe('/help and /en/help Suspense auth streaming & unified Footer', () => {
    it('streams /help and /en/help with unified Footer for unauthenticated and authenticated sessions', async () => {
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())
      mockRootLocale.mockResolvedValue('id')
      const pageElementId = await HelpPage()
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()

      const idStream = await renderToReadableStream(
        await MarketingLocaleLayout({ children: pageElementId }),
      )
      await idStream.allReady
      const idHtml = await renderStreamToString(idStream)
      expect(idHtml).toContain('href="/#features"')
      expect(idHtml).toContain('href="/help#editor"')
      expect(idHtml).toContain('href="/help#google-maps"')
      expect(idHtml).toContain(idMarketing.navbar.login)

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(createMerchantSession())
      mockRootLocale.mockResolvedValue('en')
      const enStream = await renderToReadableStream(
        await MarketingLocaleLayout({ children: await HelpPage() }),
      )
      await enStream.allReady
      const enHtml = await renderStreamToString(enStream)
      expect(enHtml).toContain('href="/en#features"')
      expect(enHtml).toContain('href="/en/help#editor"')
      expect(enHtml).toContain('href="/dashboard"')
      expect(enHtml).toContain(enMarketing.help.backToDashboard)
    })
  })

  describe('buildMarketingMetadata', () => {
    it('emits canonical URLs, hreflang alternates, OpenGraph locales, and DEFAULT_BASE_DOMAIN across all routes', () => {
      const expectedHost = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN

      const routes = [
        { enPath: '/en', idPath: '/', segment: '' as const },
        { enPath: '/en/help', idPath: '/help', segment: 'help' as const },
        { enPath: '/en/terms', idPath: '/terms', segment: 'terms' as const },
        { enPath: '/en/privacy', idPath: '/privacy', segment: 'privacy' as const },
      ]

      for (const route of routes) {
        const idMeta = buildMarketingMetadata('id', route.segment)
        expect(idMeta.metadataBase?.toString()).toBe(`https://${expectedHost}/`)
        expect(idMeta.alternates?.canonical).toBe(route.idPath)
        expect(idMeta.alternates?.languages).toEqual({
          id: route.idPath,
          en: route.enPath,
          'x-default': route.idPath,
        })
        expect(idMeta.openGraph?.locale).toBe('id_ID')
        expect(idMeta.openGraph?.alternateLocale).toEqual(['en_US'])

        const enMeta = buildMarketingMetadata('en', route.segment)
        expect(enMeta.alternates?.canonical).toBe(route.enPath)
        expect(enMeta.alternates?.languages).toEqual({
          id: route.idPath,
          en: route.enPath,
          'x-default': route.idPath,
        })
        expect(enMeta.openGraph?.locale).toBe('en_US')
        expect(enMeta.openGraph?.alternateLocale).toEqual(['id_ID'])
      }
    })
  })

  describe('src/proxy.ts public marketing & asset pass-through', () => {
    it('routes /help, /terms, /privacy to unprefixed id locale, passes /en/* through, and passes /images/marketing/* through', async () => {
      for (const path of ['/help', '/terms', '/privacy']) {
        const res = await proxy(new NextRequest(`http://localhost:3000${path}`))
        expect(res.status).toBe(200)
        expect(res.headers.get('location')).toBeNull()
        expect(res.headers.get('x-middleware-rewrite')).toContain(`/id${path}`)
      }

      for (const path of ['/en', '/en/help', '/en/terms', '/en/privacy']) {
        const res = await proxy(new NextRequest(`http://localhost:3000${path}`))
        expect(res.status).toBe(200)
        expect(res.headers.get('location')).toBeNull()
        expect(res.headers.get('x-middleware-rewrite')).toBeNull()
      }

      for (const assetPath of [
        '/images/marketing/brand/mark-colored-trimmed.png',
        '/images/marketing/mockups/hero-dashboard-preview.png',
        '/images/marketing/mockups/cta-storefront-editor-3d.png',
        '/images/marketing/themes/theme-roast-craft.png',
      ]) {
        const res = await proxy(new NextRequest(`http://localhost:3000${assetPath}`))
        expect(res.status).toBe(200)
        expect(res.headers.get('location')).toBeNull()
        expect(res.headers.get('x-middleware-rewrite')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-next-intl-locale')).toBeNull()
      }
    })
  })
})
