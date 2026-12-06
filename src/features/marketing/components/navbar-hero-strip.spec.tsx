import type { ComponentProps } from 'react'

import NextLink from 'next/link'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { Navbar } from './navbar'

import '@/styles/globals.css'

const marketingReplaceMock = vi.fn()
const platformRefreshMock = vi.fn()
let mockedLocale: 'en' | 'id' = 'en'
const enMarketing = getTestMessagesForLocale('en').marketing
const idMarketing = getTestMessagesForLocale('id').marketing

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
    document.cookie = 'NEXT_LOCALE=; path=/; max-age=0'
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
      .toHaveAttribute('href', '/onboarding')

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
    await expect
      .element(page.getByRole('link', { name: idMarketing.navbar.login }))
      .toHaveAttribute('href', '/login')
    await expect
      .element(page.getByRole('link', { name: idMarketing.navbar.register }))
      .toHaveAttribute('href', '/onboarding')
  })

  it('opens 44x44 mobile menu Sheet drawer with Help & Docs and closes on navigation or Escape', async () => {
    await page.viewport(390, 844)

    render(<Navbar labels={enMarketing.navbar} locale="en" />)

    await expect
      .element(page.getByRole('link', { name: 'Get started' }))
      .toHaveAttribute('href', '/onboarding')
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
      .toHaveAttribute('href', '/onboarding')

    await dialog.getByRole('link', { name: 'Features' }).click()
    await expect.element(dialog).not.toBeInTheDocument()

    await menuTrigger.click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders separate mobileHeaderActionSlot and mobileDrawerActionsSlot at 375px viewport', async () => {
    await page.viewport(375, 812)

    await render(
      <Navbar
        labels={enMarketing.navbar}
        locale="en"
        mobileHeaderActionSlot={<NextLink href="/dashboard">Back to Dashboard</NextLink>}
        mobileDrawerActionsSlot={
          <NextLink className="w-full" href="/dashboard">
            Back to Dashboard
          </NextLink>
        }
      />,
    )

    await expect.element(page.getByRole('link', { name: 'Back to Dashboard' })).toBeVisible()

    const menuTrigger = page.getByRole('button', { name: enMarketing.navbar.openMenu })
    await menuTrigger.click()

    const dialog = page.getByRole('dialog')
    await expect.element(dialog).toBeVisible()
    await expect
      .element(dialog.getByRole('link', { name: 'Back to Dashboard' }))
      .toHaveAttribute('href', '/dashboard')
  })

  it('switches locale inside the Indonesian mobile drawer and keeps 375px layout free of horizontal overflow', async () => {
    await page.viewport(375, 812)
    mockedLocale = 'id'

    await render(<Navbar labels={idMarketing.navbar} locale="id" />)

    const menuTrigger = page.getByRole('button', { name: idMarketing.navbar.openMenu })
    await expect.element(menuTrigger).toBeVisible()
    await menuTrigger.click()

    const drawer = page.getByRole('dialog')
    await expect.element(drawer).toBeVisible()
    await expect
      .element(drawer.getByRole('link', { name: idMarketing.navbar.help }))
      .toHaveAttribute('href', '/help')

    const drawerSwitchButton = drawer.getByRole('button', { name: 'Ganti ke English' })
    await expect.element(drawerSwitchButton).toBeVisible()
    await drawerSwitchButton.click()
    expect(document.cookie).toContain('NEXT_LOCALE=en')
    expect(marketingReplaceMock).toHaveBeenCalledWith('/', { locale: 'en' })

    await userEvent.keyboard('{Escape}')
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
