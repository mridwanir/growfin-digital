import type { RegisterablePlan } from '../utils'

import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { SELECTED_PLAN_STORAGE_KEY } from '../onboarding-draft'
import { DraftPreviewStep } from './draft-preview-step'

import '@/styles/globals.css'

const mockPush = vi.fn()
const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({
    push: mockPush,
    refresh: mockRefresh,
  })),
}))

function renderDraftPreview(
  options: {
    baseDomain?: string
    initialPlan?: RegisterablePlan | null
    locale?: 'en' | 'id'
    tenant?: { name: string; slug: string }
  } = {},
) {
  const locale = options.locale ?? 'en'
  const messages = getTestMessagesForLocale(locale)
  const tenant = options.tenant ?? {
    name: 'Kopi Nusantara',
    slug: 'kopi-nusantara',
  }

  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Jakarta"
      messages={{
        auth: messages.auth,
        common: messages.common,
      }}
    >
      <DraftPreviewStep
        baseDomain={options.baseDomain}
        initialPlan={options.initialPlan ?? null}
        tenant={tenant}
      />
    </NextIntlClientProvider>,
  )
}

describe('DraftPreviewStep browser mode component', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
    document.cookie = 'NEXT_LOCALE=; Path=/; Max-Age=0'
    await page.viewport(1440, 1024)
  })

  it('renders desktop launch bar, Draft Preview badge, subdomain, sandboxed /preview/[slug] iframe, and localized EN/ID copy', async () => {
    const enRender = await renderDraftPreview({ locale: 'en' })
    const desktopHeader = page.getByTestId('draft-preview-desktop-header')

    await expect.element(desktopHeader.getByText('Step 4 of 5')).toBeVisible()
    await expect.element(desktopHeader.getByText('Draft Preview')).toBeVisible()
    await expect.element(desktopHeader.getByText('kopi-nusantara.meracikweb.id')).toBeVisible()

    await expect
      .element(desktopHeader.getByRole('link', { name: 'Skip to Dashboard' }))
      .toHaveAttribute('href', '/dashboard')
    await expect
      .element(desktopHeader.getByRole('link', { name: 'Customize in Editor' }))
      .toHaveAttribute('href', '/dashboard/editor')
    await expect
      .element(desktopHeader.getByRole('link', { name: 'Choose plan & publish' }))
      .toHaveAttribute('href', '/onboarding/publish')

    const iframe = page
      .getByTitle('Draft Preview for Kopi Nusantara')
      .element() as HTMLIFrameElement
    expect(iframe.getAttribute('src')).toBe('/preview/kopi-nusantara')
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-forms')

    await enRender.unmount()

    await renderDraftPreview({ locale: 'id' })
    const idDesktopHeader = page.getByTestId('draft-preview-desktop-header')

    await expect.element(idDesktopHeader.getByText('Langkah 4 dari 5')).toBeVisible()
    await expect.element(idDesktopHeader.getByText('Pratinjau Draf')).toBeVisible()
    await expect
      .element(idDesktopHeader.getByRole('link', { name: 'Lewati ke Dasbor' }))
      .toHaveAttribute('href', '/dashboard')
    await expect
      .element(idDesktopHeader.getByRole('link', { name: 'Sesuaikan di Editor' }))
      .toHaveAttribute('href', '/dashboard/editor')
    await expect
      .element(idDesktopHeader.getByRole('link', { name: 'Pilih paket & publikasikan' }))
      .toHaveAttribute('href', '/onboarding/publish')
  })
  it('toggles Desktop | Mobile preview width on desktop and switches Platform UI locale via ID | EN', async () => {
    await renderDraftPreview({ locale: 'en' })

    const desktopToggle = page.getByRole('button', { name: 'Desktop' })
    const mobileToggle = page.getByRole('button', { name: 'Mobile' })
    const previewFrame = page.getByTestId('draft-preview-device-frame')

    await expect.element(desktopToggle).toHaveAttribute('aria-pressed', 'true')
    await expect.element(mobileToggle).toHaveAttribute('aria-pressed', 'false')
    await expect.element(previewFrame).toHaveAttribute('data-viewport', 'desktop')
    expect(previewFrame.element().getBoundingClientRect().width).toBeGreaterThan(800)

    await userEvent.click(mobileToggle)

    await expect.element(desktopToggle).toHaveAttribute('aria-pressed', 'false')
    await expect.element(mobileToggle).toHaveAttribute('aria-pressed', 'true')
    await expect.element(previewFrame).toHaveAttribute('data-viewport', 'mobile')
    expect(previewFrame.element().getBoundingClientRect().width).toBeLessThanOrEqual(375)

    await userEvent.click(desktopToggle)
    await expect.element(previewFrame).toHaveAttribute('data-viewport', 'desktop')

    await page
      .getByTestId('draft-preview-desktop-header')
      .getByRole('button', { name: 'Switch to Indonesian' })
      .click()
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it('preserves ?plan= hint on Choose plan & publish link from prop and sessionStorage fallback', async () => {
    const propRender = await renderDraftPreview({ initialPlan: 'pro_basic', locale: 'en' })

    const desktopHeader = page.getByTestId('draft-preview-desktop-header')
    await expect
      .element(desktopHeader.getByRole('link', { name: 'Choose plan & publish' }))
      .toHaveAttribute('href', '/onboarding/publish?plan=pro_basic')

    await propRender.unmount()

    window.sessionStorage.setItem(SELECTED_PLAN_STORAGE_KEY, 'pro_advanced')
    await renderDraftPreview({ initialPlan: null, locale: 'en' })

    await vi.waitFor(
      async () => {
        await expect
          .element(
            page
              .getByTestId('draft-preview-desktop-header')
              .getByRole('link', { name: 'Choose plan & publish' }),
          )
          .toHaveAttribute('href', '/onboarding/publish?plan=pro_advanced')
      },
      { interval: 25, timeout: 1000 },
    )
  })
  it('renders mobile (< lg) compact top header and sticky bottom Edit + Choose plan & publish bar at 390x844 without horizontal overflow or clipping', async () => {
    await page.viewport(390, 844)
    await renderDraftPreview({ initialPlan: 'instan', locale: 'en' })

    const mobileHeader = page.getByTestId('draft-preview-mobile-header')
    const mobileFooter = page.getByTestId('draft-preview-mobile-footer')

    await expect.element(mobileHeader).toBeVisible()
    await expect.element(mobileFooter).toBeVisible()

    // Desktop-only launch bar items remain hidden on < lg
    await expect.element(page.getByTestId('draft-preview-desktop-header')).not.toBeVisible()
    await expect.element(page.getByText('Step 4 of 5')).not.toBeVisible()

    await expect
      .element(mobileHeader.getByRole('link', { name: 'Skip to Dashboard' }))
      .toHaveAttribute('href', '/dashboard')
    await expect
      .element(mobileHeader.getByRole('button', { name: 'Switch to Indonesian' }))
      .toBeVisible()

    const editLink = mobileFooter.getByRole('link', { name: 'Edit' })
    const publishLink = mobileFooter.getByRole('link', { name: 'Choose plan & publish' })

    await expect.element(editLink).toHaveAttribute('href', '/dashboard/editor')
    await expect.element(publishLink).toHaveAttribute('href', '/onboarding/publish?plan=instan')

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)

    const footerRect = mobileFooter.element().getBoundingClientRect()
    const editRect = editLink.element().getBoundingClientRect()
    const publishRect = publishLink.element().getBoundingClientRect()

    expect(footerRect.bottom).toBeLessThanOrEqual(844)
    expect(editRect.right).toBeLessThanOrEqual(390)
    expect(publishRect.right).toBeLessThanOrEqual(390)
  })
})
