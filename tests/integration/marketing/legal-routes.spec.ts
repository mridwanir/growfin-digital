import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import MarketingLocaleLayout from '@/app/(marketing)/[locale]/layout'
import PrivacyPage, {
  generateMetadata as generatePrivacyMetadata,
} from '@/app/(marketing)/[locale]/privacy/page'
import TermsPage, {
  generateMetadata as generateTermsMetadata,
} from '@/app/(marketing)/[locale]/terms/page'
import { getLegalRoutesForLocale } from '@/features/auth'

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
  usePathname: vi.fn(() => '/terms'),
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

describe('Marketing legal routes (/terms and /privacy)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRootLocale.mockResolvedValue('id')
    currentRequestLocale = 'id'
  })

  describe('/terms and /en/terms', () => {
    it('renders localized /terms and /en/terms under LegalPageShell without calling setRequestLocale(), cookies(), or headers()', async () => {
      const idMeta = await generateTermsMetadata({ params: Promise.resolve({ locale: 'id' }) })
      expect(idMeta.alternates?.canonical).toBe('/terms')
      expect(idMeta.alternates?.languages).toEqual({
        id: '/terms',
        en: '/en/terms',
        'x-default': '/terms',
      })
      expect(idMeta.openGraph?.locale).toBe('id_ID')
      expect(idMeta.openGraph?.alternateLocale).toEqual(['en_US'])

      const enMeta = await generateTermsMetadata({ params: Promise.resolve({ locale: 'en' }) })
      expect(enMeta.alternates?.canonical).toBe('/en/terms')
      expect(enMeta.alternates?.languages).toEqual({
        id: '/terms',
        en: '/en/terms',
        'x-default': '/terms',
      })
      expect(enMeta.openGraph?.locale).toBe('en_US')
      expect(enMeta.openGraph?.alternateLocale).toEqual(['id_ID'])

      mockRootLocale.mockResolvedValue('id')
      const idStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await TermsPage(),
        }),
      )
      await idStream.allReady
      const idHtml = await new Response(idStream).text()
      expect(idHtml).toContain('lang="id"')
      expect(idHtml).toContain('Syarat &amp; Ketentuan')
      expect(idHtml).toContain('href="/#features"')
      expect(idHtml).toContain('href="/terms"')
      expect(idHtml).toContain('href="/privacy"')
      expect(idHtml).toContain('href="/help"')
      expect(idHtml).toContain('© 2026 MeracikWeb')
      expect(idHtml).toContain('support@meracikweb.id')
      expect(idHtml).toContain('.meracikweb.id')
      expect(idHtml).toContain('.com')
      expect(idHtml).toContain('.id')
      expect(idHtml).toContain('WhatsApp')
      expect(idHtml).toContain('Midtrans')

      mockRootLocale.mockResolvedValue('en')
      const enStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await TermsPage(),
        }),
      )
      await enStream.allReady
      const enHtml = await new Response(enStream).text()
      expect(enHtml).toContain('lang="en"')
      expect(enHtml).toContain('Terms of Service')
      expect(enHtml).toContain('href="/en#features"')
      expect(enHtml).toContain('href="/en/terms"')
      expect(enHtml).toContain('href="/en/privacy"')
      expect(enHtml).toContain('href="/en/help"')
      expect(enHtml).toContain('© 2026 MeracikWeb')
      expect(enHtml).toContain('support@meracikweb.id')
      expect(enHtml).toContain('.meracikweb.id')
      expect(enHtml).toContain('.com')
      expect(enHtml).toContain('.id')
      expect(enHtml).toContain('WhatsApp')
      expect(enHtml).toContain('Midtrans')
      expect(mockSetRequestLocale).not.toHaveBeenCalled()
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })

    it('invokes notFound() for unsupported locale on /terms', async () => {
      mockRootLocale.mockResolvedValueOnce('fr')

      await expect(TermsPage()).rejects.toThrow('NEXT_NOT_FOUND')
    })
  })

  describe('/privacy and /en/privacy', () => {
    it('renders localized /privacy and /en/privacy under LegalPageShell without calling setRequestLocale(), cookies(), or headers()', async () => {
      const idMeta = await generatePrivacyMetadata({ params: Promise.resolve({ locale: 'id' }) })
      expect(idMeta.alternates?.canonical).toBe('/privacy')
      expect(idMeta.alternates?.languages).toEqual({
        id: '/privacy',
        en: '/en/privacy',
        'x-default': '/privacy',
      })
      expect(idMeta.openGraph?.locale).toBe('id_ID')
      expect(idMeta.openGraph?.alternateLocale).toEqual(['en_US'])

      const enMeta = await generatePrivacyMetadata({ params: Promise.resolve({ locale: 'en' }) })
      expect(enMeta.alternates?.canonical).toBe('/en/privacy')
      expect(enMeta.alternates?.languages).toEqual({
        id: '/privacy',
        en: '/en/privacy',
        'x-default': '/privacy',
      })
      expect(enMeta.openGraph?.locale).toBe('en_US')
      expect(enMeta.openGraph?.alternateLocale).toEqual(['id_ID'])

      mockRootLocale.mockResolvedValue('id')
      const idStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await PrivacyPage(),
        }),
      )
      await idStream.allReady
      const idHtml = await new Response(idStream).text()
      expect(idHtml).toContain('lang="id"')
      expect(idHtml).toContain('Kebijakan Privasi')
      expect(idHtml).toContain('href="/#features"')
      expect(idHtml).toContain('href="/terms"')
      expect(idHtml).toContain('href="/privacy"')
      expect(idHtml).toContain('href="/help"')
      expect(idHtml).toContain('© 2026 MeracikWeb')
      expect(idHtml).toContain('support@meracikweb.id')
      expect(idHtml).toContain('Google OAuth')
      expect(idHtml).toContain('Google Maps')
      expect(idHtml).toContain('Google Places')
      expect(idHtml).toContain('Cloudinary')
      expect(idHtml).not.toContain('S3/R2')
      expect(idHtml).toContain('Visitor Hash')

      mockRootLocale.mockResolvedValue('en')
      const enStream = await renderToReadableStream(
        await MarketingLocaleLayout({
          children: await PrivacyPage(),
        }),
      )
      await enStream.allReady
      const enHtml = await new Response(enStream).text()
      expect(enHtml).toContain('lang="en"')
      expect(enHtml).toContain('Privacy Policy')
      expect(enHtml).toContain('href="/en#features"')
      expect(enHtml).toContain('href="/en/terms"')
      expect(enHtml).toContain('href="/en/privacy"')
      expect(enHtml).toContain('href="/en/help"')
      expect(enHtml).toContain('© 2026 MeracikWeb')
      expect(enHtml).toContain('support@meracikweb.id')
      expect(enHtml).toContain('Google OAuth')
      expect(enHtml).toContain('Google Maps')
      expect(enHtml).toContain('Google Places')
      expect(enHtml).toContain('Cloudinary')
      expect(enHtml).not.toContain('S3/R2')
      expect(enHtml).toContain('Visitor Hash')
      expect(mockSetRequestLocale).not.toHaveBeenCalled()
      expect(mockCookies).not.toHaveBeenCalled()
      expect(mockHeaders).not.toHaveBeenCalled()
    })

    it('invokes notFound() for unsupported locale on /privacy', async () => {
      mockRootLocale.mockResolvedValueOnce('fr')

      await expect(PrivacyPage()).rejects.toThrow('NEXT_NOT_FOUND')
    })
  })

  describe('auth onboarding legal routes parity', () => {
    it('matches getLegalRoutesForLocale paths for id and en', () => {
      expect(getLegalRoutesForLocale('id')).toEqual({
        privacyHref: '/privacy',
        termsHref: '/terms',
      })
      expect(getLegalRoutesForLocale('en')).toEqual({
        privacyHref: '/en/privacy',
        termsHref: '/en/terms',
      })
    })
  })
})
