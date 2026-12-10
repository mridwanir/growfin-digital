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
    step?: 1 | 2 | 3 | null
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
          step={options.step}
          onRegistered={options.handleRegistered}
          onSuccessRedirect={false}
        />
      ) : (
        <RegisterAccountView
          initialPlan={options.initialPlan}
          step={options.step}
          onRegistered={options.handleRegistered}
        />
      )}
    </NextIntlClientProvider>,
  )
}

describe('RegisterAccountView', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
    document.cookie = 'NEXT_LOCALE=; Path=/; Max-Age=0'
    await page.viewport(1280, 800)
  })

  it('renders email, password, localized /terms, /privacy, and footer links without Step badge on standalone /register and without Full name', async () => {
    const idRender = await renderRegisterView({ locale: 'id' })

    await expect.element(page.getByRole('heading', { name: 'Buat Akun MeracikWeb' })).toBeVisible()
    await expect
      .element(page.getByText('Langkah 3 dari 5 · Simpan & pratinjau'))
      .not.toBeInTheDocument()
    await expect.element(page.getByLabelText('Alamat Email')).toBeVisible()
    await expect.element(page.getByLabelText('Kata Sandi')).toBeVisible()
    await expect.element(page.getByRole('checkbox')).toBeVisible()
    await expect.element(page.getByLabelText(/nama lengkap|full name/i)).not.toBeInTheDocument()
    await expect
      .element(page.getByText(/step 1 of|step 2 of|langkah 1 dari|langkah 2 dari/i))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByRole('link', { name: 'Syarat & Ketentuan' }).first())
      .toHaveAttribute('href', '/terms')
    await expect
      .element(page.getByRole('link', { name: 'Kebijakan Privasi' }))
      .toHaveAttribute('href', '/privacy')
    await expect
      .element(page.getByRole('link', { name: 'Masuk di sini' }))
      .toHaveAttribute('href', '/login')
    const idFooter = page.getByRole('contentinfo')
    await expect
      .element(idFooter.getByRole('link', { name: 'Bantuan' }))
      .toHaveAttribute('href', '/help')
    await expect
      .element(idFooter.getByRole('link', { name: 'Syarat & Ketentuan' }))
      .toHaveAttribute('href', '/terms')
    await expect
      .element(idFooter.getByRole('link', { name: 'Privasi' }))
      .toHaveAttribute('href', '/privacy')

    await idRender.unmount()

    await renderRegisterView({ locale: 'en' })
    await expect
      .element(page.getByRole('heading', { name: 'Create your MeracikWeb account' }))
      .toBeVisible()
    await expect.element(page.getByText('Step 3 of 5 · Save & preview')).not.toBeInTheDocument()
    await expect
      .element(page.getByRole('link', { name: 'Terms' }).first())
      .toHaveAttribute('href', '/en/terms')
    await expect
      .element(page.getByRole('link', { name: 'Privacy Policy' }))
      .toHaveAttribute('href', '/en/privacy')
    await expect
      .element(page.getByRole('link', { name: 'Sign in here' }))
      .toHaveAttribute('href', '/login')
    const enFooter = page.getByRole('contentinfo')
    await expect
      .element(enFooter.getByRole('link', { name: 'Support' }))
      .toHaveAttribute('href', '/en/help')
    await expect
      .element(enFooter.getByRole('link', { name: 'Terms' }))
      .toHaveAttribute('href', '/en/terms')
    await expect
      .element(enFooter.getByRole('link', { name: 'Privacy' }))
      .toHaveAttribute('href', '/en/privacy')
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
    await renderRegisterView({ initialPlan: 'pro_basic', locale: 'en' })

    expect(window.sessionStorage.getItem('meracik_selected_plan')).toBe('pro_basic')

    await userEvent.fill(page.getByLabelText('Email address'), 'budi.santoso@kopisenja.id')
    await userEvent.fill(page.getByLabelText('Password'), 'Password123!')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))

    expect(authClient.signUp.email).toHaveBeenCalledWith({
      name: 'budi.santoso',
      email: 'budi.santoso@kopisenja.id',
      password: 'Password123!',
    })
    expect(mockPush).toHaveBeenCalledWith('/onboarding?plan=pro_basic')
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

    await renderRegisterView({ initialPlan: 'pro_advanced', locale: 'en' })
    await userEvent.click(page.getByRole('button', { name: 'Continue with Google' }))
    expect(authClient.signIn.social).toHaveBeenCalledWith({
      callbackURL: '/onboarding?plan=pro_advanced',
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

  it('renders desktop showcase copy on >= lg, hides showcase behind compact 3/5 header on < lg, and switches ID | EN copy', async () => {
    await page.viewport(1280, 800)

    function LocaleSwitchHarness() {
      const [locale, setLocale] = useState<'id' | 'en'>('en')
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
          <RegisterAccountView initialPlan="pro_basic" step={3} />
        </NextIntlClientProvider>
      )
    }

    const desktopRender = await render(<LocaleSwitchHarness />)

    await expect
      .element(page.getByRole('heading', { name: 'Preview your storefront before you publish.' }))
      .toBeVisible()
    await expect.element(page.getByText('Raka Aditama · Founder, Kopi Nusantara')).toBeVisible()

    await userEvent.fill(page.getByLabelText('Email address'), 'founder@kopi.id')
    await page.getByRole('button', { name: 'Switch to Indonesian' }).click()

    expect(mockRefresh).toHaveBeenCalledTimes(1)
    await expect
      .element(
        page.getByRole('heading', { name: 'Pratinjau etalase Anda sebelum dipublikasikan.' }),
      )
      .toBeVisible()
    await expect.element(page.getByText('Langkah 3 dari 5 · Simpan & pratinjau')).toBeVisible()
    await expect.element(page.getByLabelText('Alamat Email')).toHaveValue('founder@kopi.id')

    await desktopRender.unmount()

    await page.viewport(390, 844)
    const standaloneMobileRender = await renderRegisterView({ locale: 'en' })
    await expect.element(page.getByRole('banner').getByText('3/5')).not.toBeInTheDocument()
    await standaloneMobileRender.unmount()

    await renderRegisterView({ locale: 'en', step: 3 })
    await expect
      .element(page.getByRole('complementary', { name: 'MeracikWeb platform overview' }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByText('Preview your storefront before you publish.'))
      .not.toBeVisible()

    const mobileHeader = page.getByRole('banner')
    await expect.element(mobileHeader).toBeVisible()
    expect(mobileHeader.element().getBoundingClientRect().height).toBe(56)
    await expect.element(mobileHeader.getByRole('img', { name: 'MeracikWeb' })).toBeVisible()
    await expect.element(mobileHeader.getByText('3/5')).toBeVisible()
    await expect.element(mobileHeader.getByRole('group', { name: 'Select language' })).toBeVisible()
  })

  it('invokes onBack callback on desktop and mobile when rendered as Step 3 inside onboarding', async () => {
    const handleBack = vi.fn()
    const messages = getTestMessagesForLocale('en')

    await page.viewport(1280, 800)
    const desktopRender = await render(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Jakarta"
        messages={{
          auth: messages.auth,
          common: messages.common,
        }}
      >
        <RegisterAccountView
          initialPlan="pro_basic"
          step={3}
          onBack={handleBack}
          onSuccessRedirect={false}
        />
      </NextIntlClientProvider>,
    )

    expect(page.getByRole('link', { name: 'Back' }).query()).toBeNull()
    await page.getByRole('button', { name: 'Back' }).click()
    expect(handleBack).toHaveBeenCalledTimes(1)

    await desktopRender.unmount()

    await page.viewport(390, 844)
    await render(
      <NextIntlClientProvider
        locale="id"
        timeZone="Asia/Jakarta"
        messages={{
          auth: getTestMessagesForLocale('id').auth,
          common: getTestMessagesForLocale('id').common,
        }}
      >
        <RegisterAccountView
          initialPlan="pro_basic"
          step={3}
          onBack={handleBack}
          onSuccessRedirect={false}
        />
      </NextIntlClientProvider>,
    )

    await page.getByRole('button', { name: 'Kembali' }).click()
    expect(handleBack).toHaveBeenCalledTimes(2)
  })

  it('invokes onSwitchToLogin instead of linking to /login when rendered inside onboarding Step 3', async () => {
    const handleSwitchToLogin = vi.fn()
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
        <RegisterAccountView
          initialPlan="pro_basic"
          step={3}
          onSuccessRedirect={false}
          onSwitchToLogin={handleSwitchToLogin}
        />
      </NextIntlClientProvider>,
    )

    expect(page.getByRole('link', { name: 'Sign in here' }).query()).toBeNull()
    await page.getByRole('button', { name: 'Sign in here' }).click()
    expect(handleSwitchToLogin).toHaveBeenCalledTimes(1)
  })
})
