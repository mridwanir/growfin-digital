import { PlusIcon, Trash2Icon } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { Button } from './button'

import '@/styles/globals.css'

describe('Button', () => {
  it('defaults to canonical variant="default" and size="default" (40px height)', async () => {
    const onClick = vi.fn()
    await render(<Button onClick={onClick}>Simpan Produk</Button>)

    const button = page.getByRole('button', { name: 'Simpan Produk' })
    await expect.element(button).toBeVisible()
    await expect.element(button).toHaveAttribute('data-slot', 'button')
    await expect.element(button).toHaveClass('bg-accent-solid', 'text-on-accent')

    const rect = button.element().getBoundingClientRect()
    expect(rect.height).toBe(40)

    await button.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders all canonical shadcn and FigCraft variants', async () => {
    await render(
      <div className="bg-page flex flex-wrap gap-2 p-4">
        <Button variant="default">Default</Button>
        <Button variant="destructive">Destructive</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="link">Link</Button>
        <Button variant="spark">Spark</Button>
        <Button variant="inverse">Inverse</Button>
      </div>,
    )

    await expect
      .element(page.getByRole('button', { name: 'Default' }))
      .toHaveClass('bg-accent-solid', 'text-on-accent')
    await expect
      .element(page.getByRole('button', { name: 'Destructive' }))
      .toHaveClass('bg-danger-solid', 'text-on-danger')
    await expect
      .element(page.getByRole('button', { name: 'Outline' }))
      .toHaveClass('border-control', 'bg-card', 'text-primary')
    await expect
      .element(page.getByRole('button', { name: 'Secondary' }))
      .toHaveClass('bg-sunken', 'text-primary')
    await expect
      .element(page.getByRole('button', { name: 'Ghost' }))
      .toHaveClass('bg-transparent', 'text-primary')
    await expect
      .element(page.getByRole('button', { name: 'Link' }))
      .toHaveClass('bg-transparent', 'text-accent-text')
    await expect
      .element(page.getByRole('button', { name: 'Spark' }))
      .toHaveClass('bg-spark-solid', 'text-on-spark')
    await expect
      .element(page.getByRole('button', { name: 'Inverse' }))
      .toHaveClass('bg-inverse', 'text-inverse')
  })
  it('renders canonical text and icon sizes with expected FigCraft dimensions', async () => {
    await render(
      <div className="flex flex-wrap items-center gap-4 p-4">
        <Button size="xs">XS</Button>
        <Button size="sm">SM</Button>
        <Button size="default">Default</Button>
        <Button size="lg">LG</Button>
        <Button size="xl">XL</Button>
        <Button aria-label="Icon XS" size="icon-xs">
          <PlusIcon />
        </Button>
        <Button aria-label="Icon SM" size="icon-sm">
          <PlusIcon />
        </Button>
        <Button aria-label="Icon Default" size="icon">
          <PlusIcon />
        </Button>
        <Button aria-label="Icon LG" size="icon-lg">
          <PlusIcon />
        </Button>
      </div>,
    )

    expect(page.getByRole('button', { name: 'XS' }).element().getBoundingClientRect().height).toBe(
      24,
    )
    expect(page.getByRole('button', { name: 'SM' }).element().getBoundingClientRect().height).toBe(
      32,
    )
    expect(
      page.getByRole('button', { name: 'Default' }).element().getBoundingClientRect().height,
    ).toBe(40)
    expect(page.getByRole('button', { name: 'LG' }).element().getBoundingClientRect().height).toBe(
      44,
    )
    expect(page.getByRole('button', { name: 'XL' }).element().getBoundingClientRect().height).toBe(
      52,
    )

    const iconXsRect = page
      .getByRole('button', { name: 'Icon XS' })
      .element()
      .getBoundingClientRect()
    expect(iconXsRect.width).toBe(24)
    expect(iconXsRect.height).toBe(24)

    const iconSmRect = page
      .getByRole('button', { name: 'Icon SM' })
      .element()
      .getBoundingClientRect()
    expect(iconSmRect.width).toBe(32)
    expect(iconSmRect.height).toBe(32)

    const iconRect = page
      .getByRole('button', { name: 'Icon Default' })
      .element()
      .getBoundingClientRect()
    expect(iconRect.width).toBe(40)
    expect(iconRect.height).toBe(40)

    const iconLgRect = page
      .getByRole('button', { name: 'Icon LG' })
      .element()
      .getBoundingClientRect()
    expect(iconLgRect.width).toBe(44)
    expect(iconLgRect.height).toBe(44)
  })

  it('expands icon, icon-xs, and icon-sm hit targets to 44px on mobile viewports', async () => {
    await page.viewport(390, 844)

    await render(
      <div className="flex items-center gap-6 p-8">
        <Button aria-label="Hapus kecil" size="icon-xs" variant="ghost">
          <Trash2Icon />
        </Button>
        <Button aria-label="Hapus item" size="icon-sm" variant="ghost">
          <Trash2Icon />
        </Button>
        <Button aria-label="Edit item" size="icon" variant="outline">
          <PlusIcon />
        </Button>
      </div>,
    )

    for (const [label, visualSize] of [
      ['Hapus kecil', 24],
      ['Hapus item', 32],
      ['Edit item', 40],
    ] as const) {
      const btn = page.getByRole('button', { name: label })
      await expect.element(btn).toBeVisible()
      const el = btn.element()
      const rect = el.getBoundingClientRect()
      expect(rect.width).toBe(visualSize)
      expect(rect.height).toBe(visualSize)

      const afterStyle = window.getComputedStyle(el, '::after')
      expect(Number.parseFloat(afterStyle.width)).toBe(44)
      expect(Number.parseFloat(afterStyle.height)).toBe(44)
    }
  })

  it('applies focus-visible outline on keyboard focus and supports disabled state', async () => {
    await render(
      <div className="bg-page flex gap-3 p-6">
        <Button aria-label="Hapus" size="icon-sm" variant="destructive">
          <Trash2Icon />
        </Button>
        <Button disabled>Nonaktif</Button>
      </div>,
    )

    await userEvent.tab()
    const deleteBtn = page.getByRole('button', { name: 'Hapus' })
    await expect.element(deleteBtn).toHaveFocus()
    expect(window.getComputedStyle(deleteBtn.element()).outlineStyle).not.toBe('none')

    const disabledBtn = page.getByRole('button', { name: 'Nonaktif' })
    await expect.element(disabledBtn).toBeDisabled()
  })
})
