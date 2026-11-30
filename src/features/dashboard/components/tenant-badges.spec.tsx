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
  it('renders Aktif (Live) for published status with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-page p-4">
        <TenantStatusBadge status="published" />
      </div>,
    )
    const badge = page.getByText('Aktif (Live)')
    await expect.element(badge).toBeVisible()
    const metrics = measureBadgeMetrics(badge.element())
    expect(metrics.slot).toBe('badge')
    expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
  })

  it('renders Terkunci (Expired) for locked status with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-page p-4">
        <TenantStatusBadge status="locked" />
      </div>,
    )
    const badge = page.getByText('Terkunci (Expired)')
    await expect.element(badge).toBeVisible()
    const metrics = measureBadgeMetrics(badge.element())
    expect(metrics.slot).toBe('badge')
    expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
  })

  it('renders Draft for default or unknown status with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-page p-4">
        <TenantStatusBadge status="draft" />
      </div>,
    )
    const badge = page.getByText('Draft')
    await expect.element(badge).toBeVisible()
    const metrics = measureBadgeMetrics(badge.element())
    expect(metrics.slot).toBe('badge')
    expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
  })
})

describe('TenantTierBadge component', () => {
  it('renders PRO for pro tier with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-card p-4">
        <TenantTierBadge tier="pro" />
      </div>,
    )
    const badge = page.getByText('PRO')
    await expect.element(badge).toBeVisible()
    const metrics = measureBadgeMetrics(badge.element())
    expect(metrics.slot).toBe('badge')
    expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
  })

  it('renders INSTANT for instant tier with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-card p-4">
        <TenantTierBadge tier="instant" />
      </div>,
    )
    const badge = page.getByText('INSTANT')
    await expect.element(badge).toBeVisible()
    const metrics = measureBadgeMetrics(badge.element())
    expect(metrics.slot).toBe('badge')
    expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
  })

  it('renders FREE DEMO for default or unknown tier with >= 4.5:1 contrast', async () => {
    render(
      <div className="bg-card p-4">
        <TenantTierBadge tier="free" />
      </div>,
    )
    const badge = page.getByText('FREE DEMO')
    await expect.element(badge).toBeVisible()
    const metrics = measureBadgeMetrics(badge.element())
    expect(metrics.slot).toBe('badge')
    expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.contrast).toBeGreaterThanOrEqual(4.5)
  })
})
