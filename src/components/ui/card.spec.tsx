import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card'

import '@/styles/globals.css'

describe('Card', () => {
  it('renders Card subcomponents with MeracikWeb tokens and allows border-control override', async () => {
    render(
      <div className="bg-page p-6">
        <Card className="border-control border" data-testid="card">
          <CardHeader>
            <CardTitle>Ringkasan Toko</CardTitle>
            <CardDescription>Performa minggu ini</CardDescription>
          </CardHeader>
          <CardContent>
            <p>120 kunjungan</p>
          </CardContent>
          <CardFooter data-testid="card-footer">
            <span>Diperbarui hari ini</span>
          </CardFooter>
        </Card>
      </div>,
    )

    const card = page.getByTestId('card')
    const footer = page.getByTestId('card-footer')
    const title = page.getByText('Ringkasan Toko')
    const description = page.getByText('Performa minggu ini')

    await expect.element(card).toBeVisible()
    await expect
      .element(card)
      .toHaveClass('rounded-lg', 'bg-card', 'overflow-hidden', 'shadow-raised')
    await expect
      .element(title)
      .toHaveClass('font-heading', 'text-base', 'font-semibold', 'text-primary')
    await expect.element(description).toHaveClass('text-sm', 'text-secondary')
    await expect.element(footer).toHaveClass('bg-sunken', 'border-t', 'border-separator')

    expect(window.getComputedStyle(card.element()).borderRadius).toBe('20px')
  })
})
