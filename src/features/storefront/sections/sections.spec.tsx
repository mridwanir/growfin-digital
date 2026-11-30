import type { Tenant } from '@/db/schema/auth'

import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'

import { mockStorefrontTenant } from '../__fixtures__/storefront-fixtures'
import { ExpiredSiteScreen } from './expired-screen'
import { Gallery } from './gallery'
import { Hero } from './hero'
import { OperatingHours } from './operating-hours'

import '@/styles/globals.css'

const openTenant = {
  ...mockStorefrontTenant,
  address: 'Jl. Senopati No. 12',
  city: 'Jakarta Selatan',
  createdAt: new Date(),
  customDomain: null,
  domainActiveUntil: null,
  googleMapsUrl: 'https://maps.google.com/?q=test',
  operatingHours: { closeTime: '21:00', isOpen: true, openTime: '08:00' },
  organizationId: null,
  packageTier: 'free',
  siteActiveUntil: null,
  slug: 'kopi-artisan-senopati',
  status: 'published',
  updatedAt: new Date(),
  userId: null,
} as unknown as Tenant

const closedTenant = {
  ...openTenant,
  operatingHours: { closeTime: '21:00', isOpen: false, openTime: '08:00' },
} as unknown as Tenant

describe('Storefront Sections Browser Mode Tests', () => {
  it('guards Hero pulsing status indicators with motion-safe:animate-ping', async () => {
    const { container } = await render(
      <div>
        <Hero tenant={openTenant} variant="default" />
        <Hero tenant={openTenant} variant="split" />
      </div>,
    )

    const pingingDots = container.querySelectorAll('[class*="animate-ping"]')
    expect(pingingDots.length).toBe(2)
    for (const dot of pingingDots) {
      const classes = dot.className.split(/\s+/)
      expect(classes).toContain('motion-safe:animate-ping')
      expect(classes).not.toContain('animate-ping')
    }
  })

  it('guards OperatingHours pulse with motion-safe:animate-ping and uses semantic status text tokens without dark: modifiers', async () => {
    const { container: openContainer } = await render(<OperatingHours tenant={openTenant} />)
    const pulseDot = openContainer.querySelector(
      '[data-slot="operational-badge"] span.rounded-full',
    )
    expect(pulseDot).not.toBeNull()
    const classes = pulseDot!.className.split(/\s+/)
    expect(classes).toContain('motion-safe:animate-ping')
    expect(classes).not.toContain('animate-ping')

    const openBadgeText = openContainer.querySelector('[data-slot="operational-badge"]')
    expect(openBadgeText?.innerHTML).toContain('text-success-text')
    expect(openBadgeText?.innerHTML).not.toContain('dark:')

    const { container: closedContainer } = await render(<OperatingHours tenant={closedTenant} />)
    const closedBadge = closedContainer.querySelector('[data-slot="operational-badge"]')
    expect(closedBadge?.innerHTML).toContain('text-danger-text')
    expect(closedBadge?.innerHTML).not.toContain('dark:')
  })

  it('applies inset outline-image-outline on Gallery content photos', async () => {
    const images = ['https://example.com/photo-1.jpg', 'https://example.com/photo-2.jpg']
    const { container } = await render(
      <Gallery images={images} tenant={openTenant} variant="grid" />,
    )

    const imgElements = container.querySelectorAll('img')
    expect(imgElements.length).toBe(2)
    for (const img of imgElements) {
      const containerOrImg = img.closest('.outline-image-outline') ?? img
      expect(containerOrImg.className).toContain('outline-1')
      expect(containerOrImg.className).toContain('outline-image-outline')
      expect(containerOrImg.className).toContain('-outline-offset-1')
    }
  })

  it('uses --color-accent-solid instead of --primary in ExpiredSiteScreen', async () => {
    const { container } = await render(<ExpiredSiteScreen businessName="Kopi Artisan" />)

    const html = container.innerHTML
    expect(html).toContain('--color-accent-solid')
    expect(html).not.toContain('var(--primary)')
  })
})
