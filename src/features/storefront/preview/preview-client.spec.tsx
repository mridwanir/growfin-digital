import type { Tenant } from '@/db/schema/auth'
import type { StorefrontBlock, StorefrontConfig } from '@/db/schema/storefront'

import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import {
  createTestStorefrontChromeLabels,
  mockFnbCategories,
  mockFnbProduct,
  mockSimpleProduct,
  mockStorefrontTenant,
} from '../__fixtures__/storefront-fixtures'
import { StorefrontPreviewClient } from './preview-client'
import { MERACIK_PREVIEW_SELECT_BLOCK, MERACIK_PREVIEW_UPDATE } from './preview-protocol'

describe('StorefrontPreviewClient (Browser Mode)', () => {
  function dispatchParentMessage(data: unknown) {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        origin: window.location.origin,
        source: window.parent,
      }),
    )
  }
  function flushFrame() {
    const { promise, resolve } = Promise.withResolvers<void>()
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    return promise
  }
  const initialBlocks: StorefrontBlock[] = [
    {
      id: 'sec-hero',
      type: 'hero',
      isVisible: true,
      region: 'sections',
      sortOrder: 1,
      content: {
        subtitle: 'Authentic Specialty Coffee',
        title: 'Initial Draft Hero Title',
      },
    },
    {
      id: 'sec-catalog',
      type: 'catalog_grid',
      isVisible: true,
      region: 'sections',
      sortOrder: 2,
      content: {
        title: 'Daftar Menu',
      },
    },
  ]

  const initialConfig: StorefrontConfig = {
    id: 'cfg-preview-1',
    blocks: initialBlocks,
    organizationId: mockStorefrontTenant.id,
    status: 'draft',
    updatedAt: new Date(),
    theme: {
      fontFamily: 'font-sans',
      layoutId: 'modern',
      themeColor: '#3b82f6',
    },
  }

  const tenant = {
    ...mockStorefrontTenant,
    address: 'Jl. Senopati No. 12',
    category: 'Cafe & Coffee Shop',
    city: 'Jakarta Selatan',
    createdAt: new Date(),
    customDomain: null,
    domainActiveUntil: null,
    googleMapsUrl: null,
    operatingHours: {},
    organizationId: null,
    packageTier: null,
    siteActiveUntil: null,
    slug: 'kopi-artisan-senopati',
    status: 'draft',
    updatedAt: new Date(),
    userId: null,
  } as unknown as Tenant

  const previewChrome = createTestStorefrontChromeLabels({
    locale: 'id',
    tenantName: tenant.name,
  })

  it('renders initial draft configuration including layout, sections, islands, and watermark', async () => {
    await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={tenant}
      />,
    )

    await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()
    await expect.element(page.getByText('Authentic Specialty Coffee')).toBeVisible()
    await expect.element(page.getByText('Buat Web Gratis')).toBeVisible()
    await expect.element(page.getByText('Kopi Susu Gula Aren')).toBeVisible()
  })

  it('updates section contents dynamically when receiving MERACIK_PREVIEW_UPDATE postMessage', async () => {
    await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={tenant}
      />,
    )

    await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()

    const updatedBlocks: StorefrontBlock[] = [
      {
        id: 'sec-hero',
        type: 'hero',
        isVisible: true,
        region: 'sections',
        sortOrder: 1,
        content: {
          subtitle: 'Updated From Editor Sidebar',
          title: 'Live Synchronized Hero Title',
        },
      },
    ]

    dispatchParentMessage({
      type: MERACIK_PREVIEW_UPDATE,
      payload: {
        blocks: updatedBlocks,
      },
    })

    await expect.element(page.getByText('Live Synchronized Hero Title')).toBeVisible()
    await expect.element(page.getByText('Updated From Editor Sidebar')).toBeVisible()
    await expect.element(page.getByText('Initial Draft Hero Title')).not.toBeInTheDocument()
  })

  it('updates theme dynamically when receiving MERACIK_PREVIEW_UPDATE postMessage', async () => {
    const { container } = await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={tenant}
      />,
    )

    dispatchParentMessage({
      type: MERACIK_PREVIEW_UPDATE,
      payload: {
        theme: {
          ...initialConfig.theme,
          themeColor: '#ef4444',
        },
      },
    })

    // DynamicThemeProvider sets --storefront-accent* and omits legacy --brand-* names
    await expect
      .poll(() => {
        const themedElement = container.querySelector('[style*="--storefront-accent"]')
        const styleAttr = themedElement?.getAttribute('style') ?? ''
        return (
          styleAttr.includes('--storefront-accent:') &&
          styleAttr.includes('--storefront-accent-hover:') &&
          styleAttr.includes('--storefront-accent-subtle:') &&
          styleAttr.includes('--storefront-accent-dark:') &&
          !styleAttr.includes('--brand-primary')
        )
      })
      .toBe(true)
  })

  it('ignores postMessage events with mismatched type or empty payload', async () => {
    await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={tenant}
      />,
    )

    await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()

    dispatchParentMessage({
      type: 'SOME_UNRELATED_EVENT',
      payload: {
        blocks: [
          {
            id: 'sec-hero',
            type: 'hero',
            content: { title: 'Should NOT Appear' },
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
          },
        ],
      },
    })

    await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()
    await expect.element(page.getByText('Should NOT Appear')).not.toBeInTheDocument()
  })

  it('shows MeracikWatermark for Starter and hides it for Growth and Scale', async () => {
    const starterTenant = {
      ...tenant,
      packageTier: 'instan',
      status: 'published',
    } as unknown as Tenant

    const { rerender } = await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={starterTenant}
      />,
    )

    await expect.element(page.getByText('Buat Web Gratis')).toBeVisible()

    const growthTenant = {
      ...tenant,
      packageTier: 'pro_basic',
      status: 'published',
    } as unknown as Tenant

    await rerender(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={growthTenant}
      />,
    )

    await expect.element(page.getByText('Buat Web Gratis')).not.toBeInTheDocument()

    const scaleTenant = {
      ...tenant,
      packageTier: 'pro_advanced',
      status: 'published',
    } as unknown as Tenant

    await rerender(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={scaleTenant}
      />,
    )

    await expect.element(page.getByText('Buat Web Gratis')).not.toBeInTheDocument()
  })

  it('shows FloatingSafetyTrigger dynamically when header_nav is hidden via MERACIK_PREVIEW_UPDATE and trayCount > 0', async () => {
    window.localStorage.clear()
    const blocksWithHeader = [
      {
        id: 'blk-header',
        type: 'header_nav' as const,
        content: { showSearch: false, showTray: true },
        isVisible: true,
        region: 'header' as const,
        sortOrder: 1,
      },
      {
        id: 'blk-catalog',
        type: 'catalog_grid' as const,
        content: {},
        isVisible: true,
        region: 'sections' as const,
        sortOrder: 1,
      },
    ]

    await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={{ ...initialConfig, blocks: blocksWithHeader }}
        products={[mockSimpleProduct]}
        tenant={tenant}
      />,
    )

    // Add simple product while header_nav is visible
    await page.getByRole('button', { name: 'Tambah: Donat Cokelat' }).click()
    expect(document.querySelector('[data-slot="floating-safety-trigger"]')).toBeNull()

    // Hide header_nav via MERACIK_PREVIEW_UPDATE
    dispatchParentMessage({
      type: MERACIK_PREVIEW_UPDATE,
      payload: {
        blocks: [{ ...blocksWithHeader[0], isVisible: false }, blocksWithHeader[1]],
      },
    })

    await expect
      .poll(() => document.querySelector('[data-slot="floating-safety-trigger"]'))
      .not.toBeNull()

    // Restore header_nav via MERACIK_PREVIEW_UPDATE
    dispatchParentMessage({
      type: MERACIK_PREVIEW_UPDATE,
      payload: {
        blocks: blocksWithHeader,
      },
    })

    await expect
      .poll(() => document.querySelector('[data-slot="floating-safety-trigger"]'))
      .toBeNull()
    window.localStorage.clear()
  })

  it('highlights selected block with ring-focus and bg-accent-solid pill on inbound MERACIK_PREVIEW_SELECT_BLOCK', async () => {
    const { container } = await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={tenant}
      />,
    )

    expect(container.querySelector('[data-slot="preview-block-selection-pill"]')).toBeNull()

    dispatchParentMessage({
      type: MERACIK_PREVIEW_SELECT_BLOCK,
      payload: { blockId: 'sec-hero' },
    })

    await expect
      .poll(
        () => container.querySelector('[data-slot="preview-block-selection-pill"]')?.textContent,
      )
      .toBe('Hero banner')

    const pill = container.querySelector(
      '[data-slot="preview-block-selection-pill"]',
    ) as HTMLElement
    const ring = container.querySelector(
      '[data-slot="preview-block-selection-ring"]',
    ) as HTMLElement
    expect(pill.className).toContain('bg-accent-solid')
    expect(pill.className).toContain('text-on-accent')
    expect(ring.className).toContain('ring-focus')
    expect(ring.className).toContain('ring-inset')

    dispatchParentMessage({
      type: MERACIK_PREVIEW_SELECT_BLOCK,
      payload: { blockId: null },
    })

    await expect
      .poll(() => container.querySelector('[data-slot="preview-block-selection-pill"]'))
      .toBeNull()
  })

  it('emits outbound MERACIK_PREVIEW_SELECT_BLOCK to window.parent when clicking a block and prevents anchor navigation', async () => {
    const postMessageSpy = vi.spyOn(window.parent, 'postMessage')

    try {
      const { container } = await render(
        <StorefrontPreviewClient
          categories={mockFnbCategories}
          chrome={previewChrome}
          config={initialConfig}
          products={[mockFnbProduct]}
          tenant={tenant}
        />,
      )

      const heroBlock = container.querySelector('[data-preview-block-id="sec-hero"]') as HTMLElement
      expect(heroBlock).not.toBeNull()
      heroBlock.click()

      await expect
        .poll(
          () => container.querySelector('[data-slot="preview-block-selection-pill"]')?.textContent,
        )
        .toBe('Hero banner')

      expect(postMessageSpy).toHaveBeenCalledWith(
        {
          type: MERACIK_PREVIEW_SELECT_BLOCK,
          payload: { blockId: 'sec-hero' },
        },
        window.location.origin,
      )
    } finally {
      postMessageSpy.mockRestore()
    }
  })
  it('ignores empty-origin, null-origin, wildcard-origin, cross-origin, and mismatched-source postMessage events while accepting trusted parent messages', async () => {
    const { container } = await render(
      <StorefrontPreviewClient
        categories={mockFnbCategories}
        chrome={previewChrome}
        config={initialConfig}
        products={[mockFnbProduct]}
        tenant={tenant}
      />,
    )

    await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()

    const decoyIframe = document.createElement('iframe')
    document.body.appendChild(decoyIframe)

    try {
      const maliciousBlocks: StorefrontBlock[] = [
        {
          id: 'sec-hero',
          type: 'hero',
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
          content: {
            subtitle: 'Should Never Render',
            title: 'Injected Untrusted Hero Title',
          },
        },
      ]

      const untrustedEvents: Array<{ origin: string; source: MessageEventSource | null }> = [
        { origin: '', source: window.parent },
        { origin: 'null', source: window.parent },
        { origin: '*', source: window.parent },
        { origin: 'https://evil.example', source: window.parent },
        { origin: window.location.origin, source: null },
        { origin: window.location.origin, source: window },
        { origin: window.location.origin, source: decoyIframe.contentWindow },
      ]

      for (const { origin, source } of untrustedEvents) {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin,
            source,
            data: {
              type: MERACIK_PREVIEW_UPDATE,
              payload: { blocks: maliciousBlocks },
            },
          }),
        )
        window.dispatchEvent(
          new MessageEvent('message', {
            origin,
            source,
            data: {
              type: MERACIK_PREVIEW_SELECT_BLOCK,
              payload: { blockId: 'sec-hero' },
            },
          }),
        )
      }
      await flushFrame()

      await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()
      await expect.element(page.getByText('Injected Untrusted Hero Title')).not.toBeInTheDocument()
      expect(container.querySelector('[data-slot="preview-block-selection-pill"]')).toBeNull()
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: window.parent,
          data: {
            type: MERACIK_PREVIEW_UPDATE,
            payload: {
              blocks: [
                {
                  id: 'sec-hero',
                  type: 'hero',
                  isVisible: true,
                  region: 'sections',
                  sortOrder: 1,
                  content: {
                    subtitle: 'Synced From Parent',
                    title: 'Trusted Parent Hero Title',
                  },
                },
              ],
            },
          },
        }),
      )

      await expect.element(page.getByText('Trusted Parent Hero Title')).toBeVisible()
    } finally {
      decoyIframe.remove()
    }
  })

  it('rejects same-origin postMessage when rendered in a top-level tab outside an iframe', async () => {
    const originalSelfDescriptor = Object.getOwnPropertyDescriptor(window, 'self')
    const originalParentDescriptor = Object.getOwnPropertyDescriptor(window, 'parent')
    Object.defineProperty(window, 'self', { configurable: true, value: window.top })
    Object.defineProperty(window, 'parent', { configurable: true, value: window.top })

    try {
      const { container } = await render(
        <StorefrontPreviewClient
          categories={mockFnbCategories}
          chrome={previewChrome}
          config={initialConfig}
          products={[mockFnbProduct]}
          tenant={tenant}
        />,
      )

      await expect
        .element(
          page.getByText('Storefront preview is intended to be viewed within the editor canvas.'),
        )
        .toBeVisible()
      await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()

      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: window.parent,
          data: {
            type: MERACIK_PREVIEW_UPDATE,
            payload: {
              blocks: [
                {
                  id: 'sec-hero',
                  type: 'hero',
                  isVisible: true,
                  region: 'sections',
                  sortOrder: 1,
                  content: {
                    subtitle: 'Should Be Rejected',
                    title: 'Standalone Tab Injected Title',
                  },
                },
              ],
            },
          },
        }),
      )
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: window.parent,
          data: {
            type: MERACIK_PREVIEW_SELECT_BLOCK,
            payload: { blockId: 'sec-hero' },
          },
        }),
      )

      await flushFrame()

      await expect.element(page.getByText('Initial Draft Hero Title')).toBeVisible()
      await expect.element(page.getByText('Standalone Tab Injected Title')).not.toBeInTheDocument()
      expect(container.querySelector('[data-slot="preview-block-selection-pill"]')).toBeNull()
    } finally {
      if (originalSelfDescriptor) {
        Object.defineProperty(window, 'self', originalSelfDescriptor)
      }
      if (originalParentDescriptor) {
        Object.defineProperty(window, 'parent', originalParentDescriptor)
      }
    }
  })
})
