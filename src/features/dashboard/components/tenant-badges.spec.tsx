import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { getContrastRatio } from '../../../../tests/fixtures/contrast'
import { TenantStatusBadge, TenantTierBadge } from './tenant-badges'

import '@/styles/globals.css'

function measureBadgeMetrics(el: Element) {
  const style = window.getComputedStyle(el)
  return {
    backgroundColor: style.backgroundColor,
    contrast: getContrastRatio(style.color, style.backgroundColor),
    slot: el.getAttribute('data-slot'),
  }
}

describe('TenantStatusBadge component', () => {
  it('renders localized Live status in id and en with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-page flex gap-2 p-4">
        <TenantStatusBadge label="Aktif" status="published" />
        <TenantStatusBadge label="Live" status="published" />
      </div>,
    )

    for (const label of ['Aktif', 'Live']) {
      const badge = page.getByText(label, { exact: true })
      await expect.element(badge).toBeVisible()
      const metrics = measureBadgeMetrics(badge.element())
      expect(metrics.slot).toBe('badge')
      expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('renders localized Expired status when isPlanExpired is true even if status is published', async () => {
    render(
      <div className="bg-page flex gap-2 p-4">
        <TenantStatusBadge isPlanExpired label="Kedaluwarsa" status="published" />
        <TenantStatusBadge isPlanExpired label="Expired" status="published" />
      </div>,
    )

    for (const label of ['Kedaluwarsa', 'Expired']) {
      const badge = page.getByText(label, { exact: true })
      await expect.element(badge).toBeVisible()
      const metrics = measureBadgeMetrics(badge.element())
      expect(metrics.slot).toBe('badge')
      expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('renders localized Locked status in id and en with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-page flex gap-2 p-4">
        <TenantStatusBadge label="Terkunci" status="locked" />
        <TenantStatusBadge label="Locked" status="locked" />
      </div>,
    )

    for (const label of ['Terkunci', 'Locked']) {
      const badge = page.getByText(label, { exact: true })
      await expect.element(badge).toBeVisible()
      const metrics = measureBadgeMetrics(badge.element())
      expect(metrics.slot).toBe('badge')
      expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('renders localized Draft status and supports explicit label override', async () => {
    render(
      <div className="bg-page flex gap-2 p-4">
        <TenantStatusBadge label="Draf" status="draft" />
        <TenantStatusBadge label="Draft" status="draft" />
        <TenantStatusBadge label="Custom Status" status="draft" />
      </div>,
    )

    for (const label of ['Draf', 'Draft', 'Custom Status']) {
      const badge = page.getByText(label, { exact: true })
      await expect.element(badge).toBeVisible()
      const metrics = measureBadgeMetrics(badge.element())
      expect(metrics.slot).toBe('badge')
      expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('TenantTierBadge component', () => {
  it('renders localized Draft badge for null tier in id and en with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-card flex gap-2 p-4">
        <TenantTierBadge label="Draf" tier={null} />
        <TenantTierBadge label="Draft" tier={null} />
      </div>,
    )

    for (const label of ['Draf', 'Draft']) {
      const badge = page.getByText(label, { exact: true })
      await expect.element(badge).toBeVisible()
      const metrics = measureBadgeMetrics(badge.element())
      expect(metrics.slot).toBe('badge')
      expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('renders Starter, Growth, Scale, and Enterprise badges with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-card flex gap-2 p-4">
        <TenantTierBadge label="Starter" tier="instan" />
        <TenantTierBadge label="Growth" tier="pro_basic" />
        <TenantTierBadge label="Scale" tier="pro_advanced" />
        <TenantTierBadge label="Enterprise" tier="enterprise" />
        <TenantTierBadge label="Partner" tier="enterprise" />
      </div>,
    )

    for (const label of ['Starter', 'Growth', 'Scale', 'Enterprise', 'Partner']) {
      const badge = page.getByText(label, { exact: true })
      await expect.element(badge).toBeVisible()
      const metrics = measureBadgeMetrics(badge.element())
      expect(metrics.slot).toBe('badge')
      expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
    }
  })
})
