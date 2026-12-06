import type { VerifiedBusinessProfile } from '@/features/generator'

import { NextIntlClientProvider } from 'next-intl'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { createStoreOnboardingAction } from '../actions'
import { OnboardingWizard } from './onboarding-wizard'

import '@/styles/globals.css'

const mockPush = vi.fn()
const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({
    push: mockPush,
    refresh: mockRefresh,
  })),
}))

vi.mock('../actions', () => ({
  createStoreOnboardingAction: vi.fn().mockResolvedValue({
    data: {
      aiSeedSucceeded: true,
      redirectUrl: '/dashboard',
      slug: 'kopi-senja',
      tenantId: 'org-1',
    },
  }),
}))

function renderOnboardingWizard(
  options: {
    initialStep?: 1 | 2
    locale?: 'en' | 'id'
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
      <OnboardingWizard initialStep={options.initialStep} />
    </NextIntlClientProvider>,
  )
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input
  }
  if (input instanceof URL) {
    return input.toString()
  }
  return input.url
}

const SAMPLE_VERIFIED_PROFILE: VerifiedBusinessProfile = {
  name: 'Kopi Senja Roastery',
  address: 'Jl. Senopati No. 12, Jakarta Selatan',
  businessStatus: 'OPERATIONAL',
  city: 'Jakarta Selatan',
  googleMapsUrl: 'https://maps.google.com/?cid=123456',
  googlePlaceId: 'ChIJ_kopi_senja',
  landlineNotice: null,
  localMobileInput: '81234567890',
  mobilePhone: '6281234567890',
  movedPlaceId: null,
  primaryTypeDisplayName: 'Coffee Shop',
  classification: {
    businessType: 'fnb',
    category: 'Coffee Shop & Roastery',
    isUnclassifiedNonMerchant: false,
    matchedType: 'coffee_shop',
    status: 'matched',
    transactionIntent: 'direct_order',
  },
  googlePlaceTypes: {
    primaryType: 'coffee_shop',
    types: ['coffee_shop', 'cafe', 'food'],
  },
  operatingHours: {
    raw: 'Monday: 08:00 - 22:00',
    schedules: [
      { close: '22:00', day: 'monday', isClosed: false, open: '08:00' },
      { close: '22:00', day: 'tuesday', isClosed: false, open: '08:00' },
      { close: '22:00', day: 'wednesday', isClosed: false, open: '08:00' },
      { close: '22:00', day: 'thursday', isClosed: false, open: '08:00' },
      { close: '23:00', day: 'friday', isClosed: false, open: '08:00' },
      { close: '23:00', day: 'saturday', isClosed: false, open: '09:00' },
      { close: '', day: 'sunday', isClosed: true, open: '' },
    ],
  },
}

describe('OnboardingWizard browser mode component', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    document.cookie = 'NEXT_LOCALE=; Path=/; Max-Age=0'
    await page.viewport(1280, 800)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('renders Step 1 of 5 post-auth Maps setup in id and en without account registration fields', async () => {
    const idRender = await renderOnboardingWizard({ locale: 'id' })

    await expect.element(page.getByText('Langkah 1 dari 5 · Penyiapan usaha')).toBeVisible()
    await expect.element(page.getByRole('heading', { name: 'Siapkan usaha Anda' })).toBeVisible()
    await expect.element(page.getByLabelText('Tautan Google Maps')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Impor dari Google Maps' })).toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Isi detail usaha secara manual' }))
      .toBeVisible()
    expect(page.getByLabelText('Nama Lengkap').query()).toBeNull()
    expect(page.getByLabelText('Alamat Email').query()).toBeNull()
    expect(page.getByLabelText('Kata Sandi').query()).toBeNull()

    await idRender.unmount()

    await renderOnboardingWizard({ locale: 'en' })

    await expect.element(page.getByText('Step 1 of 5 · Business setup')).toBeVisible()
    await expect.element(page.getByRole('heading', { name: 'Set up your business' })).toBeVisible()
    await expect.element(page.getByLabelText('Google Maps link')).toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Import from Google Maps' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Enter business details manually' }))
      .toBeVisible()
  })

  it('validates empty and malformed Step 1 Google Maps inputs locally in id and en without calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const idRender = await renderOnboardingWizard({ locale: 'id' })

    await page.getByRole('button', { name: 'Impor dari Google Maps' }).click()
    await expect
      .element(
        page.getByText(
          'Masukkan tautan Google Maps atau Place ID yang valid, atau isi detail usaha secara manual.',
        ),
      )
      .toBeVisible()
    expect(fetchSpy).not.toHaveBeenCalled()

    await userEvent.fill(page.getByLabelText('Tautan Google Maps'), 'bukan-tautan-maps')
    await page.getByRole('button', { name: 'Impor dari Google Maps' }).click()
    await expect
      .element(
        page.getByText(
          'Masukkan tautan Google Maps atau Place ID yang valid, atau isi detail usaha secara manual.',
        ),
      )
      .toBeVisible()
    expect(fetchSpy).not.toHaveBeenCalled()

    await idRender.unmount()

    await renderOnboardingWizard({ locale: 'en' })

    await userEvent.fill(page.getByLabelText('Google Maps link'), 'http://maps.google.com/?cid=1')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()
    await expect
      .element(
        page.getByText(
          'Enter a valid Google Maps link or Place ID, or enter your business details manually.',
        ),
      )
      .toBeVisible()
    expect(fetchSpy).not.toHaveBeenCalled()

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          cached: false,
          profile: SAMPLE_VERIFIED_PROFILE,
          status: 'resolved',
          warnings: [],
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      ),
    )

    await userEvent.fill(
      page.getByLabelText('Google Maps link'),
      'https://maps.app.goo.gl/kopisenja',
    )
    expect(
      page
        .getByText(
          'Enter a valid Google Maps link or Place ID, or enter your business details manually.',
        )
        .query(),
    ).toBeNull()

    await page.getByRole('button', { name: 'Import from Google Maps' }).click()
    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('resolves a Google Maps link, renders Verified Card without ratings/reviews, pre-fills Step 2 & hours, and submits normalized 628...', async () => {
    const mapsDeferred = Promise.withResolvers<Response>()
    const submitDeferred = Promise.withResolvers<{
      data: {
        aiSeedSucceeded: boolean
        redirectUrl: string
        slug: string
        tenantId: string
      }
    }>()
    vi.mocked(createStoreOnboardingAction).mockReturnValueOnce(submitDeferred.promise as never)

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = getRequestUrl(input)
      if (url.includes('/api/onboarding/resolve-maps-link')) {
        return mapsDeferred.promise
      }
      if (url.includes('/api/onboarding/slug-availability')) {
        return new Response(
          JSON.stringify({ available: true, reason: null, slug: 'kopi-senja-roastery' }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      throw new Error(`Unexpected fetch URL: ${url}`)
    })

    renderOnboardingWizard({ locale: 'en' })

    const mapsInput = page.getByLabelText('Google Maps link')
    await userEvent.fill(mapsInput, 'https://maps.app.goo.gl/kopisenja')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/onboarding/resolve-maps-link',
      expect.objectContaining({
        body: JSON.stringify({ input: 'https://maps.app.goo.gl/kopisenja', locale: 'en' }),
        method: 'POST',
      }),
    )

    const loadingButton = page.getByRole('button', { name: 'Importing from Google Maps...' })
    await expect.element(loadingButton).toBeDisabled()

    mapsDeferred.resolve(
      new Response(
        JSON.stringify({
          cached: false,
          profile: SAMPLE_VERIFIED_PROFILE,
          status: 'resolved',
          warnings: [],
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      ),
    )

    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Confirm your business details' }))
      .toBeVisible()

    // Google Places Verified Card displays verified name, address, operational badge, Change button, zero ratings/reviews
    await expect.element(page.getByText('Verified on Google Maps')).toBeVisible()
    await expect.element(page.getByText('Operational')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Change' })).toBeVisible()
    expect(page.getByText(/4\.9|reviews|ulasan/i).query()).toBeNull()

    await expect.element(page.getByLabelText('Business name')).toHaveValue('Kopi Senja Roastery')
    await expect
      .element(page.getByLabelText('Storefront web address'))
      .toHaveValue('kopi-senja-roastery')
    await expect.element(page.getByText('.meracikweb.id', { exact: true })).toBeVisible()
    await expect
      .element(page.getByText('kopi-senja-roastery.meracikweb.id is available'))
      .toBeVisible()

    await expect
      .element(page.getByText('Auto-selected for Coffee Shop & Roastery — you can switch anytime.'))
      .toBeVisible()
    await expect.element(page.getByLabelText('Phone number')).toHaveValue('81234567890')
    await expect
      .element(page.getByLabelText('Address (Optional)'))
      .toHaveValue('Jl. Senopati No. 12, Jakarta Selatan')
    await expect.element(page.getByLabelText('City (Optional)')).toHaveValue('Jakarta Selatan')

    // Pre-filled Monday-Sunday operating hours
    await expect.element(page.getByLabelText('Monday Open')).toHaveValue('08:00')
    await expect.element(page.getByLabelText('Monday Close')).toHaveValue('22:00')
    await expect.element(page.getByLabelText('Sunday Close')).toBeDisabled()

    await page.getByRole('button', { name: 'Confirm & launch storefront' }).click()

    await expect
      .element(page.getByText('Creating your storefront and starter catalog...'))
      .toBeVisible()

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Kopi Senja Roastery',
        address: 'Jl. Senopati No. 12, Jakarta Selatan',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        city: 'Jakarta Selatan',
        googleMapsUrl: 'https://maps.google.com/?cid=123456',
        googlePlaceId: 'ChIJ_kopi_senja',
        locale: 'en',
        phone: '6281234567890',
        slug: 'kopi-senja-roastery',
        transactionIntent: 'direct_order',
        googlePlaceTypes: {
          primaryType: 'coffee_shop',
          types: ['coffee_shop', 'cafe', 'food'],
        },
        operatingHours: expect.objectContaining({
          schedules: expect.arrayContaining([
            expect.objectContaining({
              close: '22:00',
              day: 'monday',
              isClosed: false,
              open: '08:00',
            }),
          ]),
        }),
      }),
    )

    submitDeferred.resolve({
      data: {
        aiSeedSucceeded: true,
        redirectUrl: '/dashboard',
        slug: 'kopi-senja-roastery',
        tenantId: 'org-1',
      },
    })
  })

  it('displays up to 3 candidate cards, shows closed warning badge and Change link back to Step 1', async () => {
    const candidateDeferred = Promise.withResolvers<Response>()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            cached: false,
            status: 'candidates',
            candidates: [
              { id: 'ChIJ_1', name: 'Kopi Kemang', address: 'Jl. Kemang Raya No. 1' },
              { id: 'ChIJ_2', name: 'Bakmi Dago Asli', address: 'Jl. Dago No. 88, Bandung' },
              { id: 'ChIJ_3', name: 'Gudeg Malioboro', address: 'Jl. Malioboro No. 5' },
              { id: 'ChIJ_4', name: 'Extra Hidden Place', address: 'Jl. Extra No. 99' },
            ],
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        ),
      )
      .mockReturnValueOnce(candidateDeferred.promise)
      .mockResolvedValue(
        new Response(JSON.stringify({ available: true, reason: null, slug: 'bakmi-dago-asli' }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        }),
      )

    renderOnboardingWizard({ locale: 'id' })

    await userEvent.fill(
      page.getByLabelText('Tautan Google Maps'),
      'https://www.google.com/maps/search/bakmi+dago',
    )
    await page.getByRole('button', { name: 'Impor dari Google Maps' }).click()

    await expect.element(page.getByText('Beberapa lokasi ditemukan')).toBeVisible()
    await expect.element(page.getByText('Kopi Kemang')).toBeVisible()
    await expect.element(page.getByText('Bakmi Dago Asli')).toBeVisible()
    await expect.element(page.getByText('Gudeg Malioboro')).toBeVisible()
    expect(page.getByText('Extra Hidden Place').query()).toBeNull()

    await page.getByRole('button', { name: /Bakmi Dago Asli/ }).click()

    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      '/api/onboarding/resolve-maps-link',
      expect.objectContaining({
        body: JSON.stringify({ input: 'ChIJ_2', locale: 'id' }),
        method: 'POST',
      }),
    )

    await expect.element(page.getByText('Memuat detail...')).toBeVisible()

    candidateDeferred.resolve(
      new Response(
        JSON.stringify({
          cached: false,
          status: 'resolved',
          profile: {
            ...SAMPLE_VERIFIED_PROFILE,
            name: 'Bakmi Dago Asli',
            address: 'Jl. Dago No. 88, Bandung',
            businessStatus: 'CLOSED_TEMPORARILY',
            city: 'Kota Bandung',
            googlePlaceId: 'ChIJ_2',
            landlineNotice: '(022) 555-0199',
            localMobileInput: '',
            mobilePhone: '',
            classification: {
              businessType: 'fnb',
              category: 'Full-Service Restaurant',
              isUnclassifiedNonMerchant: false,
              matchedType: 'restaurant',
              status: 'matched',
              transactionIntent: 'direct_order',
            },
          },
          warnings: [
            {
              code: 'CLOSED_TEMPORARILY',
              message: 'Temporarily closed',
            },
            {
              code: 'LANDLINE_PHONE_DETECTED',
              detail: '(022) 555-0199',
              message: 'Landline detected',
            },
          ],
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      ),
    )

    await expect.element(page.getByText('Langkah 2 dari 5 · Detail usaha')).toBeVisible()
    await expect.element(page.getByText('Tutup sementara')).toBeVisible()
    await expect.element(page.getByLabelText('Nama Usaha')).toHaveValue('Bakmi Dago Asli')
    await expect.element(page.getByLabelText('Alamat Web Etalase')).toHaveValue('bakmi-dago-asli')
    await expect.element(page.getByLabelText('Nomor Telepon')).toHaveValue('')
    await expect
      .element(page.getByLabelText('Kota / Kabupaten (Opsional)'))
      .toHaveValue('Kota Bandung')
    await expect.element(page.getByText(/\(022\) 555-0199/)).toBeVisible()

    // Verified Card Change button returns to Step 1 of 5
    await page.getByRole('button', { name: 'Ubah' }).click()
    await expect.element(page.getByText('Langkah 1 dari 5 · Penyiapan usaha')).toBeVisible()
  })

  it('shows non-blocking alerts on 400, 429, 502, network errors, and empty candidates while keeping manual setup active', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'UNSUPPORTED_HOST',
            error: 'Unsupported host',
            fallbackToManual: true,
            status: 'error',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 400 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'RATE_LIMITED',
            error: 'Too many lookups',
            fallbackToManual: true,
            status: 'error',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 429 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'UPSTREAM_ERROR',
            error: 'Upstream unavailable',
            fallbackToManual: true,
            status: 'error',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 502 },
        ),
      )
      .mockRejectedValueOnce(new Error('Network failure'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            cached: false,
            candidates: [],
            status: 'candidates',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        ),
      )

    renderOnboardingWizard({ locale: 'en' })

    const mapsInput = page.getByLabelText('Google Maps link')
    const importBtn = page.getByRole('button', { name: 'Import from Google Maps' })
    const manualBtn = page.getByRole('button', { name: 'Enter business details manually' })

    await userEvent.fill(mapsInput, 'https://example.com/place')
    await importBtn.click()
    await expect.element(page.getByRole('alert')).toBeVisible()
    await expect.element(page.getByText(/official Google Maps link/i)).toBeVisible()
    await expect.element(mapsInput).toBeEnabled()
    await expect.element(manualBtn).toBeEnabled()

    await importBtn.click()
    await expect.element(page.getByRole('alert')).toBeVisible()
    await expect.element(page.getByText(/Too many lookups/i)).toBeVisible()
    await expect.element(manualBtn).toBeEnabled()

    await importBtn.click()
    await expect.element(page.getByRole('alert')).toBeVisible()
    await expect.element(page.getByText(/Google Maps is temporarily unavailable/i)).toBeVisible()
    await expect.element(manualBtn).toBeEnabled()

    await importBtn.click()
    await expect.element(page.getByRole('alert')).toBeVisible()
    await expect.element(page.getByText(/Could not import from Google Maps/i)).toBeVisible()
    await expect.element(manualBtn).toBeEnabled()

    await importBtn.click()
    await expect.element(page.getByRole('alert')).toBeVisible()
    await expect.element(page.getByText(/No matching business was found/i)).toBeVisible()
    await manualBtn.click()
    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Tell us about your business' }))
      .toBeVisible()
  })

  it('supports grouped BusinessTypeCombobox search, keyboard selection, Other selection, Transaction Intent auto-selection & override, and +62 phone validation in en and id', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'salon-cantik' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    const enRender = await renderOnboardingWizard({ initialStep: 2, locale: 'en' })

    // Manual mode should NOT show Verified Card and should omit invented hours
    expect(page.getByText('Verified on Google Maps').query()).toBeNull()
    await expect.element(page.getByText(/No operating hours provided yet/i)).toBeVisible()

    await userEvent.fill(page.getByLabelText('Business name'), 'Salon Cantik')
    await expect.element(page.getByLabelText('Storefront web address')).toHaveValue('salon-cantik')

    // Open Business Type combobox
    const combobox = page.getByRole('combobox', { name: /Business Type/i })
    await combobox.click()

    // Verify custom category filter pills are removed and 5 grouped sections + ungrouped Other render
    for (const removedPillName of [
      'All',
      'Food & Beverage',
      'Beauty & Wellness',
      'Services',
      'Hospitality',
      'Retail',
    ]) {
      expect(page.getByRole('button', { name: removedPillName, exact: true }).query()).toBeNull()
    }

    for (const groupLabel of [
      'Food & Beverage',
      'Beauty & Wellness',
      'Services',
      'Hospitality',
      'Retail',
    ]) {
      await expect.element(page.getByText(groupLabel, { exact: true })).toBeVisible()
    }
    const otherOption = page.getByRole('option', { name: 'Other', exact: true })
    await expect.element(otherOption).toBeVisible()
    expect(otherOption.element().closest('[role="group"]')).toBeNull()

    // Empty state renders when no business type matches
    const searchInput = page.getByLabelText('Search business types')
    await userEvent.fill(searchInput, 'zzzz-unknown-type')
    await expect.element(page.getByText('No matching business types found.')).toBeVisible()

    // Typing "other" reveals Other
    await userEvent.fill(searchInput, 'other')
    await expect.element(page.getByRole('option', { name: 'Other', exact: true })).toBeVisible()

    // Search for Hair Salon and select via keyboard -> auto-selects appointment_booking
    await userEvent.fill(searchInput, 'Hair Salon')
    await expect
      .element(page.getByRole('option', { name: 'Hair Salon & Barbershop' }))
      .toBeVisible()
    await userEvent.keyboard('{ArrowDown}{Enter}')

    await expect
      .element(
        page.getByText('Auto-selected for Hair Salon & Barbershop — you can switch anytime.'),
      )
      .toBeVisible()
    const intentGroup = page.getByRole('radiogroup', { name: /Transaction Intent/i })
    await expect.element(intentGroup).toBeVisible()
    await expect.element(page.getByRole('radio', { name: /Appointment & booking/i })).toBeChecked()

    // Manual override removes auto-selected helper text
    await page.getByText('Inquiry & custom quote').click()
    await expect.element(page.getByRole('radio', { name: /Inquiry & custom quote/i })).toBeChecked()
    expect(page.getByText(/Auto-selected for/).query()).toBeNull()

    // Subsequent category change keeps manual override
    await combobox.click()
    await userEvent.fill(page.getByLabelText('Search business types'), 'Coffee Shop')
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await expect.element(page.getByRole('radio', { name: /Inquiry & custom quote/i })).toBeChecked()

    // Landline rejection with +62 static prefix
    const phoneInput = page.getByLabelText('Phone number')
    await userEvent.fill(phoneInput, '0215551234')
    await expect.element(phoneInput).toHaveValue('215551234')
    await expect.element(page.getByText(/Landlines are not supported/i)).toBeVisible()

    // Strips pasted +62 prefix cleanly and submits normalized 628...
    await userEvent.fill(phoneInput, '+6281234567899')
    await expect.element(phoneInput).toHaveValue('81234567899')

    await page.getByRole('button', { name: 'Create storefront' }).click()

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Salon Cantik',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        operatingHours: null,
        phone: '6281234567899',
        slug: 'salon-cantik',
        transactionIntent: 'inquiry_quote',
      }),
    )

    await enRender.unmount()

    // Verify Indonesian locale labels, "lainnya" search, and Indonesian helper copy
    await renderOnboardingWizard({ initialStep: 2, locale: 'id' })
    const idCombobox = page.getByRole('combobox', { name: /Tipe Usaha/i })
    await idCombobox.click()
    expect(page.getByRole('button', { name: 'Semua', exact: true }).query()).toBeNull()
    await expect.element(page.getByText('Makanan & Minuman', { exact: true })).toBeVisible()

    await userEvent.fill(page.getByLabelText('Cari tipe usaha'), 'lainnya')
    await expect.element(page.getByRole('option', { name: 'Lainnya', exact: true })).toBeVisible()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await expect
      .element(
        page.getByText('Dipilih otomatis untuk Lainnya — Anda dapat mengubahnya kapan saja.'),
      )
      .toBeVisible()
    const idSubmitButton = page.getByRole('button', { name: 'Buat etalase' })
    await expect.element(idSubmitButton).toBeVisible()
    await idSubmitButton.click()
    await expect.element(page.getByText('Nama usaha wajib diisi')).toBeVisible()
    await expect.element(page.getByText('Nomor WhatsApp wajib diisi')).toBeVisible()
    expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
  })

  it('checks live slug availability with AbortController and surfaces reserved, taken, and invalid statuses', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = new URL(getRequestUrl(input), 'http://localhost:3000')
      const slug = url.searchParams.get('slug')
      if (slug === 'admin') {
        return new Response(JSON.stringify({ available: false, reason: 'reserved', slug }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        })
      }
      if (slug === 'taken-store') {
        return new Response(JSON.stringify({ available: false, reason: 'taken', slug }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        })
      }
      return new Response(JSON.stringify({ available: true, reason: null, slug }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      })
    })

    renderOnboardingWizard({ initialStep: 2, locale: 'en' })

    const slugInput = page.getByLabelText('Storefront web address')

    await userEvent.fill(slugInput, 'admin')
    await expect
      .element(page.getByText('This web address is reserved by the system.'))
      .toBeVisible()

    await userEvent.fill(slugInput, 'taken-store')
    await expect
      .element(page.getByText('This web address is already taken. Try another slug.'))
      .toBeVisible()

    await userEvent.fill(slugInput, 'invalid--slug')
    await expect
      .element(
        page.getByText('Use lowercase letters, numbers, and single hyphens (max 50 characters).'),
      )
      .toBeVisible()

    await userEvent.fill(slugInput, 'fresh-roastery')
    await expect.element(page.getByText('fresh-roastery.meracikweb.id is available')).toBeVisible()

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/onboarding/slug-availability?slug=fresh-roastery',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('keeps unclassified_non_merchant unselected with inline prompt and runs localized client Zod validation', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = getRequestUrl(input)
      if (url.includes('/api/onboarding/resolve-maps-link')) {
        return new Response(
          JSON.stringify({
            cached: false,
            status: 'resolved',
            profile: {
              ...SAMPLE_VERIFIED_PROFILE,
              name: 'Taman Kota Hijau',
              operatingHours: undefined,
              classification: {
                businessType: null,
                category: null,
                isUnclassifiedNonMerchant: true,
                matchedType: null,
                status: 'unclassified_non_merchant',
                transactionIntent: 'direct_order',
              },
            },
            warnings: [
              {
                code: 'UNCLASSIFIED_NON_MERCHANT',
                message: 'Non-merchant type',
              },
            ],
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response(
        JSON.stringify({ available: true, reason: null, slug: 'taman-kota-hijau' }),
        {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        },
      )
    })

    renderOnboardingWizard({ locale: 'en' })
    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_park')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()

    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect
      .element(page.getByText('Pick a commercial business type below, or choose Other.'))
      .toBeVisible()

    // Submit without choosing a business type or entering phone -> client-side Zod schema prevents server action
    await userEvent.clear(page.getByLabelText('Phone number'))
    await page.getByRole('button', { name: 'Confirm & launch storefront' }).click()

    await expect.element(page.getByText('Business type is required')).toBeVisible()
    await expect.element(page.getByText('WhatsApp number is required')).toBeVisible()
    expect(createStoreOnboardingAction).not.toHaveBeenCalled()
  })

  it('clears Google provenance when switching from Maps back to manual mode', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = getRequestUrl(input)
      if (url.includes('/api/onboarding/resolve-maps-link')) {
        return new Response(
          JSON.stringify({
            cached: false,
            profile: SAMPLE_VERIFIED_PROFILE,
            status: 'resolved',
            warnings: [],
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response(JSON.stringify({ available: true, reason: null, slug: 'toko-manual' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      })
    })

    renderOnboardingWizard({ locale: 'en' })

    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_kopi_senja')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()
    await expect.element(page.getByLabelText('Business name')).toHaveValue('Kopi Senja Roastery')

    await page.getByRole('button', { name: 'Change' }).click()
    await page.getByRole('button', { name: 'Enter business details manually' }).click()

    await expect.element(page.getByLabelText('Business name')).toHaveValue('')
    await expect.element(page.getByLabelText('Storefront web address')).toHaveValue('')
    await expect.element(page.getByLabelText('Phone number')).toHaveValue('')

    await userEvent.fill(page.getByLabelText('Business name'), 'Toko Manual')
    await expect.element(page.getByLabelText('Storefront web address')).toHaveValue('toko-manual')

    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081299988877')
    await page.getByRole('button', { name: 'Create storefront' }).click()

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Toko Manual',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        googleMapsUrl: null,
        googlePlaceId: null,
        googlePlaceTypes: null,
        operatingHours: null,
        phone: '6281299988877',
        slug: 'toko-manual',
        transactionIntent: 'direct_order',
      }),
    )
  })

  it('avoids premature landline errors while typing 6 -> 62 -> 628... and flags 0215551234 as landline', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kedai-kopi-maju' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    renderOnboardingWizard({ initialStep: 2, locale: 'en' })

    await userEvent.fill(page.getByLabelText('Business name'), 'Kedai Kopi Maju')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()

    const phoneInput = page.getByLabelText('Phone number')

    // Typing "6" -> "62" -> "628123456789" must not trigger a premature landline error
    await userEvent.fill(phoneInput, '6')
    expect(page.getByText(/Landlines are not supported/i).query()).toBeNull()

    await userEvent.fill(phoneInput, '62')
    expect(page.getByText(/Landlines are not supported/i).query()).toBeNull()

    await userEvent.fill(phoneInput, '628123456789')
    expect(page.getByText(/Landlines are not supported/i).query()).toBeNull()
    await expect.element(phoneInput).toHaveValue('8123456789')

    await page.getByRole('button', { name: 'Create storefront' }).click()
    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        phone: '628123456789',
      }),
    )

    // Typing a landline number flags landline inline
    await userEvent.fill(phoneInput, '0215551234')
    await expect.element(phoneInput).toHaveValue('215551234')
    await expect.element(page.getByText(/Landlines are not supported/i)).toBeVisible()
  })

  it('surfaces SafeActionResult validationErrors and serverError from createStoreOnboardingAction', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-uji' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    vi.mocked(createStoreOnboardingAction).mockResolvedValueOnce({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          slug: ['That link slug is already in use. Please choose another.'],
        },
      },
    })

    renderOnboardingWizard({ initialStep: 2, locale: 'en' })

    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Uji')
    await userEvent.click(page.getByRole('combobox', { name: /Business Type/i }))
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await page.getByRole('button', { name: 'Create storefront' }).click()

    await expect
      .element(page.getByText('That link slug is already in use. Please choose another.').first())
      .toBeVisible()

    vi.mocked(createStoreOnboardingAction).mockResolvedValueOnce({
      serverError: 'Failed to create storefront. Please try again.',
    })

    await page.getByRole('button', { name: 'Create storefront' }).click()

    await expect
      .element(page.getByText('Failed to create storefront. Please try again.'))
      .toBeVisible()
  })

  it('supports adding, editing, and clearing weekly operating hours and submits edited schedules', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kedai-jam' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    renderOnboardingWizard({ initialStep: 2, locale: 'en' })

    await userEvent.fill(page.getByLabelText('Business name'), 'Kedai Jam')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')

    await page.getByRole('button', { name: 'Add operating hours' }).click()
    await expect.element(page.getByLabelText('Monday Open')).toBeVisible()
    await page.getByRole('button', { name: 'Clear hours' }).click()
    await expect.element(page.getByText(/No operating hours provided yet/i)).toBeVisible()

    await page.getByRole('button', { name: 'Add operating hours' }).click()

    const mondayOpen = page.getByLabelText('Monday Open')
    const mondayClose = page.getByLabelText('Monday Close')
    await userEvent.fill(mondayOpen, '09:30')
    await userEvent.fill(mondayClose, '20:00')

    await page.getByRole('switch', { name: 'Sunday Closed' }).click()
    await expect.element(page.getByLabelText('Sunday Open')).toBeDisabled()

    await page.getByRole('button', { name: 'Create storefront' }).click()

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        operatingHours: expect.objectContaining({
          schedules: expect.arrayContaining([
            expect.objectContaining({
              close: '20:00',
              day: 'monday',
              isClosed: false,
              open: '09:30',
            }),
            expect.objectContaining({
              day: 'sunday',
              isClosed: true,
            }),
          ]),
        }),
      }),
    )
  })

  it('maps nested SafeActionResult fieldErrors onto weekly schedule fields and clears stale errors on Maps re-hydration', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = getRequestUrl(input)
      if (url.includes('/api/onboarding/resolve-maps-link')) {
        const bodyText = input instanceof Request ? await input.text() : String(init?.body ?? '')
        const isSecondLookup = bodyText.includes('ChIJ_second_place')
        return new Response(
          JSON.stringify({
            cached: false,
            status: 'resolved',
            warnings: [],
            profile: isSecondLookup
              ? {
                  ...SAMPLE_VERIFIED_PROFILE,
                  name: 'Bakmi Dago Asli',
                  googlePlaceId: 'ChIJ_second_place',
                }
              : SAMPLE_VERIFIED_PROFILE,
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-senja' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      })
    })

    vi.mocked(createStoreOnboardingAction).mockResolvedValueOnce({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          'operatingHours.schedules.0.close': ['Invalid Monday close time'],
          'operatingHours.schedules.0.open': ['Invalid Monday open time'],
          slug: ['Slug already exists'],
        },
      },
    })

    renderOnboardingWizard({ locale: 'en' })

    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_kopi_senja')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()
    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()

    await page.getByRole('button', { name: 'Confirm & launch storefront' }).click()

    await expect.element(page.getByText('Invalid Monday open time')).toBeVisible()
    await expect.element(page.getByText('Invalid Monday close time')).toBeVisible()
    const mondayOpenInput = page.getByLabelText('Monday Open')
    const mondayCloseInput = page.getByLabelText('Monday Close')
    await expect.element(mondayOpenInput).toHaveAttribute('aria-invalid', 'true')
    await expect.element(mondayCloseInput).toHaveAttribute('aria-invalid', 'true')
    expect(mondayOpenInput.element().closest('[data-slot="field"]')).toHaveAttribute(
      'data-invalid',
      'true',
    )
    expect(mondayCloseInput.element().closest('[data-slot="field"]')).toHaveAttribute(
      'data-invalid',
      'true',
    )
    await expect.element(page.getByText('Slug already exists').first()).toBeVisible()
    await page.getByRole('button', { name: 'Change' }).click()
    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_second_place')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()

    await expect.element(page.getByLabelText('Business name')).toHaveValue('Bakmi Dago Asli')
    expect(page.getByText('Invalid Monday open time').query()).toBeNull()
    expect(page.getByText('Slug already exists').query()).toBeNull()
  })

  it('infers Business Timezone from city and allows manual selection of WIB, WITA, or WIT', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-bali' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    renderOnboardingWizard({ initialStep: 2, locale: 'en' })

    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Bali')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await userEvent.fill(page.getByLabelText('City (Optional)'), 'Denpasar')

    const tzTrigger = page.getByRole('combobox', { name: /Business timezone/i })
    await expect.element(tzTrigger).toMatchTextContent(/WITA/)

    await tzTrigger.click()
    await page.getByRole('option', { name: /WIT — Eastern Indonesia/i }).click()
    await expect.element(tzTrigger).toMatchTextContent(/WIT — Eastern Indonesia/)

    // Changing city after manual timezone selection preserves the manual selection
    await userEvent.fill(page.getByLabelText('City (Optional)'), 'Jakarta Selatan')
    await expect.element(tzTrigger).toMatchTextContent(/WIT — Eastern Indonesia/)

    await page.getByRole('button', { name: 'Create storefront' }).click()

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        city: 'Jakarta Selatan',
        timeZone: 'Asia/Jayapura',
      }),
    )
  })

  it('renders 50/50 split shell on >= lg, compact 1/5 & 2/5 mobile header on < lg, Back navigation, glossary labels, and ID | EN switching', async () => {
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
          <OnboardingWizard initialStep={1} />
        </NextIntlClientProvider>
      )
    }

    const desktopRender = await render(<LocaleSwitchHarness />)

    await expect.element(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/')
    await expect.element(page.getByText('Step 1 of 5 · Business setup')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Set up your online storefront in minutes.' }))
      .toBeVisible()
    await expect.element(page.getByText('Raka Aditama · Founder, Kopi Nusantara')).toBeVisible()
    await expect
      .element(page.getByText(/daily payout|manage orders|order management|inventory/i))
      .not.toBeInTheDocument()

    const footer = page.getByRole('contentinfo')
    await expect
      .element(footer.getByRole('link', { name: 'Support' }))
      .toHaveAttribute('href', '/en/help')
    await expect
      .element(footer.getByRole('link', { name: 'Terms' }))
      .toHaveAttribute('href', '/en/terms')
    await expect
      .element(footer.getByRole('link', { name: 'Privacy' }))
      .toHaveAttribute('href', '/en/privacy')

    await page.getByRole('button', { name: 'Enter business details manually' }).click()
    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect.element(page.getByLabelText('Storefront web address')).toBeVisible()
    await expect.element(page.getByText('.meracikweb.id', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Business type', { exact: true })).toBeVisible()
    await expect.element(page.getByRole('combobox', { name: /Business type/ })).toBeVisible()
    await expect.element(page.getByLabelText('Phone number')).toBeVisible()

    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Nusantara')
    await page.getByRole('button', { name: 'Switch to Indonesian' }).click()
    expect(mockRefresh).toHaveBeenCalledTimes(1)
    await expect.element(page.getByText('Langkah 2 dari 5 · Detail usaha')).toBeVisible()
    await expect
      .element(
        page.getByRole('heading', { name: 'Siapkan etalase online Anda dalam hitungan menit.' }),
      )
      .toBeVisible()
    await expect.element(page.getByLabelText('Nama Usaha')).toHaveValue('Kopi Nusantara')
    await expect.element(page.getByLabelText('Alamat Web Etalase')).toHaveValue('kopi-nusantara')
    await expect.element(page.getByText('Tipe Usaha', { exact: true })).toBeVisible()
    await expect.element(page.getByRole('combobox', { name: /Tipe Usaha/ })).toBeVisible()
    await expect.element(page.getByLabelText('Nomor Telepon')).toBeVisible()

    await page.getByRole('button', { name: 'Kembali' }).click()
    await expect.element(page.getByText('Langkah 1 dari 5 · Penyiapan usaha')).toBeVisible()

    await desktopRender.unmount()

    await page.viewport(390, 844)
    await renderOnboardingWizard({ initialStep: 2, locale: 'en' })
    await expect
      .element(page.getByRole('complementary', { name: 'MeracikWeb platform overview' }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByText('Set up your online storefront in minutes.'))
      .not.toBeVisible()

    const mobileHeader = page.getByRole('banner')
    await expect.element(mobileHeader).toBeVisible()
    expect(mobileHeader.element().getBoundingClientRect().height).toBe(56)
    await expect.element(mobileHeader.getByRole('img', { name: 'MeracikWeb' })).toBeVisible()
    await expect.element(mobileHeader.getByText('2/5')).toBeVisible()
    await expect.element(mobileHeader.getByRole('group', { name: 'Select language' })).toBeVisible()
  })
})
