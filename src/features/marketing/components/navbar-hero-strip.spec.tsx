import type { ComponentProps } from 'react'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import enMarketing from '@/lib/i18n/messages/en/marketing.json'
import idMarketing from '@/lib/i18n/messages/id/marketing.json'

import { HeroSection } from './hero-section'
import { MerchantStrip } from './merchant-strip'
import { Navbar } from './navbar'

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

describe('Marketing Navbar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedLocale = 'en'
  })

  afterEach(async () => {
    await page.viewport(1280, 720)
  })

  it('renders sticky desktop navbar with brand lockup, section anchors, LocaleSwitcher, Log in, and Get started', async () => {
    await page.viewport(1280, 720)

    render(<Navbar labels={enMarketing.navbar} locale="en" />)

    const brandLink = page.getByRole('link', { name: 'MeracikWeb' })
    await expect.element(brandLink).toBeVisible()
    await expect.element(brandLink).toHaveAttribute('href', '/en')

    await expect
      .element(page.getByRole('link', { name: 'Features' }))
      .toHaveAttribute('href', '#features')
    await expect
      .element(page.getByRole('link', { name: 'Themes' }))
      .toHaveAttribute('href', '#themes')
    await expect
      .element(page.getByRole('link', { name: 'Pricing' }))
      .toHaveAttribute('href', '#pricing')
    await expect.element(page.getByRole('link', { name: 'FAQ' })).toHaveAttribute('href', '#faq')

    await expect
      .element(page.getByRole('link', { name: 'Log in' }))
      .toHaveAttribute('href', '/login')
    await expect
      .element(page.getByRole('link', { name: 'Get started' }))
      .toHaveAttribute('href', '/register')

    const enButton = page.getByRole('button', { name: 'Switch to English' })
    const idButton = page.getByRole('button', { name: 'Switch to Indonesian' })
    await expect.element(enButton).toHaveAttribute('aria-pressed', 'true')
    await expect.element(idButton).toHaveAttribute('aria-pressed', 'false')

    await idButton.click()
    expect(marketingReplaceMock).toHaveBeenCalledWith('/', { locale: 'id' })
  })

  it('prefixes section anchors with / on subpages and supports Indonesian labels', async () => {
    await page.viewport(1280, 720)
    mockedLocale = 'id'

    render(<Navbar anchorPrefix="/" labels={idMarketing.navbar} locale="id" />)

    const brandLink = page.getByRole('link', { name: 'MeracikWeb' })
    await expect.element(brandLink).toHaveAttribute('href', '/')
    await expect
      .element(page.getByRole('link', { name: 'Fitur' }))
      .toHaveAttribute('href', '/#features')
    await expect
      .element(page.getByRole('link', { name: 'Tema' }))
      .toHaveAttribute('href', '/#themes')
    await expect
      .element(page.getByRole('link', { name: 'Harga' }))
      .toHaveAttribute('href', '/#pricing')
    await expect.element(page.getByRole('link', { name: 'FAQ' })).toHaveAttribute('href', '/#faq')
  })

  it('opens 44x44 mobile menu Sheet drawer with Help & Docs and closes on navigation or Escape', async () => {
    await page.viewport(390, 844)

    render(<Navbar labels={enMarketing.navbar} locale="en" />)

    const menuTrigger = page.getByRole('button', { name: enMarketing.navbar.openMenu })
    await expect.element(menuTrigger).toBeVisible()

    const triggerRect = menuTrigger.element().getBoundingClientRect()
    expect(triggerRect.width).toBe(44)
    expect(triggerRect.height).toBe(44)

    await menuTrigger.click()

    const dialog = page.getByRole('dialog')
    await expect.element(dialog).toBeVisible()

    const helpLink = dialog.getByRole('link', { name: 'Help & Docs' })
    await expect.element(helpLink).toBeVisible()
    await expect.element(helpLink).toHaveAttribute('href', '/en/help')

    await expect
      .element(dialog.getByRole('link', { name: 'Log in' }))
      .toHaveAttribute('href', '/login')
    await expect
      .element(dialog.getByRole('link', { name: 'Get started' }))
      .toHaveAttribute('href', '/register')

    await dialog.getByRole('link', { name: 'Features' }).click()
    await expect.element(dialog).not.toBeInTheDocument()

    await menuTrigger.click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('Marketing HeroSection', () => {
  it('renders bilingual hero copy, CTAs, dynamic 7-product and Rp 299.000 trust line, and preview image', async () => {
    render(<HeroSection labels={enMarketing.hero} />)

    const heading = page.getByRole('heading', {
      name: 'Launch your online storefront in minutes.',
      level: 1,
    })
    await expect.element(heading).toBeVisible()

    await expect.element(page.getByText(enMarketing.hero.subhead)).toBeVisible()

    await expect
      .element(page.getByRole('link', { name: 'Build and preview free' }))
      .toHaveAttribute('href', '/register')
    await expect
      .element(page.getByRole('link', { name: 'Browse themes' }))
      .toHaveAttribute('href', '#themes')

    await expect
      .element(
        page.getByText('Build and preview free with up to 7 products. Publish from Rp 299.000.'),
      )
      .toBeVisible()

    const heroImage = page.getByRole('img', { name: enMarketing.hero.imageAlt })
    await expect.element(heroImage).toBeVisible()
    await expect
      .element(heroImage)
      .toHaveAttribute('src', '/images/marketing/mockups/hero-dashboard-preview.png')
  })

  it('renders Indonesian hero copy with dynamic draft cap and starter price', async () => {
    render(<HeroSection labels={idMarketing.hero} />)

    await expect
      .element(
        page.getByRole('heading', {
          name: 'Luncurkan etalase online bisnis Anda dalam hitungan menit.',
          level: 1,
        }),
      )
      .toBeVisible()
    await expect
      .element(
        page.getByText('Buat dan pratinjau gratis hingga 7 produk. Publikasikan mulai Rp 299.000.'),
      )
      .toBeVisible()
  })
})

describe('Marketing MerchantStrip', () => {
  it('renders Indonesian caption and all 5 canonical business type badges without third-party trademarks', async () => {
    render(<MerchantStrip labels={idMarketing.merchantStrip} />)

    await expect
      .element(page.getByText('Dirancang untuk bisnis lokal di seluruh Indonesia'))
      .toBeVisible()

    for (const label of [
      'Makanan & Minuman',
      'Kecantikan & Kebugaran',
      'Jasa & Layanan',
      'Perhotelan & Venue',
      'Ritel & Toko',
    ]) {
      await expect.element(page.getByText(label)).toBeVisible()
    }

    const textContent = document.body.textContent ?? ''
    for (const retiredBrand of ['Kopi Kenangan', 'Janji Jiwa', 'J.CO', 'Erigo', '1,200+']) {
      expect(textContent).not.toContain(retiredBrand)
    }
  })

  it('renders English caption and all 5 canonical business type badges', async () => {
    render(<MerchantStrip labels={enMarketing.merchantStrip} />)

    await expect
      .element(page.getByText('Built for local businesses across Indonesia'))
      .toBeVisible()

    for (const label of [
      'Food & Beverage',
      'Beauty & Wellness',
      'Services',
      'Hospitality',
      'Retail',
    ]) {
      await expect.element(page.getByText(label)).toBeVisible()
    }
  })
})
