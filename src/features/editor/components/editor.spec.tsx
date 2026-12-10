import type { ReactNode } from 'react'

import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontBlock, StorefrontConfig } from '@/db/schema/storefront'

import { NextIntlClientProvider } from 'next-intl'
import { Activity, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { useShallow } from 'zustand/react/shallow'

import { Toaster } from '@/components/ui/toast'
import {
  MERACIK_PREVIEW_SELECT_BLOCK,
  MERACIK_PREVIEW_UPDATE,
  ROAST_CRAFT_MANIFEST,
  StorefrontConfigSchema,
} from '@/features/storefront'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import {
  discardStorefrontDraftAction,
  publishStorefrontDraftAction,
  saveStorefrontDraftAction,
} from '../actions'
import {
  StorefrontEditor,
  useEditorHistoryStatus,
  useEditorSaveStatus,
  useEditorStore,
  useEditorViewport,
  useSelectedBlock,
} from './index'

import '@/styles/globals.css'

function renderEditor(ui: ReactNode, locale: 'en' | 'id' = 'en') {
  const messages = getTestMessagesForLocale(locale)
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ editor: messages.editor }}
      timeZone="Asia/Jakarta"
    >
      <Toaster
        closeLabel={messages.common.toast.closeLabel}
        viewportLabel={messages.common.toast.viewportLabel}
      >
        {ui}
      </Toaster>
    </NextIntlClientProvider>,
  )
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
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
  id: 'tenant-test-123',
  name: 'Kopi Artisan Senopati',
  address: 'Jl. Senopati No. 12',
  businessType: null,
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
    isVisible: true,
    region: 'header',
    sortOrder: 1,
    content: {
      showSearch: true,
      showTray: true,
    },
  },
  {
    id: 'sec-hero',
    type: 'hero',
    isVisible: true,
    region: 'sections',
    sortOrder: 1,
    content: {
      subtitle: 'Belanja mudah dan cepat',
      title: 'Kopi Artisan Terbaik',
    },
  },
  {
    id: 'sec-catalog',
    type: 'catalog_grid',
    isVisible: true,
    region: 'sections',
    sortOrder: 2,
    content: {
      title: 'Katalog Menu Kami',
    },
  },
  {
    id: 'sec-reviews',
    type: 'reviews',
    isVisible: true,
    region: 'sections',
    sortOrder: 3,
    content: {
      title: 'Ulasan Pelanggan',
    },
  },
]

const mockInitialConfig: StorefrontConfig = {
  id: 'cfg-editor-1',
  blocks: mockBlocks,
  organizationId: mockTenant.id,
  status: 'draft',
  updatedAt: new Date(),
  theme: {
    fontFamily: 'font-sans',
    layoutId: 'modern',
    themeColor: '#000000',
  },
}

const mockCategories: Category[] = [
  {
    id: 'cat-coffee',
    name: 'Signature Coffee',
    archivedAt: null,
    organizationId: mockTenant.id,
    slug: 'signature-coffee',
    sortOrder: 1,
  },
  {
    id: 'cat-pastry',
    name: 'Artisan Pastry',
    archivedAt: null,
    organizationId: mockTenant.id,
    slug: 'artisan-pastry',
    sortOrder: 2,
  },
]

describe('StorefrontEditor compound components and context', () => {
  it('renders compound component tree and provides context via React 19 use()', async () => {
    function ContextProbe() {
      const { activeViewport } = useEditorViewport()
      const { saveStatus } = useEditorSaveStatus()
      const { blocks, selectedBlockId, tenant, updatedAt } = useEditorStore(
        useShallow(state => ({
          blocks: state.blocks,
          selectedBlockId: state.selectedBlockId,
          tenant: state.tenant,
          updatedAt: state.updatedAt,
        })),
      )
      return (
        <div data-testid="context-probe">
          <span data-testid="probe-slug">{tenant.slug}</span>
          <span data-testid="probe-viewport">{activeViewport}</span>
          <span data-testid="probe-status">{saveStatus}</span>
          <span data-testid="probe-selected">{selectedBlockId}</span>
          <span data-testid="probe-sections-count">{blocks.length}</span>
          <span data-testid="probe-draft-updated-is-date">{String(updatedAt instanceof Date)}</span>
          <span data-testid="probe-tenant-created-is-date">
            {String(tenant.createdAt instanceof Date)}
          </span>
        </div>
      )
    }

    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <ContextProbe />
        <StorefrontEditor.Toolbar />
        <div className="flex">
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Canvas />
          <StorefrontEditor.Inspector />
        </div>
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByTestId('probe-slug')).toHaveTextContent('kopi-artisan-senopati')
    await expect.element(page.getByTestId('probe-viewport')).toHaveTextContent('desktop')
    await expect.element(page.getByTestId('probe-status')).toHaveTextContent('saved')
    await expect.element(page.getByTestId('probe-selected')).toHaveTextContent('sec-hero')
    await expect.element(page.getByTestId('probe-sections-count')).toHaveTextContent('4')
    await expect.element(page.getByTestId('probe-draft-updated-is-date')).toHaveTextContent('true')
    await expect.element(page.getByTestId('probe-tenant-created-is-date')).toHaveTextContent('true')

    // Toolbar elements
    await expect.element(page.getByRole('button', { name: /desktop/i })).toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: /mobile/i })).toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: /publish/i })).toBeInTheDocument()

    // Sidebar 3 regions and block items
    await expect.element(page.getByTestId('sidebar-region-header')).toBeInTheDocument()
    await expect.element(page.getByTestId('sidebar-region-sections')).toBeInTheDocument()
    await expect.element(page.getByTestId('sidebar-region-footer')).toBeInTheDocument()
    await expect.element(page.getByText('Header nav')).toBeInTheDocument()
    await expect
      .element(page.getByTestId('region-list-sections').getByText('Hero banner'))
      .toBeInTheDocument()
    await expect.element(page.getByText('Catalog grid')).toBeInTheDocument()
    await expect.element(page.getByText('Reviews')).toBeInTheDocument()
    // Canvas iframe
    const iframe = page.getByTitle('Storefront Preview').element() as HTMLIFrameElement
    expect(iframe).toBeInTheDocument()
    expect(iframe.src).toContain('/preview/kopi-artisan-senopati')
  })

  it('reorders sections in Sidebar updating sortOrder sequentially', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: mockInitialConfig })

    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Sidebar />
      </StorefrontEditor.Root>,
    )

    // Move first section (Hero banner) down
    const moveHeroDownBtn = page.getByRole('button', { name: /move hero banner down/i })
    await moveHeroDownBtn.click()

    const regionItems = Array.from(
      document.querySelectorAll('[data-testid="region-list-sections"] [data-block-id]'),
    ).map(el => el.getAttribute('data-block-id'))
    expect(regionItems).toEqual(['sec-catalog', 'sec-hero', 'sec-reviews'])
    await expect.element(page.getByRole('button', { name: /move catalog grid up/i })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: /move hero banner up/i })).toBeEnabled()

    await page.getByRole('button', { name: /publish/i }).click()
    expect(mockSave).toHaveBeenCalledTimes(1)
    const savedBlocks = mockSave.mock.calls[0]?.[0]?.blocks ?? []
    const updatedSections = savedBlocks.filter(s => s.region === 'sections')
    expect(updatedSections[0]?.id).toBe('sec-catalog')
    expect(updatedSections[0]?.sortOrder).toBe(1)
    expect(updatedSections[1]?.id).toBe('sec-hero')
    expect(updatedSections[1]?.sortOrder).toBe(2)
    expect(updatedSections[2]?.id).toBe('sec-reviews')
    expect(updatedSections[2]?.sortOrder).toBe(3)
  })

  it('toggles section visibility in Sidebar', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: mockInitialConfig })

    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Sidebar />
      </StorefrontEditor.Root>,
    )

    const toggleHeroSwitch = page.getByRole('switch', {
      name: /toggle hero banner visibility/i,
    })
    await expect.element(toggleHeroSwitch).toBeInTheDocument()
    await toggleHeroSwitch.click()
    await expect.element(toggleHeroSwitch).toHaveAttribute('aria-checked', 'false')

    await page.getByRole('button', { name: /publish/i }).click()
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        blocks: expect.arrayContaining([
          expect.objectContaining({ id: 'sec-hero', isVisible: false }),
        ]),
      }),
    )
  })
  it('selects a section and renders contextual form inputs in Inspector', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    // Initially sec-hero is selected, so Hero inputs appear
    await expect.element(page.getByLabelText(/title/i).first()).toHaveValue('Kopi Artisan Terbaik')

    // Click on Reviews in sidebar
    const reviewsBtn = page.getByRole('button', { name: /^reviews$/i })
    await reviewsBtn.click()

    // Inspector now shows reviews fields
    await expect.element(page.getByLabelText(/title/i).first()).toHaveValue('Ulasan Pelanggan')
    await expect.element(page.getByLabelText(/google maps/i)).toBeInTheDocument()
  })

  it('updates section content when editing inspector inputs', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: mockInitialConfig })

    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.fill('Kopi Susu Premium')
    await expect.element(titleInput).toHaveValue('Kopi Susu Premium')

    await page.getByRole('button', { name: /publish/i }).click()
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({
        blocks: expect.arrayContaining([
          expect.objectContaining({
            id: 'sec-hero',
            content: expect.objectContaining({ title: 'Kopi Susu Premium' }),
          }),
        ]),
      }),
    )
  })
  it('renders canvas preview iframe and dispatches MERACIK_PREVIEW_UPDATE postMessage on draft changes', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Canvas />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const iframeLocator = page.getByTitle('Storefront Preview')
    await expect.element(iframeLocator).toBeInTheDocument()
    const iframe = iframeLocator.element() as HTMLIFrameElement
    expect(iframe.src).toContain(`/preview/${mockTenant.slug}`)

    // Spy on iframe contentWindow postMessage
    const postMessageSpy = vi.fn()
    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage = postMessageSpy
    }

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.fill('Updated via Inspector')

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({ title: 'Updated via Inspector' }),
            }),
          ]),
        }),
      }),
      window.location.origin,
    )
  })

  it('switches viewports in Toolbar and applies dimensions to Canvas device container', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Canvas />
      </StorefrontEditor.Root>,
    )

    const canvasContainer = page.getByTestId('canvas-device-frame')
    // Default desktop viewport is 100%
    await expect.element(canvasContainer).toHaveClass(/max-w-full/)

    // Switch to Mobile
    const mobileBtn = page.getByRole('button', { name: /mobile/i })
    await mobileBtn.click()
    await expect.element(canvasContainer).toHaveClass(/max-w-\[375px\]/)

    // Switch back to Desktop
    const desktopBtn = page.getByRole('button', { name: /desktop/i })
    await desktopBtn.click()
    await expect.element(canvasContainer).toHaveClass(/max-w-full/)
  })

  it('triggers debounced autosave (800ms) calling saveStorefrontDraftAction on form changes', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockReset()
    mockSave.mockResolvedValue({
      data: mockInitialConfig,
    })

    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    expect(mockSave).not.toHaveBeenCalled()

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.click()
    await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}')

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      await userEvent.keyboard('Kopi Susu Mantap')
      await vi.advanceTimersByTimeAsync(799)
      expect(mockSave).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(mockSave).toHaveBeenCalledTimes(1)
      expect(mockSave).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: mockInitialConfig.theme,
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({ title: 'Kopi Susu Mantap' }),
            }),
          ]),
        }),
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('reflects saving during save and saved once persisted in the status badge', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const mockSave = vi.mocked(saveStorefrontDraftAction)
      mockSave.mockReset()

      const { promise: savePromise, resolve: resolveSave } = Promise.withResolvers<{
        data: StorefrontConfig
      }>()
      mockSave.mockReturnValue(savePromise)

      await renderEditor(
        <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
          <StorefrontEditor.Toolbar />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>,
      )

      await expect.element(page.getByText('Saved')).toBeInTheDocument()

      const titleInput = page.getByLabelText(/title/i).first()
      await titleInput.fill('Kopi Tubruk')

      await vi.advanceTimersByTimeAsync(800)
      await expect.element(page.getByText('Saving...')).toBeInTheDocument()

      resolveSave({ data: mockInitialConfig })

      await expect.element(page.getByText('Saved')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('reflects error state with destructive badge and icon on save failure', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const mockSave = vi.mocked(saveStorefrontDraftAction)
      mockSave.mockReset()
      mockSave.mockResolvedValue({
        serverError: 'Database connection failed',
      })

      await renderEditor(
        <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
          <StorefrontEditor.Toolbar />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>,
      )

      const titleInput = page.getByLabelText(/title/i).first()
      await titleInput.fill('Failed Save Test')

      await vi.advanceTimersByTimeAsync(800)

      const errorBadge = page.getByText('Save error')
      await expect.element(errorBadge).toBeInTheDocument()
      const errorBadgeEl = page.getByTestId('save-status-error')
      await expect.element(errorBadgeEl).toBeInTheDocument()
      await expect.element(errorBadgeEl).toHaveAttribute('data-tone', 'danger')
    } finally {
      vi.useRealTimers()
    }
  })

  it('invokes publishStorefrontDraftAction in a transition and displays success notification upon completion', async () => {
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockPublish.mockReset()

    const { promise: publishPromise, resolve: resolvePublish } = Promise.withResolvers<{
      data: StorefrontConfig
    }>()
    mockPublish.mockReturnValue(publishPromise)
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockResolvedValue({
      data: mockInitialConfig,
    })

    const paidTenant: Tenant = { ...mockTenant, packageTier: 'pro_basic', status: 'published' }

    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={paidTenant}>
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    const publishBtn = page.getByRole('button', { name: /publish/i })
    await expect.element(publishBtn).toBeInTheDocument()
    await expect.element(publishBtn).toBeEnabled()

    await publishBtn.click()

    expect(mockPublish).toHaveBeenCalledTimes(1)
    expect(mockPublish).toHaveBeenCalledWith()

    await expect.element(publishBtn).toBeDisabled()

    resolvePublish({ data: mockInitialConfig })

    expect(document.querySelector('[data-slot="publish-toast"]')).toBeNull()
    const toastViewport = page.getByRole('region', {
      name: getTestMessagesForLocale('en').common.toast.viewportLabel,
    })
    await expect.element(toastViewport).toBeInTheDocument()
    await expect.element(toastViewport.getByText('Storefront published successfully')).toBeVisible()

    const toastEl = document.querySelector('[data-slot="toast"]')
    expect(toastEl).not.toBeNull()
    expect(toastEl?.className).toContain('bg-raised')
    expect(toastEl?.className).toContain('text-body')
    expect(toastEl?.className).toContain('border-subtle')
    expect(toastEl?.className).toContain('shadow-floating')
    expect(toastEl?.className).not.toContain('dark:')

    await page
      .getByRole('button', { name: getTestMessagesForLocale('en').common.toast.closeLabel })
      .click()
    await expect
      .element(page.getByText('Storefront published successfully'))
      .not.toBeInTheDocument()
  })

  it('displays error notification when publishStorefrontDraftAction fails or save fails with validationErrors', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({
      data: mockInitialConfig,
    })
    mockPublish.mockResolvedValue({
      serverError: 'Network connection lost during publish',
    })

    const paidTenant: Tenant = { ...mockTenant, packageTier: 'pro_basic', status: 'published' }

    const { rerender } = await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={paidTenant}>
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    const publishBtn = page.getByRole('button', { name: /publish/i })
    await publishBtn.click()

    const alert = page.getByRole('alert')
    await expect.element(alert).toBeInTheDocument()
    await expect.element(alert).toHaveTextContent('Network connection lost during publish')

    // Validation error from save before publish surfaces in alert
    mockSave.mockResolvedValueOnce({
      validationErrors: {
        formErrors: [],
        fieldErrors: {
          blocks: ['Invalid storefront block'],
        },
      },
    })
    await publishBtn.click()
    await expect.element(page.getByRole('alert')).toHaveTextContent('Invalid storefront block')

    // Localized Indonesian fallback and publish notification when locale="id"
    mockSave.mockResolvedValueOnce({ data: mockInitialConfig })
    mockPublish.mockResolvedValueOnce({ data: mockInitialConfig })
    const idMessages = getTestMessagesForLocale('id')
    await rerender(
      <NextIntlClientProvider
        locale="id"
        messages={{ editor: idMessages.editor }}
        timeZone="Asia/Jakarta"
      >
        <Toaster
          closeLabel={idMessages.common.toast.closeLabel}
          viewportLabel={idMessages.common.toast.viewportLabel}
        >
          <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={paidTenant}>
            <StorefrontEditor.Toolbar />
          </StorefrontEditor.Root>
        </Toaster>
      </NextIntlClientProvider>,
    )
    await page.getByRole('button', { name: /publikasikan/i }).click()
    expect(document.querySelector('[data-slot="publish-toast"]')).toBeNull()
    const idViewport = page.getByRole('region', { name: idMessages.common.toast.viewportLabel })
    await expect
      .element(idViewport.getByText('Perubahan etalase berhasil dipublikasikan.'))
      .toBeVisible()
    await page.getByRole('button', { name: idMessages.common.toast.closeLabel }).click()
  })

  it('disables custom CTA label inputs across hero, announcement_bar, and whatsapp_button on Instan and enables on Trial showcase and Pro Basic', async () => {
    const ctaBlocks = [
      {
        id: 'blk-ann',
        type: 'announcement_bar' as const,
        content: { linkHref: '#catalog', text: 'Promo' },
        isVisible: true,
        region: 'header' as const,
        sortOrder: 1,
      },
      {
        id: 'sec-hero',
        type: 'hero' as const,
        content: { title: 'Hero Title' },
        isVisible: true,
        region: 'sections' as const,
        sortOrder: 1,
      },
      {
        id: 'blk-wa',
        type: 'whatsapp_button' as const,
        content: { prefillMessage: 'Halo' },
        isVisible: true,
        region: 'footer' as const,
        sortOrder: 1,
      },
    ]
    const ctaConfig: StorefrontConfig = {
      ...mockInitialConfig,
      blocks: ctaBlocks,
    }

    const { rerender } = await renderEditor(
      <StorefrontEditor.Root initialConfig={ctaConfig} tenant={mockTenant}>
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    // Trial is a showcase of every feature: custom CTA labels are editable
    await expect.element(page.getByLabelText(/primary button text/i)).toBeEnabled()
    await expect.element(page.getByLabelText(/secondary button text/i)).toBeEnabled()
    await expect
      .element(page.getByRole('link', { name: 'Available on Pro Basic & above' }))
      .not.toBeInTheDocument()

    const starterTenant: Tenant = {
      ...mockTenant,
      packageTier: 'instan',
      status: 'published',
    }
    await rerender(
      <NextIntlClientProvider
        locale="en"
        messages={{ editor: getTestMessagesForLocale('en').editor }}
        timeZone="Asia/Jakarta"
      >
        <StorefrontEditor.Root initialConfig={ctaConfig} tenant={starterTenant}>
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>
      </NextIntlClientProvider>,
    )

    await page.getByRole('button', { name: /^hero banner$/i }).click()
    await expect.element(page.getByLabelText(/primary button text/i)).toBeDisabled()
    await expect.element(page.getByLabelText(/secondary button text/i)).toBeDisabled()
    const upgradeLink = page.getByRole('link', { name: 'Available on Pro Basic & above' })
    await expect.element(upgradeLink).toBeVisible()
    expect(upgradeLink.element().getAttribute('href')).toBe('/dashboard/settings?tab=billing')

    await page.getByRole('button', { name: /^announcement bar$/i }).click()
    await expect.element(page.getByLabelText(/link label/i)).toBeDisabled()

    await page.getByRole('button', { name: /^whatsapp button$/i }).click()
    await expect.element(page.getByLabelText(/button label/i)).toBeDisabled()
    await page.getByRole('button', { name: /^hero banner$/i }).click()

    const growthTenant: Tenant = {
      ...mockTenant,
      packageTier: 'pro_basic',
      status: 'published',
    }
    await rerender(
      <NextIntlClientProvider
        locale="en"
        messages={{ editor: getTestMessagesForLocale('en').editor }}
        timeZone="Asia/Jakarta"
      >
        <StorefrontEditor.Root initialConfig={ctaConfig} tenant={growthTenant}>
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByLabelText(/primary button text/i)).toBeEnabled()
    await expect.element(page.getByLabelText(/secondary button text/i)).toBeEnabled()
    await expect
      .element(page.getByRole('link', { name: 'Available on Pro Basic & above' }))
      .not.toBeInTheDocument()

    await page.getByRole('button', { name: /^announcement bar$/i }).click()
    await expect.element(page.getByLabelText(/link label/i)).toBeEnabled()

    await page.getByRole('button', { name: /^whatsapp button$/i }).click()
    await expect.element(page.getByLabelText(/button label/i)).toBeEnabled()

    await rerender(
      <NextIntlClientProvider
        locale="id"
        messages={{ editor: getTestMessagesForLocale('id').editor }}
        timeZone="Asia/Jakarta"
      >
        <StorefrontEditor.Root initialConfig={ctaConfig} tenant={starterTenant}>
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>
      </NextIntlClientProvider>,
    )

    await expect
      .element(page.getByRole('link', { name: 'Tersedia di paket Pro Basic ke atas' }))
      .toBeVisible()
  })

  it('supports Undo/Redo via toolbar buttons and keyboard shortcuts, syncing iframe and triggering 800ms autosave', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const mockSave = vi.mocked(saveStorefrontDraftAction)
      mockSave.mockReset()
      mockSave.mockResolvedValue({ data: mockInitialConfig })

      await renderEditor(
        <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
          <StorefrontEditor.Toolbar />
          <StorefrontEditor.Canvas />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>,
      )

      const iframeLocator = page.getByTitle('Storefront Preview')
      await expect.element(iframeLocator).toBeInTheDocument()
      const iframe = iframeLocator.element() as HTMLIFrameElement
      const postMessageSpy = vi.fn()
      if (iframe.contentWindow) {
        iframe.contentWindow.postMessage = postMessageSpy
      }

      const undoBtn = page.getByRole('button', { name: /^undo$/i })
      const redoBtn = page.getByRole('button', { name: /^redo$/i })
      await expect.element(undoBtn).toBeDisabled()
      await expect.element(redoBtn).toBeDisabled()

      const titleInput = page.getByLabelText(/title/i).first()
      await titleInput.fill('Kopi Tubruk Spesial')

      await expect.element(undoBtn).toBeEnabled()
      await expect.element(redoBtn).toBeDisabled()

      // Advance past initial edit autosave so we can verify undo triggers its own 800ms autosave
      await vi.advanceTimersByTimeAsync(800)
      expect(mockSave).toHaveBeenCalledTimes(1)
      mockSave.mockClear()
      postMessageSpy.mockClear()

      // Undo via toolbar button
      await undoBtn.click()
      await expect.element(titleInput).toHaveValue('Kopi Artisan Terbaik')
      await expect.element(undoBtn).toBeDisabled()
      await expect.element(redoBtn).toBeEnabled()

      expect(postMessageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: MERACIK_PREVIEW_UPDATE,
          payload: expect.objectContaining({
            blocks: expect.arrayContaining([
              expect.objectContaining({
                id: 'sec-hero',
                content: expect.objectContaining({ title: 'Kopi Artisan Terbaik' }),
              }),
            ]),
          }),
        }),
        window.location.origin,
      )

      await vi.advanceTimersByTimeAsync(800)
      expect(mockSave).toHaveBeenCalledTimes(1)

      // Redo via toolbar button
      await redoBtn.click()
      await expect.element(titleInput).toHaveValue('Kopi Tubruk Spesial')
      await expect.element(undoBtn).toBeEnabled()
      await expect.element(redoBtn).toBeDisabled()

      // Keyboard shortcuts (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y) work outside form inputs
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true, ctrlKey: true }))
      await expect.element(titleInput).toHaveValue('Kopi Artisan Terbaik')

      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Z', bubbles: true, ctrlKey: true, shiftKey: true }),
      )
      await expect.element(titleInput).toHaveValue('Kopi Tubruk Spesial')

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true, metaKey: true }))
      await expect.element(titleInput).toHaveValue('Kopi Artisan Terbaik')

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', bubbles: true, ctrlKey: true }))
      await expect.element(titleInput).toHaveValue('Kopi Tubruk Spesial')

      // Keyboard shortcuts are ignored when target is input, textarea, select, or contentEditable
      const inputEl = titleInput.element() as HTMLInputElement
      inputEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', bubbles: true, ctrlKey: true }),
      )
      await expect.element(titleInput).toHaveValue('Kopi Tubruk Spesial')

      const textareaEl = page.getByLabelText(/description/i).element() as HTMLTextAreaElement
      textareaEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', bubbles: true, ctrlKey: true }),
      )
      await expect.element(titleInput).toHaveValue('Kopi Tubruk Spesial')

      const editableEl = document.createElement('div')
      editableEl.contentEditable = 'true'
      document.body.appendChild(editableEl)
      try {
        editableEl.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'z', bubbles: true, ctrlKey: true }),
        )
        await expect.element(titleInput).toHaveValue('Kopi Tubruk Spesial')
      } finally {
        editableEl.remove()
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('discards draft changes back to normalized published snapshot, clears pending save timer, and surfaces discard errors', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const mockSave = vi.mocked(saveStorefrontDraftAction)
      const mockDiscard = vi.mocked(discardStorefrontDraftAction)
      mockSave.mockReset()
      mockDiscard.mockReset()

      const publishedTenant: Tenant = { ...mockTenant, status: 'published' }
      const restoredConfig: StorefrontConfig = {
        ...mockInitialConfig,
        blocks: [
          {
            id: 'sec-hero',
            type: 'hero',
            isVisible: true,
            region: 'sections',
            sortOrder: 1,
            content: {
              subtitle: 'Published Subtitle',
              title: 'Published Baseline Hero',
            },
          },
        ],
      }

      const { promise: discardPromise, resolve: resolveDiscard } = Promise.withResolvers<{
        data: StorefrontConfig
      }>()
      mockDiscard.mockReturnValueOnce(discardPromise)

      await renderEditor(
        <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={publishedTenant}>
          <StorefrontEditor.Toolbar />
          <StorefrontEditor.Canvas />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>,
      )

      const iframeLocator = page.getByTitle('Storefront Preview')
      await expect.element(iframeLocator).toBeInTheDocument()
      const iframe = iframeLocator.element() as HTMLIFrameElement
      const postMessageSpy = vi.fn()
      if (iframe.contentWindow) {
        iframe.contentWindow.postMessage = postMessageSpy
      }

      // Edit Hero title (starts 800ms autosave debounce and shows Draft pill)
      const titleInput = page.getByLabelText(/title/i).first()
      await titleInput.fill('Unpublished Experiment')
      await expect.element(page.getByTestId('draft-status-pill')).toBeVisible()

      // Trigger Discard synchronously so CDP click latency cannot advance fake timers past 800ms
      const discardBtn = page.getByRole('button', { name: /discard changes/i })
      ;(discardBtn.element() as HTMLButtonElement).click()
      await expect.element(page.getByRole('button', { name: /discarding/i })).toBeDisabled()
      expect(mockDiscard).toHaveBeenCalledTimes(1)

      resolveDiscard({ data: restoredConfig })

      await expect.element(titleInput).toHaveValue('Published Baseline Hero')
      await expect.element(page.getByTestId('draft-status-pill')).not.toBeInTheDocument()
      await expect.element(page.getByRole('button', { name: /^undo$/i })).toBeDisabled()
      await expect.element(page.getByRole('button', { name: /^redo$/i })).toBeDisabled()
      expect(mockSave).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1000)
      expect(mockSave).not.toHaveBeenCalled()
      expect(postMessageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: MERACIK_PREVIEW_UPDATE,
          payload: expect.objectContaining({
            blocks: expect.arrayContaining([
              expect.objectContaining({
                id: 'sec-hero',
                content: expect.objectContaining({ title: 'Published Baseline Hero' }),
              }),
            ]),
          }),
        }),
        window.location.origin,
      )

      // Error path surfaces alert
      mockDiscard.mockResolvedValueOnce({
        serverError: 'No published configuration found to discard to',
      })
      await discardBtn.click()
      await expect
        .element(page.getByRole('alert'))
        .toHaveTextContent('No published configuration found to discard to')
    } finally {
      vi.useRealTimers()
    }
  })

  it('groups blocks into 3 collapsible regions, adds allowlisted blocks without newsletter_signup, scopes repeatable catalog_grid by category, and deletes blocks', async () => {
    await renderEditor(
      <StorefrontEditor.Root
        categories={mockCategories}
        initialConfig={mockInitialConfig}
        tenant={mockTenant}
      >
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    // Collapse and re-expand Sections region
    const sectionsToggle = page.getByRole('button', { name: /sections/i }).first()
    await sectionsToggle.click()
    await expect.element(page.getByTestId('region-list-sections')).not.toBeInTheDocument()
    await sectionsToggle.click()
    await expect.element(page.getByTestId('region-list-sections')).toBeVisible()

    // Open + Add popover for Sections region and verify allowlist excludes newsletter_signup
    await page.getByRole('button', { name: /add block to sections/i }).click()
    const sectionsPopover = page.getByTestId('add-block-popover-sections')
    await expect.element(sectionsPopover).toBeVisible()
    expect(sectionsPopover.element().textContent).not.toMatch(/newsletter/i)

    // Add a second repeatable Catalog grid
    await page.getByTestId('add-block-option-sections-catalog_grid').click()
    expect(page.getByRole('button', { name: /delete catalog grid/i }).all()).toHaveLength(2)

    // Scope the newly selected Catalog grid to Signature Coffee via Inspector
    await page.getByLabelText(/category scope/i).click()
    await page.getByRole('option', { name: 'Signature Coffee' }).click()

    await expect
      .element(page.getByTestId('region-list-sections').getByText('Signature Coffee'))
      .toBeVisible()

    // Delete the newly added block
    const deleteBtns = page.getByRole('button', { name: /delete catalog grid/i }).all()
    await deleteBtns[1]!.click()

    expect(page.getByRole('button', { name: /delete catalog grid/i }).all()).toHaveLength(1)
  })

  it('renders global Theme accent color picker and Reset to #C6936B even when no block is selected', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: mockInitialConfig })

    const emptyConfig: StorefrontConfig = {
      ...mockInitialConfig,
      blocks: [],
      theme: {
        ...mockInitialConfig.theme,
        themeColor: '#123456',
      },
    }

    await renderEditor(
      <StorefrontEditor.Root initialConfig={emptyConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByText(/select a block on the left/i)).toBeVisible()
    const hexInput = page.getByTestId('theme-accent-hex')
    await expect.element(hexInput).toHaveValue('#123456')

    await hexInput.fill('#2563EB')
    await expect.element(hexInput).toHaveValue('#2563EB')

    await page.getByRole('button', { name: /publish/i }).click()
    expect(mockSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        theme: expect.objectContaining({ themeColor: '#2563EB' }),
      }),
    )

    await page.getByTestId('reset-accent-button').click()
    await expect.element(hexInput).toHaveValue(ROAST_CRAFT_MANIFEST.defaultTokens.accent)
    await expect.element(hexInput).toHaveValue('#C6936B')

    await page.getByRole('button', { name: /publish/i }).click()
    expect(mockSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        theme: expect.objectContaining({ themeColor: '#C6936B' }),
      }),
    )
  })

  it('synchronizes MERACIK_PREVIEW_SELECT_BLOCK bidirectionally between editor and canvas iframe', async () => {
    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Canvas />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const iframe = page.getByTitle('Storefront Preview').element() as HTMLIFrameElement
    const postMessageSpy = vi.fn()
    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage = postMessageSpy
    }

    // Click Reviews in Sidebar -> emits MERACIK_PREVIEW_SELECT_BLOCK to iframe
    await page.getByRole('button', { name: /^reviews$/i }).click()
    expect(postMessageSpy).toHaveBeenCalledWith(
      {
        type: MERACIK_PREVIEW_SELECT_BLOCK,
        payload: { blockId: 'sec-reviews' },
      },
      window.location.origin,
    )

    // Inbound MERACIK_PREVIEW_SELECT_BLOCK from iframe -> switches selected block & Inspector
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: window.location.origin,
        source: iframe.contentWindow,
        data: {
          type: MERACIK_PREVIEW_SELECT_BLOCK,
          payload: { blockId: 'sec-hero' },
        },
      }),
    )

    await expect.element(page.getByLabelText(/title/i).first()).toHaveValue('Kopi Artisan Terbaik')
  })

  it('ignores empty-origin, null-origin, wildcard-origin, cross-origin, and mismatched-source MERACIK_PREVIEW_SELECT_BLOCK events', async () => {
    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Canvas />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const iframe = page.getByTitle('Storefront Preview').element() as HTMLIFrameElement
    const decoyIframe = document.createElement('iframe')
    document.body.appendChild(decoyIframe)

    try {
      // Select Reviews in Sidebar first
      await page.getByRole('button', { name: /^reviews$/i }).click()
      await expect.element(page.getByLabelText(/google maps/i)).toBeVisible()

      const untrustedEvents: Array<{ origin: string; source: MessageEventSource | null }> = [
        { origin: '', source: iframe.contentWindow },
        { origin: 'null', source: iframe.contentWindow },
        { origin: '*', source: iframe.contentWindow },
        { origin: 'https://evil.example', source: iframe.contentWindow },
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
              type: MERACIK_PREVIEW_SELECT_BLOCK,
              payload: { blockId: 'sec-hero' },
            },
          }),
        )
      }

      const flushFrame = () => {
        const { promise, resolve } = Promise.withResolvers<void>()
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        return promise
      }
      await flushFrame()

      // Selection must stay on Reviews
      await expect.element(page.getByLabelText(/google maps/i)).toBeVisible()

      // Trusted event from the preview iframe contentWindow switches selection to Hero
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: iframe.contentWindow,
          data: {
            type: MERACIK_PREVIEW_SELECT_BLOCK,
            payload: { blockId: 'sec-hero' },
          },
        }),
      )

      await expect
        .element(page.getByLabelText(/title/i).first())
        .toHaveValue('Kopi Artisan Terbaik')
    } finally {
      decoyIframe.remove()
    }
  })

  it('renders typed Inspector forms for all 11 StorefrontBlockTypes with zero ratings in reviews', async () => {
    const allElevenBlocks = ROAST_CRAFT_MANIFEST.defaultBlocks.map(block => ({
      ...block,
      content:
        block.type === 'reviews'
          ? { testimonials: [{ authorName: 'Rina', quote: 'Mantap!', roleOrSource: 'Pelanggan' }] }
          : block.content,
    }))
    const allBlocksConfig: StorefrontConfig = {
      ...mockInitialConfig,
      blocks: allElevenBlocks,
    }

    await renderEditor(
      <StorefrontEditor.Root
        categories={mockCategories}
        initialConfig={allBlocksConfig}
        tenant={{ ...mockTenant, packageTier: 'pro_basic', status: 'published' }}
      >
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await page.getByRole('button', { name: /^announcement bar$/i }).click()
    await expect.element(page.getByLabelText(/announcement text/i)).toBeVisible()

    await page.getByRole('button', { name: /^header nav$/i }).click()
    await expect.element(page.getByLabelText(/logo url/i)).toBeVisible()

    await page.getByRole('button', { name: /^hero banner$/i }).click()
    await expect.element(page.getByLabelText(/hero image url/i)).toBeVisible()

    await page.getByRole('button', { name: /^featured categories$/i }).click()
    await expect.element(page.getByLabelText(/max categories/i)).toBeVisible()

    await page.getByRole('button', { name: /^catalog grid$/i }).click()
    await expect.element(page.getByLabelText(/grid columns/i)).toBeVisible()

    await page.getByRole('button', { name: /^story$/i }).click()
    await expect.element(page.getByLabelText(/story body/i)).toBeVisible()

    await page.getByRole('button', { name: /^gallery$/i }).click()
    await expect.element(page.getByRole('button', { name: /add image/i })).toBeVisible()

    await page.getByRole('button', { name: /^operating hours$/i }).click()
    await expect.element(page.getByRole('button', { name: /add day/i })).toBeVisible()

    await page.getByRole('button', { name: /^reviews$/i }).click()
    await expect.element(page.getByRole('button', { name: /add review/i })).toBeVisible()
    expect(
      document.querySelector('[data-slot="storefront-editor-inspector"]')?.textContent ?? '',
    ).not.toMatch(/rating/i)

    await page.getByRole('button', { name: /^footer$/i }).click()
    await expect.element(page.getByLabelText(/instagram url/i)).toBeVisible()

    await page.getByRole('button', { name: /^whatsapp button$/i }).click()
    await expect.element(page.getByLabelText(/prefill message/i)).toBeVisible()
  })

  it('adds and edits operating_hours schedules with canonical weekday Select and isClosed passing StorefrontConfigSchema', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockReset()
    mockPublish.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: mockInitialConfig })

    const hoursConfig: StorefrontConfig = {
      ...mockInitialConfig,
      blocks: ROAST_CRAFT_MANIFEST.defaultBlocks,
    }

    await renderEditor(
      <StorefrontEditor.Root initialConfig={hoursConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await page.getByRole('button', { name: /^operating hours$/i }).click()
    await page.getByRole('button', { name: /add day/i }).click()

    await page.getByLabelText(/^day 1$/i).click()
    await page.getByRole('option', { name: 'Friday' }).click()
    await page.getByRole('switch', { name: /^closed 1$/i }).click()
    await expect
      .element(page.getByRole('switch', { name: /^closed 1$/i }))
      .toHaveAttribute('aria-checked', 'true')

    await page.getByRole('button', { name: /publish/i }).click()
    expect(mockSave).toHaveBeenCalledTimes(1)
    const savedPayload = mockSave.mock.calls[0]?.[0]
    const hoursBlock = savedPayload?.blocks?.find(s => s.type === 'operating_hours')
    expect(hoursBlock?.content?.schedules).toEqual([
      { close: '21:00', day: 'friday', isClosed: true, open: '08:00' },
    ])
    expect(StorefrontConfigSchema.safeParse(savedPayload).success).toBe(true)
  })
  it('preserves Draft status pill on reload via initialHasDraftChanges and clears it on publish', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: mockInitialConfig })

    const publishedTenant: Tenant = { ...mockTenant, packageTier: 'pro_basic', status: 'published' }

    await renderEditor(
      <StorefrontEditor.Root
        initialConfig={mockInitialConfig}
        initialHasDraftChanges={true}
        tenant={publishedTenant}
      >
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByTestId('draft-status-pill')).toBeVisible()
    await page.getByRole('button', { name: /publish/i }).click()
    await expect.element(page.getByTestId('draft-status-pill')).not.toBeInTheDocument()
  })

  it('preserves Draft status pill on reload via initialHasDraftChanges and clears it on discard', async () => {
    const mockDiscard = vi.mocked(discardStorefrontDraftAction)
    mockDiscard.mockResolvedValue({ data: mockInitialConfig })

    const publishedTenant: Tenant = { ...mockTenant, status: 'published' }

    await renderEditor(
      <StorefrontEditor.Root
        initialConfig={mockInitialConfig}
        initialHasDraftChanges={true}
        tenant={publishedTenant}
      >
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByTestId('draft-status-pill')).toBeVisible()
    await page.getByRole('button', { name: /discard changes/i }).click()
    await expect.element(page.getByTestId('draft-status-pill')).not.toBeInTheDocument()
  })

  it('consumes scoped NextIntlClientProvider editor messages when provided', async () => {
    await render(
      <NextIntlClientProvider
        locale="id"
        messages={{ editor: getTestMessagesForLocale('id').editor }}
        timeZone="Asia/Jakarta"
      >
        <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
          <StorefrontEditor.Toolbar />
          <StorefrontEditor.Sidebar />
        </StorefrontEditor.Root>
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByTestId('draft-status-pill')).toHaveTextContent('Draf')
    await expect.element(page.getByRole('button', { name: 'Publikasikan' })).toBeVisible()
    await expect.element(page.getByText('Blok Etalase')).toBeVisible()
  })

  it('coalesces rapid Inspector typing within 500ms into a single undo step and restores full burst on redo', async () => {
    vi.mocked(saveStorefrontDraftAction).mockResolvedValue({ data: mockInitialConfig })

    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.click()
    await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}')

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      vi.setSystemTime(new Date('2026-06-01T10:00:00Z'))
      await userEvent.keyboard('Kopi')
      await vi.advanceTimersByTimeAsync(150)
      await userEvent.keyboard(' Susu')
      await vi.advanceTimersByTimeAsync(150)
      await userEvent.keyboard(' Gula Aren')

      // All three rapid updates coalesce into one undo step
      await page.getByRole('button', { name: /^undo$/i }).click()
      await expect.element(titleInput).toHaveValue('Kopi Artisan Terbaik')
      await expect.element(page.getByRole('button', { name: /^undo$/i })).toBeDisabled()

      await page.getByRole('button', { name: /^redo$/i }).click()
      await expect.element(titleInput).toHaveValue('Kopi Susu Gula Aren')
    } finally {
      vi.useRealTimers()
    }
  })

  it('flushes pending 800ms autosave immediately when Activity hides', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const mockSave = vi.mocked(saveStorefrontDraftAction)
      mockSave.mockReset()
      mockSave.mockResolvedValue({ data: mockInitialConfig })

      function ActivityHarness() {
        const [mode, setMode] = useState<'visible' | 'hidden'>('visible')
        return (
          <>
            <button type="button" onClick={() => setMode('hidden')}>
              Hide Editor
            </button>
            <Activity mode={mode}>
              <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
                <StorefrontEditor.Inspector />
              </StorefrontEditor.Root>
            </Activity>
          </>
        )
      }

      await renderEditor(<ActivityHarness />)

      const titleInput = page.getByLabelText(/title/i).first()
      await titleInput.fill('Pending Activity Flush')
      await vi.advanceTimersByTimeAsync(200)
      expect(mockSave).not.toHaveBeenCalled()

      await page.getByRole('button', { name: 'Hide Editor' }).click()
      expect(mockSave).toHaveBeenCalledTimes(1)
      expect(mockSave).toHaveBeenCalledWith(
        expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({ title: 'Pending Activity Flush' }),
            }),
          ]),
        }),
      )

      // Advancing past 800ms must not trigger a duplicate autosave
      await vi.advanceTimersByTimeAsync(800)
      expect(mockSave).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('isolates panel subscriptions so unrelated state changes do not re-render unaffected panels', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockReset()
    const { promise: savePromise, resolve: resolveSave } = Promise.withResolvers<{
      data: StorefrontConfig
    }>()
    mockSave.mockReturnValue(savePromise)

    const renders = {
      canvas: 0,
      inspector: 0,
      sidebar: 0,
      toolbar: 0,
    }

    function CanvasSpy() {
      renders.canvas += 1
      const { activeViewport } = useEditorViewport()
      const tenantSlug = useEditorStore(state => state.tenant.slug)
      return (
        <div data-testid="canvas-spy">
          {tenantSlug}:{activeViewport}
        </div>
      )
    }

    function SidebarSpy() {
      renders.sidebar += 1
      const { layoutId, selectedBlockId, sidebarBlocks } = useEditorStore(
        useShallow(state => ({
          layoutId: state.theme.layoutId,
          selectedBlockId: state.selectedBlockId,
          sidebarBlocks: state.sidebarBlocks,
        })),
      )
      return (
        <div data-testid="sidebar-spy">
          {layoutId}:{sidebarBlocks.length}:{selectedBlockId}
        </div>
      )
    }

    function InspectorSpy() {
      renders.inspector += 1
      const block = useSelectedBlock()
      return <div data-testid="inspector-spy">{String(block?.content.title ?? '')}</div>
    }

    function ToolbarSpy() {
      renders.toolbar += 1
      const { activeViewport } = useEditorViewport()
      const { canRedo, canUndo } = useEditorHistoryStatus()
      const { saveStatus } = useEditorSaveStatus()
      return (
        <div data-testid="toolbar-spy">
          {activeViewport}:{saveStatus}:{String(canUndo)}:{String(canRedo)}
        </div>
      )
    }

    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <ToolbarSpy />
        <SidebarSpy />
        <CanvasSpy />
        <InspectorSpy />
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const baseline = { ...renders }

    // 1. Typing in Inspector updates Inspector, enables Undo once in Toolbar, and NEVER re-renders Sidebar or Canvas
    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.fill('Isolated Edit 1')
    expect(renders.inspector).toBeGreaterThan(baseline.inspector)
    expect(renders.sidebar).toBe(baseline.sidebar)
    expect(renders.canvas).toBe(baseline.canvas)

    const afterFirstEdit = { ...renders }
    await titleInput.fill('Isolated Edit 2')
    expect(renders.inspector).toBeGreaterThan(afterFirstEdit.inspector)
    expect(renders.sidebar).toBe(baseline.sidebar)
    expect(renders.canvas).toBe(baseline.canvas)
    expect(renders.toolbar).toBe(afterFirstEdit.toolbar)

    // 2. Switching viewport in Toolbar updates Canvas and Toolbar, NEVER Sidebar or Inspector
    const afterEdit = { ...renders }
    await page.getByRole('button', { name: 'Mobile (375px)' }).click()
    expect(renders.canvas).toBeGreaterThan(afterEdit.canvas)
    expect(renders.toolbar).toBeGreaterThan(afterEdit.toolbar)
    expect(renders.sidebar).toBe(afterEdit.sidebar)
    expect(renders.inspector).toBe(afterEdit.inspector)

    // 3. Updating saveStatus via 800ms autosave updates Toolbar, NEVER Canvas, Sidebar, or Inspector
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const afterViewport = { ...renders }
      await vi.advanceTimersByTimeAsync(800)
      await expect
        .element(page.getByTestId('toolbar-spy'))
        .toHaveTextContent('mobile:saving:true:false')
      expect(renders.toolbar).toBeGreaterThan(afterViewport.toolbar)
      expect(renders.canvas).toBe(afterViewport.canvas)
      expect(renders.sidebar).toBe(afterViewport.sidebar)
      expect(renders.inspector).toBe(afterViewport.inspector)

      const afterSaving = { ...renders }
      resolveSave({ data: mockInitialConfig })
      await expect
        .element(page.getByTestId('toolbar-spy'))
        .toHaveTextContent('mobile:saved:true:false')
      expect(renders.toolbar).toBeGreaterThan(afterSaving.toolbar)
      expect(renders.canvas).toBe(afterSaving.canvas)
      expect(renders.sidebar).toBe(afterSaving.sidebar)
      expect(renders.inspector).toBe(afterSaving.inspector)
    } finally {
      vi.useRealTimers()
    }
  })

  it('announces Sidebar block moves in a polite status region and retains focus across first/last region boundaries', async () => {
    vi.mocked(saveStorefrontDraftAction).mockResolvedValue({ data: mockInitialConfig })

    const view = await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Sidebar />
      </StorefrontEditor.Root>,
    )

    const statusRegion = page.getByRole('status')
    await expect.element(statusRegion).toHaveAttribute('aria-live', 'polite')

    // Moving Catalog grid (index 1 of 3) up to index 0 (first boundary) announces and hands focus to Move Catalog grid down
    await page.getByRole('button', { name: /move catalog grid up/i }).click()
    await expect
      .element(statusRegion)
      .toHaveTextContent('Moved Catalog grid to position 1 of 3 in Sections')
    await expect
      .element(page.getByRole('button', { name: /move catalog grid down/i }))
      .toHaveFocus()

    // Moving Catalog grid down to index 1 (non-boundary) keeps focus on Move Catalog grid down
    await userEvent.keyboard('{Enter}')
    await expect
      .element(statusRegion)
      .toHaveTextContent('Moved Catalog grid to position 2 of 3 in Sections')
    await expect
      .element(page.getByRole('button', { name: /move catalog grid down/i }))
      .toHaveFocus()

    // Moving Catalog grid down to index 2 (last boundary) hands focus to Move Catalog grid up
    await userEvent.keyboard('{Enter}')
    await expect
      .element(statusRegion)
      .toHaveTextContent('Moved Catalog grid to position 3 of 3 in Sections')
    await expect.element(page.getByRole('button', { name: /move catalog grid up/i })).toHaveFocus()

    await view.unmount()

    await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Sidebar />
      </StorefrontEditor.Root>,
      'id',
    )
    await page.getByRole('button', { name: /geser grid katalog ke atas/i }).click()
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Grid Katalog dipindahkan ke posisi 1 dari 3 di Bagian')
  })

  it('reorders Inspector navLinks, gallery images, and testimonials with stable focus, polite announcements, and intact undo coalescing', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })

    const inspectorConfig: StorefrontConfig = {
      ...mockInitialConfig,
      blocks: [
        {
          id: 'blk-header-nav',
          type: 'header_nav',
          isVisible: true,
          region: 'header',
          sortOrder: 1,
          content: {
            navigation: [
              { href: '#hero', label: 'Home' },
              { href: '#catalog', label: 'Menu' },
            ],
          },
        },
        {
          id: 'sec-gallery',
          type: 'gallery',
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
          content: {
            title: 'Galeri',
            images: [
              { caption: 'Barista', imageUrl: 'https://cdn.example.com/g1.jpg' },
              { caption: 'Interior', imageUrl: 'https://cdn.example.com/g2.jpg' },
            ],
          },
        },
        {
          id: 'sec-reviews',
          type: 'reviews',
          isVisible: true,
          region: 'sections',
          sortOrder: 2,
          content: {
            title: 'Ulasan',
            testimonials: [
              { authorName: 'Rina', quote: 'Enak!', roleOrSource: 'Pelanggan' },
              { authorName: 'Budi', quote: 'Mantap!', roleOrSource: 'Google' },
            ],
          },
        },
        {
          id: 'blk-footer',
          type: 'storefront_footer',
          isVisible: true,
          region: 'footer',
          sortOrder: 1,
          content: {
            navigation: [
              { href: '#story', label: 'About' },
              { href: '#hours', label: 'Hours' },
            ],
          },
        },
      ],
    }

    await renderEditor(
      <StorefrontEditor.Root initialConfig={inspectorConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const inspector = page.getByRole('complementary', { name: 'Block Inspector' })
    const inspectorStatus = inspector.getByRole('status')

    // 1. Header navLinks: check gap-3 spacing, reorder, focus retention, announcement, and undo coalescing
    await page.getByRole('button', { name: /^header nav$/i }).click()
    const moveNav1Up = inspector.getByRole('button', { name: 'Move item 1 up' })
    const moveNav1Down = inspector.getByRole('button', { name: 'Move item 1 down' })
    await expect.element(moveNav1Up).toBeDisabled()
    await expect.element(moveNav1Down).toBeEnabled()

    const upRect = (await moveNav1Up.element()).getBoundingClientRect()
    const downRect = (await moveNav1Down.element()).getBoundingClientRect()
    expect(downRect.left - upRect.right).toBeGreaterThanOrEqual(12)

    // Type rapidly in item 2 label -> coalesces into 1 undo step, then move item 2 up (first boundary)
    const secondLinkInput = inspector.getByLabelText('Label 2')
    await secondLinkInput.click()
    await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}')

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      vi.setSystemTime(new Date('2026-06-01T10:00:00Z'))
      await userEvent.keyboard('Signature')
      await vi.advanceTimersByTimeAsync(150)
      await userEvent.keyboard(' Menu')
      await expect.element(secondLinkInput).toHaveValue('Signature Menu')

      // Move item 2 up to position 1 -> hands focus to Move item 1 down, announces, and breaks coalescing
      await inspector.getByRole('button', { name: 'Move item 2 up' }).click()
      await expect
        .element(inspector.getByRole('button', { name: 'Move item 1 down' }))
        .toHaveFocus()
      await expect
        .element(inspectorStatus)
        .toHaveTextContent('Moved Navigation Links item 2 to position 1 of 2')
      await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Signature Menu')
      await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Home')

      // Rapid edit at new position within 500ms does NOT coalesce with the move
      const movedFirstLabel = inspector.getByLabelText('Label 1')
      await movedFirstLabel.click()
      await userEvent.keyboard('!')
      await expect.element(movedFirstLabel).toHaveValue('Signature Menu!')

      // Undo 1: reverts '!' while preserving reordered order
      await page.getByRole('button', { name: /^undo$/i }).click()
      await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Signature Menu')
      await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Home')

      // Undo 2: reverts move while preserving coalesced 'Signature Menu'
      await page.getByRole('button', { name: /^undo$/i }).click()
      await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Home')
      await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Signature Menu')

      // Undo 3: reverts entire coalesced typing burst 'Signature Menu' -> 'Menu'
      await page.getByRole('button', { name: /^undo$/i }).click()
      await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Menu')

      // Redo move back so final nav order is tested on publish
      await page.getByRole('button', { name: /^redo$/i }).click()
      await page.getByRole('button', { name: /^redo$/i }).click()
    } finally {
      vi.useRealTimers()
    }

    // 2. Gallery images reorder
    await page.getByRole('button', { name: /^gallery$/i }).click()
    await inspector.getByRole('button', { name: 'Move item 1 down' }).click()
    await expect.element(inspector.getByRole('button', { name: 'Move item 2 up' })).toHaveFocus()
    await expect
      .element(inspectorStatus)
      .toHaveTextContent('Moved Gallery Images item 1 to position 2 of 2')
    await expect
      .element(inspector.getByLabelText('Image URL 1'))
      .toHaveValue('https://cdn.example.com/g2.jpg')
    await expect
      .element(inspector.getByLabelText('Image URL 2'))
      .toHaveValue('https://cdn.example.com/g1.jpg')

    // 3. Reviews testimonials reorder
    await page.getByRole('button', { name: /^reviews$/i }).click()
    await inspector.getByRole('button', { name: 'Move item 2 up' }).click()
    await expect.element(inspector.getByRole('button', { name: 'Move item 1 down' })).toHaveFocus()
    await expect
      .element(inspectorStatus)
      .toHaveTextContent('Moved Testimonials item 2 to position 1 of 2')
    await expect.element(inspector.getByLabelText('Author Name 1')).toHaveValue('Budi')
    await expect.element(inspector.getByLabelText('Author Name 2')).toHaveValue('Rina')

    // 4. Footer navLinks reorder and verify saved payload stays schema-clean without synthetic IDs
    await page.getByRole('button', { name: /^footer$/i }).click()
    await inspector.getByRole('button', { name: 'Move item 1 down' }).click()
    await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Hours')
    await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('About')

    vi.mocked(publishStorefrontDraftAction).mockResolvedValueOnce({ data: inspectorConfig })
    await page.getByRole('button', { name: /publish/i }).click()
    const savedBlocks = mockSave.mock.calls.at(-1)?.[0]?.blocks ?? []
    expect(
      StorefrontConfigSchema.safeParse({ blocks: savedBlocks, theme: inspectorConfig.theme })
        .success,
    ).toBe(true)
    expect(savedBlocks.find(b => b.id === 'sec-gallery')?.content).toEqual(
      expect.objectContaining({
        images: [
          { caption: 'Interior', imageUrl: 'https://cdn.example.com/g2.jpg' },
          { caption: 'Barista', imageUrl: 'https://cdn.example.com/g1.jpg' },
        ],
      }),
    )
    expect(savedBlocks.find(b => b.id === 'sec-reviews')?.content).toEqual(
      expect.objectContaining({
        testimonials: [
          { authorName: 'Budi', quote: 'Mantap!', roleOrSource: 'Google' },
          { authorName: 'Rina', quote: 'Enak!', roleOrSource: 'Pelanggan' },
        ],
      }),
    )
  })

  it('keeps KeyedInspectorSubList DOM item identity and coalescing stable across add, move, undo, redo, and discard', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockDiscard = vi.mocked(discardStorefrontDraftAction)
    mockSave.mockReset()
    mockDiscard.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig })

    const inspectorConfig: StorefrontConfig = {
      ...mockInitialConfig,
      blocks: [
        {
          id: 'blk-header-nav',
          type: 'header_nav',
          isVisible: true,
          region: 'header',
          sortOrder: 1,
          content: {
            navigation: [
              { href: '#hero', label: 'Home' },
              { href: '#catalog', label: 'Menu' },
            ],
          },
        },
      ],
    }

    mockDiscard.mockResolvedValue({
      data: inspectorConfig,
    })

    await renderEditor(
      <StorefrontEditor.Root initialConfig={inspectorConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const inspector = page.getByRole('complementary', { name: 'Block Inspector' })
    await page.getByRole('button', { name: /^header nav$/i }).click()

    const homeInputBefore = await inspector.getByLabelText('Label 1').element()

    // Add item 3, type in it, then move item 3 up twice to position 1
    await inspector.getByRole('button', { name: /add link/i }).click()
    const thirdInput = inspector.getByLabelText('Label 3')
    await thirdInput.click()
    await userEvent.keyboard('Promo')
    await expect.element(thirdInput).toHaveValue('Promo')

    await inspector.getByRole('button', { name: 'Move item 3 up' }).click()
    await inspector.getByRole('button', { name: 'Move item 2 up' }).click()

    await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Promo')
    await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Home')
    await expect.element(inspector.getByLabelText('Label 3')).toHaveValue('Menu')
    // Home moved to position 2 while preserving the exact same DOM input node
    expect(await inspector.getByLabelText('Label 2').element()).toBe(homeInputBefore)

    // Undo the two moves and the typing + add: Home must still keep its exact DOM input node
    const undoBtn = page.getByRole('button', { name: /^undo$/i })
    const redoBtn = page.getByRole('button', { name: /^redo$/i })
    await undoBtn.click()
    await undoBtn.click()
    await undoBtn.click()
    await undoBtn.click()

    await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Home')
    await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Menu')
    expect(await inspector.getByLabelText('Label 1').element()).toBe(homeInputBefore)

    // Redo back to moved state and verify Home still retains the same DOM input node
    await redoBtn.click()
    await redoBtn.click()
    await redoBtn.click()
    await redoBtn.click()

    await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Promo')
    await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Home')
    expect(await inspector.getByLabelText('Label 2').element()).toBe(homeInputBefore)

    // Discard back to initial 2-item server snapshot without key desync
    await page.getByRole('button', { name: /discard changes/i }).click()
    await expect.element(inspector.getByLabelText('Label 1')).toHaveValue('Home')
    await expect.element(inspector.getByLabelText('Label 2')).toHaveValue('Menu')
    await expect.element(inspector.getByLabelText('Label 3')).not.toBeInTheDocument()
  })
})
