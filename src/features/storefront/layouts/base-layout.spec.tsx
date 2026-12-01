import type { Tenant } from '@/db/schema/auth'
import type { StorefrontConfig } from '@/db/schema/storefront'

import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { BaseStorefrontLayout } from './base-layout'

const mockTenant: Tenant = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Toko Test',
  address: null,
  businessType: null,
  category: 'Food & Beverage',
  city: null,
  createdAt: new Date(),
  customDomain: null,
  defaultLocale: 'id',
  domainActiveUntil: null,
  googleMapsUrl: null,
  googlePlaceId: null,
  googlePlaceTypes: null,
  logo: null,
  metadata: null,
  operatingHours: null,
  packageTier: null,
  phone: null,
  siteActiveUntil: null,
  slug: 'toko-test',
  status: 'published',
  transactionIntent: 'direct_order',
  updatedAt: new Date(),
}

describe('BaseStorefrontLayout footer visibility', () => {
  it('does not render footer when footer section is present with isVisible === false', async () => {
    const config: StorefrontConfig = {
      id: 'cfg-1',
      organizationId: mockTenant.id,
      status: 'published',
      theme: { layoutId: 'modern', themeColor: '#000000' },
      updatedAt: new Date(),
      sections: [
        {
          id: 'sec-hero',
          type: 'hero',
          content: { title: 'Welcome Hero' },
          isVisible: true,
          sortOrder: 1,
        },
        {
          id: 'sec-footer',
          type: 'footer',
          content: {},
          isVisible: false,
          sortOrder: 2,
        },
      ],
    }

    await render(<BaseStorefrontLayout config={config} tenant={mockTenant} />)

    await expect.element(page.getByText('Didukung oleh MeracikWeb')).not.toBeInTheDocument()
  })

  it('renders footer when footer section is present with isVisible === true', async () => {
    const config: StorefrontConfig = {
      id: 'cfg-2',
      organizationId: mockTenant.id,
      status: 'published',
      theme: { layoutId: 'modern', themeColor: '#000000' },
      updatedAt: new Date(),
      sections: [
        {
          id: 'sec-hero',
          type: 'hero',
          content: { title: 'Welcome Hero' },
          isVisible: true,
          sortOrder: 1,
        },
        {
          id: 'sec-footer',
          type: 'footer',
          content: { tagline: 'Custom Footer Tagline' },
          isVisible: true,
          sortOrder: 2,
        },
      ],
    }

    await render(<BaseStorefrontLayout config={config} tenant={mockTenant} />)

    await expect.element(page.getByText('Didukung oleh MeracikWeb')).toBeVisible()
    await expect.element(page.getByText('Custom Footer Tagline')).toBeVisible()
  })

  it('renders fallback footer when no footer section is present in sections', async () => {
    const config: StorefrontConfig = {
      id: 'cfg-3',
      organizationId: mockTenant.id,
      status: 'published',
      theme: { layoutId: 'modern', themeColor: '#000000' },
      updatedAt: new Date(),
      sections: [
        {
          id: 'sec-hero',
          type: 'hero',
          content: { title: 'Hero Only' },
          isVisible: true,
          sortOrder: 1,
        },
      ],
    }

    await render(<BaseStorefrontLayout config={config} tenant={mockTenant} />)

    await expect.element(page.getByText('Didukung oleh MeracikWeb')).toBeVisible()
  })

  it('does not render fallback footer when footer is in hiddenSections', async () => {
    const config: StorefrontConfig = {
      id: 'cfg-4',
      organizationId: mockTenant.id,
      status: 'published',
      theme: { hiddenSections: ['footer'], layoutId: 'modern', themeColor: '#000000' },
      updatedAt: new Date(),
      sections: [
        {
          id: 'sec-hero',
          type: 'hero',
          content: { title: 'Hero Only' },
          isVisible: true,
          sortOrder: 1,
        },
      ],
    }

    await render(<BaseStorefrontLayout config={config} tenant={mockTenant} />)

    await expect.element(page.getByText('Didukung oleh MeracikWeb')).not.toBeInTheDocument()
  })

  it('renders English footer when English chrome labels are passed', async () => {
    const config: StorefrontConfig = {
      id: 'cfg-5',
      organizationId: mockTenant.id,
      status: 'published',
      theme: { layoutId: 'modern', themeColor: '#000000' },
      updatedAt: new Date(),
      sections: [
        {
          id: 'sec-hero',
          type: 'hero',
          content: { title: 'Welcome Hero' },
          isVisible: true,
          sortOrder: 1,
        },
      ],
    }

    await render(
      <BaseStorefrontLayout
        config={config}
        tenant={{ ...mockTenant, defaultLocale: 'en' }}
        chrome={{
          footer: {
            contactTitle: 'Address & Contact',
            copyright: '© {year} {name}. All rights reserved.',
            defaultTitle: 'Storefront',
            directionsLink: 'Get Directions on Google Maps',
            navigationTitle: 'Page Navigation',
            poweredBy: 'Powered by MeracikWeb',
            navigation: {
              catalog: 'Catalog & Menu',
              gallery: 'Photo Gallery',
              home: 'Home',
              operatingHours: 'Operating Hours',
              reviews: 'Customer Reviews',
            },
          },
        }}
      />,
    )

    await expect.element(page.getByText('Powered by MeracikWeb')).toBeVisible()
  })
})
