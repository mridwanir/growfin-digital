import { NextRequest } from 'next/server'
import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import MarketingLocaleLayout from '@/app/(marketing)/[locale]/layout'
import MarketingHomePage from '@/app/(marketing)/[locale]/page'
import { PLAN_DEFINITIONS } from '@/features/billing'
import { buildSupportWhatsAppUrl, SUPPORT_EMAIL } from '@/lib/config/support'
import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'
import proxy from '@/proxy'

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

function escapeHtmlText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll("'", '&#x27;')
}

describe('Public Marketing Landing Routes (/, /en) & Proxy Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    mockRootLocale.mockResolvedValue('id')
    currentRequestLocale = 'id'
  })

  describe('static marketing landing pages (/ and /en)', () => {
    it('renders full 9-section landing page on / and /en without calling setRequestLocale(), cookies(), or headers()', async () => {
      mockRootLocale.mockResolvedValue('id')
      const idStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await MarketingHomePage(),
        }),
      )
      await idStream.allReady
      const idHtml = await new Response(idStream).text()

      expect(idHtml).toContain('lang="id"')
      expect(idHtml).toContain('id="features"')
      expect(idHtml).toContain(idMarketing.merchantStrip.caption)
      expect(idHtml).toContain(escapeHtmlText(idMarketing.bento.cards.googleMaps.description))
      expect(idHtml).toContain('id="themes"')
      expect(idHtml).toContain(escapeHtmlText(idMarketing.themes.headline))
      expect(idHtml).toContain('id="pricing"')
      expect(idHtml).toContain('id="faq"')
      expect(idHtml).toContain(escapeHtmlText(idMarketing.pricing.headline))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.pricing.mostPopular))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.pricing.enterprisePrice))
      expect(idHtml).toContain(PLAN_DEFINITIONS.starter.priceDisplay)
      expect(idHtml).toContain(PLAN_DEFINITIONS.growth.priceDisplay)
      expect(idHtml).toContain(PLAN_DEFINITIONS.scale.priceDisplay)
      expect(idHtml).toContain('href="/login"')
      expect(idHtml).toContain('href="/onboarding"')
      expect(idHtml).toContain('href="/onboarding?plan=starter"')
      expect(idHtml).toContain('href="/onboarding?plan=growth"')
      expect(idHtml).toContain('href="/onboarding?plan=scale"')
      expect(idHtml).toContain(
        buildSupportWhatsAppUrl(idMarketing.pricing.enterpriseWhatsAppMessage),
      )
      expect(idHtml).not.toContain('href="/register')
      expect(idHtml).toContain(escapeHtmlText(idMarketing.faq.headline))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.faq.items['faq-1'].question))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.faq.items['faq-5'].question))
      expect(idHtml).toContain(escapeHtmlText(idMarketing.finalCta.headline))
      expect(idHtml).toContain('hero-dashboard-preview.png')
      expect(idHtml).toContain('bento-storefront-editor.png')
      expect(idHtml).toContain('cta-storefront-editor-3d.png')
      expect(idHtml).toContain('href="/help#editor"')
      expect(idHtml).toContain('href="/help#google-maps"')
      expect(idHtml).toContain('href="/terms"')
      expect(idHtml).toContain('href="/privacy"')
      expect(idHtml).toContain(`mailto:${SUPPORT_EMAIL}`)
      expect(idHtml).toContain(buildSupportWhatsAppUrl())
      expect(idHtml).toContain(idMarketing.footer.copyright)
      expect(idHtml).not.toMatch(/8 tema|gratis selamanya|mulai gratis/i)
      const idFooterHtml = idHtml.slice(idHtml.indexOf('<footer'))
      expect(idFooterHtml).not.toContain('<button')
      expect(idFooterHtml).not.toContain('<div aria-hidden="true"')

      mockRootLocale.mockResolvedValue('en')
      const enStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await MarketingHomePage(),
        }),
      )
      await enStream.allReady
      const enHtml = await new Response(enStream).text()

      expect(enHtml).toContain('lang="en"')
      expect(enHtml).toContain(enMarketing.merchantStrip.caption)
      expect(enHtml).toContain(escapeHtmlText(enMarketing.bento.cards.googleMaps.description))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.themes.headline))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.themes.subhead))
      for (const theme of Object.values(enMarketing.themes.items)) {
        expect(enHtml).toContain(escapeHtmlText(theme.title))
        expect(enHtml).toContain(escapeHtmlText(theme.description))
      }
      expect(enHtml).toContain('data-marquee-viewport=""')
      expect(enHtml).toContain('data-marquee-track=""')
      expect(enHtml).toContain('tabindex="0"')
      expect(enHtml).toContain('animate-marquee')
      expect(enHtml).toContain('group-hover:paused')
      expect(enHtml).toContain('group-focus-within:paused')
      expect(enHtml).toContain('motion-reduce:animate-none')
      expect(enHtml).toContain('motion-reduce:hidden')
      expect(enHtml).toContain('aria-hidden="true"')
      expect(enHtml).toContain('inert=""')
      const themesSectionStart = enHtml.indexOf('id="themes"')
      const pricingSectionStart = enHtml.indexOf('id="pricing"')
      const enThemesHtml = enHtml.slice(themesSectionStart, pricingSectionStart)
      expect(enThemesHtml).not.toContain('<button')
      expect(enThemesHtml).not.toMatch(/Live|Soon|8 themes|Kopi Kenangan|Janji Jiwa|J\.CO|Erigo/)

      expect(enHtml).toContain(escapeHtmlText(enMarketing.pricing.headline))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.pricing.mostPopular))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.pricing.enterprisePrice))
      expect(enHtml).toContain('1,000')
      expect(enHtml).toContain(String(PLAN_DEFINITIONS.enterprise.capabilities.maxCategories))
      expect(enHtml).toContain(
        buildSupportWhatsAppUrl(enMarketing.pricing.enterpriseWhatsAppMessage),
      )
      expect(enHtml).toContain('href="/login"')
      expect(enHtml).toContain('href="/onboarding"')
      expect(enHtml).toContain('href="/onboarding?plan=starter"')
      expect(enHtml).toContain('href="/onboarding?plan=growth"')
      expect(enHtml).toContain('href="/onboarding?plan=scale"')
      expect(enHtml).not.toContain('href="/register')
      expect(enHtml).toContain(escapeHtmlText(enMarketing.faq.headline))
      expect(enHtml).toContain(escapeHtmlText(enMarketing.faq.items['faq-4'].question))
      expect(enHtml).toContain('curated themes')
      expect(enHtml).toContain(escapeHtmlText(enMarketing.finalCta.headline))
      expect(enHtml).toContain('href="/en/help#editor"')
      expect(enHtml).toContain('href="/en/help#google-maps"')
      expect(enHtml).toContain('href="/en/terms"')
      expect(enHtml).toContain('href="/en/privacy"')
      expect(enHtml).not.toMatch(
        /8 themes|free forever|start free|kopi kenangan|janji jiwa|fore coffee|sociolla/i,
      )

      expect(mockSetRequestLocale).not.toHaveBeenCalled()
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })
  })

  describe('src/proxy.ts public marketing & asset pass-through', () => {
    it('routes /, /help, /terms, /privacy to unprefixed id locale, passes /en/* through, and passes /images/marketing/* through', async () => {
      for (const path of ['/', '/help', '/terms', '/privacy']) {
        const res = await proxy(new NextRequest(`http://localhost:3000${path}`))
        expect(res.status).toBe(200)
        expect(res.headers.get('location')).toBeNull()
        expect(res.headers.get('x-middleware-rewrite')).toContain(
          path === '/' ? '/id' : `/id${path}`,
        )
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
