import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { getMessagesForLocale } from '@/lib/i18n/messages'

import { CatalogRetryBanner } from './catalog-retry-banner'

import '@/styles/globals.css'

const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: mockRefresh,
  })),
}))

function renderBanner(locale: 'en' | 'id') {
  const messages = getMessagesForLocale(locale)
  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Jakarta"
      messages={{
        common: messages.common,
        dashboard: messages.dashboard,
      }}
    >
      <CatalogRetryBanner />
    </NextIntlClientProvider>,
  )
}

describe('CatalogRetryBanner browser mode component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('calls POST /api/generate with replaceEmptyOnly: true, shows loading state, and refreshes on success in en and id', async () => {
    const deferred = Promise.withResolvers<Response>()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockReturnValueOnce(deferred.promise)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ categoriesCount: 2, productsCount: 4, success: true }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        }),
      )

    const enRender = await renderBanner('en')
    await expect.element(page.getByText('Starter catalog is empty')).toBeVisible()
    const generateBtn = page.getByRole('button', { name: 'Generate starter catalog' })
    await expect.element(generateBtn).toBeVisible()

    await generateBtn.click()

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      '/api/generate',
      expect.objectContaining({
        body: JSON.stringify({ replaceEmptyOnly: true }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )

    const loadingBtn = page.getByRole('button', { name: 'Generating starter catalog...' })
    await expect.element(loadingBtn).toBeDisabled()

    deferred.resolve(
      new Response(JSON.stringify({ categoriesCount: 2, productsCount: 4, success: true }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    await expect
      .element(page.getByText('Starter catalog generated! Refreshing dashboard...'))
      .toBeVisible()
    expect(mockRefresh).toHaveBeenCalledTimes(1)

    await enRender.unmount()

    await renderBanner('id')
    await expect.element(page.getByText('Katalog awal belum tersedia')).toBeVisible()
    await page.getByRole('button', { name: 'Buat katalog awal' }).click()
    await expect
      .element(page.getByText('Katalog awal berhasil dibuat! Memuat ulang dashboard...'))
      .toBeVisible()
    expect(mockRefresh).toHaveBeenCalledTimes(2)
  })

  it('displays inline error notice on API or network failure and keeps retry interactive', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Upstream AI timeout' }), {
          headers: { 'Content-Type': 'application/json' },
          status: 502,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ categoriesCount: 2, productsCount: 4, success: true }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        }),
      )

    renderBanner('en')

    const retryBtn = page.getByRole('button', { name: 'Generate starter catalog' })
    await retryBtn.click()

    await expect.element(page.getByRole('alert')).toBeVisible()
    await expect.element(page.getByText('Upstream AI timeout')).toBeVisible()
    await expect.element(retryBtn).toBeEnabled()
    expect(mockRefresh).not.toHaveBeenCalled()

    // Retrying succeeds cleanly
    await retryBtn.click()
    await expect
      .element(page.getByText('Starter catalog generated! Refreshing dashboard...'))
      .toBeVisible()
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })
})
