import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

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
  it('asserts Button variants primary, secondary, outline, ghost, inverse, link, danger, and spark pass WCAG AA contrast at rest and solid hover', async () => {
    render(
      <div className="bg-page text-body flex flex-col gap-6 p-8" data-testid="light-container">
        <div className="flex flex-wrap gap-3">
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
          <Button data-testid="btn-inverse" variant="inverse">
            Inverse
          </Button>
          <Button data-testid="btn-link" variant="link">
            Link
          </Button>
          <Button data-testid="btn-danger" variant="danger">
            Danger
          </Button>
          <Button data-testid="btn-spark" variant="spark">
            Spark
          </Button>
        </div>
        <div className="bg-card flex flex-wrap gap-3 p-4" data-testid="light-card-container">
          <Button data-testid="btn-outline-card" variant="outline">
            Outline Card
          </Button>
          <Button data-testid="btn-ghost-card" variant="ghost">
            Ghost Card
          </Button>
          <Button data-testid="btn-link-card" variant="link">
            Link Card
          </Button>
        </div>
      </div>,
    )

    const container = page.getByTestId('light-container')
    const cardContainer = page.getByTestId('light-card-container')
    await expect.element(container).toBeVisible()
    const containerBg = window.getComputedStyle(container.element()).backgroundColor
    const cardBg = window.getComputedStyle(cardContainer.element()).backgroundColor

    const solidVariants = ['primary', 'danger', 'spark', 'inverse'] as const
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
    expect(getContrastRatio(outlineStyle.borderColor, cardBg)).toBeGreaterThanOrEqual(3.0)

    const outlineCardBtn = page.getByTestId('btn-outline-card')
    const outlineCardStyle = window.getComputedStyle(outlineCardBtn.element())
    expect(
      getContrastRatio(outlineCardStyle.color, outlineCardStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(4.5)
    expect(getContrastRatio(outlineCardStyle.borderColor, cardBg)).toBeGreaterThanOrEqual(3.0)

    const ghostBtn = page.getByTestId('btn-ghost')
    const ghostStyle = window.getComputedStyle(ghostBtn.element())
    expect(getContrastRatio(ghostStyle.color, containerBg)).toBeGreaterThanOrEqual(4.5)

    const ghostCardBtn = page.getByTestId('btn-ghost-card')
    const ghostCardStyle = window.getComputedStyle(ghostCardBtn.element())
    expect(getContrastRatio(ghostCardStyle.color, cardBg)).toBeGreaterThanOrEqual(4.5)

    const linkBtn = page.getByTestId('btn-link')
    const linkStyle = window.getComputedStyle(linkBtn.element())
    expect(getContrastRatio(linkStyle.color, containerBg)).toBeGreaterThanOrEqual(4.5)

    const linkCardBtn = page.getByTestId('btn-link-card')
    const linkCardStyle = window.getComputedStyle(linkCardBtn.element())
    expect(getContrastRatio(linkCardStyle.color, cardBg)).toBeGreaterThanOrEqual(4.5)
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

  it('asserts Input border-control non-text contrast >= 3:1 against bg-page and bg-card', async () => {
    render(
      <div className="bg-page text-body flex flex-col gap-4 p-8" data-testid="light-page-container">
        <Input data-testid="light-input-page" placeholder="Search on page..." />
        <div className="bg-card p-4" data-testid="light-card-container">
          <Input data-testid="light-input-card" placeholder="Search on card..." />
        </div>
      </div>,
    )

    const pageContainer = page.getByTestId('light-page-container')
    const cardContainer = page.getByTestId('light-card-container')
    const pageInput = page.getByTestId('light-input-page')
    const cardInput = page.getByTestId('light-input-card')
    await expect.element(pageInput).toBeVisible()
    await expect.element(cardInput).toBeVisible()

    const pageBg = window.getComputedStyle(pageContainer.element()).backgroundColor
    const cardBg = window.getComputedStyle(cardContainer.element()).backgroundColor
    const pageInputStyle = window.getComputedStyle(pageInput.element())
    const cardInputStyle = window.getComputedStyle(cardInput.element())

    expect(getContrastRatio(pageInputStyle.borderColor, pageBg)).toBeGreaterThanOrEqual(3.0)
    expect(getContrastRatio(cardInputStyle.borderColor, cardBg)).toBeGreaterThanOrEqual(3.0)
  })

  it('asserts Card structural border-subtle vs interactive border-control >= 3:1 and body text >= 4.5:1', async () => {
    render(
      <div className="bg-page text-body flex flex-col gap-4 p-8" data-testid="light-container">
        <Card data-testid="structural-card">
          <p>Structural Card Content</p>
        </Card>
        <Card className="border-control border" data-testid="interactive-card">
          <p>Interactive Card Content</p>
        </Card>
      </div>,
    )

    const container = page.getByTestId('light-container')
    const structuralCard = page.getByTestId('structural-card')
    const interactiveCard = page.getByTestId('interactive-card')
    await expect.element(structuralCard).toBeVisible()
    await expect.element(interactiveCard).toBeVisible()

    const containerStyle = window.getComputedStyle(container.element())
    const structuralStyle = window.getComputedStyle(structuralCard.element())
    const interactiveStyle = window.getComputedStyle(interactiveCard.element())

    expect(structuralStyle.borderColor).not.toBe(interactiveStyle.borderColor)
    expect(
      getContrastRatio(interactiveStyle.borderColor, containerStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(3.0)
    expect(
      getContrastRatio(interactiveStyle.borderColor, interactiveStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(3.0)
    expect(
      getContrastRatio(structuralStyle.color, structuralStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      getContrastRatio(interactiveStyle.color, interactiveStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it('asserts focus outline --outline-color-focus (#0D65E9) passes >= 3:1 against bg-page and bg-card', async () => {
    render(
      <div className="bg-page text-body flex flex-col gap-4 p-8" data-testid="light-page-container">
        <Button data-testid="focus-target-page" variant="outline">
          Focus Page
        </Button>
        <div className="bg-card p-4" data-testid="light-card-container">
          <Button data-testid="focus-target-card" variant="outline">
            Focus Card
          </Button>
        </div>
      </div>,
    )

    const pageContainer = page.getByTestId('light-page-container')
    const cardContainer = page.getByTestId('light-card-container')
    const pageTarget = page.getByTestId('focus-target-page')
    const cardTarget = page.getByTestId('focus-target-card')

    await userEvent.tab()
    await expect.element(pageTarget).toHaveFocus()

    const pageBg = window.getComputedStyle(pageContainer.element()).backgroundColor
    const cardBg = window.getComputedStyle(cardContainer.element()).backgroundColor

    await vi.waitFor(
      () => {
        const pageFocusStyle = window.getComputedStyle(pageTarget.element())
        expect(pageFocusStyle.outlineStyle).toBe('solid')
        expect(pageFocusStyle.outlineWidth).toBe('2px')
        expect(getRenderedRgb(pageFocusStyle.outlineColor)).toEqual([13, 101, 233])
        expect(getContrastRatio(pageFocusStyle.outlineColor, pageBg)).toBeGreaterThanOrEqual(3.0)
      },
      { interval: 25, timeout: 1000 },
    )

    await userEvent.tab()
    await expect.element(cardTarget).toHaveFocus()

    await vi.waitFor(
      () => {
        const cardFocusStyle = window.getComputedStyle(cardTarget.element())
        expect(cardFocusStyle.outlineStyle).toBe('solid')
        expect(cardFocusStyle.outlineWidth).toBe('2px')
        expect(getRenderedRgb(cardFocusStyle.outlineColor)).toEqual([13, 101, 233])
        expect(getContrastRatio(cardFocusStyle.outlineColor, cardBg)).toBeGreaterThanOrEqual(3.0)
      },
      { interval: 25, timeout: 1000 },
    )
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
