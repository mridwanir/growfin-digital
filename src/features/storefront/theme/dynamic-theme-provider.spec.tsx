import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { DynamicThemeProvider } from './dynamic-theme-provider'

describe('DynamicThemeProvider (Browser Mode)', () => {
  it('defaults to Roast Craft Variant B caramel tokens and omits legacy --brand-* variables', async () => {
    const { container } = await render(
      <DynamicThemeProvider>
        <span>Roast Craft Storefront</span>
      </DynamicThemeProvider>,
    )

    await expect.element(page.getByText('Roast Craft Storefront')).toBeVisible()

    const themedRoot = container.querySelector(
      '[style*="--storefront-accent"]',
    ) as HTMLElement | null
    expect(themedRoot).not.toBeNull()

    const styleAttr = themedRoot?.getAttribute('style') ?? ''
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent: #c6936b')
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent-hover: #d4a37d')
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent-subtle: #fbf8f3')
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent-dark: #a7744e')
    expect(styleAttr).not.toContain('--brand-')
  })

  it('scopes custom themeColor variables to the wrapper without mutating documentElement', async () => {
    const { container } = await render(
      <DynamicThemeProvider themeColor="#059669">
        <span>Custom Accent Storefront</span>
      </DynamicThemeProvider>,
    )

    await expect.element(page.getByText('Custom Accent Storefront')).toBeVisible()

    const themedRoot = container.querySelector(
      '[style*="--storefront-accent"]',
    ) as HTMLElement | null
    expect(themedRoot).not.toBeNull()

    const styleAttr = themedRoot?.getAttribute('style') ?? ''
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent: #059669')
    expect(styleAttr).toContain('--storefront-accent-hover:')
    expect(styleAttr).toContain('--storefront-accent-subtle:')
    expect(styleAttr).toContain('--storefront-accent-dark:')
    expect(styleAttr).not.toContain('--brand-')
    expect(document.documentElement.style.getPropertyValue('--storefront-accent')).toBe('')
  })

  it('falls back to Roast Craft Variant B tokens when themeColor is empty or invalid', async () => {
    const { container } = await render(
      <DynamicThemeProvider themeColor="invalid-color">
        <span>Fallback Accent Storefront</span>
      </DynamicThemeProvider>,
    )

    await expect.element(page.getByText('Fallback Accent Storefront')).toBeVisible()

    const themedRoot = container.querySelector(
      '[style*="--storefront-accent"]',
    ) as HTMLElement | null
    const styleAttr = themedRoot?.getAttribute('style') ?? ''
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent: #c6936b')
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent-hover: #d4a37d')
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent-subtle: #fbf8f3')
    expect(styleAttr.toLowerCase()).toContain('--storefront-accent-dark: #a7744e')
  })
})
