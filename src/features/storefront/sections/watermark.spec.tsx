import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { MeracikWatermark } from './watermark'

describe('MeracikWatermark component', () => {
  it('renders watermark landmark with accessible name', async () => {
    render(<MeracikWatermark />)

    const landmark = page.getByRole('complementary', { name: 'Watermark MeracikWeb' })
    await expect.element(landmark).toBeVisible()
  })

  it('renders link to platform URL with MeracikWeb and Buat Web Gratis', async () => {
    render(<MeracikWatermark href="https://meracik.web.id" />)

    const link = page.getByRole('link', { name: /Buat Web Gratis/i })
    await expect.element(link).toBeVisible()
    await expect.element(link).toHaveAttribute('href', 'https://meracik.web.id')
    await expect.element(link).toHaveAttribute('target', '_blank')
    await expect.element(link).toHaveAttribute('rel', 'noopener noreferrer')

    const baseBrand = page.getByText('Meracik')
    await expect.element(baseBrand).toBeVisible()
    await expect.element(baseBrand).toHaveClass('text-primary')

    const suffix = page.getByText('Web')
    await expect.element(suffix).toBeVisible()
    await expect.element(suffix).toHaveClass('text-accent-text')
    await expect.element(suffix).not.toHaveClass('italic')
    const cta = page.getByText('Buat Web Gratis')
    await expect.element(cta).toBeVisible()
  })

  it('applies bottom safe-area inset clearance and omits outline-image-outline on transparent wordmark', async () => {
    render(<MeracikWatermark />)

    const landmark = page.getByRole('complementary', { name: 'Watermark MeracikWeb' })
    await expect.element(landmark).toHaveClass('bottom-[calc(1rem+env(safe-area-inset-bottom))]')

    const wordmark = page.getByRole('img', { name: 'MeracikWeb' })
    await expect.element(wordmark).not.toHaveClass('outline-image-outline')
  })
})
