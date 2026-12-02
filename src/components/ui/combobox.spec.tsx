import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from './combobox'

import '@/styles/globals.css'

const categories = ['Kuliner', 'Fashion', 'Kopi & Teh', 'Kerajinan']

function MultiComboboxExample() {
  const anchor = useComboboxAnchor()
  return (
    <Combobox multiple defaultValue={['Kuliner']} items={categories}>
      <ComboboxChips ref={anchor} data-testid="combobox-chips">
        <ComboboxValue>
          {(values: string[]) => (
            <>
              {values.map(item => (
                <ComboboxChip key={item}>{item}</ComboboxChip>
              ))}
              <ComboboxChipsInput aria-label="Pilih kategori" placeholder="Tambah kategori..." />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>Tidak ada kategori</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

describe('Combobox', () => {
  it('filters options, selects via keyboard, clears value, and renders with FigCraft tokens', async () => {
    const onValueChange = vi.fn()

    render(
      <div className="bg-page p-6">
        <Combobox items={categories} onValueChange={onValueChange}>
          <ComboboxInput showClear aria-label="Kategori usaha" placeholder="Cari kategori..." />
          <ComboboxContent>
            <ComboboxEmpty>Tidak ditemukan</ComboboxEmpty>
            <ComboboxList>
              {(item: string) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>,
    )

    const input = page.getByRole('combobox', { name: 'Kategori usaha' })
    await expect.element(input).toBeVisible()
    expect(window.getComputedStyle(input.element()).fontSize).toBe('16px')

    await input.fill('Kopi')
    const option = page.getByRole('option', { name: 'Kopi & Teh' })
    await expect.element(option).toBeVisible()

    const popup = document.querySelector('[data-slot="combobox-content"]')
    expect(popup).not.toBeNull()
    expect(popup?.className).toContain('bg-raised')
    expect(popup?.className).toContain('border-subtle')
    expect(popup?.className).toContain('shadow-floating')

    await userEvent.keyboard('{ArrowDown}{Enter}')
    await expect.element(input).toHaveValue('Kopi & Teh')
    expect(onValueChange).toHaveBeenCalledWith('Kopi & Teh', expect.anything())

    const clearBtn = document.querySelector('[data-slot="combobox-clear"]') as HTMLElement | null
    expect(clearBtn).not.toBeNull()
    clearBtn?.click()
    await expect.element(input).toHaveValue('')
  })

  it('renders multiple selection chips with useComboboxAnchor and allows removing chips', async () => {
    render(
      <div className="bg-card p-6">
        <MultiComboboxExample />
      </div>,
    )

    const chips = page.getByTestId('combobox-chips')
    await expect.element(chips).toBeVisible()
    await expect.element(chips).toHaveTextContent('Kuliner')

    const removeBtn = document.querySelector(
      '[data-slot="combobox-chip-remove"]',
    ) as HTMLElement | null
    expect(removeBtn).not.toBeNull()
    removeBtn?.click()

    await expect.element(chips).not.toHaveTextContent('Kuliner')
  })
})
