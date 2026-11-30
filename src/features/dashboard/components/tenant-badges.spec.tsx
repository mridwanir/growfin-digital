import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { TenantStatusBadge, TenantTierBadge } from './tenant-badges'

import '@/styles/globals.css'

function getRenderedRgb(color: string, background?: string): [number, number, number] {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable')
  }

  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, 1, 1)
  }

  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)

  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

function getRelativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map(val => {
    const s = val / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function getContrastRatio(foreground: string, background: string): number {
  const fgRgb = getRenderedRgb(foreground, background)
  const bgRgb = getRenderedRgb(background)
  const l1 = getRelativeLuminance(fgRgb)
  const l2 = getRelativeLuminance(bgRgb)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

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
