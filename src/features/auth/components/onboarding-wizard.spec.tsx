import type { VerifiedBusinessProfile } from '@/features/generator'

import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getMessagesForLocale } from '@/lib/i18n/messages'

import { createStoreOnboardingAction } from '../actions'
import { OnboardingWizard } from './onboarding-wizard'

import '@/styles/globals.css'

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
  })),
}))

vi.mock('../actions', () => ({
  createStoreOnboardingAction: vi.fn().mockResolvedValue({
    redirect: '/dashboard',
    success: true,
    data: {
      aiSeedSucceeded: true,
      organizationId: 'org-123',
      redirectUrl: '/dashboard',
      slug: 'kopi-senja-roastery',
      tenantId: 'org-123',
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
  const messages = getMessagesForLocale(locale)

  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ auth: messages.auth, common: messages.common }}
      timeZone="Asia/Jakarta"
    >
      <OnboardingWizard
        initialStep={options.initialStep ?? 1}
        userEmail="merchant@example.com"
        userName="Merchant"
      />
    </NextIntlClientProvider>,
  )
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
}

describe('OnboardingWizard browser mode component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders Step 1 of 2 post-auth Maps setup in id and en without account registration fields', async () => {
    const idRender = await renderOnboardingWizard({ locale: 'id' })

    await expect.element(page.getByText('Langkah 1 dari 2')).toBeVisible()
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

    await expect.element(page.getByText('Step 1 of 2')).toBeVisible()
    await expect.element(page.getByRole('heading', { name: 'Set up your business' })).toBeVisible()
    await expect.element(page.getByLabelText('Google Maps link')).toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Import from Google Maps' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('button', { name: 'Enter business details manually' }))
      .toBeVisible()
  })

  it('resolves a single Google Maps link with loading state and pre-fills Step 2 fields and provenance', async () => {
    const deferred = Promise.withResolvers<Response>()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(deferred.promise)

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

    deferred.resolve(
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

    await expect.element(page.getByText('Step 2 of 2')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Confirm your business details' }))
      .toBeVisible()

    await expect
      .element(page.getByLabelText('Business / Storefront Name'))
      .toHaveValue('Kopi Senja Roastery')
    await expect
      .element(page.getByLabelText('Storefront Link Slug'))
      .toHaveValue('kopi-senja-roastery')
    await expect.element(page.getByText('kopi-senja-roastery.meracikweb.id')).toBeVisible()
    await expect.element(page.getByLabelText('WhatsApp Number')).toHaveValue('81234567890')
    await expect
      .element(page.getByLabelText('Business Address (Optional)'))
      .toHaveValue('Jl. Senopati No. 12, Jakarta Selatan')
    await expect.element(page.getByLabelText('City (Optional)')).toHaveValue('Jakarta Selatan')

    await page.getByRole('button', { name: 'Create Storefront & Open Dashboard' }).click()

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
        phone: '81234567890',
        slug: 'kopi-senja-roastery',
        transactionIntent: 'direct_order',
        googlePlaceTypes: {
          primaryType: 'coffee_shop',
          types: ['coffee_shop', 'cafe', 'food'],
        },
      }),
    )
  })

  it('displays up to 3 candidate cards for ambiguous queries and resolves the selected candidate', async () => {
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
              code: 'LANDLINE_PHONE_DETECTED',
              detail: '(022) 555-0199',
              message: 'Landline detected',
            },
          ],
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      ),
    )

    await expect.element(page.getByText('Langkah 2 dari 2')).toBeVisible()
    await expect.element(page.getByLabelText('Nama Usaha / Etalase')).toHaveValue('Bakmi Dago Asli')
    await expect.element(page.getByLabelText('Alamat Link Etalase')).toHaveValue('bakmi-dago-asli')
    await expect.element(page.getByLabelText('Nomor WhatsApp')).toHaveValue('')
    await expect
      .element(page.getByLabelText('Kota / Kabupaten (Opsional)'))
      .toHaveValue('Kota Bandung')
    await expect.element(page.getByText(/\(022\) 555-0199/)).toBeVisible()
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
    await expect.element(page.getByText('Step 2 of 2')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Tell us about your business' }))
      .toBeVisible()
  })

  it('switches to manual mode with blank fields and clears imported Google provenance when switching from Maps', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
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

    renderOnboardingWizard({ locale: 'en' })

    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_kopi_senja')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()

    await expect
      .element(page.getByLabelText('Business / Storefront Name'))
      .toHaveValue('Kopi Senja Roastery')

    await page.getByRole('button', { name: 'Back' }).click()
    await expect.element(page.getByText('Step 1 of 2')).toBeVisible()

    await page.getByRole('button', { name: 'Enter business details manually' }).click()

    await expect.element(page.getByText('Step 2 of 2')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Tell us about your business' }))
      .toBeVisible()
    await expect.element(page.getByLabelText('Business / Storefront Name')).toHaveValue('')
    await expect.element(page.getByLabelText('Storefront Link Slug')).toHaveValue('')
    await expect.element(page.getByLabelText('WhatsApp Number')).toHaveValue('')
    await expect.element(page.getByLabelText('Business Address (Optional)')).toHaveValue('')
    await expect.element(page.getByLabelText('City (Optional)')).toHaveValue('')

    await userEvent.fill(page.getByLabelText('Business / Storefront Name'), 'Toko Manual')
    await expect.element(page.getByLabelText('Storefront Link Slug')).toHaveValue('toko-manual')

    // Returning via Back and choosing manual again preserves manual draft edits
    await page.getByRole('button', { name: 'Back' }).click()
    await page.getByRole('button', { name: 'Enter business details manually' }).click()
    await expect
      .element(page.getByLabelText('Business / Storefront Name'))
      .toHaveValue('Toko Manual')

    await userEvent.selectOptions(page.getByLabelText('Business Type'), 'Coffee Shop & Roastery')
    await userEvent.fill(page.getByLabelText('WhatsApp Number'), '081299988877')
    await page.getByRole('button', { name: 'Create Storefront & Open Dashboard' }).click()

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Toko Manual',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        googleMapsUrl: null,
        googlePlaceId: null,
        googlePlaceTypes: null,
        phone: '081299988877',
        slug: 'toko-manual',
        transactionIntent: 'direct_order',
      }),
    )
  })
})
