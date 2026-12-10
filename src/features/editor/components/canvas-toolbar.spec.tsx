import type { ReactNode } from 'react'

import type { Tenant } from '@/db/schema/auth'
import type { StorefrontConfig } from '@/db/schema/storefront'
import type { StorefrontBlock } from '@/features/storefront'

import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { Toaster } from '@/components/ui/toast'
import { ROAST_CRAFT_MANIFEST, UPCOMING_THEMES } from '@/features/storefront'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { publishStorefrontDraftAction, saveStorefrontDraftAction } from '../actions'
import { StorefrontEditor } from './index'

import '@/styles/globals.css'

const mockRouterPush = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockRouterPush,
    refresh: vi.fn(),
    replace: vi.fn(),
  }),
}))

vi.mock('../actions', () => ({
  discardStorefrontDraftAction: vi.fn(),
  publishStorefrontDraftAction: vi.fn(),
  saveStorefrontDraftAction: vi.fn(),
}))

const mockTenant: Tenant = {
  id: 'tenant-canvas-test',
  name: 'Kopi Artisan Senopati',
  address: 'Jl. Senopati No. 12',
  businessType: 'fnb',
  category: 'Cafe & Coffee Shop',
  city: 'Jakarta Selatan',
  createdAt: new Date(),
  customDomain: null,
  defaultLocale: 'id',
  domainActiveUntil: null,
  googleMapsUrl: null,
  googlePlaceId: null,
  googlePlaceTypes: null,
  logo: null,
  metadata: null,
  operatingHours: {},
  packageTier: null,
  phone: '081234567890',
  siteActiveUntil: null,
  slug: 'kopi-artisan-senopati',
  status: 'draft',
  timeZone: 'Asia/Jakarta',
  transactionIntent: 'direct_order',
  updatedAt: new Date(),
}

const mockBlocks: StorefrontBlock[] = [
  {
    id: 'blk-header-nav',
    type: 'header_nav',
    content: { showSearch: true, showTray: true },
    isVisible: true,
    region: 'header',
    sortOrder: 1,
  },
  {
    id: 'sec-hero',
    type: 'hero',
    isVisible: true,
    region: 'sections',
    sortOrder: 1,
    content: {
      subtitle: 'Secangkir Cerita di Setiap Seduhan',
      title: 'Kopi Artisan Terbaik',
    },
  },
]

const mockInitialConfig: StorefrontConfig = {
  id: 'cfg-canvas-1',
  blocks: mockBlocks,
  organizationId: mockTenant.id,
  status: 'draft',
  updatedAt: new Date(),
  theme: {
    fontFamily: 'font-sans',
    layoutId: 'roast-craft',
    themeColor: '#C6936B',
  },
}

function renderEditor(ui: ReactNode, locale: 'en' | 'id' = 'en') {
  const messages = getTestMessagesForLocale(locale)
  return render(ui, {
    wrapper: ({ children }) => (
      <NextIntlClientProvider
        locale={locale}
        messages={{ editor: messages.editor }}
        timeZone="Asia/Jakarta"
      >
        <Toaster
          closeLabel={messages.common.toast.closeLabel}
          viewportLabel={messages.common.toast.viewportLabel}
        >
          {children}
        </Toaster>
      </NextIntlClientProvider>
    ),
  })
}

describe('StorefrontEditor Toolbar and Canvas (Ticket #142)', () => {
  it('defaults to Desktop (100%) with a 2-option viewport switcher and no Tablet option', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Canvas />
      </StorefrontEditor.Root>,
    )

    const deviceFrame = page.getByTestId('canvas-device-frame')
    await expect.element(deviceFrame).toBeInTheDocument()
    await expect.element(deviceFrame).toHaveAttribute('data-viewport', 'desktop')
    await expect.element(deviceFrame).toHaveClass(/max-w-full/)

    const desktopBtn = page.getByRole('button', { name: 'Desktop (100%)' })
    await expect.element(desktopBtn).toBeInTheDocument()
    await expect.element(desktopBtn).toHaveAttribute('aria-pressed', 'true')

    const mobileBtn = page.getByRole('button', { name: 'Mobile (375px)' })
    await expect.element(mobileBtn).toBeInTheDocument()
    await expect.element(mobileBtn).toHaveAttribute('aria-pressed', 'false')

    await expect.element(page.getByRole('button', { name: /tablet/i })).not.toBeInTheDocument()

    const viewportLabel = page.getByTestId('canvas-viewport-label')
    await expect.element(viewportLabel).toHaveTextContent('Desktop (100%)')
  })

  it('switches between Desktop (100%) and Mobile (375px) via viewport toggle', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Canvas />
      </StorefrontEditor.Root>,
    )

    const deviceFrame = page.getByTestId('canvas-device-frame')
    const desktopBtn = page.getByRole('button', { name: 'Desktop (100%)' })
    const mobileBtn = page.getByRole('button', { name: 'Mobile (375px)' })
    const viewportLabel = page.getByTestId('canvas-viewport-label')

    await mobileBtn.click()
    await expect.element(mobileBtn).toHaveAttribute('aria-pressed', 'true')
    await expect.element(desktopBtn).toHaveAttribute('aria-pressed', 'false')
    await expect.element(deviceFrame).toHaveAttribute('data-viewport', 'mobile')
    await expect.element(deviceFrame).toHaveClass(/max-w-\[375px\]/)
    await expect.element(viewportLabel).toHaveTextContent('Mobile (375px)')

    await desktopBtn.click()
    await expect.element(desktopBtn).toHaveAttribute('aria-pressed', 'true')
    await expect.element(mobileBtn).toHaveAttribute('aria-pressed', 'false')
    await expect.element(deviceFrame).toHaveAttribute('data-viewport', 'desktop')
    await expect.element(deviceFrame).toHaveClass(/max-w-full/)
    await expect.element(viewportLabel).toHaveTextContent('Desktop (100%)')
  })

  it('supports 2-option arrow-key navigation between Desktop and Mobile buttons', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Canvas />
      </StorefrontEditor.Root>,
    )

    const deviceFrame = page.getByTestId('canvas-device-frame')
    const desktopBtn = page.getByRole('button', { name: 'Desktop (100%)' })
    const mobileBtn = page.getByRole('button', { name: 'Mobile (375px)' })

    await expect.element(desktopBtn).toBeInTheDocument()
    const desktopEl = desktopBtn.element() as HTMLButtonElement
    desktopEl.focus()

    desktopEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await expect.element(mobileBtn).toHaveAttribute('aria-pressed', 'true')
    await expect.element(deviceFrame).toHaveAttribute('data-viewport', 'mobile')

    const mobileEl = mobileBtn.element() as HTMLButtonElement
    mobileEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await expect.element(desktopBtn).toHaveAttribute('aria-pressed', 'true')
    await expect.element(deviceFrame).toHaveAttribute('data-viewport', 'desktop')
  })

  it('scales and centers preview iframe container properly without layout overflow', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Canvas />
      </StorefrontEditor.Root>,
    )

    const canvasMain = page.getByRole('main', { name: /preview canvas/i })
    await expect.element(canvasMain).toBeInTheDocument()
    await expect.element(canvasMain).toHaveClass(/items-center/)
    await expect.element(canvasMain).toHaveClass(/justify-center/)
    await expect.element(canvasMain).toHaveClass(/overflow-auto/)

    const deviceFrame = page.getByTestId('canvas-device-frame')
    await expect.element(deviceFrame).toHaveClass(/m-auto/)
    await expect.element(deviceFrame).toHaveClass(/rounded-xl/)
    await expect.element(deviceFrame).toHaveClass(/border/)
    await expect.element(deviceFrame).toHaveClass(/shadow-sm/)

    const iframeLocator = page.getByTitle('Storefront Preview')
    await expect.element(iframeLocator).toBeInTheDocument()
    const iframe = iframeLocator.element() as HTMLIFrameElement
    expect(iframe.src).toContain(`/preview/${mockTenant.slug}`)
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-forms')
  })

  it('renders Exit link (/dashboard), tenant context (/), Draft pill, and Undo/Redo controls', async () => {
    const { rerender } = await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    const exitLink = page.getByRole('link', { name: /^exit$/i })
    await expect.element(exitLink).toBeVisible()
    expect(exitLink.element().getAttribute('href')).toBe('/dashboard')

    await expect.element(page.getByText('Kopi Artisan Senopati')).toBeVisible()
    await expect.element(page.getByTestId('toolbar-page-context')).toHaveTextContent('/')
    await expect.element(page.getByTestId('draft-status-pill')).toHaveTextContent('Draft')

    const undoBtn = page.getByRole('button', { name: /^undo$/i })
    const redoBtn = page.getByRole('button', { name: /^redo$/i })
    await expect.element(undoBtn).toBeDisabled()
    await expect.element(redoBtn).toBeDisabled()

    await expect.element(page.getByRole('button', { name: /discard changes/i })).toBeEnabled()
    await expect.element(page.getByRole('button', { name: /publish/i })).toBeEnabled()

    // Published tenant with no uncommitted edits hides Draft pill
    const publishedTenant: Tenant = { ...mockTenant, status: 'published' }
    await rerender(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={publishedTenant}>
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )
    await expect.element(page.getByTestId('draft-status-pill')).not.toBeInTheDocument()
  })

  it('opens Theme Switcher showing Roast Craft active, 7 Soon disabled cards, search filter, and zero Business category dropdown', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    const themeTrigger = page.getByRole('button', { name: /theme:\s*roast craft/i })
    await expect.element(themeTrigger).toBeVisible()
    await themeTrigger.click()

    await expect
      .element(page.getByRole('heading', { name: /switch storefront theme/i }))
      .toBeVisible()

    // Active Roast Craft card
    const roastCraftCard = page.getByRole('button', {
      name: new RegExp(ROAST_CRAFT_MANIFEST.name, 'i'),
    })
    await expect.element(roastCraftCard).toBeEnabled()
    await expect.element(roastCraftCard).toHaveAttribute('aria-pressed', 'true')
    await expect.element(page.getByText('Active', { exact: true })).toBeVisible()

    // All 7 UPCOMING_THEMES badged Soon and disabled
    expect(UPCOMING_THEMES).toHaveLength(7)
    for (const upcoming of UPCOMING_THEMES) {
      const card = page.getByRole('button', { name: new RegExp(upcoming.name, 'i') })
      await expect.element(card).toBeVisible()
      await expect.element(card).toBeDisabled()
    }
    const soonBadges = page.getByText('Soon', { exact: true }).elements()
    expect(soonBadges).toHaveLength(7)

    // No Business category dropdown
    await expect.element(page.getByText(/business category/i)).not.toBeInTheDocument()
    await expect.element(page.getByRole('combobox')).not.toBeInTheDocument()

    // Search filter narrows cards cleanly
    const searchInput = page.getByPlaceholder('Search themes...')
    await expect.element(searchInput).toBeVisible()
    await searchInput.fill('Botanical')

    await expect.element(page.getByRole('button', { name: /botanical brew/i })).toBeVisible()
    await expect.element(page.getByRole('button', { name: /roast craft/i })).not.toBeInTheDocument()
    await expect
      .element(page.getByRole('button', { name: /mono minimal/i }))
      .not.toBeInTheDocument()
  })

  it('renders localized Platform UI labels when locale is Indonesian', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Canvas />
      </StorefrontEditor.Root>,
      'id',
    )

    await expect.element(page.getByRole('link', { name: /^keluar$/i })).toBeVisible()
    await expect.element(page.getByTestId('draft-status-pill')).toHaveTextContent('Draf')
    await expect.element(page.getByRole('button', { name: 'Seluler (375px)' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: /^urungkan$/i })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: /^ulangi$/i })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: /buang perubahan/i })).toBeEnabled()
    await expect.element(page.getByRole('button', { name: /publikasikan/i })).toBeEnabled()

    await page.getByRole('button', { name: /tema:\s*roast craft/i }).click()
    await expect.element(page.getByPlaceholder('Cari tema...')).toBeVisible()
    await expect.element(page.getByText('Aktif', { exact: true })).toBeVisible()
    expect(page.getByText('Segera', { exact: true }).elements()).toHaveLength(7)
  })

  it('saves draft without publishing and navigates to /onboarding/publish when unpaid draft merchant clicks Publish', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockRouterPush.mockReset()
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })

    renderEditor(
      <StorefrontEditor.Root
        initialConfig={mockInitialConfig}
        initialHasDraftChanges={true}
        tenant={mockTenant}
      >
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    await page.getByRole('button', { name: /publish/i }).click()

    expect(mockSave).toHaveBeenCalledTimes(1)
    expect(mockPublish).not.toHaveBeenCalled()
    expect(mockRouterPush).toHaveBeenCalledTimes(1)
    expect(mockRouterPush).toHaveBeenCalledWith('/onboarding/publish')
    await expect.element(page.getByTestId('draft-status-pill')).toBeVisible()
    await expect
      .element(page.getByText('Storefront published successfully'))
      .not.toBeInTheDocument()
  })

  it('stays in editor and shows inline alert when draft save fails on unpaid Publish click', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockRouterPush.mockReset()
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ serverError: 'Failed to save draft before checkout' })

    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    await page.getByRole('button', { name: /publish/i }).click()

    expect(mockSave).toHaveBeenCalledTimes(1)
    expect(mockPublish).not.toHaveBeenCalled()
    expect(mockRouterPush).not.toHaveBeenCalled()
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('Failed to save draft before checkout')
  })

  it('publishes immediately with confirmation toast and no redirect when paid merchant clicks Publish', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockRouterPush.mockReset()
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: { ...mockInitialConfig, status: 'published' } })

    const paidTenant: Tenant = {
      ...mockTenant,
      packageTier: 'pro_basic',
      status: 'published',
    }

    renderEditor(
      <StorefrontEditor.Root
        initialConfig={mockInitialConfig}
        initialHasDraftChanges={true}
        tenant={paidTenant}
      >
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    await page.getByRole('button', { name: /publish/i }).click()

    expect(mockSave).toHaveBeenCalledTimes(1)
    expect(mockPublish).toHaveBeenCalledTimes(1)
    expect(mockRouterPush).not.toHaveBeenCalled()
    await expect.element(page.getByTestId('draft-status-pill')).not.toBeInTheDocument()
    const toastViewport = page.getByRole('region', {
      name: getTestMessagesForLocale('en').common.toast.viewportLabel,
    })
    await expect.element(toastViewport.getByText('Storefront published successfully')).toBeVisible()
  })
})
