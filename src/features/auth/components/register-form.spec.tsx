import { NextIntlClientProvider } from 'next-intl'
import { Activity, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { authClient } from '@/lib/auth/client'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { RegisterAccountView } from './register-form'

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
    signIn: {
      social: vi
        .fn()
        .mockResolvedValue({ data: { url: 'https://accounts.google.com' }, error: null }),
    },
    signUp: {
      email: vi.fn().mockResolvedValue({ data: { user: { id: 'u-123' } }, error: null }),
    },
  },
}))

function renderRegisterView(
  options: {
    disableSuccessRedirect?: boolean
    initialPlan?: string | null
    locale?: 'id' | 'en'
    handleRegistered?: () => void
  } = {},
) {
  const locale = options.locale ?? 'id'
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
      {options.disableSuccessRedirect ? (
        <RegisterAccountView
          initialPlan={options.initialPlan}
          onRegistered={options.handleRegistered}
          onSuccessRedirect={false}
        />
      ) : (
        <RegisterAccountView
          initialPlan={options.initialPlan}
          onRegistered={options.handleRegistered}
        />
      )}
    </NextIntlClientProvider>,
  )
}

describe('RegisterAccountView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
  })

  it('renders email, password, localized /terms and /privacy links without Full name or Step badges', async () => {
    const idRender = await renderRegisterView({ locale: 'id' })

    await expect.element(page.getByRole('heading', { name: 'Buat Akun MeracikWeb' })).toBeVisible()
    await expect.element(page.getByLabelText('Alamat Email')).toBeVisible()
    await expect.element(page.getByLabelText('Kata Sandi')).toBeVisible()
    await expect.element(page.getByRole('checkbox')).toBeVisible()
    await expect.element(page.getByLabelText(/nama lengkap|full name/i)).not.toBeInTheDocument()
    await expect
      .element(page.getByText(/step 1 of 2|step 2 of 2|langkah 1 dari 2|langkah 2 dari 2/i))
      .not.toBeInTheDocument()

    await expect
      .element(page.getByRole('link', { name: 'Syarat & Ketentuan' }))
      .toHaveAttribute('href', '/terms')
    await expect
      .element(page.getByRole('link', { name: 'Kebijakan Privasi' }))
      .toHaveAttribute('href', '/privacy')
    await expect
      .element(page.getByRole('link', { name: 'Masuk di sini' }))
      .toHaveAttribute('href', '/login')

    await idRender.unmount()

    await renderRegisterView({ locale: 'en' })
    await expect
      .element(page.getByRole('heading', { name: 'Create your MeracikWeb account' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Terms' }))
      .toHaveAttribute('href', '/en/terms')
    await expect
      .element(page.getByRole('link', { name: 'Privacy Policy' }))
      .toHaveAttribute('href', '/en/privacy')
    await expect
      .element(page.getByRole('link', { name: 'Sign in here' }))
      .toHaveAttribute('href', '/login')
  })
  it('enforces consent checkbox before email sign-up and clears error once checked', async () => {
    await renderRegisterView({ locale: 'id' })

    await userEvent.fill(page.getByLabelText('Alamat Email'), 'siti@warungmaju.id')
    await userEvent.fill(page.getByLabelText('Kata Sandi'), 'Rahasia123!')
    await userEvent.click(page.getByRole('button', { name: 'Buat Akun' }))

    await expect
      .element(
        page.getByText(
          'Anda harus menyetujui Syarat & Ketentuan serta Kebijakan Privasi untuk melanjutkan.',
        ),
      )
      .toBeVisible()
    expect(authClient.signUp.email).not.toHaveBeenCalled()

    await userEvent.click(page.getByRole('checkbox'))
    await expect
      .element(
        page.getByText(
          'Anda harus menyetujui Syarat & Ketentuan serta Kebijakan Privasi untuk melanjutkan.',
        ),
      )
      .not.toBeInTheDocument()
    await userEvent.click(page.getByRole('button', { name: 'Buat Akun' }))

    expect(authClient.signUp.email).toHaveBeenCalledWith({
      name: 'siti',
      email: 'siti@warungmaju.id',
      password: 'Rahasia123!',
    })
    expect(mockPush).toHaveBeenCalledWith('/onboarding')
  })

  it('derives name from email local-part, persists valid plan hint, and forwards ?plan= to /onboarding', async () => {
    await renderRegisterView({ initialPlan: 'growth', locale: 'en' })

    expect(window.sessionStorage.getItem('meracik_selected_plan')).toBe('growth')

    await userEvent.fill(page.getByLabelText('Email address'), 'budi.santoso@kopisenja.id')
    await userEvent.fill(page.getByLabelText('Password'), 'Password123!')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))

    expect(authClient.signUp.email).toHaveBeenCalledWith({
      name: 'budi.santoso',
      email: 'budi.santoso@kopisenja.id',
      password: 'Password123!',
    })
    expect(mockPush).toHaveBeenCalledWith('/onboarding?plan=growth')
  })

  it('ignores invalid plan hints safely and refreshes in place when onSuccessRedirect is false', async () => {
    const handleRegistered = vi.fn()
    await renderRegisterView({
      disableSuccessRedirect: true,
      handleRegistered,
      initialPlan: 'enterprise',
      locale: 'en',
    })

    expect(window.sessionStorage.getItem('meracik_selected_plan')).toBeNull()

    await userEvent.fill(page.getByLabelText('Email address'), 'owner@toko.id')
    await userEvent.fill(page.getByLabelText('Password'), 'Password123!')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))

    expect(handleRegistered).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it('triggers Google OAuth sign-in with /onboarding callbackURL and optional valid plan hint', async () => {
    const defaultRender = await renderRegisterView({ locale: 'en' })

    await userEvent.click(page.getByRole('button', { name: 'Continue with Google' }))
    expect(authClient.signIn.social).toHaveBeenCalledWith({
      callbackURL: '/onboarding',
      provider: 'google',
    })

    await defaultRender.unmount()
    vi.clearAllMocks()

    await renderRegisterView({ initialPlan: 'scale', locale: 'en' })
    await userEvent.click(page.getByRole('button', { name: 'Continue with Google' }))
    expect(authClient.signIn.social).toHaveBeenCalledWith({
      callbackURL: '/onboarding?plan=scale',
      provider: 'google',
    })
  })

  it('shows localized email and password validation errors and surfaces Better Auth errors', async () => {
    await renderRegisterView({ locale: 'en' })

    await userEvent.fill(page.getByLabelText('Email address'), 'not-an-email')
    await userEvent.fill(page.getByLabelText('Password'), 'short')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))

    await expect.element(page.getByText('Please enter a valid email address.')).toBeVisible()
    await expect.element(page.getByText('Password must be at least 8 characters.')).toBeVisible()
    expect(authClient.signUp.email).not.toHaveBeenCalled()

    vi.mocked(authClient.signUp.email).mockResolvedValueOnce({
      data: null,
      error: { message: 'Email already in use' },
    } as never)

    await userEvent.fill(page.getByLabelText('Email address'), 'owner@toko.id')
    await userEvent.fill(page.getByLabelText('Password'), 'Password123!')
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))

    await expect.element(page.getByText('Email already in use')).toBeVisible()
  })

  it('clears formError and resets fields across Activity hide and reveal', async () => {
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
            <RegisterAccountView />
          </Activity>
        </NextIntlClientProvider>
      )
    }

    await render(<ActivityHarness />)

    vi.mocked(authClient.signUp.email).mockResolvedValueOnce({
      data: null,
      error: { message: 'Temporary sign-up failure' },
    } as never)

    await userEvent.fill(page.getByLabelText('Email address'), 'owner@toko.id')
    await userEvent.fill(page.getByLabelText('Password'), 'Password123!')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))
    await expect.element(page.getByText('Temporary sign-up failure')).toBeVisible()

    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await expect.element(page.getByText('Temporary sign-up failure')).not.toBeInTheDocument()

    await userEvent.click(page.getByRole('button', { name: 'Create account' }))
    expect(mockPush).toHaveBeenCalledWith('/onboarding')

    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await page.getByRole('button', { name: 'Toggle activity' }).click()
    await expect.element(page.getByLabelText('Email address')).toHaveValue('')
    await expect.element(page.getByLabelText('Password')).toHaveValue('')
    await expect.element(page.getByRole('checkbox')).not.toBeChecked()
  })
})
