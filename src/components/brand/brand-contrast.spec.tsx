import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

import { MeracikWordmark } from './meracik-wordmark'

import '@/styles/globals.css'

/**
 * Returns the rendered sRGB values from a CSS color string. When a background color is provided,
 * translucent foreground colors composite over the background on the 2D canvas.
 */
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

/**
 * Calculates WCAG 2.2 standard relative luminance from sRGB values.
 */
function getRelativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map(val => {
    const s = val / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Calculates WCAG 2.2 contrast ratio between two rendered colors.
 */
function getContrastRatio(foreground: string, background: string): number {
  const fgRgb = getRenderedRgb(foreground, background)
  const bgRgb = getRenderedRgb(background)
  const l1 = getRelativeLuminance(fgRgb)
  const l2 = getRelativeLuminance(bgRgb)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('Brand WCAG 2.2 AA Contrast Compliance (Light Mode)', () => {
  it('asserts Button variants primary, secondary, outline, ghost, danger, and spark pass WCAG AA contrast at rest and solid hover', async () => {
    render(
      <div className="bg-page text-body flex flex-wrap gap-3 p-8" data-testid="light-container">
        <Button data-testid="btn-primary" variant="primary">
          Primary
        </Button>
        <Button data-testid="btn-secondary" variant="secondary">
          Secondary
        </Button>
        <Button data-testid="btn-outline" variant="outline">
          Outline
        </Button>
        <Button data-testid="btn-ghost" variant="ghost">
          Ghost
        </Button>
        <Button data-testid="btn-danger" variant="danger">
          Danger
        </Button>
        <Button data-testid="btn-spark" variant="spark">
          Spark
        </Button>
      </div>,
    )

    const container = page.getByTestId('light-container')
    await expect.element(container).toBeVisible()
    const containerBg = window.getComputedStyle(container.element()).backgroundColor
    const solidVariants = ['primary', 'danger', 'spark'] as const
    for (const variant of solidVariants) {
      const btn = page.getByTestId(`btn-${variant}`)
      await expect.element(btn).toBeVisible()

      const restStyle = window.getComputedStyle(btn.element())
      const restBg = restStyle.backgroundColor
      expect(getContrastRatio(restStyle.color, restBg)).toBeGreaterThanOrEqual(4.5)

      await btn.hover()
      await vi.waitFor(
        () => {
          const hoverStyle = window.getComputedStyle(btn.element())
          expect(hoverStyle.backgroundColor).not.toBe(restBg)
          expect(
            getContrastRatio(hoverStyle.color, hoverStyle.backgroundColor),
          ).toBeGreaterThanOrEqual(4.5)
        },
        { interval: 25, timeout: 1000 },
      )
    }

    const secondaryBtn = page.getByTestId('btn-secondary')
    const secondaryStyle = window.getComputedStyle(secondaryBtn.element())
    expect(
      getContrastRatio(secondaryStyle.color, secondaryStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(4.5)

    const outlineBtn = page.getByTestId('btn-outline')
    const outlineStyle = window.getComputedStyle(outlineBtn.element())
    expect(
      getContrastRatio(outlineStyle.color, outlineStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(4.5)
    expect(getContrastRatio(outlineStyle.borderColor, containerBg)).toBeGreaterThanOrEqual(3.0)

    const ghostBtn = page.getByTestId('btn-ghost')
    const ghostStyle = window.getComputedStyle(ghostBtn.element())
    expect(getContrastRatio(ghostStyle.color, containerBg)).toBeGreaterThanOrEqual(4.5)
  })

  it('asserts all 7 Badge tones render opaque fills and pass >= 4.5:1 WCAG AA contrast', async () => {
    const tones = ['spark', 'accent', 'success', 'warning', 'danger', 'info', 'neutral'] as const

    render(
      <div className="bg-page text-body flex flex-wrap gap-2 p-8" data-testid="light-container">
        {tones.map(tone => (
          <Badge key={tone} data-testid={`badge-${tone}`} tone={tone}>
            {tone}
          </Badge>
        ))}
      </div>,
    )
    const seenStyles = new Set<string>()
    for (const tone of tones) {
      const badge = page.getByTestId(`badge-${tone}`)
      await expect.element(badge).toBeVisible()

      const badgeStyle = window.getComputedStyle(badge.element())
      expect(badgeStyle.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      seenStyles.add(`${badgeStyle.color}|${badgeStyle.backgroundColor}`)
      const contrast = getContrastRatio(badgeStyle.color, badgeStyle.backgroundColor)
      expect(contrast).toBeGreaterThanOrEqual(4.5)
    }

    expect(seenStyles.size).toBe(tones.length)
  })

  it('asserts Input perimeter / border non-text contrast >= 3:1 against page background', async () => {
    render(
      <div className="bg-background text-foreground p-8" data-testid="light-container">
        <Input data-testid="light-input" placeholder="Search..." />
      </div>,
    )

    const container = page.getByTestId('light-container')
    const input = page.getByTestId('light-input')
    await expect.element(input).toBeVisible()

    const containerStyle = window.getComputedStyle(container.element())
    const inputStyle = window.getComputedStyle(input.element())
    const perimeterContrast = getContrastRatio(
      inputStyle.borderColor,
      containerStyle.backgroundColor,
    )
    expect(perimeterContrast).toBeGreaterThanOrEqual(3.0)
  })

  it('asserts Card text contrast >= 4.5:1 on bg-card and border-control contrast >= 3:1 on bg-page and bg-card', async () => {
    render(
      <div className="bg-page text-body p-8" data-testid="light-container">
        <Card className="border-control border" data-testid="light-card">
          <p>Card Content</p>
        </Card>
      </div>,
    )

    const container = page.getByTestId('light-container')
    const card = page.getByTestId('light-card')
    await expect.element(card).toBeVisible()

    const containerStyle = window.getComputedStyle(container.element())
    const cardStyle = window.getComputedStyle(card.element())

    const borderOnPageContrast = getContrastRatio(
      cardStyle.borderColor,
      containerStyle.backgroundColor,
    )
    const borderOnCardContrast = getContrastRatio(cardStyle.borderColor, cardStyle.backgroundColor)
    const textContrast = getContrastRatio(cardStyle.color, cardStyle.backgroundColor)

    expect(borderOnPageContrast).toBeGreaterThanOrEqual(3.0)
    expect(borderOnCardContrast).toBeGreaterThanOrEqual(3.0)
    expect(textContrast).toBeGreaterThanOrEqual(4.5)
  })

  it('asserts MeracikWordmark text-primary and text-accent-text contrast >= 4.5:1 on bg-page and bg-card', async () => {
    render(
      <div className="bg-page text-body p-8" data-testid="light-page-container">
        <MeracikWordmark data-testid="light-wordmark-page" />
        <div className="bg-card p-4" data-testid="light-card-container">
          <MeracikWordmark data-testid="light-wordmark-card" />
        </div>
      </div>,
    )

    const pageContainer = page.getByTestId('light-page-container')
    const cardContainer = page.getByTestId('light-card-container')
    const pageWordmark = page.getByTestId('light-wordmark-page')
    const cardWordmark = page.getByTestId('light-wordmark-card')
    await expect.element(pageWordmark).toBeVisible()
    await expect.element(cardWordmark).toBeVisible()

    const pageBg = window.getComputedStyle(pageContainer.element()).backgroundColor
    const cardBg = window.getComputedStyle(cardContainer.element()).backgroundColor

    for (const [wordmarkEl, surfaceBg] of [
      [pageWordmark.element(), pageBg],
      [cardWordmark.element(), cardBg],
    ] as const) {
      const meracikTextEl = wordmarkEl.querySelector('span:first-child')
      const webTextEl = wordmarkEl.querySelector('span:last-child')

      expect(meracikTextEl).not.toBeNull()
      expect(webTextEl).not.toBeNull()

      const meracikStyle = window.getComputedStyle(meracikTextEl as HTMLElement)
      const webStyle = window.getComputedStyle(webTextEl as HTMLElement)

      expect(getRenderedRgb(meracikStyle.color)).toEqual([17, 20, 24])
      expect(getRenderedRgb(webStyle.color)).toEqual([7, 81, 190])
      expect(webStyle.fontStyle).toBe('normal')

      expect(getContrastRatio(meracikStyle.color, surfaceBg)).toBeGreaterThanOrEqual(4.5)
      expect(getContrastRatio(webStyle.color, surfaceBg)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('resolves text-primary to Neutral-900 (#111418) and text-secondary to Neutral-600 (#51565D) on bg-page and bg-card', async () => {
    render(
      <div className="bg-page text-body p-8" data-testid="page-surface">
        <div className="bg-card p-4" data-testid="card-surface">
          <span className="text-primary" data-testid="token-text-primary">
            Primary Ink
          </span>
          <span className="text-secondary" data-testid="token-text-secondary">
            Secondary Ink
          </span>
        </div>
      </div>,
    )

    const pageSurface = page.getByTestId('page-surface')
    const cardSurface = page.getByTestId('card-surface')
    const primaryText = page.getByTestId('token-text-primary')
    const secondaryText = page.getByTestId('token-text-secondary')

    await expect.element(primaryText).toBeVisible()

    const pageBg = window.getComputedStyle(pageSurface.element()).backgroundColor
    const cardBg = window.getComputedStyle(cardSurface.element()).backgroundColor
    const primaryColor = window.getComputedStyle(primaryText.element()).color
    const secondaryColor = window.getComputedStyle(secondaryText.element()).color

    expect(getRenderedRgb(pageBg)).toEqual([247, 248, 251])
    expect(getRenderedRgb(cardBg)).toEqual([255, 255, 255])
    expect(getRenderedRgb(primaryColor)).toEqual([17, 20, 24])
    expect(getRenderedRgb(secondaryColor)).toEqual([81, 86, 93])
  })

  it('does not generate utility classes for raw Tier 1 palette tokens', async () => {
    render(
      <div style={{ backgroundColor: 'rgb(255, 255, 255)', color: 'rgb(17, 20, 24)' }}>
        <div
          // oxlint-disable-next-line tailwindcss/no-unknown-classes -- Verify raw Tier 1 palette tokens do not generate utility classes
          className="bg-azure-600 text-iris-600 border-danger-600 border"
          data-testid="raw-palette-probe"
        >
          Probe
        </div>
      </div>,
    )

    const probe = page.getByTestId('raw-palette-probe')
    await expect.element(probe).toBeVisible()

    const style = window.getComputedStyle(probe.element())
    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getRenderedRgb(style.color)).toEqual([17, 20, 24])
    expect(getRenderedRgb(style.borderColor)).toEqual([220, 224, 230])
  })
})

describe('Brand WCAG 2.2 AA Contrast Compliance (Dark Mode)', () => {
  it('asserts Primary Button text contrast >= 4.5:1 against button background', async () => {
    render(
      <div className="dark bg-background text-foreground p-8" data-testid="dark-container">
        <Button data-testid="dark-button">Primary Action</Button>
      </div>,
    )

    const btn = page.getByTestId('dark-button')
    await expect.element(btn).toBeVisible()

    const btnStyle = window.getComputedStyle(btn.element())
    const contrast = getContrastRatio(btnStyle.color, btnStyle.backgroundColor)

    expect(contrast).toBeGreaterThanOrEqual(4.5)
  })

  it('asserts Primary Badge text contrast >= 4.5:1 against badge background', async () => {
    render(
      <div className="dark bg-background text-foreground p-8" data-testid="dark-container">
        <Badge data-testid="dark-badge">New Feature</Badge>
      </div>,
    )

    const badge = page.getByTestId('dark-badge')
    await expect.element(badge).toBeVisible()

    const badgeStyle = window.getComputedStyle(badge.element())
    const contrast = getContrastRatio(badgeStyle.color, badgeStyle.backgroundColor)

    expect(contrast).toBeGreaterThanOrEqual(4.5)
  })

  it('asserts Input perimeter / border non-text contrast >= 3:1 against page background', async () => {
    render(
      <div className="dark bg-background text-foreground p-8" data-testid="dark-container">
        <Input data-testid="dark-input" placeholder="Search..." />
      </div>,
    )

    const container = page.getByTestId('dark-container')
    const input = page.getByTestId('dark-input')
    await expect.element(input).toBeVisible()

    const containerStyle = window.getComputedStyle(container.element())
    const inputStyle = window.getComputedStyle(input.element())

    const perimeterContrast = getContrastRatio(
      inputStyle.borderColor,
      containerStyle.backgroundColor,
    )
    expect(perimeterContrast).toBeGreaterThanOrEqual(3.0)
  })

  it('asserts Card perimeter border contrast >= 3:1 against page background and text contrast >= 4.5:1', async () => {
    render(
      <div className="dark bg-background text-foreground p-8" data-testid="dark-container">
        <Card className="border" data-testid="dark-card">
          <p>Card Content</p>
        </Card>
      </div>,
    )

    const container = page.getByTestId('dark-container')
    const card = page.getByTestId('dark-card')
    await expect.element(card).toBeVisible()

    const containerStyle = window.getComputedStyle(container.element())
    const cardStyle = window.getComputedStyle(card.element())

    const borderContrast = getContrastRatio(cardStyle.borderColor, containerStyle.backgroundColor)
    const textContrast = getContrastRatio(cardStyle.color, cardStyle.backgroundColor)

    expect(borderContrast).toBeGreaterThanOrEqual(3.0)
    expect(textContrast).toBeGreaterThanOrEqual(4.5)
  })

  it('asserts MeracikWordmark text contrast >= 4.5:1 against background', async () => {
    render(
      <div className="dark bg-background text-foreground p-8" data-testid="dark-container">
        <MeracikWordmark data-testid="dark-wordmark" />
      </div>,
    )

    const container = page.getByTestId('dark-container')
    const wordmark = page.getByTestId('dark-wordmark')
    await expect.element(wordmark).toBeVisible()

    const containerStyle = window.getComputedStyle(container.element())
    const wordmarkEl = wordmark.element()
    const meracikTextEl = wordmarkEl.querySelector('span:first-child')
    const webTextEl = wordmarkEl.querySelector('span:last-child')

    expect(meracikTextEl).not.toBeNull()
    expect(webTextEl).not.toBeNull()

    const meracikStyle = window.getComputedStyle(meracikTextEl as HTMLElement)
    const webStyle = window.getComputedStyle(webTextEl as HTMLElement)

    const meracikContrast = getContrastRatio(meracikStyle.color, containerStyle.backgroundColor)
    const webContrast = getContrastRatio(webStyle.color, containerStyle.backgroundColor)

    expect(meracikContrast).toBeGreaterThanOrEqual(4.5)
    expect(webContrast).toBeGreaterThanOrEqual(4.5)
  })
})
