import type { TenantSettingsData } from '../settings-client'

import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { CustomDomainTab } from './custom-domain-tab'

import '@/styles/globals.css'

function createMockTenant(overrides: Partial<TenantSettingsData> = {}): TenantSettingsData {
  return {
    id: 'tenant-107-uuid',
    name: 'Kopi Senja',
    address: 'Jl. Braga No. 12',
    businessType: 'fnb',
    category: 'Coffee & Cafe',
    city: 'Bandung',
    customDomain: null,
    defaultLocale: 'id',
    domainActiveUntil: null,
    operatingHours: null,
    packageTier: 'pro_basic',
    phone: '6281234567890',
    siteActiveUntil: null,
    slug: 'kopi-senja',
    status: 'published',
    transactionIntent: 'direct_order',
    ...overrides,
  }
}

function renderDomainTab(
  tenant: TenantSettingsData,
  options: {
    baseDomain?: string
    locale?: 'id' | 'en'
    handleUpgradeToBilling?: () => void
  } = {},
) {
  const locale = options.locale ?? 'en'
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
        <CustomDomainTab
          baseDomain={options.baseDomain ?? 'meracikweb.id'}
          locale={locale}
          tenant={tenant}
          onUpgradeToBilling={options.handleUpgradeToBilling}
        />
      </div>
    </NextIntlClientProvider>,
  )
}

describe('CustomDomainTab', () => {
  it('renders locked upgrade card targeting ?tab=billing for unpaid draft and Instan tenants', async () => {
    const onUpgrade = vi.fn()

    const draftRender = await renderDomainTab(
      createMockTenant({ packageTier: null, status: 'draft' }),
      { handleUpgradeToBilling: onUpgrade, locale: 'en' },
    )

    await expect.element(page.getByText('Upgrade to connect a custom domain')).toBeVisible()
    await expect.element(page.getByText(/\.com/)).toBeVisible()
    await expect.element(page.getByText(/\.id/)).toBeVisible()

    const upgradeLink = page.getByRole('link', { name: 'Upgrade plan' })
    await expect.element(upgradeLink).toBeVisible()
    await expect.element(upgradeLink).toHaveAttribute('href', '/dashboard/settings?tab=billing')

    await userEvent.click(upgradeLink)
    expect(onUpgrade).toHaveBeenCalledTimes(1)

    await draftRender.unmount()

    await renderDomainTab(createMockTenant({ packageTier: 'instan', status: 'published' }), {
      locale: 'id',
    })

    await expect
      .element(page.getByText('Upgrade paket untuk menghubungkan domain kustom'))
      .toBeVisible()
    const idUpgradeLink = page.getByRole('link', { name: 'Upgrade Paket' })
    await expect.element(idUpgradeLink).toHaveAttribute('href', '/dashboard/settings?tab=billing')
  })

  it('validates desired domain and builds WhatsApp claim URL for unconnected Pro Basic, Pro Advanced, and Enterprise tenants', async () => {
    const growthRender = await renderDomainTab(
      createMockTenant({ packageTier: 'pro_basic', status: 'published' }),
      { locale: 'en' },
    )

    await expect.element(page.getByText('Claim your 1-year free domain')).toBeVisible()
    await expect.element(page.getByText(/verified and bound by the MeracikWeb team/i)).toBeVisible()

    const domainInput = page.getByLabelText('Desired domain name')
    const requestBtn = page.getByRole('button', { name: 'Request domain setup via WhatsApp' })

    await userEvent.click(requestBtn)
    await expect.element(page.getByText('Enter your desired domain name first.')).toBeVisible()
    await expect.element(domainInput).toHaveAttribute('aria-invalid', 'true')

    await userEvent.fill(domainInput, 'not a domain')
    await expect
      .element(page.getByText('Enter a valid domain name (for example, brandname.com).'))
      .toBeVisible()

    await userEvent.fill(domainInput, 'kopisenja.id')
    await expect
      .element(
        page.getByText(
          'The Pro Basic plan only includes domains ending in .com. Enter a valid domain.',
        ),
      )
      .toBeVisible()

    await userEvent.fill(domainInput, '  KopiSenja.COM ')
    const growthWhatsappLink = page.getByRole('link', {
      name: 'Request domain setup via WhatsApp',
    })
    await expect.element(growthWhatsappLink).toBeVisible()
    const growthHref = growthWhatsappLink.element().getAttribute('href') ?? ''
    expect(growthHref.startsWith('https://wa.me/6289630352370?text=')).toBe(true)
    const decodedGrowthText = decodeURIComponent(growthHref.split('?text=')[1] ?? '')
    expect(decodedGrowthText).toContain('kopi-senja')
    expect(decodedGrowthText).toContain('tenant-107-uuid')
    expect(decodedGrowthText).toContain('kopisenja.com')

    await growthRender.unmount()

    const scaleRender = await renderDomainTab(
      createMockTenant({ packageTier: 'pro_advanced', status: 'published' }),
      { locale: 'en' },
    )

    await expect.element(page.getByText('Claim your 1-year free domain')).toBeVisible()
    const scaleInput = page.getByLabelText('Desired domain name')
    await userEvent.fill(scaleInput, 'kopisenja.id')
    const scaleWhatsappLink = page.getByRole('link', {
      name: 'Request domain setup via WhatsApp',
    })
    const scaleHref = scaleWhatsappLink.element().getAttribute('href') ?? ''
    expect(scaleHref.startsWith('https://wa.me/6289630352370?text=')).toBe(true)
    const decodedScaleText = decodeURIComponent(scaleHref.split('?text=')[1] ?? '')
    expect(decodedScaleText).toContain('kopi-senja')
    expect(decodedScaleText).toContain('tenant-107-uuid')
    expect(decodedScaleText).toContain('kopisenja.id')

    await scaleRender.unmount()

    await renderDomainTab(createMockTenant({ packageTier: 'enterprise', status: 'published' }), {
      locale: 'en',
    })

    await expect.element(page.getByText('Connect your custom domain')).toBeVisible()
    await userEvent.fill(page.getByLabelText('Desired domain name'), 'kopisenja.co.uk')
    const enterpriseLink = page.getByRole('link', { name: 'Request domain setup via WhatsApp' })
    const enterpriseHref = enterpriseLink.element().getAttribute('href') ?? ''
    expect(enterpriseHref.startsWith('https://wa.me/6289630352370?text=')).toBe(true)
    expect(decodeURIComponent(enterpriseHref)).toContain('kopisenja.co.uk')
  })

  it('displays read-only customDomain, cname.meracikweb.id guidance, and active Asia/Jakarta renewal date without expired alert', async () => {
    const futureUtcInstant = new Date('2027-03-15T17:30:00.000Z')

    const enRender = await renderDomainTab(
      createMockTenant({
        customDomain: 'kopisenja.com',
        domainActiveUntil: futureUtcInstant,
        packageTier: 'pro_basic',
        status: 'published',
      }),
      { locale: 'en' },
    )

    const connectedInput = page.getByLabelText('Connected Custom Domain')
    await expect.element(connectedInput).toBeVisible()
    await expect.element(connectedInput).toHaveValue('kopisenja.com')
    await expect.element(connectedInput).toHaveAttribute('readonly', '')

    await expect.element(page.getByText('cname.meracikweb.id')).toBeVisible()
    await expect.element(page.getByText('CNAME', { exact: true })).toBeVisible()
    await expect.element(page.getByText(/16 March 2027|March 16, 2027/)).toBeVisible()
    await expect.element(page.getByText('Active', { exact: true })).toBeVisible()
    expect(page.getByText('Custom domain renewal required').query()).toBeNull()
    expect(page.getByRole('link', { name: 'Renew domain via WhatsApp' }).query()).toBeNull()

    await enRender.unmount()

    await renderDomainTab(
      createMockTenant({
        customDomain: 'kopisenja.id',
        domainActiveUntil: futureUtcInstant,
        packageTier: 'pro_advanced',
        status: 'published',
      }),
      { locale: 'id' },
    )

    await expect.element(page.getByText(/16 Maret 2027/)).toBeVisible()
    await expect.element(page.getByText('Aktif', { exact: true })).toBeVisible()
  })

  it('renders expired renewal warning and WhatsApp renewal link when isDomainExpired is true', async () => {
    const pastUtcInstant = new Date('2025-01-10T10:00:00.000Z')

    const enRender = await renderDomainTab(
      createMockTenant({
        customDomain: 'kopisenja.com',
        domainActiveUntil: pastUtcInstant,
        packageTier: 'pro_basic',
        status: 'published',
      }),
      { locale: 'en' },
    )

    await expect.element(page.getByText('Custom domain renewal required')).toBeVisible()
    await expect.element(page.getByText('Expired', { exact: true })).toBeVisible()
    await expect
      .element(page.getByLabelText('Connected Custom Domain'))
      .toHaveValue('kopisenja.com')
    await expect.element(page.getByText('cname.meracikweb.id')).toBeVisible()
    await expect.element(page.getByText(/10 January 2025|January 10, 2025/).first()).toBeVisible()

    const renewLink = page.getByRole('link', { name: 'Renew domain via WhatsApp' })
    await expect.element(renewLink).toBeVisible()
    const renewHref = renewLink.element().getAttribute('href') ?? ''
    expect(renewHref.startsWith('https://wa.me/6289630352370?text=')).toBe(true)
    const decodedRenewText = decodeURIComponent(renewHref.split('?text=')[1] ?? '')
    expect(decodedRenewText).toContain('kopi-senja')
    expect(decodedRenewText).toContain('tenant-107-uuid')
    expect(decodedRenewText).toContain('kopisenja.com')

    await enRender.unmount()

    await renderDomainTab(
      createMockTenant({
        customDomain: 'kopisenja.id',
        domainActiveUntil: pastUtcInstant,
        packageTier: 'pro_advanced',
        status: 'published',
      }),
      { locale: 'id' },
    )

    await expect.element(page.getByText('Masa aktif domain kustom telah berakhir')).toBeVisible()
    await expect.element(page.getByText('Kedaluwarsa', { exact: true })).toBeVisible()
    const idRenewLink = page.getByRole('link', { name: 'Perpanjang domain via WhatsApp' })
    await expect.element(idRenewLink).toBeVisible()
  })
})
