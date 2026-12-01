import type { ComponentProps } from 'react'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { PLAN_DEFINITIONS } from '@/features/billing'
import { buildSupportWhatsAppUrl, SUPPORT_EMAIL } from '@/lib/config/support'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'

import { buildLandingPageLabels } from '../labels'
import { MarketingLandingPage } from './landing-page'

import '@/styles/globals.css'

const marketingReplaceMock = vi.fn()
const platformRefreshMock = vi.fn()
let mockedLocale: 'en' | 'id' = 'en'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: ComponentProps<'a'> & { href: string }) => {
    const localizedHref =
      mockedLocale === 'en'
        ? href === '/'
          ? '/en'
          : href.startsWith('/#')
            ? `/en${href.slice(1)}`
            : `/en${href}`
        : href
    return <a href={localizedHref} {...props} />
  },
  usePathname: () => '/',
  useRouter: () => ({
    replace: marketingReplaceMock,
  }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: platformRefreshMock,
  }),
}))

function renderLandingPage(locale: 'en' | 'id') {
  mockedLocale = locale
  const t = createLocaleTranslator(locale, 'marketing')

  return render(<MarketingLandingPage {...buildLandingPageLabels(t, locale)} locale={locale} />)
}

describe('MarketingLandingPage (9-section bilingual landing)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedLocale = 'en'
    document.cookie = 'NEXT_LOCALE=; path=/; max-age=0'
  })

  afterEach(async () => {
    await page.viewport(1280, 720)
  })

  it('renders all 9 sections in English with PLAN_DEFINITIONS pricing, FAQ accordion, Final CTA, and Footer', async () => {
    await page.viewport(1440, 900)
    await renderLandingPage('en')

    // 01 Navbar & 02 Hero & 03 Merchant Strip & 04 Bento & 05 Themes
    await expect
      .element(page.getByRole('heading', { level: 1 }))
      .toHaveTextContent(enMarketing.hero.headline)
    await expect.element(page.getByText(enMarketing.merchantStrip.caption)).toBeVisible()
    expect(document.querySelector('#features')).not.toBeNull()
    expect(document.querySelector('#themes')).not.toBeNull()

    // 05 ThemesMarquee accessibility: pause toggle & aria-hidden/inert duplicated track
    const pauseButton = page.getByRole('button', { name: enMarketing.themes.pauseLabel })
    await expect.element(pauseButton).toHaveAttribute('aria-pressed', 'false')
    await pauseButton.click()
    await expect
      .element(page.getByRole('button', { name: enMarketing.themes.playLabel }))
      .toHaveAttribute('aria-pressed', 'true')

    const duplicatedTrack = document.querySelector('#themes [aria-hidden="true"][inert]')
    expect(duplicatedTrack).not.toBeNull()

    // 06 Pricing driven dynamically from PLAN_DEFINITIONS
    const pricingSection = document.querySelector('#pricing')
    expect(pricingSection).not.toBeNull()
    await expect.element(page.getByText(enMarketing.pricing.headline)).toBeVisible()
    await expect.element(page.getByText(enMarketing.pricing.mostPopular)).toBeVisible()
    await expect.element(page.getByText(enMarketing.pricing.enterprisePrice)).toBeVisible()

    for (const tierId of ['starter', 'growth', 'scale'] as const) {
      const plan = PLAN_DEFINITIONS[tierId]
      expect(pricingSection?.textContent).toContain(plan.priceDisplay)
      expect(pricingSection?.textContent).toContain(String(plan.capabilities.maxProducts))
      expect(pricingSection?.textContent).toContain(String(plan.capabilities.maxCategories))

      const planLink = pricingSection?.querySelector(`a[href="/register?plan=${tierId}"]`)
      expect(planLink).not.toBeNull()
    }

    expect(pricingSection?.textContent).toContain('1,000')
    expect(pricingSection?.textContent).toContain(
      String(PLAN_DEFINITIONS.enterprise.capabilities.maxCategories),
    )

    const expectedEnterpriseHref = buildSupportWhatsAppUrl(
      enMarketing.pricing.enterpriseWhatsAppMessage,
    )
    const enterpriseLink = pricingSection?.querySelector(`a[href="${expectedEnterpriseHref}"]`)
    expect(enterpriseLink).not.toBeNull()
    expect(enterpriseLink?.getAttribute('target')).toBe('_blank')
    expect(enterpriseLink?.getAttribute('rel')).toContain('noopener')

    // 07 FAQ single-expand keyboard interaction
    const faqSection = document.querySelector('#faq')
    expect(faqSection).not.toBeNull()
    const faq1Trigger = page.getByRole('button', {
      name: enMarketing.faq.items['faq-1'].question,
    })
    const faq2Trigger = page.getByRole('button', {
      name: enMarketing.faq.items['faq-2'].question,
    })

    await expect.element(faq1Trigger).toHaveAttribute('aria-expanded', 'true')
    await expect.element(faq2Trigger).toHaveAttribute('aria-expanded', 'false')

    const faq2Element = faq2Trigger.element() as HTMLElement
    faq2Element.focus()
    await userEvent.keyboard('{Enter}')

    await expect.element(faq2Trigger).toHaveAttribute('aria-expanded', 'true')
    await expect.element(faq1Trigger).toHaveAttribute('aria-expanded', 'false')

    // 08 Final CTA
    await expect
      .element(page.getByRole('heading', { name: enMarketing.finalCta.headline }))
      .toBeVisible()
    const finalCtaImage = document.querySelector(
      'img[src="/images/marketing/mockups/cta-storefront-editor-3d.png"]',
    )
    expect(finalCtaImage).not.toBeNull()
    const scalePlanLink = pricingSection?.querySelector('a[href="/register?plan=scale"]')
    const finalCtaSection = document.querySelector('#final-cta-heading')?.closest('section')
    const finalPrimaryLink = finalCtaSection?.querySelector('a[href="/register"]')
    const finalSecondaryLink = finalCtaSection?.querySelector('a[href="#pricing"]')
    if (!scalePlanLink || !finalPrimaryLink || !finalSecondaryLink) {
      throw new Error('Expected featured Scale and Final CTA buttons to render')
    }
    expect(window.getComputedStyle(scalePlanLink).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(window.getComputedStyle(finalPrimaryLink).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(window.getComputedStyle(finalSecondaryLink).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

    // 09 Footer links & decorative aria-hidden brand stage
    const footer = document.querySelector('footer')
    expect(footer).not.toBeNull()
    expect(footer?.querySelector('a[href="/en/help#editor"]')).not.toBeNull()
    expect(footer?.querySelector('a[href="/en/help#google-maps"]')).not.toBeNull()
    expect(footer?.querySelector('a[href="/en/help"]')).not.toBeNull()
    expect(footer?.querySelector('a[href="/en/terms"]')).not.toBeNull()
    expect(footer?.querySelector('a[href="/en/privacy"]')).not.toBeNull()
    expect(footer?.querySelector(`a[href="mailto:${SUPPORT_EMAIL}"]`)).not.toBeNull()
    expect(footer?.querySelector(`a[href="${buildSupportWhatsAppUrl()}"]`)).not.toBeNull()
    expect(footer?.textContent).toContain(enMarketing.footer.copyright)

    const brandStage = footer?.querySelector('[aria-hidden="true"]')
    expect(brandStage).not.toBeNull()

    // Copy compliance checks
    const bodyText = document.body.textContent ?? ''
    expect(bodyText).not.toMatch(/8 themes|8 tema/i)
    expect(bodyText).not.toMatch(/free forever|gratis selamanya|start free|mulai gratis/i)
    expect(bodyText).not.toMatch(/\+Rp[^\n]*Enterprise|Enterprise[^\n]*\+Rp/i)
    expect(bodyText).not.toMatch(/kopi kenangan|janji jiwa|fore coffee|sociolla/i)
    expect(bodyText).toContain('curated themes')

    // Desktop zero horizontal overflow
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
  })

  it('renders full Indonesian landing page, supports LocaleSwitcher, mobile drawer, and zero mobile overflow at 375px', async () => {
    await page.viewport(375, 812)
    await renderLandingPage('id')

    await expect
      .element(page.getByRole('heading', { level: 1 }))
      .toHaveTextContent(idMarketing.hero.headline)
    await expect.element(page.getByText(idMarketing.pricing.headline)).toBeVisible()
    await expect.element(page.getByText(idMarketing.pricing.mostPopular)).toBeVisible()
    await expect.element(page.getByText(idMarketing.pricing.enterprisePrice)).toBeVisible()
    await expect.element(page.getByText(idMarketing.faq.headline)).toBeVisible()
    await expect.element(page.getByText(idMarketing.finalCta.headline)).toBeVisible()

    const footer = document.querySelector('footer')
    expect(footer?.querySelector('a[href="/help#editor"]')).not.toBeNull()
    expect(footer?.querySelector('a[href="/help#google-maps"]')).not.toBeNull()
    expect(footer?.querySelector('a[href="/terms"]')).not.toBeNull()
    expect(footer?.querySelector('a[href="/privacy"]')).not.toBeNull()

    // LocaleSwitcher in footer switches from id -> en (only visible switcher at 375px)
    const footerSwitchButton = page.getByRole('button', { name: 'Ganti ke English' }).last()
    await expect.element(footerSwitchButton).toBeVisible()
    await footerSwitchButton.click()
    expect(document.cookie).toContain('NEXT_LOCALE=en')
    expect(marketingReplaceMock).toHaveBeenCalledWith('/', { locale: 'en' })

    // Mobile drawer IconButton aria-label and Help & Docs link
    const menuTrigger = page.getByRole('button', { name: idMarketing.navbar.openMenu })
    await expect.element(menuTrigger).toBeVisible()
    await menuTrigger.click()
    await expect
      .element(page.getByRole('link', { name: idMarketing.navbar.help }))
      .toHaveAttribute('href', '/help')
    await userEvent.keyboard('{Escape}')

    // Mobile zero horizontal overflow & unclipped navbar menu trigger
    const navElement = document.querySelector('header nav')
    if (!navElement) {
      throw new Error('Expected header nav element to be rendered')
    }
    const navRect = navElement.getBoundingClientRect()
    const menuRect = menuTrigger.element().getBoundingClientRect()
    expect(navRect.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
    expect(menuRect.right).toBeLessThanOrEqual(navRect.right)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
  })
})
