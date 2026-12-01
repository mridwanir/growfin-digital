import type { ComponentProps } from 'react'

import NextLink from 'next/link'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'

import { HelpCenter } from './help-center'

import '@/styles/globals.css'

const marketingReplaceMock = vi.fn()
const platformRefreshMock = vi.fn()
let mockedLocale: 'en' | 'id' = 'en'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: ComponentProps<'a'> & { href: string }) => {
    const localizedHref =
      mockedLocale === 'en' && href.startsWith('/') && !href.startsWith('/en')
        ? href === '/'
          ? '/en'
          : `/en${href}`
        : href
    return <a href={localizedHref} {...props} />
  },
  usePathname: () => '/help',
  useRouter: () => ({
    replace: marketingReplaceMock,
  }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: platformRefreshMock,
  }),
}))

const enFooterLabels = {
  copyright: '© 2026 MeracikWeb. All rights reserved.',
  privacyLink: enMarketing.footer.privacyLink,
  tagline: enMarketing.footer.tagline,
  termsLink: enMarketing.footer.termsLink,
}

const idFooterLabels = {
  copyright: '© 2026 MeracikWeb. Seluruh hak cipta dilindungi.',
  privacyLink: idMarketing.footer.privacyLink,
  tagline: idMarketing.footer.tagline,
  termsLink: idMarketing.footer.termsLink,
}

describe('HelpCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedLocale = 'en'
  })

  it('renders 5 quick-start guide cards, deterministic #editor and #google-maps anchors, and support links', async () => {
    await page.viewport(1280, 720)

    render(
      <HelpCenter
        footerLabels={enFooterLabels}
        labels={enMarketing.help}
        locale="en"
        navbarLabels={enMarketing.navbar}
      />,
    )

    await expect
      .element(page.getByRole('heading', { name: enMarketing.help.title, level: 1 }))
      .toBeVisible()

    const googleMapsCard = document.getElementById('google-maps')
    const editorCard = document.getElementById('editor')
    expect(googleMapsCard).not.toBeNull()
    expect(editorCard).not.toBeNull()
    expect(googleMapsCard?.className).toContain('scroll-mt-24')
    expect(editorCard?.className).toContain('scroll-mt-24')

    await expect
      .element(page.getByRole('link', { name: enMarketing.help.guides.googleMaps.ctaLabel }))
      .toHaveAttribute('href', '/onboarding')
    await expect
      .element(page.getByRole('link', { name: enMarketing.help.guides.products.ctaLabel }))
      .toHaveAttribute('href', '/dashboard/products')
    await expect
      .element(page.getByRole('link', { name: enMarketing.help.guides.editor.ctaLabel }))
      .toHaveAttribute('href', '/dashboard/editor')
    await expect
      .element(page.getByRole('link', { name: enMarketing.help.guides.whatsapp.ctaLabel }))
      .toHaveAttribute('href', '/dashboard/settings?tab=general')
    await expect
      .element(page.getByRole('link', { name: enMarketing.help.guides.billing.ctaLabel }))
      .toHaveAttribute('href', '/dashboard/settings?tab=billing')

    const whatsappLink = page.getByRole('link', { name: enMarketing.help.whatsappCta })
    await expect.element(whatsappLink).toBeVisible()
    expect(whatsappLink.element().getAttribute('href')).toContain('https://wa.me/6289630352370')

    await expect
      .element(page.getByRole('link', { name: enMarketing.help.emailCta }))
      .toHaveAttribute('href', 'mailto:support@meracikweb.id')

    await expect
      .element(page.getByRole('link', { name: enMarketing.footer.termsLink }))
      .toHaveAttribute('href', '/en/terms')
    await expect
      .element(page.getByRole('link', { name: enMarketing.footer.privacyLink }))
      .toHaveAttribute('href', '/en/privacy')
  })

  it('supports single-expand keyboard interaction across the 4 troubleshooting FAQ items', async () => {
    await page.viewport(1280, 720)

    render(
      <HelpCenter
        footerLabels={enFooterLabels}
        labels={enMarketing.help}
        locale="en"
        navbarLabels={enMarketing.navbar}
      />,
    )

    const faq1 = page.getByRole('button', { name: enMarketing.help.faqs.draftStatus.question })
    const faq2 = page.getByRole('button', { name: enMarketing.help.faqs.whatsappButton.question })
    const faq3 = page.getByRole('button', { name: enMarketing.help.faqs.customDomain.question })
    const faq4 = page.getByRole('button', { name: enMarketing.help.faqs.analyticsPrivacy.question })

    await expect.element(faq1).toHaveAttribute('aria-expanded', 'true')
    await expect.element(faq2).toHaveAttribute('aria-expanded', 'false')
    await expect.element(faq3).toHaveAttribute('aria-expanded', 'false')
    await expect.element(faq4).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByText(enMarketing.help.faqs.draftStatus.answer)).toBeVisible()

    faq2.element().focus()
    await expect.element(faq2).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    await expect.element(faq2).toHaveAttribute('aria-expanded', 'true')
    await expect.element(faq1).toHaveAttribute('aria-expanded', 'false')
    await expect.element(page.getByText(enMarketing.help.faqs.whatsappButton.answer)).toBeVisible()
    await expect
      .element(page.getByText(enMarketing.help.faqs.draftStatus.answer))
      .not.toBeInTheDocument()

    await userEvent.keyboard(' ')
    await expect.element(faq2).toHaveAttribute('aria-expanded', 'false')
    await expect
      .element(page.getByText(enMarketing.help.faqs.whatsappButton.answer))
      .not.toBeInTheDocument()
  })

  it('renders custom Indonesian auth header slots when provided', async () => {
    await page.viewport(1280, 720)
    mockedLocale = 'id'

    render(
      <HelpCenter
        footerLabels={idFooterLabels}
        labels={idMarketing.help}
        locale="id"
        navbarLabels={idMarketing.navbar}
        desktopActionsSlot={
          <NextLink href="/dashboard">{idMarketing.help.backToDashboard}</NextLink>
        }
        mobileActionsSlot={
          <NextLink href="/dashboard">{idMarketing.help.backToDashboard}</NextLink>
        }
      />,
    )

    await expect
      .element(page.getByRole('heading', { name: idMarketing.help.title, level: 1 }))
      .toBeVisible()
    await expect
      .element(page.getByRole('link', { name: idMarketing.help.backToDashboard }).first())
      .toHaveAttribute('href', '/dashboard')
    await expect
      .element(page.getByRole('link', { name: idMarketing.footer.termsLink }))
      .toHaveAttribute('href', '/terms')
  })
})
