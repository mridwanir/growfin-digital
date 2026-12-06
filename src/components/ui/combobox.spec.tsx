import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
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
                <ComboboxChip key={item} removeLabel={`Hapus ${item}`}>
                  {item}
                </ComboboxChip>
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
          <ComboboxInput
            showClear
            aria-label="Kategori usaha"
            clearLabel="Bersihkan kategori"
            placeholder="Cari kategori..."
            toggleLabel="Tampilkan opsi kategori"
          />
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

    const toggleBtn = document.querySelector('[data-slot="input-group-button"]')
    expect(toggleBtn?.getAttribute('aria-label')).toBe('Tampilkan opsi kategori')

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
    expect(clearBtn?.getAttribute('aria-label')).toBe('Bersihkan kategori')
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
    expect(removeBtn?.getAttribute('aria-label')).toBe('Hapus Kuliner')
    removeBtn?.click()

    await expect.element(chips).not.toHaveTextContent('Kuliner')
  })

  it('omits hardcoded English aria-label defaults when localized label props are not provided', async () => {
    await render(
      <>
        <Combobox defaultValue="Kuliner" items={categories}>
          <ComboboxInput showClear aria-label="Kategori usaha" />
        </Combobox>
        <Combobox multiple defaultValue={['Kuliner']} items={categories}>
          <ComboboxChips>
            <ComboboxChip>Kuliner</ComboboxChip>
            <ComboboxChipsInput aria-label="Pilih kategori" />
          </ComboboxChips>
        </Combobox>
      </>,
    )

    const toggleBtn = document.querySelector('[data-slot="input-group-button"]')
    const clearBtn = document.querySelector('[data-slot="combobox-clear"]')
    const chipRemoveBtn = document.querySelector('[data-slot="combobox-chip-remove"]')

    expect(toggleBtn).not.toBeNull()
    expect(clearBtn).not.toBeNull()
    expect(chipRemoveBtn).not.toBeNull()
    expect(toggleBtn?.getAttribute('aria-label')).toBeNull()
    expect(clearBtn?.getAttribute('aria-label')).toBeNull()
    expect(chipRemoveBtn?.getAttribute('aria-label')).toBeNull()
  })

  it('supports grouped Combobox with ComboboxGroup, ComboboxLabel, ComboboxEmpty, and in-popup search', async () => {
    const groupedItems = [
      {
        id: 'fnb',
        items: ['Kopi & Teh', 'Roti & Kue'],
        label: 'Makanan & Minuman',
      },
      {
        id: 'retail',
        items: ['Fesyen', 'Elektronik'],
        label: 'Ritel & Toko',
      },
    ]
    const onValueChange = vi.fn()

    render(
      <Combobox items={groupedItems} onValueChange={onValueChange}>
        <ComboboxTrigger aria-label="Pilih kategori usaha">
          <ComboboxValue placeholder="Pilih kategori" />
        </ComboboxTrigger>
        <ComboboxContent>
          <ComboboxInput aria-label="Cari kategori" placeholder="Cari..." showTrigger={false} />
          <ComboboxEmpty>Tidak ada kategori cocok.</ComboboxEmpty>
          <ComboboxList>
            {(group: { id: string; items: string[]; label: string }) => (
              <ComboboxGroup key={group.id} items={group.items}>
                <ComboboxLabel>{group.label}</ComboboxLabel>
                <ComboboxCollection>
                  {(item: string) => (
                    <ComboboxItem key={item} value={item}>
                      {item}
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    )

    const trigger = page.getByRole('combobox', { name: 'Pilih kategori usaha' })
    await trigger.click()

    await expect.element(page.getByText('Makanan & Minuman')).toBeVisible()
    await expect.element(page.getByText('Ritel & Toko')).toBeVisible()

    const searchInput = page.getByLabelText('Cari kategori')
    await userEvent.fill(searchInput, 'tidakada')
    await expect.element(page.getByText('Tidak ada kategori cocok.')).toBeVisible()

    await userEvent.fill(searchInput, 'Elektronik')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(onValueChange).toHaveBeenCalledWith('Elektronik', expect.anything())
    await expect.element(trigger).toHaveTextContent('Elektronik')
  })
})
