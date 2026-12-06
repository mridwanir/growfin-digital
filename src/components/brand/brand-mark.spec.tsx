import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { BrandMark } from './brand-mark'

describe('BrandMark component', () => {
  it('renders decorative SVG matching mark-white.svg geometry with azure/cyan gradient', async () => {
    await render(
      <div>
        <BrandMark data-testid="brand-mark-1" />
        <BrandMark data-testid="brand-mark-2" />
      </div>,
    )

    const firstSvg = page.getByTestId('brand-mark-1').element()
    const secondSvg = page.getByTestId('brand-mark-2').element()

    expect(firstSvg.getAttribute('viewBox')).toBe('0 0 56 35')
    expect(firstSvg.getAttribute('aria-hidden')).toBe('true')
    expect(firstSvg.getAttribute('focusable')).toBe('false')

    const path = firstSvg.querySelector('path')
    expect(path).not.toBeNull()
    expect(path?.getAttribute('fill-rule')).toBe('evenodd')
    expect(path?.getAttribute('d')).toContain('M0.831 24.309')

    const firstGradient = firstSvg.querySelector('linearGradient')
    const secondGradient = secondSvg.querySelector('linearGradient')
    expect(firstGradient).not.toBeNull()
    expect(secondGradient).not.toBeNull()
    expect(Boolean(firstGradient?.getAttribute('id'))).toBe(true)
    expect(firstGradient?.getAttribute('id')).not.toBe(secondGradient?.getAttribute('id'))
    expect(path?.getAttribute('fill')).toBe(`url(#${firstGradient?.getAttribute('id')})`)
  })

  it('supports solid white variant without gradient defs', async () => {
    await render(<BrandMark data-testid="brand-mark-white" variant="white" />)

    const svg = page.getByTestId('brand-mark-white').element()
    expect(svg.querySelector('linearGradient')).toBeNull()
    expect(svg.querySelector('path')?.getAttribute('fill')).toBe('currentColor')
  })
})
