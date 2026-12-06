import type { AuthSession } from '@/lib/auth/server'

import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import HelpPage, { generateMetadata } from '@/app/(marketing)/[locale]/help/page'
import MarketingLocaleLayout from '@/app/(marketing)/[locale]/layout'
import { auth } from '@/lib/auth/server'
import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'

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
  usePathname: vi.fn(() => '/help'),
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
  // Vitest hoists vi.mock factories before module-level imports are initialized.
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

async function renderStreamToString(stream: ReadableStream<Uint8Array>): Promise<string> {
  const response = new Response(stream)
  return response.text()
}

function escapeHtmlText(text: string): string {
  return text.replaceAll('&', '&amp;')
}

describe('/help and /en/help RSC integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    mockRootLocale.mockResolvedValue('id')
    currentRequestLocale = 'id'
  })

  it('generates localized metadata with canonical and hreflang alternates for id and en', async () => {
    const idMeta = await generateMetadata({ params: Promise.resolve({ locale: 'id' }) })
    expect(idMeta.title).toBe(idMarketing.pages.help.title)
    expect(idMeta.alternates?.canonical).toBe('/help')
    expect(idMeta.alternates?.languages).toEqual({
      id: '/help',
      en: '/en/help',
      'x-default': '/help',
    })

    const enMeta = await generateMetadata({ params: Promise.resolve({ locale: 'en' }) })
    expect(enMeta.title).toBe(enMarketing.pages.help.title)
    expect(enMeta.alternates?.canonical).toBe('/en/help')
    expect(enMeta.alternates?.languages).toEqual({
      id: '/help',
      en: '/en/help',
      'x-default': '/help',
    })
  })

  it('renders unauthenticated /help and /en/help with Log in, Get started, 5 guides, 4 FAQs, and support links', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(createUnauthenticatedSession())

    mockRootLocale.mockResolvedValue('id')
    const idStream = await renderToReadableStream(
      await MarketingLocaleLayout({
        children: await HelpPage(),
      }),
    )
    await idStream.allReady
    const idHtml = await renderStreamToString(idStream)

    expect(idHtml).toContain('lang="id"')
    expect(idHtml).toContain('id="google-maps"')
    expect(idHtml).toContain('id="editor"')
    expect(idHtml).toContain('scroll-mt-24')
    expect(idHtml).toContain('href="/onboarding"')
    expect(idHtml).toContain('href="/dashboard/products"')
    expect(idHtml).toContain('href="/dashboard/editor"')
    expect(idHtml).toContain('href="/dashboard/settings?tab=general"')
    expect(idHtml).toContain('href="/dashboard/settings?tab=billing"')
    expect(idHtml).toContain('href="/terms"')
    expect(idHtml).toContain('href="/privacy"')
    expect(idHtml).toContain(escapeHtmlText(idMarketing.help.guides.googleMaps.title))
    expect(idHtml).toContain(escapeHtmlText(idMarketing.help.guides.products.title))
    expect(idHtml).toContain(escapeHtmlText(idMarketing.help.guides.editor.title))
    expect(idHtml).toContain(escapeHtmlText(idMarketing.help.guides.whatsapp.title))
    expect(idHtml).toContain(escapeHtmlText(idMarketing.help.guides.billing.title))
    expect(idHtml).toContain(escapeHtmlText(idMarketing.help.faqs.draftStatus.question))
    expect(idHtml).toContain(escapeHtmlText(idMarketing.help.faqs.analyticsPrivacy.question))
    expect(idHtml).toContain('https://wa.me/6289630352370')
    expect(idHtml).toContain('mailto:support@meracikweb.id')
    expect(idHtml).toContain('href="/login"')
    expect(idHtml).not.toContain('href="/register"')
    expect(idHtml).toContain(idMarketing.navbar.login)
    expect(idHtml).toContain(idMarketing.navbar.register)
    expect(idHtml).not.toContain(idMarketing.help.backToDashboard)

    mockRootLocale.mockResolvedValue('en')
    const enStream = await renderToReadableStream(
      await MarketingLocaleLayout({
        children: await HelpPage(),
      }),
    )
    await enStream.allReady
    const enHtml = await renderStreamToString(enStream)

    expect(enHtml).toContain('lang="en"')
    expect(enHtml).toContain('id="google-maps"')
    expect(enHtml).toContain('id="editor"')
    expect(enHtml).toContain('href="/en/terms"')
    expect(enHtml).toContain('href="/en/privacy"')
    expect(enHtml).toContain(escapeHtmlText(enMarketing.help.guides.billing.title))
    expect(enHtml).toContain(escapeHtmlText(enMarketing.help.faqs.customDomain.question))
    expect(enHtml).toContain('href="/login"')
    expect(enHtml).toContain('href="/onboarding"')
    expect(enHtml).not.toContain('href="/register"')
    expect(enHtml).toContain(enMarketing.navbar.login)
    expect(enHtml).toContain(enMarketing.navbar.register)
    expect(enHtml).not.toContain(enMarketing.help.backToDashboard)
    expect(mockSetRequestLocale).not.toHaveBeenCalled()
  })

  it('renders authenticated /help and /en/help with Back to Dashboard linking to /dashboard', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(createMerchantSession())

    mockRootLocale.mockResolvedValue('id')
    const idStream = await renderToReadableStream(
      await MarketingLocaleLayout({
        children: await HelpPage(),
      }),
    )
    await idStream.allReady
    const idHtml = await renderStreamToString(idStream)

    expect(idHtml).toContain('href="/dashboard"')
    expect(idHtml).toContain(idMarketing.help.backToDashboard)

    mockRootLocale.mockResolvedValue('en')
    const enStream = await renderToReadableStream(
      await MarketingLocaleLayout({
        children: await HelpPage(),
      }),
    )
    await enStream.allReady
    const enHtml = await renderStreamToString(enStream)

    expect(enHtml).toContain('href="/dashboard"')
    expect(enHtml).toContain(enMarketing.help.backToDashboard)
  })

  it('keeps the outer shell non-blocking while getSession is pending inside Suspense', async () => {
    const { promise: deferredSession, resolve: resolveSession } =
      Promise.withResolvers<AuthSession | null>()
    vi.spyOn(auth.api, 'getSession').mockReturnValue(deferredSession)

    mockRootLocale.mockResolvedValue('en')
    const pageElement = await HelpPage()
    expect(mockCookies).not.toHaveBeenCalled()
    expect(mockHeaders).not.toHaveBeenCalled()

    const stream = await renderToReadableStream(
      await MarketingLocaleLayout({
        children: pageElement,
      }),
    )

    const reader = stream.getReader()
    const decoder = new TextDecoder()
    let shellHtml = ''
    while (!shellHtml.includes('id="editor"')) {
      const { done, value } = await reader.read()
      if (done || !value) {
        break
      }
      shellHtml += decoder.decode(value, { stream: true })
    }

    expect(shellHtml).toContain('id="google-maps"')
    expect(shellHtml).toContain('id="editor"')
    expect(shellHtml).toContain(enMarketing.navbar.login)
    expect(shellHtml).toContain(enMarketing.navbar.register)
    expect(shellHtml).toContain('href="/onboarding"')
    expect(shellHtml).not.toContain('href="/register"')
    expect(shellHtml).not.toContain(enMarketing.help.backToDashboard)

    resolveSession(createMerchantSession())

    let remainingHtml = shellHtml
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      remainingHtml += decoder.decode(value, { stream: true })
    }

    expect(remainingHtml).toContain(enMarketing.help.backToDashboard)
    expect(remainingHtml).toContain('href="/dashboard"')
  })

  it('calls notFound() for unsupported locale params', async () => {
    mockRootLocale.mockResolvedValueOnce('fr')

    await expect(HelpPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
