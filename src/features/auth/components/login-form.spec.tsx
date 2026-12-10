import { NextIntlClientProvider } from 'next-intl'
import { Activity, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { authClient } from '@/lib/auth/client'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { LoginForm } from './login-form'

import '@/styles/globals.css'

const mockPush = vi.fn()
const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({
    push: mockPush,
    refresh: mockRefresh,
  })),
}))

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    requestPasswordReset: vi.fn().mockResolvedValue({ error: null }),
    signIn: {
      email: vi.fn().mockResolvedValue({ error: null }),
      social: vi
        .fn()
        .mockResolvedValue({ data: { url: 'https://accounts.google.com' }, error: null }),
    },
  },
}))

function renderLoginForm(locale: 'id' | 'en' = 'id') {
  const messages = getTestMessagesForLocale(locale)

  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Jakarta"
      messages={{
        auth: messages.auth,
        common: messages.common,
      }}
    >
      <LoginForm />
    </NextIntlClientProvider>,
  )
}

describe('LoginForm component', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    document.cookie = 'NEXT_LOCALE=; Path=/; Max-Age=0'
    await page.viewport(1280, 800)
  })

  it('renders localized credentials form in Indonesian and English without hardcoded strings', async () => {
    const idRender = await renderLoginForm('id')

    await expect.element(page.getByText('Masuk ke MeracikWeb')).toBeVisible()
    await expect.element(page.getByLabelText('Alamat Email')).toBeVisible()
    await expect.element(page.getByLabelText('Kata Sandi')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible()
    await expect.element(page.getByRole('button', { name: /Masuk dengan Google/i })).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Daftar di sini' })).toBeVisible()

    await idRender.unmount()

    await renderLoginForm('en')
    await expect.element(page.getByText('Sign in to MeracikWeb')).toBeVisible()
    await expect.element(page.getByLabelText('Email address')).toBeVisible()
    await expect.element(page.getByLabelText('Password')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible()
    await expect.element(page.getByRole('button', { name: /Sign in with Google/i })).toBeVisible()
    await expect.element(page.getByRole('link', { name: 'Sign up here' })).toBeVisible()
  })

  it('triggers Google OAuth sign-in when clicking Google button', async () => {
    await renderLoginForm('en')

    const googleBtn = page.getByRole('button', { name: /google/i })
    await expect.element(googleBtn).toBeVisible()
    await googleBtn.click()

    expect(authClient.signIn.social).toHaveBeenCalledWith({
      callbackURL: '/dashboard',
      provider: 'google',
    })
  })

  it('validates credentials fields with localized errors and submits via Better Auth', async () => {
    await renderLoginForm('id')

    await userEvent.fill(page.getByLabelText('Alamat Email'), 'bukan-email')
    await userEvent.click(page.getByRole('button', { name: 'Masuk', exact: true }))

    await expect.element(page.getByText('Format email tidak valid')).toBeVisible()
    await expect.element(page.getByText('Wajib diisi')).toBeVisible()
    expect(authClient.signIn.email).not.toHaveBeenCalled()

    await userEvent.fill(page.getByLabelText('Alamat Email'), '  merchant@warung.id  ')
    await userEvent.fill(page.getByLabelText('Kata Sandi'), 'Rahasia123!')
    await userEvent.click(page.getByRole('button', { name: 'Masuk', exact: true }))

    expect(authClient.signIn.email).toHaveBeenCalledWith({
      callbackURL: '/dashboard',
      email: 'merchant@warung.id',
      password: 'Rahasia123!',
    })
    expect(mockPush).toHaveBeenCalledWith('/dashboard')
  })

  it('surfaces Better Auth sign-in error alert when credentials fail', async () => {
    vi.mocked(authClient.signIn.email).mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid credentials' },
    } as never)

    await renderLoginForm('en')

    await userEvent.fill(page.getByLabelText('Email address'), 'merchant@example.com')
    await userEvent.fill(page.getByLabelText('Password'), 'wrongpass')
    await userEvent.click(page.getByRole('button', { name: 'Sign In', exact: true }))

    await expect.element(page.getByText('Invalid credentials')).toBeVisible()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('validates and submits password reset flow and returns to sign-in view', async () => {
    await renderLoginForm('en')

    await userEvent.click(page.getByRole('button', { name: 'Forgot password?' }))
    await expect.element(page.getByText('Reset password')).toBeVisible()

    await userEvent.fill(page.getByLabelText('Email address'), 'bad-email')
    await userEvent.click(page.getByRole('button', { name: 'Send Reset Link' }))

    await expect
      .element(page.getByText('Enter a valid email address to reset your password.'))
      .toBeVisible()
    expect(authClient.requestPasswordReset).not.toHaveBeenCalled()

    await userEvent.fill(page.getByLabelText('Email address'), '  owner@toko.id  ')
    await userEvent.click(page.getByRole('button', { name: 'Send Reset Link' }))

    expect(authClient.requestPasswordReset).toHaveBeenCalledWith({
      email: 'owner@toko.id',
    })
    await expect.element(page.getByText('Check your email')).toBeVisible()
    await expect
      .element(page.getByText('A password reset link has been sent to owner@toko.id.'))
      .toBeVisible()

    await userEvent.click(page.getByRole('button', { name: 'Back to sign in' }))
    await expect.element(page.getByText('Sign in to MeracikWeb')).toBeVisible()
  })

  it('clears formError, transient reset step, and submitted credentials across Activity hide and reveal', async () => {
    const messages = getTestMessagesForLocale('en')

    function ActivityHarness() {
      const [visible, setVisible] = useState(true)
      return (
        <NextIntlClientProvider
          locale="en"
          timeZone="Asia/Jakarta"
          messages={{
            auth: messages.auth,
            common: messages.common,
          }}
        >
          <button type="button" onClick={() => setVisible(prev => !prev)}>
            Toggle activity
          </button>
          <Activity mode={visible ? 'visible' : 'hidden'}>
            <LoginForm />
          </Activity>
        </NextIntlClientProvider>
      )
    }

    await render(<ActivityHarness />)

    vi.mocked(authClient.signIn.email).mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid credentials' },
    } as never)

    await userEvent.fill(page.getByLabelText('Email address'), 'merchant@example.com')
    await userEvent.fill(page.getByLabelText('Password'), 'wrongpass')
    await userEvent.click(page.getByRole('button', { name: 'Sign In', exact: true }))
    await expect.element(page.getByText('Invalid credentials')).toBeVisible()

    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await expect.element(page.getByText('Reset password')).toBeVisible()

    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await page.getByRole('button', { name: 'Toggle activity' }).click()

    await expect.element(page.getByText('Sign in to MeracikWeb')).toBeVisible()
    await expect.element(page.getByText('Invalid credentials')).not.toBeInTheDocument()

    await userEvent.fill(page.getByLabelText('Email address'), 'merchant@example.com')
    await userEvent.fill(page.getByLabelText('Password'), 'Secret123!')
    await userEvent.click(page.getByRole('button', { name: 'Sign In', exact: true }))
    expect(mockPush).toHaveBeenCalledWith('/dashboard')

    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await expect.element(page.getByLabelText('Email address')).toHaveValue('')
    await expect.element(page.getByLabelText('Password')).toHaveValue('')
  })

  it('renders 50/50 split shell on desktop >= lg with borderless form, v1 showcase copy, footer, and no step badge', async () => {
    await page.viewport(1280, 800)
    await renderLoginForm('en')

    await expect.element(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/')
    await expect.element(page.getByRole('group', { name: 'Select language' })).toBeVisible()
    await expect.element(page.getByText(/Step \d+ of 5/)).not.toBeInTheDocument()

    const showcase = page.getByRole('complementary', { name: 'MeracikWeb platform overview' })
    await expect.element(showcase).toBeVisible()
    await expect
      .element(
        page.getByRole('heading', { name: 'Manage your storefront and catalog in one place.' }),
      )
      .toBeVisible()
    await expect.element(page.getByText('Raka Aditama · Founder, Kopi Nusantara')).toBeVisible()
    await expect
      .element(page.getByText(/daily payout|manage orders|order management|inventory/i))
      .not.toBeInTheDocument()

    const footer = page.getByRole('contentinfo')
    await expect.element(footer).toBeVisible()
    await expect.element(page.getByText('© 2026 MeracikWeb')).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Support' }))
      .toHaveAttribute('href', '/en/help')
    await expect
      .element(page.getByRole('link', { name: 'Terms' }))
      .toHaveAttribute('href', '/en/terms')
    await expect
      .element(page.getByRole('link', { name: 'Privacy' }))
      .toHaveAttribute('href', '/en/privacy')
  })

  it('hides blue showcase panel on mobile < lg and renders compact 56px header with Back, MeracikWeb mark, and ID | EN switcher', async () => {
    await page.viewport(390, 844)
    await renderLoginForm('id')

    const showcase = page.getByRole('complementary', { name: 'Ringkasan platform MeracikWeb' })
    await expect.element(showcase).not.toBeInTheDocument()
    await expect
      .element(page.getByText('Kelola etalase dan katalog Anda di satu tempat.'))
      .not.toBeVisible()

    const mobileHeader = page.getByRole('banner')
    await expect.element(mobileHeader).toBeVisible()
    expect(mobileHeader.element().getBoundingClientRect().height).toBe(56)
    await expect.element(page.getByRole('img', { name: 'MeracikWeb' })).toBeVisible()
    await expect.element(page.getByRole('group', { name: 'Pilih bahasa' })).toBeVisible()
    await expect.element(page.getByText(/^\d\/5$/)).not.toBeInTheDocument()
  })

  it('switches Platform UI copy between ID and EN via LocaleSwitcher without losing form context', async () => {
    await page.viewport(1280, 800)

    function LocaleSwitchHarness() {
      const [locale, setLocale] = useState<'id' | 'en'>('id')
      mockRefresh.mockImplementation(() => {
        const match = document.cookie.match(/(?:^|;\s*)NEXT_LOCALE=(id|en)/)
        if (match?.[1] === 'id' || match?.[1] === 'en') {
          setLocale(match[1])
        }
      })
      const messages = getTestMessagesForLocale(locale)
      return (
        <NextIntlClientProvider
          locale={locale}
          timeZone="Asia/Jakarta"
          messages={{
            auth: messages.auth,
            common: messages.common,
          }}
        >
          <LoginForm />
        </NextIntlClientProvider>
      )
    }

    await render(<LocaleSwitchHarness />)
    await userEvent.fill(page.getByLabelText('Alamat Email'), 'owner@kopinusantara.id')

    await page.getByRole('button', { name: 'Ganti ke English' }).click()

    expect(mockRefresh).toHaveBeenCalledTimes(1)
    await expect.element(page.getByText('Sign in to MeracikWeb')).toBeVisible()
    await expect
      .element(
        page.getByRole('heading', { name: 'Manage your storefront and catalog in one place.' }),
      )
      .toBeVisible()
    await expect.element(page.getByLabelText('Email address')).toHaveValue('owner@kopinusantara.id')
  })

  it('supports onboarding Step 3 inline mode with step badge, Back callback, Google onboarding callbackURL, onSwitchToRegister, and onLoggedIn without /dashboard redirect', async () => {
    const handleBack = vi.fn()
    const handleSwitchToRegister = vi.fn()
    const handleLoggedIn = vi.fn()
    const messages = getTestMessagesForLocale('en')

    await render(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Jakarta"
        messages={{
          auth: messages.auth,
          common: messages.common,
        }}
      >
        <LoginForm
          googleCallbackUrl="/onboarding?plan=pro_basic"
          step={3}
          onBack={handleBack}
          onLoggedIn={handleLoggedIn}
          onSuccessRedirect={false}
          onSwitchToRegister={handleSwitchToRegister}
        />
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByText('Step 3 of 5 · Save & preview')).toBeVisible()

    // Back in credentials step invokes onBack; Back in forgot-password step returns to credentials
    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await expect.element(page.getByText('Reset password')).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    expect(handleBack).not.toHaveBeenCalled()
    await expect.element(page.getByText('Sign in to MeracikWeb')).toBeVisible()

    await page.getByRole('button', { name: 'Back' }).click()
    expect(handleBack).toHaveBeenCalledTimes(1)

    expect(page.getByRole('link', { name: 'Sign up here' }).query()).toBeNull()
    await page.getByRole('button', { name: 'Sign up here' }).click()
    expect(handleSwitchToRegister).toHaveBeenCalledTimes(1)

    await userEvent.fill(page.getByLabelText('Email address'), 'merchant@example.com')
    await userEvent.fill(page.getByLabelText('Password'), 'Password123!')
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()

    expect(authClient.signIn.email).toHaveBeenCalledWith({
      callbackURL: '/onboarding?plan=pro_basic',
      email: 'merchant@example.com',
      password: 'Password123!',
    })
    expect(handleLoggedIn).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockRefresh).not.toHaveBeenCalled()

    await page.getByRole('button', { name: /Sign in with Google/i }).click()
    expect(authClient.signIn.social).toHaveBeenCalledWith({
      callbackURL: '/onboarding?plan=pro_basic',
      provider: 'google',
    })
  })
})
