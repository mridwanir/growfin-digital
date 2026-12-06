import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './table'

import '@/styles/globals.css'

describe('Table', () => {
  it('renders semantic table structure, selected row state, footer, caption, and FigCraft tokens', async () => {
    render(
      <div className="bg-card p-6">
        <Table>
          <TableCaption>Daftar produk aktif</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Produk</TableHead>
              <TableHead className="text-right tabular-nums" scope="col">
                Harga
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow data-state="selected" data-testid="selected-row">
              <TableCell>Kopi Susu Gula Aren</TableCell>
              <TableCell className="text-right tabular-nums">Rp 25.000</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Matcha Latte</TableCell>
              <TableCell className="text-right tabular-nums">Rp 28.000</TableCell>
            </TableRow>
          </TableBody>
          <TableFooter data-testid="table-footer">
            <TableRow>
              <TableCell>Total</TableCell>
              <TableCell className="text-right tabular-nums">Rp 53.000</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>,
    )

    const table = page.getByRole('table')
    const selectedRow = page.getByTestId('selected-row')
    const footer = page.getByTestId('table-footer')

    await expect.element(table).toBeVisible()
    await expect.element(page.getByText('Daftar produk aktif')).toBeVisible()
    const produkHead = page.getByRole('columnheader', { name: 'Produk' })
    const hargaHead = page.getByRole('columnheader', { name: 'Harga' })
    await expect.element(produkHead).toBeVisible()
    await expect.element(produkHead).toHaveAttribute('scope', 'col')
    await expect.element(hargaHead).toHaveAttribute('scope', 'col')
    await expect.element(selectedRow).toHaveAttribute('data-state', 'selected')
    await expect.element(selectedRow).toHaveClass('data-[state=selected]:bg-accent-subtle')
    await expect.element(footer).toHaveClass('bg-sunken', 'border-separator', 'border-t')
  })
})
