import type { IconButtonProps } from './icon-button'

import { XIcon } from 'lucide-react'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { IconButton } from './icon-button'

import '@/styles/globals.css'

describe('IconButton', () => {
  it('requires aria-label on IconButtonProps and exposes accessible name', async () => {
    expectTypeOf<IconButtonProps['aria-label']>().toEqualTypeOf<string>()

    const onClick = vi.fn()
    render(
      <IconButton aria-label="Close panel" onClick={onClick}>
        <XIcon />
      </IconButton>,
    )

    const button = page.getByRole('button', { name: 'Close panel' })
    await expect.element(button).toBeVisible()
    await expect.element(button).toHaveAccessibleName('Close panel')
    await expect.element(button).toHaveClass('rounded-full')

    await button.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('provides a 36px visual target with a 44px by 44px hit area on size="close"', async () => {
    const onClick = vi.fn()
    render(
      <div className="p-8">
        <IconButton aria-label="Tutup dialog" size="close" onClick={onClick}>
          <XIcon />
        </IconButton>
      </div>,
    )

    const button = page.getByRole('button', { name: 'Tutup dialog' })
    await expect.element(button).toBeVisible()

    const el = button.element()
    const rect = el.getBoundingClientRect()
    expect(rect.width).toBe(36)
    expect(rect.height).toBe(36)

    const afterStyle = window.getComputedStyle(el, '::after')
    expect(Number.parseFloat(afterStyle.width)).toBe(44)
    expect(Number.parseFloat(afterStyle.height)).toBe(44)
  })

  it('expands sm (32px) and md (40px) hit areas to 44px on mobile viewports', async () => {
    await page.viewport(375, 812)
    try {
      render(
        <div className="flex gap-3 p-8">
          <IconButton aria-label="Move up" size="sm">
            <XIcon />
          </IconButton>
          <IconButton aria-label="Edit item" size="md">
            <XIcon />
          </IconButton>
          <IconButton aria-label="Delete item" size="lg">
            <XIcon />
          </IconButton>
        </div>,
      )

      const smLocator = page.getByRole('button', { name: 'Move up' })
      const mdLocator = page.getByRole('button', { name: 'Edit item' })
      const lgLocator = page.getByRole('button', { name: 'Delete item' })

      await expect.element(smLocator).toBeVisible()
      await expect.element(mdLocator).toBeVisible()
      await expect.element(lgLocator).toBeVisible()

      const smBtn = smLocator.element()
      const mdBtn = mdLocator.element()
      const lgBtn = lgLocator.element()

      expect(smBtn.getBoundingClientRect().width).toBe(32)
      expect(Number.parseFloat(window.getComputedStyle(smBtn, '::after').width)).toBe(44)
      expect(Number.parseFloat(window.getComputedStyle(smBtn, '::after').height)).toBe(44)

      expect(mdBtn.getBoundingClientRect().width).toBe(40)
      expect(Number.parseFloat(window.getComputedStyle(mdBtn, '::after').width)).toBe(44)
      expect(Number.parseFloat(window.getComputedStyle(mdBtn, '::after').height)).toBe(44)

      expect(lgBtn.getBoundingClientRect().width).toBe(44)
      expect(lgBtn.getBoundingClientRect().height).toBe(44)
    } finally {
      await page.viewport(1280, 720)
    }
  })

  it('renders all 6 tones and applies focus-visible outline on keyboard focus', async () => {
    render(
      <div className="bg-page flex flex-wrap gap-3 p-6">
        <IconButton aria-label="Primary action" tone="primary">
          <XIcon />
        </IconButton>
        <IconButton aria-label="Secondary action" tone="secondary">
          <XIcon />
        </IconButton>
        <IconButton aria-label="Subtle action" tone="subtle">
          <XIcon />
        </IconButton>
        <IconButton aria-label="Outline action" tone="outline">
          <XIcon />
        </IconButton>
        <IconButton aria-label="Spark action" tone="spark">
          <XIcon />
        </IconButton>
        <IconButton aria-label="Danger action" tone="danger">
          <XIcon />
        </IconButton>
      </div>,
    )

    await userEvent.tab()
    const primaryBtn = page.getByRole('button', { name: 'Primary action' })
    await expect.element(primaryBtn).toHaveFocus()

    const focusStyle = window.getComputedStyle(primaryBtn.element())
    expect(focusStyle.outlineStyle).toBe('solid')
    expect(focusStyle.outlineWidth).toBe('2px')
  })
})
