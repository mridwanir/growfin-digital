import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing'

import type { TenantSettings } from '../../types'
import type { TenantSettingsData } from '../settings-client'

import { NextIntlClientProvider } from 'next-intl'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { updateTenantSettingsAction } from '../../actions'
import { SettingsClient } from '../settings-client'

import '@/styles/globals.css'

vi.mock('../../actions', () => ({
  updateTenantSettingsAction: vi.fn(),
}))

function createMockTenant(overrides: Partial<TenantSettingsData> = {}): TenantSettingsData {
  return {
    id: 'tenant-1',
    name: 'Kopi Senopati',
    address: 'Jl. Senopati No. 42',
    businessType: 'fnb',
    category: 'Coffee Shop & Roastery',
    city: 'Jakarta Selatan',
    customDomain: null,
    defaultLocale: 'id',
    domainActiveUntil: null,
    packageTier: 'starter',
    phone: '6281234567890',
    siteActiveUntil: null,
    slug: 'kopi-senopati',
    status: 'published',
    transactionIntent: 'direct_order',
    operatingHours: {
      isOpen: true,
      schedules: [
        { close: '21:00', day: 'monday', isClosed: false, open: '08:00' },
        { close: '21:00', day: 'tuesday', isClosed: false, open: '08:00' },
        { close: '21:00', day: 'wednesday', isClosed: false, open: '08:00' },
        { close: '21:00', day: 'thursday', isClosed: false, open: '08:00' },
        { close: '22:00', day: 'friday', isClosed: false, open: '08:00' },
        { close: '22:00', day: 'saturday', isClosed: false, open: '09:00' },
        { close: '18:00', day: 'sunday', isClosed: true, open: '09:00' },
      ],
    },
    ...overrides,
  }
}

function createMockTenantSettings(
  tenant: TenantSettingsData,
  overrides: Partial<TenantSettings> = {},
): TenantSettings {
  return {
    id: tenant.id,
    name: tenant.name,
    address: tenant.address,
    businessType: tenant.businessType ?? null,
    category: tenant.category ?? null,
    city: tenant.city,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    customDomain: tenant.customDomain ?? null,
    defaultLocale: tenant.defaultLocale ?? 'id',
    domainActiveUntil: tenant.domainActiveUntil ?? null,
    googleMapsUrl: null,
    googlePlaceId: null,
    googlePlaceTypes: null,
    logo: null,
    metadata: null,
    operatingHours: tenant.operatingHours ?? {},
    packageTier: tenant.packageTier ?? null,
    phone: tenant.phone,
    siteActiveUntil: tenant.siteActiveUntil ?? null,
    slug: tenant.slug,
    status: tenant.status ?? 'draft',
    timeZone: tenant.timeZone ?? 'Asia/Jakarta',
    transactionIntent: tenant.transactionIntent ?? 'direct_order',
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }
}

interface RenderSettingsNuqsOptions {
  onUrlUpdate?: OnUrlUpdateFunction
  searchParams?: string | Record<string, string> | URLSearchParams
}

function renderSettings(
  tenant: TenantSettingsData = createMockTenant(),
  locale: 'id' | 'en' = 'en',
  nuqsOptions: RenderSettingsNuqsOptions = {},
) {
  const messages = getTestMessagesForLocale(locale)
  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="Asia/Jakarta"
      messages={{
        billing: messages.billing,
        common: messages.common,
        dashboard: messages.dashboard,
      }}
    >
      <div className="bg-page p-6">
        <SettingsClient
          baseDomain="meracikweb.id"
          initialTenant={tenant}
          tenantId={tenant.id}
          tenantSlug={tenant.slug}
        />
      </div>
    </NextIntlClientProvider>,
    {
      wrapper: withNuqsTestingAdapter({
        hasMemory: true,
        searchParams: nuqsOptions.searchParams,
        onUrlUpdate: nuqsOptions.onUrlUpdate,
      }),
    },
  )
}

describe('Settings 4-tab shell and General / Operating Hours tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(async () => {
    await cleanup()
  })

  it('renders General tab by default with read-only storefront URL, status badge, Storefront language, +62 sanitization, and omits legacy social-links card', async () => {
    const tenant = createMockTenant()
    vi.mocked(updateTenantSettingsAction).mockResolvedValueOnce({
      data: createMockTenantSettings(tenant, {
        defaultLocale: 'en',
        phone: '6281999888777',
      }),
    })

    await renderSettings(tenant, 'en')

    await expect
      .element(page.getByRole('tab', { name: 'General' }))
      .toHaveAttribute('aria-selected', 'true')
    await expect.element(page.getByRole('tab', { name: 'Operating Hours' })).toBeVisible()
    await expect.element(page.getByRole('tab', { name: 'Plan & Billing' })).toBeVisible()
    await expect.element(page.getByRole('tab', { name: 'Custom Domain' })).toBeVisible()

    // Legacy social-links card is omitted
    await expect.element(page.getByText(/Media Sosial & WhatsApp/i)).not.toBeInTheDocument()
    await expect.element(page.getByLabelText(/Instagram/i)).not.toBeInTheDocument()

    // Read-only URL + status badge
    const urlInput = page.getByLabelText('Storefront web address')
    await expect.element(urlInput).toHaveValue('https://kopi-senopati.meracikweb.id')
    await expect.element(urlInput).toHaveAttribute('readonly', '')
    await expect.element(page.getByText('Live', { exact: true })).toBeVisible()

    // +62 prefix strips leading 62 for display, and auto-strips pasted +62 / 0
    const phoneInput = page.getByLabelText('Phone number')
    await expect.element(phoneInput).toHaveValue('81234567890')
    await phoneInput.fill('+62 0819-9988-8777')
    await expect.element(phoneInput).toHaveValue('81999888777')

    // Switch Storefront language to English and verify scope note is rendered
    await expect
      .element(page.getByText(/never translates existing merchant-authored/i))
      .toBeVisible()
    await page.getByText('English (en)').click()
    await expect.element(page.getByRole('radio', { name: /English \(en\)/i })).toBeChecked()

    await page.getByRole('combobox', { name: /Timezone/i }).click()
    await page.getByRole('option', { name: /WITA — Central Indonesia/i }).click()

    await page.getByRole('button', { name: 'Save' }).click()

    await vi.waitFor(() => {
      expect(updateTenantSettingsAction).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Kopi Senopati',
          address: 'Jl. Senopati No. 42',
          businessType: 'fnb',
          category: 'Coffee Shop & Roastery',
          city: 'Jakarta Selatan',
          defaultLocale: 'en',
          phone: '6281999888777',
          timeZone: 'Asia/Makassar',
          transactionIntent: 'direct_order',
        }),
      )
    })
  })

  it('shows inline validation error for non-mobile Indonesian phone numbers and blocks submit', async () => {
    await renderSettings(createMockTenant(), 'en')

    const phoneInput = page.getByLabelText('Phone number')
    await phoneInput.fill('0215551234')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect.element(page.getByText(/Enter a valid Indonesian mobile number/i)).toBeVisible()
    expect(updateTenantSettingsAction).not.toHaveBeenCalled()
  })

  it('switches to Operating Hours tab via URL sync, toggles Temporarily closed without overwriting Monday-Sunday schedules', async () => {
    const tenant = createMockTenant()
    vi.mocked(updateTenantSettingsAction).mockResolvedValueOnce({
      data: createMockTenantSettings(tenant, {
        operatingHours: {
          ...tenant.operatingHours,
          isOpen: false,
        },
      }),
    })

    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()
    await renderSettings(tenant, 'en', { onUrlUpdate })

    await page.getByRole('tab', { name: 'Operating Hours' }).click()

    await vi.waitFor(() => {
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: '?tab=hours',
          options: expect.objectContaining({
            history: 'replace',
            shallow: true,
          }),
        }),
      )
    })
    // Verify all 7 days are visible
    for (const dayName of [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ]) {
      await expect.element(page.getByText(dayName, { exact: true })).toBeVisible()
    }

    // Sunday is closed, so its open/close time inputs are disabled
    const sundayOpenInput = page.getByLabelText('Sunday Open')
    await expect.element(sundayOpenInput).toBeDisabled()

    // Toggle Temporarily closed ON -> isOpen becomes false, weekly schedules stay intact
    const tempClosedSwitch = page.getByRole('switch', { name: /Temporarily closed/i })
    await tempClosedSwitch.click()
    await expect.element(tempClosedSwitch).toHaveAttribute('aria-checked', 'true')

    // Also update Monday closing time to verify weekly schedule edits persist alongside !isOpen
    const mondayCloseInput = page.getByLabelText('Monday Close')
    await mondayCloseInput.fill('20:30')

    await page.getByRole('button', { name: 'Save' }).click()

    await vi.waitFor(() => {
      expect(updateTenantSettingsAction).toHaveBeenCalledWith({
        operatingHours: {
          isOpen: false,
          schedules: [
            { close: '20:30', day: 'monday', isClosed: false, open: '08:00' },
            { close: '21:00', day: 'tuesday', isClosed: false, open: '08:00' },
            { close: '21:00', day: 'wednesday', isClosed: false, open: '08:00' },
            { close: '21:00', day: 'thursday', isClosed: false, open: '08:00' },
            { close: '22:00', day: 'friday', isClosed: false, open: '08:00' },
            { close: '22:00', day: 'saturday', isClosed: false, open: '09:00' },
            { close: '18:00', day: 'sunday', isClosed: true, open: '09:00' },
          ],
        },
      })
    })
  })

  it('supports grouped Business Type / Category selection including Other', async () => {
    const tenant = createMockTenant()
    vi.mocked(updateTenantSettingsAction).mockResolvedValueOnce({
      data: createMockTenantSettings(tenant, {
        businessType: null,
        category: 'Other',
      }),
    })

    await renderSettings(tenant, 'en')

    const categoryTrigger = page.getByRole('combobox', { name: /Business Type & Category/i })
    await categoryTrigger.click()

    // Check group labels and ungrouped Other item exist in listbox
    await expect.element(page.getByText('Food & Beverage', { exact: true })).toBeVisible()
    await expect.element(page.getByText('Beauty & Wellness', { exact: true })).toBeVisible()
    const otherOption = page.getByRole('option', { name: 'Other' })
    await otherOption.click()

    await page.getByRole('button', { name: 'Save' }).click()

    await vi.waitFor(() => {
      expect(updateTenantSettingsAction).toHaveBeenCalledWith(
        expect.objectContaining({
          businessType: null,
          category: 'Other',
        }),
      )
    })
  })

  it('updates active tab cleanly with userEvent keyboard navigation', async () => {
    await renderSettings(createMockTenant(), 'en')
    const generalTab = page.getByRole('tab', { name: 'General' })
    await generalTab.click()
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(page.getByRole('tab', { name: 'Operating Hours' })).toHaveFocus()
  })

  it('activates tab from URL searchParams and clears ?tab= when returning to general default', async () => {
    const tenant = createMockTenant()
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()

    await renderSettings(tenant, 'en', {
      searchParams: { tab: 'billing' },
      onUrlUpdate,
    })

    await expect
      .element(page.getByRole('tab', { name: 'Plan & Billing' }))
      .toHaveAttribute('aria-selected', 'true')

    await page.getByRole('tab', { name: 'General' }).click()

    await expect
      .element(page.getByRole('tab', { name: 'General' }))
      .toHaveAttribute('aria-selected', 'true')

    await vi.waitFor(() => {
      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          queryString: '',
          options: expect.objectContaining({
            history: 'replace',
            shallow: true,
          }),
        }),
      )
    })
  })

  it('displays Expired status badge on General tab when siteActiveUntil is in the past', async () => {
    await renderSettings(
      createMockTenant({
        packageTier: 'starter',
        siteActiveUntil: new Date('2025-01-15T10:00:00.000Z'),
        status: 'published',
      }),
      'en',
    )

    await expect.element(page.getByText('Expired', { exact: true })).toBeVisible()
    expect(page.getByText('Live', { exact: true }).query()).toBeNull()
  })

  it('surfaces SafeActionResult validationErrors and serverError on General and Operating Hours tabs', async () => {
    vi.mocked(updateTenantSettingsAction).mockResolvedValueOnce({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          name: ['Business name is invalid'],
        },
      },
    })

    await renderSettings(createMockTenant(), 'en')

    await page.getByRole('button', { name: 'Save' }).click()

    await expect.element(page.getByText('Business name is invalid').first()).toBeVisible()

    await page.getByRole('tab', { name: 'Operating Hours' }).click()
    vi.mocked(updateTenantSettingsAction).mockResolvedValueOnce({
      serverError: 'Tenant not found or forbidden',
    })

    await page.getByRole('button', { name: 'Save' }).click()

    await expect.element(page.getByText('Tenant not found or forbidden')).toBeVisible()
  })
})
