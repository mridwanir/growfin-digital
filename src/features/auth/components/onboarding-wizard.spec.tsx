import type { Tenant } from '../types'
import type { VerifiedBusinessProfile } from '@/features/generator'

import { NextIntlClientProvider } from 'next-intl'
import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { authClient, hasMerchantTenants } from '@/lib/auth/client'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { createStoreOnboardingAction } from '../actions'
import { ONBOARDING_DRAFT_STORAGE_KEY, SELECTED_PLAN_STORAGE_KEY } from '../onboarding-draft'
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

vi.mock('@/lib/auth/client', () => ({
  hasMerchantTenants: vi.fn().mockResolvedValue(false),
  authClient: {
    requestPasswordReset: vi.fn().mockResolvedValue({ error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
    signIn: {
      email: vi.fn().mockResolvedValue({ data: { user: { id: 'u-123' } }, error: null }),
      social: vi
        .fn()
        .mockResolvedValue({ data: { url: 'https://accounts.google.com' }, error: null }),
    },
    signUp: {
      email: vi.fn().mockResolvedValue({ data: { user: { id: 'u-123' } }, error: null }),
    },
  },
}))

function createMockTenant(overrides: Partial<Tenant> = {}): Tenant {
  const now = new Date('2026-01-01T00:00:00.000Z')
  return {
    id: 'org-1',
    name: 'Kopi Senja',
    address: null,
    businessType: 'fnb',
    category: 'Coffee Shop & Roastery',
    city: null,
    createdAt: now,
    customDomain: null,
    defaultLocale: 'id',
    domainActiveUntil: null,
    googleMapsUrl: null,
    googlePlaceId: null,
    googlePlaceTypes: null,
    logo: null,
    metadata: null,
    operatingHours: {},
    packageTier: null,
    phone: '6281234567890',
    siteActiveUntil: null,
    slug: 'kopi-senja',
    status: 'draft',
    timeZone: 'Asia/Jakarta',
    transactionIntent: 'direct_order',
    updatedAt: now,
    ...overrides,
  }
}

vi.mock('../actions', () => ({
  createStoreOnboardingAction: vi.fn().mockResolvedValue({
    data: {
      aiSeedSucceeded: true,
      outcome: 'created',
      redirectUrl: '/onboarding/preview',
      slug: 'kopi-senja',
      tenantId: 'org-1',
      tenant: {
        id: 'org-1',
        name: 'Kopi Senja',
        address: null,
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        city: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        customDomain: null,
        defaultLocale: 'id',
        domainActiveUntil: null,
        googleMapsUrl: null,
        googlePlaceId: null,
        googlePlaceTypes: null,
        logo: null,
        metadata: null,
        operatingHours: {},
        packageTier: null,
        phone: '6281234567890',
        siteActiveUntil: null,
        slug: 'kopi-senja',
        status: 'draft',
        timeZone: 'Asia/Jakarta',
        transactionIntent: 'direct_order',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    },
  }),
}))

function renderOnboardingWizard(
  options: {
    initialPlan?: string | null
    initialStep?: 1 | 2
    isAuthenticated?: boolean
    locale?: 'en' | 'id'
    strictMode?: boolean
  } = {},
) {
  const locale = options.locale ?? 'id'
  const messages = getTestMessagesForLocale(locale)
  const wizard = (
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Jakarta"
      messages={{
        auth: messages.auth,
        common: messages.common,
      }}
    >
      <OnboardingWizard
        initialPlan={options.initialPlan}
        initialStep={options.initialStep}
        isAuthenticated={options.isAuthenticated ?? true}
      />
    </NextIntlClientProvider>
  )

  return render(options.strictMode ? <StrictMode>{wizard}</StrictMode> : wizard)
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
    window.sessionStorage.clear()
    document.cookie = 'NEXT_LOCALE=; Path=/; Max-Age=0'
    document.cookie = `${SELECTED_PLAN_STORAGE_KEY}=; Path=/; Max-Age=0`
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

    fetchSpy.mockImplementation(async input => {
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
      if (url.includes('/api/onboarding/slug-availability')) {
        return new Response(
          JSON.stringify({ available: true, reason: null, slug: 'kopi-senja-roastery' }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response('{}', { headers: { 'Content-Type': 'application/json' }, status: 200 })
    })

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
    const resolveMapsCalls = fetchSpy.mock.calls.filter(([input]) =>
      getRequestUrl(input).includes('/api/onboarding/resolve-maps-link'),
    )
    expect(resolveMapsCalls).toHaveLength(1)
  })

  it('resolves a Google Maps link, renders Verified Card with imported-hours notice and zero ratings/reviews, omits manual hours/timezone UI, and silently submits inferred timeZone, operatingHours, and normalized 628...', async () => {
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

    // Google Places Verified Card displays verified name, address, operational badge, imported-hours notice, Change button, zero ratings/reviews
    await expect.element(page.getByText('Verified on Google Maps')).toBeVisible()
    await expect.element(page.getByText('Operational')).toBeVisible()
    await expect
      .element(
        page.getByText('Opening hours imported from Google Maps · Editable later in Settings'),
      )
      .toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Change' })).toBeVisible()
    expect(page.getByText(/4\.9|reviews|ulasan/i).query()).toBeNull()

    // Manual timezone picker and inline 7-day operating hours editor are omitted
    expect(page.getByRole('combobox', { name: /Business timezone/i }).query()).toBeNull()
    expect(page.getByText(/Operating hours/i).query()).toBeNull()
    expect(page.getByLabelText('Monday Open').query()).toBeNull()
    expect(page.getByRole('button', { name: 'Add operating hours' }).query()).toBeNull()

    await expect.element(page.getByLabelText('Business name')).toHaveValue('Kopi Senja Roastery')
    await expect
      .element(page.getByLabelText('Storefront web address'))
      .toHaveValue('kopi-senja-roastery')
    await expect.element(page.getByText('.meracikweb.id', { exact: true })).toBeVisible()
    await expect
      .element(page.getByText('kopi-senja-roastery.meracikweb.id is available'))
      .toBeVisible()

    // Zero helper text around Transaction Intent cards
    expect(page.getByText(/Auto-selected for/i).query()).toBeNull()
    expect(
      page.getByText('Choose how the primary call to action works on your storefront.').query(),
    ).toBeNull()

    await expect.element(page.getByLabelText('Phone number')).toHaveValue('81234567890')
    const addressInput = page.getByLabelText('Address (Optional)')
    const cityInput = page.getByLabelText('City (Optional)')
    await expect.element(addressInput).toHaveValue('Jl. Senopati No. 12, Jakarta Selatan')
    await expect.element(cityInput).toHaveValue('Jakarta Selatan')

    // Address and City sit side-by-side on desktop
    const addressRect = addressInput.element().getBoundingClientRect()
    const cityRect = cityInput.element().getBoundingClientRect()
    expect(Math.abs(addressRect.top - cityRect.top)).toBeLessThan(8)
    expect(cityRect.left).toBeGreaterThan(addressRect.right)
    await page.getByRole('button', { name: 'Continue to preview' }).click()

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
        timeZone: 'Asia/Jakarta',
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
        redirectUrl: '/onboarding/preview',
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

    // Manual mode should NOT show Verified Card, manual timezone picker, or inline operating hours editor
    expect(page.getByText('Verified on Google Maps').query()).toBeNull()
    expect(page.getByRole('combobox', { name: /Business timezone/i }).query()).toBeNull()
    expect(page.getByText(/No operating hours provided yet/i).query()).toBeNull()
    expect(page.getByRole('button', { name: 'Add operating hours' }).query()).toBeNull()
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

    const intentGroup = page.getByRole('radiogroup', { name: /Transaction Intent/i })
    await expect.element(intentGroup).toBeVisible()
    await expect.element(page.getByRole('radio', { name: /Appointment & booking/i })).toBeChecked()
    expect(page.getByText(/Auto-selected for/i).query()).toBeNull()
    expect(
      page.getByText('Choose how the primary call to action works on your storefront.').query(),
    ).toBeNull()

    // Manual override keeps user selection
    await page.getByText('Inquiry & custom quote').click()
    await expect.element(page.getByRole('radio', { name: /Inquiry & custom quote/i })).toBeChecked()
    expect(page.getByText(/Auto-selected for/i).query()).toBeNull()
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

    await page.getByRole('button', { name: 'Continue to preview' }).click()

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
    await expect.element(page.getByRole('radio', { name: /Pesan Langsung/i })).toBeChecked()
    expect(page.getByText(/Dipilih otomatis untuk/i).query()).toBeNull()
    expect(
      page.getByText('Pilih cara tombol aksi utama melayani pelanggan di etalase Anda.').query(),
    ).toBeNull()
    const idSubmitButton = page.getByRole('button', { name: 'Lanjut ke pratinjau' })
    await expect.element(idSubmitButton).toBeVisible()
    await idSubmitButton.click()
    await expect.element(page.getByText('Nama usaha wajib diisi')).toBeVisible()
    await expect.element(page.getByText('Nomor telepon wajib diisi')).toBeVisible()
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
    expect(
      page
        .getByText('Opening hours imported from Google Maps · Editable later in Settings')
        .query(),
    ).toBeNull()
    await expect
      .element(page.getByText('Pick a commercial business type below, or choose Other.'))
      .toBeVisible()
    await userEvent.clear(page.getByLabelText('Phone number'))
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await expect.element(page.getByText('Business type is required')).toBeVisible()
    await expect.element(page.getByText('Phone number is required')).toBeVisible()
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
    await page.getByRole('button', { name: 'Continue to preview' }).click()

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

    await page.getByRole('button', { name: 'Continue to preview' }).click()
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
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await expect
      .element(page.getByText('That link slug is already in use. Please choose another.').first())
      .toBeVisible()

    vi.mocked(createStoreOnboardingAction).mockResolvedValueOnce({
      serverError: 'Failed to create storefront. Please try again.',
    })

    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await expect
      .element(page.getByText('Failed to create storefront. Please try again.'))
      .toBeVisible()
  })

  it('clears stale validation errors on Maps re-hydration and omits unmounted hours editor', async () => {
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
          slug: ['Slug already exists'],
        },
      },
    })

    renderOnboardingWizard({ locale: 'en' })

    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_kopi_senja')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()
    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()

    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await expect.element(page.getByText('Slug already exists').first()).toBeVisible()
    await page.getByRole('button', { name: 'Change' }).click()
    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_second_place')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()

    await expect.element(page.getByLabelText('Business name')).toHaveValue('Bakmi Dago Asli')
    expect(page.getByText('Slug already exists').query()).toBeNull()
  })

  it('silently infers Tenant Timezone from Address and City with Asia/Jakarta fallback and submits compact fields without a timezone selector', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-bali' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    renderOnboardingWizard({ initialStep: 2, locale: 'en' })

    expect(page.getByRole('combobox', { name: /Business timezone/i }).query()).toBeNull()

    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Bali')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await userEvent.fill(page.getByLabelText('City (Optional)'), 'Denpasar')

    await page.getByRole('button', { name: 'Continue to preview' }).click()

    expect(createStoreOnboardingAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        city: 'Denpasar',
        timeZone: 'Asia/Makassar',
      }),
    )

    // Clearing City and setting Papua in Address infers Asia/Jayapura
    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Papua')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await userEvent.fill(page.getByLabelText('Address (Optional)'), 'Jl. Ahmad Yani, Jayapura')
    await userEvent.clear(page.getByLabelText('City (Optional)'))

    await page.getByRole('button', { name: 'Continue to preview' }).click()

    expect(createStoreOnboardingAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        address: 'Jl. Ahmad Yani, Jayapura',
        city: null,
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

    // Mobile stacked 1-column Transaction Intent cards and stacked Address/City inputs
    const intentCards = Array.from(
      page
        .getByRole('radiogroup', { name: /Transaction Intent/i })
        .element()
        .querySelectorAll('label'),
    )
    expect(intentCards).toHaveLength(4)
    expect(intentCards[1].getBoundingClientRect().top).toBeGreaterThan(
      intentCards[0].getBoundingClientRect().bottom - 1,
    )
    const mobileAddressRect = page
      .getByLabelText('Address (Optional)')
      .element()
      .getBoundingClientRect()
    const mobileCityRect = page.getByLabelText('City (Optional)').element().getBoundingClientRect()
    expect(mobileCityRect.top).toBeGreaterThan(mobileAddressRect.bottom - 1)
  })

  it('runs pre-auth Step 1 -> Step 2 -> Step 3 Register, persists draft + ?plan= in sessionStorage, supports Back to Step 2, and auto-creates once after email signup', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = getRequestUrl(input)
      if (url.includes('/api/onboarding/resolve-maps-link')) {
        return new Response(
          JSON.stringify({
            cached: false,
            profile: SAMPLE_VERIFIED_PROFILE,
            status: 'resolved',
            warnings: [
              {
                code: 'CLOSED_TEMPORARILY',
                message: 'Temporarily closed',
              },
            ],
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return new Response(
        JSON.stringify({ available: true, reason: null, slug: 'kopi-senja-roastery' }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      )
    })

    await renderOnboardingWizard({
      initialPlan: 'pro_basic',
      isAuthenticated: false,
      locale: 'en',
      strictMode: true,
    })

    await expect.element(page.getByText('Step 1 of 5 · Business setup')).toBeVisible()
    await userEvent.fill(page.getByLabelText('Google Maps link'), 'ChIJ_kopi_senja')
    await page.getByRole('button', { name: 'Import from Google Maps' }).click()

    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    // Unauthenticated visitors transition to Step 3 (Register) instead of calling createStoreOnboardingAction
    expect(createStoreOnboardingAction).not.toHaveBeenCalled()
    await expect.element(page.getByText('Step 3 of 5 · Save & preview')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Create your MeracikWeb account' }))
      .toBeVisible()
    expect(page.getByLabelText(/Full name|Nama lengkap/i).query()).toBeNull()

    expect(window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY)).toBe('pro_basic')
    const rawDraft = window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)
    expect(rawDraft).not.toBeNull()
    const parsedDraft = JSON.parse(rawDraft!)
    expect(parsedDraft).toMatchObject({
      entryMode: 'maps',
      pendingAutoSubmit: true,
      planHint: 'pro_basic',
      importedProfile: expect.objectContaining({
        name: 'Kopi Senja Roastery',
        googlePlaceId: 'ChIJ_kopi_senja',
      }),
      payload: expect.objectContaining({
        name: 'Kopi Senja Roastery',
        phone: '6281234567890',
        slug: 'kopi-senja-roastery',
        timeZone: 'Asia/Jakarta',
      }),
    })

    // Back on Step 3 returns to Step 2 with all fields and verified card intact
    await page.getByRole('button', { name: 'Back' }).click()
    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect.element(page.getByLabelText('Business name')).toHaveValue('Kopi Senja Roastery')
    await expect.element(page.getByText('Verified on Google Maps')).toBeVisible()

    await page.getByRole('button', { name: 'Continue to preview' }).click()
    await expect.element(page.getByText('Step 3 of 5 · Save & preview')).toBeVisible()

    // Email signup on Step 3 triggers createStoreOnboardingAction exactly once (even in StrictMode)
    await userEvent.fill(page.getByLabelText('Email address'), 'founder@kopisenja.id')
    await userEvent.fill(page.getByLabelText('Password'), 'SecurePass123!')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))

    await vi.waitFor(
      () => {
        expect(authClient.signUp.email).toHaveBeenCalledTimes(1)
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
        expect(mockPush).toHaveBeenCalledWith('/onboarding/preview?plan=pro_basic')
      },
      { interval: 25, timeout: 1000 },
    )

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Kopi Senja Roastery',
        googlePlaceId: 'ChIJ_kopi_senja',
        phone: '6281234567890',
        slug: 'kopi-senja-roastery',
        timeZone: 'Asia/Jakarta',
      }),
    )
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBeNull()
    expect(window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY)).toBe('pro_basic')
  })

  it('ignores corrupted sessionStorage drafts safely and auto-submits valid Google OAuth return draft once under StrictMode', async () => {
    window.sessionStorage.setItem(ONBOARDING_DRAFT_STORAGE_KEY, '{not-valid-json')

    const corruptedRender = await renderOnboardingWizard({
      isAuthenticated: true,
      locale: 'en',
    })
    await expect.element(page.getByText('Step 1 of 5 · Business setup')).toBeVisible()
    expect(createStoreOnboardingAction).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBeNull()
    await corruptedRender.unmount()

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-oauth' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    window.sessionStorage.setItem(
      ONBOARDING_DRAFT_STORAGE_KEY,
      JSON.stringify({
        entryMode: 'manual',
        importedProfile: null,
        isIntentManuallyEdited: false,
        isSlugManuallyEdited: true,
        landlineNotice: null,
        lookupWarnings: [],
        movedFromPlaceId: null,
        pendingAutoSubmit: true,
        planHint: 'pro_advanced',
        step2Notices: [],
        version: 1,
        payload: {
          name: 'Kopi OAuth',
          address: 'Jl. Dago No. 1',
          businessType: 'fnb',
          category: 'Coffee Shop & Roastery',
          city: 'Bandung',
          googleMapsUrl: null,
          googlePlaceId: null,
          googlePlaceTypes: null,
          locale: 'en',
          operatingHours: null,
          phone: '6281234567890',
          slug: 'kopi-oauth',
          timeZone: 'Asia/Jakarta',
          transactionIntent: 'direct_order',
        },
      }),
    )

    await renderOnboardingWizard({
      initialPlan: 'pro_advanced',
      isAuthenticated: true,
      locale: 'en',
      strictMode: true,
    })

    await vi.waitFor(
      () => {
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
        expect(mockPush).toHaveBeenCalledWith('/onboarding/preview?plan=pro_advanced')
      },
      { interval: 25, timeout: 1000 },
    )

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Kopi OAuth',
        phone: '6281234567890',
        slug: 'kopi-oauth',
      }),
    )
    expect(window.sessionStorage.getItem(SELECTED_PLAN_STORAGE_KEY)).toBe('pro_advanced')
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBeNull()
  })

  it('recovers from post-auth slug race by keeping user signed in, returning to Step 2 with all values + verified card intact, displaying inline slug error, and focusing slug input', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-senja-baru' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    vi.mocked(createStoreOnboardingAction)
      .mockResolvedValueOnce({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            slug: ['That link slug is already in use. Please choose another.'],
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          aiSeedSucceeded: true,
          outcome: 'created',
          redirectUrl: '/onboarding/preview',
          slug: 'kopi-senja-baru',
          tenant: createMockTenant({ id: 'org-2', slug: 'kopi-senja-baru' }),
          tenantId: 'org-2',
        },
      })

    window.sessionStorage.setItem(
      ONBOARDING_DRAFT_STORAGE_KEY,
      JSON.stringify({
        entryMode: 'maps',
        importedProfile: SAMPLE_VERIFIED_PROFILE,
        isIntentManuallyEdited: false,
        isSlugManuallyEdited: false,
        landlineNotice: null,
        lookupWarnings: [{ code: 'CLOSED_TEMPORARILY', message: 'Temporarily closed' }],
        movedFromPlaceId: null,
        pendingAutoSubmit: true,
        planHint: 'pro_basic',
        step2Notices: [],
        version: 1,
        payload: {
          name: 'Kopi Senja Roastery',
          address: 'Jl. Senopati No. 12, Jakarta Selatan',
          businessType: 'fnb',
          category: 'Coffee Shop & Roastery',
          city: 'Jakarta Selatan',
          googleMapsUrl: 'https://maps.google.com/?cid=123456',
          googlePlaceId: 'ChIJ_kopi_senja',
          locale: 'en',
          operatingHours: SAMPLE_VERIFIED_PROFILE.operatingHours,
          phone: '6281234567890',
          slug: 'kopi-senja-roastery',
          timeZone: 'Asia/Jakarta',
          transactionIntent: 'direct_order',
          googlePlaceTypes: {
            primaryType: 'coffee_shop',
            types: ['coffee_shop', 'cafe', 'food'],
          },
        },
      }),
    )

    await renderOnboardingWizard({
      initialPlan: 'pro_basic',
      isAuthenticated: true,
      locale: 'en',
    })

    await vi.waitFor(
      () => {
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
      },
      { interval: 25, timeout: 1000 },
    )

    // Returned to Step 2 with all values + imported card + notices restored, inline slug error, and slug input focused
    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect.element(page.getByText('Verified on Google Maps')).toBeVisible()
    await expect.element(page.getByText(/temporarily closed/i)).toBeVisible()
    await expect.element(page.getByLabelText('Business name')).toHaveValue('Kopi Senja Roastery')
    await expect
      .element(page.getByLabelText('Storefront web address'))
      .toHaveValue('kopi-senja-roastery')
    await expect.element(page.getByLabelText('Phone number')).toHaveValue('81234567890')
    await expect
      .element(page.getByLabelText('Address (Optional)'))
      .toHaveValue('Jl. Senopati No. 12, Jakarta Selatan')
    await expect.element(page.getByLabelText('City (Optional)')).toHaveValue('Jakarta Selatan')
    await expect
      .element(page.getByText('That link slug is already in use. Please choose another.').first())
      .toBeVisible()

    const slugElement = page.getByLabelText('Storefront web address').element()
    await vi.waitFor(
      () => {
        expect(document.activeElement).toBe(slugElement)
      },
      { interval: 25, timeout: 1000 },
    )

    // Remains signed in: editing slug and submitting skips Step 3 and calls createStoreOnboardingAction directly
    await userEvent.fill(page.getByLabelText('Storefront web address'), 'kopi-senja-baru')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await vi.waitFor(
      () => {
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(2)
        expect(mockPush).toHaveBeenCalledWith('/onboarding/preview?plan=pro_basic')
      },
      { interval: 25, timeout: 1000 },
    )
    expect(createStoreOnboardingAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        googlePlaceId: 'ChIJ_kopi_senja',
        phone: '6281234567890',
        slug: 'kopi-senja-baru',
      }),
    )
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBeNull()
  })

  it('switches between Register and Log in inside onboarding Step 3 while preserving sessionStorage draft and supporting Back to Step 2', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-login-switch' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    await renderOnboardingWizard({
      initialPlan: 'pro_basic',
      isAuthenticated: false,
      locale: 'en',
    })

    await page.getByRole('button', { name: 'Enter business details manually' }).click()
    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Login Switch')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await expect.element(page.getByText('Step 3 of 5 · Save & preview')).toBeVisible()
    await expect
      .element(page.getByRole('heading', { name: 'Create your MeracikWeb account' }))
      .toBeVisible()

    const draftBeforeSwitch = window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)
    expect(draftBeforeSwitch).not.toBeNull()

    // Switch to inline Log in mode
    await page.getByRole('button', { name: 'Sign in here' }).click()
    await expect.element(page.getByText('Step 3 of 5 · Save & preview')).toBeVisible()
    await expect.element(page.getByRole('heading', { name: 'Sign in to MeracikWeb' })).toBeVisible()
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBe(draftBeforeSwitch)

    // Switch back to Register mode
    await page.getByRole('button', { name: 'Sign up here' }).click()
    await expect
      .element(page.getByRole('heading', { name: 'Create your MeracikWeb account' }))
      .toBeVisible()
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBe(draftBeforeSwitch)

    // Switch to Log in and click Back to return to Step 2 with draft values preserved
    await page.getByRole('button', { name: 'Sign in here' }).click()
    await expect.element(page.getByRole('heading', { name: 'Sign in to MeracikWeb' })).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()

    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect.element(page.getByLabelText('Business name')).toHaveValue('Kopi Login Switch')
    expect(createStoreOnboardingAction).not.toHaveBeenCalled()
  })

  it('logs into a zero-tenant account from Step 3 Log in and auto-submits the preserved draft', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-zero-login' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    await renderOnboardingWizard({
      initialPlan: 'pro_advanced',
      isAuthenticated: false,
      locale: 'en',
      strictMode: true,
    })

    await page.getByRole('button', { name: 'Enter business details manually' }).click()
    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Zero Login')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await page.getByRole('button', { name: 'Sign in here' }).click()
    await userEvent.fill(page.getByLabelText('Email address'), 'returning@kopizero.id')
    await userEvent.fill(page.getByLabelText('Password'), 'SecurePass123!')
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()

    await vi.waitFor(
      () => {
        expect(authClient.signIn.email).toHaveBeenCalledTimes(1)
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
        expect(mockPush).toHaveBeenCalledWith('/onboarding/preview?plan=pro_advanced')
      },
      { interval: 25, timeout: 1000 },
    )

    expect(createStoreOnboardingAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Kopi Zero Login',
        phone: '6281234567890',
        slug: 'kopi-zero-login',
      }),
    )
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBeNull()
  })

  it('blocks second Tenant creation when logging into an existing owner account, prompts dashboard or new email, and allows signing up with another email while keeping the draft', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-owner-conflict' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    vi.mocked(hasMerchantTenants).mockResolvedValueOnce(true)

    await renderOnboardingWizard({
      initialPlan: 'pro_basic',
      isAuthenticated: false,
      locale: 'en',
    })

    await page.getByRole('button', { name: 'Enter business details manually' }).click()
    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Owner Conflict')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await page.getByRole('button', { name: 'Sign in here' }).click()
    await userEvent.fill(page.getByLabelText('Email address'), 'existing-owner@kopi.id')
    await userEvent.fill(page.getByLabelText('Password'), 'SecurePass123!')
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()

    await expect
      .element(page.getByRole('heading', { name: 'You already have a storefront' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Open Dashboard' }))
      .toHaveAttribute('href', '/dashboard')
    expect(createStoreOnboardingAction).not.toHaveBeenCalled()
    expect(mockPush).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).not.toBeNull()

    // Choose to sign up with another email -> signs out cleanly and returns to Register with draft intact
    await page.getByRole('button', { name: 'Sign up with another email' }).click()
    await vi.waitFor(
      () => {
        expect(authClient.signOut).toHaveBeenCalledTimes(1)
      },
      { interval: 25, timeout: 1000 },
    )
    await expect
      .element(page.getByRole('heading', { name: 'Create your MeracikWeb account' }))
      .toBeVisible()
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).not.toBeNull()

    // Registering with a fresh email now completes Tenant creation from the preserved draft
    await userEvent.fill(page.getByLabelText('Email address'), 'fresh-owner@kopi.id')
    await userEvent.fill(page.getByLabelText('Password'), 'SecurePass123!')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Create account' }))

    await vi.waitFor(
      () => {
        expect(authClient.signUp.email).toHaveBeenCalledTimes(1)
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
        expect(mockPush).toHaveBeenCalledWith('/onboarding/preview?plan=pro_basic')
      },
      { interval: 25, timeout: 1000 },
    )
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).toBeNull()
  })

  it('also surfaces single-tenant prompt without jumping to Step 2 when createStoreOnboardingAction rejects with alreadyHasTenant', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-server-guard' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    vi.mocked(createStoreOnboardingAction).mockResolvedValueOnce({
      data: {
        outcome: 'already_has_tenant',
        message:
          'This account already has an active storefront. Open your dashboard or sign up with a different email.',
      },
    })

    await renderOnboardingWizard({
      initialPlan: 'instan',
      isAuthenticated: false,
      locale: 'en',
    })

    await page.getByRole('button', { name: 'Enter business details manually' }).click()
    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Server Guard')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await page.getByRole('button', { name: 'Sign in here' }).click()
    await userEvent.fill(page.getByLabelText('Email address'), 'owner-fallback@kopi.id')
    await userEvent.fill(page.getByLabelText('Password'), 'SecurePass123!')
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()

    await expect
      .element(page.getByRole('heading', { name: 'You already have a storefront' }))
      .toBeVisible()
    await expect
      .element(page.getByRole('link', { name: 'Open Dashboard' }))
      .toHaveAttribute('href', '/dashboard')
    expect(page.getByText('Step 2 of 5 · Business details').query()).toBeNull()
    expect(mockPush).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY)).not.toBeNull()
  })

  it('recovers from slug race after zero-tenant Step 3 Log in by returning to Step 2, focusing slug, and retrying while authenticated', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-login-retry' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    vi.mocked(createStoreOnboardingAction)
      .mockResolvedValueOnce({
        validationErrors: {
          formErrors: [],
          fieldErrors: {
            slug: ['That link slug is already in use. Please choose another.'],
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          aiSeedSucceeded: true,
          outcome: 'created',
          redirectUrl: '/onboarding/preview',
          slug: 'kopi-login-retry',
          tenant: createMockTenant({ id: 'org-99', slug: 'kopi-login-retry' }),
          tenantId: 'org-99',
        },
      })

    await renderOnboardingWizard({
      isAuthenticated: false,
      locale: 'en',
    })

    await page.getByRole('button', { name: 'Enter business details manually' }).click()
    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Login Race')
    await page.getByRole('combobox', { name: /Business Type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await page.getByRole('button', { name: 'Sign in here' }).click()
    await userEvent.fill(page.getByLabelText('Email address'), 'zero-race@kopi.id')
    await userEvent.fill(page.getByLabelText('Password'), 'SecurePass123!')
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()

    await expect.element(page.getByText('Step 2 of 5 · Business details')).toBeVisible()
    await expect
      .element(page.getByText('That link slug is already in use. Please choose another.').first())
      .toBeVisible()

    await userEvent.fill(page.getByLabelText('Storefront web address'), 'kopi-login-retry')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await vi.waitFor(
      () => {
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(2)
        expect(mockPush).toHaveBeenCalledWith('/onboarding/preview')
      },
      { interval: 25, timeout: 1000 },
    )
  })

  it('submits the newly selected active locale after switching ID | EN on Step 2 and on Step 3', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ available: true, reason: null, slug: 'kopi-locale-fresh' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    function LocaleSwitchSubmissionHarness({ isAuthenticated }: { isAuthenticated: boolean }) {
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
          <OnboardingWizard initialStep={2} isAuthenticated={isAuthenticated} />
        </NextIntlClientProvider>
      )
    }

    // 1. Direct Step 2 submission after switching EN -> ID sends locale: 'id'
    const step2Render = await render(<LocaleSwitchSubmissionHarness isAuthenticated={true} />)

    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Locale Fresh')
    await page.getByRole('combobox', { name: /Business type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')

    await page.getByRole('button', { name: 'Switch to Indonesian' }).click()
    await expect.element(page.getByText('Langkah 2 dari 5 · Detail usaha')).toBeVisible()

    await page.getByRole('button', { name: 'Lanjut ke pratinjau' }).click()

    await vi.waitFor(
      () => {
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
      },
      { interval: 25, timeout: 1000 },
    )
    expect(createStoreOnboardingAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        locale: 'id',
        slug: 'kopi-locale-fresh',
      }),
    )

    await step2Render.unmount()
    vi.mocked(createStoreOnboardingAction).mockClear()
    window.sessionStorage.clear()
    document.cookie = 'NEXT_LOCALE=; Path=/; Max-Age=0'

    // 2. Unauthenticated Step 2 submits in EN (saving locale: 'en' draft), then switching EN -> ID on Step 3 submits locale: 'id'
    await render(<LocaleSwitchSubmissionHarness isAuthenticated={false} />)

    await userEvent.fill(page.getByLabelText('Business name'), 'Kopi Step3 Locale')
    await page.getByRole('combobox', { name: /Business type/i }).click()
    await page.getByRole('option', { name: 'Coffee Shop & Roastery' }).click()
    await userEvent.fill(page.getByLabelText('Phone number'), '081234567890')
    await page.getByRole('button', { name: 'Continue to preview' }).click()

    await expect.element(page.getByText('Step 3 of 5 · Save & preview')).toBeVisible()
    await page.getByRole('button', { name: 'Switch to Indonesian' }).click()
    await expect.element(page.getByText('Langkah 3 dari 5 · Simpan & pratinjau')).toBeVisible()

    await userEvent.fill(page.getByLabelText('Alamat Email'), 'locale-step3@kopi.id')
    await userEvent.fill(page.getByLabelText('Kata Sandi'), 'SecurePass123!')
    await userEvent.click(page.getByRole('checkbox'))
    await userEvent.click(page.getByRole('button', { name: 'Buat Akun' }))

    await vi.waitFor(
      () => {
        expect(createStoreOnboardingAction).toHaveBeenCalledTimes(1)
      },
      { interval: 25, timeout: 1000 },
    )
    expect(createStoreOnboardingAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        locale: 'id',
        slug: 'kopi-step3-locale',
      }),
    )
  })
})
