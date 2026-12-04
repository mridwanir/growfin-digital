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
        auth: {
          login: messages.auth.login,
        },
        common: {
          validation: messages.common.validation,
        },
      }}
    >
      <LoginForm />
    </NextIntlClientProvider>,
  )
}

describe('LoginForm component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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
            auth: { login: messages.auth.login },
            common: { validation: messages.common.validation },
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
})
