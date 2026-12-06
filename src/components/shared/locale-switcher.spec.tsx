import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { LocaleSwitcher } from './locale-switcher'

const marketingReplaceMock = vi.fn()
const platformRefreshMock = vi.fn()

vi.mock('@/i18n/navigation', () => ({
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

describe('LocaleSwitcher component', () => {
  let writtenCookies: string[] = []
  let originalCookieDescriptor: PropertyDescriptor | undefined

  beforeEach(() => {
    vi.clearAllMocks()
    writtenCookies = []
    originalCookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: () => writtenCookies.map(c => c.split(';')[0]).join('; '),
      set: (value: string) => {
        writtenCookies.push(value)
      },
    })
  })

  afterEach(() => {
    if (originalCookieDescriptor) {
      Object.defineProperty(document, 'cookie', originalCookieDescriptor)
    }
  })

  it('renders ID and EN buttons with aria-pressed state and localized group label', async () => {
    render(<LocaleSwitcher currentLocale="id" mode="marketing" />)

    const group = page.getByRole('group', { name: 'Pilih bahasa' })
    await expect.element(group).toBeVisible()

    const idButton = page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' })
    const enButton = page.getByRole('button', { name: 'Ganti ke English' })

    await expect.element(idButton).toHaveAttribute('aria-pressed', 'true')
    await expect.element(enButton).toHaveAttribute('aria-pressed', 'false')
  })

  it('writes host-safe NEXT_LOCALE cookie and calls @/i18n/navigation router.replace in marketing mode', async () => {
    render(<LocaleSwitcher currentLocale="id" mode="marketing" />)

    const enButton = page.getByRole('button', { name: 'Ganti ke English' })
    await enButton.click()

    expect(writtenCookies).toHaveLength(1)
    expect(writtenCookies[0]).toBe('NEXT_LOCALE=en; Path=/; Max-Age=31536000; SameSite=Lax')
    expect(writtenCookies[0]).not.toMatch(/Domain=/i)
    expect(marketingReplaceMock).toHaveBeenCalledWith('/help', { locale: 'en' })
    expect(platformRefreshMock).not.toHaveBeenCalled()
  })

  it('writes host-safe NEXT_LOCALE cookie and calls next/navigation router.refresh in platform mode', async () => {
    render(<LocaleSwitcher currentLocale="en" mode="platform" />)

    const group = page.getByRole('group', { name: 'Select language' })
    await expect.element(group).toBeVisible()

    const idButton = page.getByRole('button', { name: 'Switch to Indonesian' })
    await expect.element(idButton).toHaveAttribute('aria-pressed', 'false')
    await idButton.click()

    expect(writtenCookies).toHaveLength(1)
    expect(writtenCookies[0]).toBe('NEXT_LOCALE=id; Path=/; Max-Age=31536000; SameSite=Lax')
    expect(writtenCookies[0]).not.toMatch(/Domain=/i)
    expect(platformRefreshMock).toHaveBeenCalledTimes(1)
    expect(marketingReplaceMock).not.toHaveBeenCalled()
  })

  it('ignores clicks on the already active locale', async () => {
    render(<LocaleSwitcher currentLocale="id" mode="platform" />)

    const idButton = page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' })
    await idButton.click()

    expect(writtenCookies).toHaveLength(0)
    expect(platformRefreshMock).not.toHaveBeenCalled()
    expect(marketingReplaceMock).not.toHaveBeenCalled()
  })

  it('supports pill variant styling in platform mode', async () => {
    render(<LocaleSwitcher currentLocale="id" mode="platform" variant="pill" />)

    const group = page.getByRole('group', { name: 'Pilih bahasa' })
    await expect.element(group).toHaveClass('rounded-full')

    await page.getByRole('button', { name: 'Ganti ke English' }).click()
    expect(writtenCookies).toEqual(['NEXT_LOCALE=en; Path=/; Max-Age=31536000; SameSite=Lax'])
    expect(platformRefreshMock).toHaveBeenCalledTimes(1)
  })
})
