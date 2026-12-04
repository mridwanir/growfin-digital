import type { ReactNode } from 'react'

import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig, StorefrontSection } from '@/db/schema/storefront'

import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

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
import { StorefrontEditor, useStorefrontEditor } from './index'

import '@/styles/globals.css'

function renderEditor(ui: ReactNode, locale: 'en' | 'id' = 'en') {
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ editor: getTestMessagesForLocale(locale).editor }}
      timeZone="Asia/Jakarta"
    >
      {ui}
    </NextIntlClientProvider>,
  )
}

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
  transactionIntent: 'direct_order',
  updatedAt: new Date(),
}

const mockSections: StorefrontSection[] = [
  {
    id: 'sec-hero',
    type: 'hero',
    isVisible: true,
    sortOrder: 1,
    content: {
      subtitle: 'Belanja mudah dan cepat',
      title: 'Kopi Artisan Terbaik',
    },
  },
  {
    id: 'sec-catalog',
    type: 'catalog',
    isVisible: true,
    sortOrder: 2,
    content: {
      title: 'Katalog Menu Kami',
    },
  },
  {
    id: 'sec-reviews',
    type: 'reviews',
    isVisible: true,
    sortOrder: 3,
    content: {
      title: 'Ulasan Pelanggan',
    },
  },
]

const mockInitialConfig: StorefrontConfig = {
  id: 'cfg-editor-1',
  organizationId: mockTenant.id,
  sections: mockSections,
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
    organizationId: mockTenant.id,
    slug: 'signature-coffee',
    sortOrder: 1,
  },
  {
    id: 'cat-pastry',
    name: 'Artisan Pastry',
    organizationId: mockTenant.id,
    slug: 'artisan-pastry',
    sortOrder: 2,
  },
]

describe('StorefrontEditor compound components and context', () => {
  it('renders compound component tree and provides context via React 19 use()', async () => {
    function ContextProbe() {
      const { activeViewport, draft, saveStatus, selectedSectionId, tenant } = useStorefrontEditor()
      return (
        <div data-testid="context-probe">
          <span data-testid="probe-slug">{tenant.slug}</span>
          <span data-testid="probe-viewport">{activeViewport}</span>
          <span data-testid="probe-status">{saveStatus}</span>
          <span data-testid="probe-selected">{selectedSectionId}</span>
          <span data-testid="probe-sections-count">{draft.sections.length}</span>
          <span data-testid="probe-draft-updated-is-date">
            {String(draft.updatedAt instanceof Date)}
          </span>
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
    let capturedDraft: StorefrontConfig | null = null

    renderEditor(
      <StorefrontEditor.Root
        initialConfig={mockInitialConfig}
        tenant={mockTenant}
        onDraftChange={draft => {
          capturedDraft = draft
        }}
      >
        <StorefrontEditor.Sidebar />
      </StorefrontEditor.Root>,
    )

    // Move first section (Hero banner) down
    const moveHeroDownBtn = page.getByRole('button', { name: /move hero banner down/i })
    await moveHeroDownBtn.click()

    expect(capturedDraft).not.toBeNull()
    const updatedSections = (capturedDraft as unknown as StorefrontConfig).sections.filter(
      s => 'region' in s && s.region === 'sections',
    )
    expect(updatedSections[0]?.id).toBe('sec-catalog')
    expect(updatedSections[0]?.sortOrder).toBe(1)
    expect(updatedSections[1]?.id).toBe('sec-hero')
    expect(updatedSections[1]?.sortOrder).toBe(2)
    expect(updatedSections[2]?.id).toBe('sec-reviews')
    expect(updatedSections[2]?.sortOrder).toBe(3)
  })

  it('toggles section visibility in Sidebar', async () => {
    let capturedDraft: StorefrontConfig | null = null

    renderEditor(
      <StorefrontEditor.Root
        initialConfig={mockInitialConfig}
        tenant={mockTenant}
        onDraftChange={draft => {
          capturedDraft = draft
        }}
      >
        <StorefrontEditor.Sidebar />
      </StorefrontEditor.Root>,
    )

    const toggleHeroSwitch = page.getByRole('switch', { name: /toggle hero banner visibility/i })
    await expect.element(toggleHeroSwitch).toBeInTheDocument()
    await toggleHeroSwitch.click()
    expect(capturedDraft).not.toBeNull()
    const heroSection = (capturedDraft as unknown as StorefrontConfig).sections.find(
      s => s.id === 'sec-hero',
    )
    expect(heroSection?.isVisible).toBe(false)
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
    let capturedDraft: StorefrontConfig | null = null

    renderEditor(
      <StorefrontEditor.Root
        initialConfig={mockInitialConfig}
        tenant={mockTenant}
        onDraftChange={draft => {
          capturedDraft = draft
        }}
      >
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.fill('Kopi Susu Premium')

    expect(capturedDraft).not.toBeNull()
    const heroSection = (capturedDraft as unknown as StorefrontConfig).sections.find(
      s => s.id === 'sec-hero',
    )
    expect(heroSection?.content.title).toBe('Kopi Susu Premium')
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
          sections: expect.arrayContaining([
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
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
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
      await titleInput.fill('Kopi Susu Mantap')

      await vi.advanceTimersByTimeAsync(799)
      expect(mockSave).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(mockSave).toHaveBeenCalledTimes(1)
      expect(mockSave).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: mockInitialConfig.theme,
          sections: expect.arrayContaining([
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

    renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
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

    const notification = page.getByRole('status')
    await expect.element(notification).toBeInTheDocument()
    await expect.element(notification).toHaveTextContent('Storefront published successfully')
    await expect
      .element(notification)
      .toHaveClass('bg-success-subtle', 'text-success-text', 'border-success-border')
    expect(notification.element().className).not.toContain('dark:')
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

    const { rerender } = await renderEditor(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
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
          sections: ['Invalid storefront block'],
        },
      },
    })
    await publishBtn.click()
    await expect.element(page.getByRole('alert')).toHaveTextContent('Invalid storefront block')

    // Localized Indonesian fallback and publish notification when locale="id"
    mockSave.mockResolvedValueOnce({ data: mockInitialConfig })
    mockPublish.mockResolvedValueOnce({ data: mockInitialConfig })
    await rerender(
      <NextIntlClientProvider
        locale="id"
        messages={{ editor: getTestMessagesForLocale('id').editor }}
        timeZone="Asia/Jakarta"
      >
        <StorefrontEditor.Root initialConfig={mockInitialConfig} locale="id" tenant={mockTenant}>
          <StorefrontEditor.Toolbar />
        </StorefrontEditor.Root>
      </NextIntlClientProvider>,
    )
    await page.getByRole('button', { name: /publikasikan/i }).click()
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Perubahan etalase berhasil dipublikasikan.')
  })

  it('disables custom CTA label inputs across hero, announcement_bar, and whatsapp_button on draft/Starter and enables on Growth', async () => {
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
      sections: ctaBlocks as unknown as StorefrontSection[],
    }

    const { rerender } = await renderEditor(
      <StorefrontEditor.Root initialConfig={ctaConfig} tenant={mockTenant}>
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    // Hero CTA labels disabled on draft
    await expect.element(page.getByLabelText(/primary button text/i)).toBeDisabled()
    await expect.element(page.getByLabelText(/secondary button text/i)).toBeDisabled()
    const upgradeLink = page.getByRole('link', { name: 'Available on Growth & above' })
    await expect.element(upgradeLink).toBeVisible()
    expect(upgradeLink.element().getAttribute('href')).toBe('/dashboard/settings?tab=billing')

    // announcement_bar linkLabel disabled on draft
    await page.getByRole('button', { name: /^announcement bar$/i }).click()
    await expect.element(page.getByLabelText(/link label/i)).toBeDisabled()

    // whatsapp_button label disabled on draft
    await page.getByRole('button', { name: /^whatsapp button$/i }).click()
    await expect.element(page.getByLabelText(/button label/i)).toBeDisabled()

    const starterTenant: Tenant = {
      ...mockTenant,
      packageTier: 'starter',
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

    const growthTenant: Tenant = {
      ...mockTenant,
      packageTier: 'growth',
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
      .element(page.getByRole('link', { name: 'Available on Growth & above' }))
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
        <StorefrontEditor.Root initialConfig={ctaConfig} locale="id" tenant={starterTenant}>
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Inspector />
        </StorefrontEditor.Root>
      </NextIntlClientProvider>,
    )

    await expect
      .element(page.getByRole('link', { name: 'Tersedia di paket Growth ke atas' }))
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
            sections: expect.arrayContaining([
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
        sections: [
          {
            id: 'sec-hero',
            type: 'hero',
            isVisible: true,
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

      // Click Discard changes before 800ms timer fires
      const discardBtn = page.getByRole('button', { name: /discard changes/i })
      await discardBtn.click()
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
            sections: expect.arrayContaining([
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
    let capturedDraft: StorefrontConfig | null = null

    await renderEditor(
      <StorefrontEditor.Root
        categories={mockCategories}
        initialConfig={mockInitialConfig}
        tenant={mockTenant}
        onDraftChange={draft => {
          capturedDraft = draft
        }}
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
    expect(capturedDraft).not.toBeNull()
    const addedGrid = (capturedDraft as unknown as StorefrontConfig).sections.filter(
      s => s.type === 'catalog_grid',
    )
    expect(addedGrid).toHaveLength(2)

    // Scope the newly selected Catalog grid to Signature Coffee via Inspector
    await page.getByLabelText(/category scope/i).click()
    await page.getByRole('option', { name: 'Signature Coffee' }).click()

    await expect
      .element(page.getByTestId('region-list-sections').getByText('Signature Coffee'))
      .toBeVisible()

    // Delete the newly added block
    const deleteBtns = page.getByRole('button', { name: /delete catalog grid/i }).all()
    await deleteBtns[1]!.click()

    const remainingGrids = (capturedDraft as unknown as StorefrontConfig).sections.filter(
      s => s.type === 'catalog_grid',
    )
    expect(remainingGrids).toHaveLength(1)
  })

  it('renders global Theme accent color picker and Reset to #C6936B even when no block is selected', async () => {
    let capturedDraft: StorefrontConfig | null = null
    const emptyConfig: StorefrontConfig = {
      ...mockInitialConfig,
      sections: [],
      theme: {
        ...mockInitialConfig.theme,
        themeColor: '#123456',
      },
    }

    await renderEditor(
      <StorefrontEditor.Root
        initialConfig={emptyConfig}
        tenant={mockTenant}
        onDraftChange={draft => {
          capturedDraft = draft
        }}
      >
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByText(/select a block on the left/i)).toBeVisible()
    const hexInput = page.getByTestId('theme-accent-hex')
    await expect.element(hexInput).toHaveValue('#123456')

    await hexInput.fill('#2563EB')
    expect((capturedDraft as unknown as StorefrontConfig).theme?.themeColor).toBe('#2563EB')

    await page.getByTestId('reset-accent-button').click()
    expect((capturedDraft as unknown as StorefrontConfig).theme?.themeColor).toBe(
      ROAST_CRAFT_MANIFEST.defaultTokens.accent,
    )
    await expect.element(hexInput).toHaveValue('#C6936B')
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
      sections: allElevenBlocks,
    }

    await renderEditor(
      <StorefrontEditor.Root
        categories={mockCategories}
        initialConfig={allBlocksConfig}
        tenant={{ ...mockTenant, packageTier: 'growth', status: 'published' }}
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
    let capturedDraft: StorefrontConfig | null = null
    const hoursConfig: StorefrontConfig = {
      ...mockInitialConfig,
      sections: ROAST_CRAFT_MANIFEST.defaultBlocks,
    }

    await renderEditor(
      <StorefrontEditor.Root
        initialConfig={hoursConfig}
        tenant={mockTenant}
        onDraftChange={draft => {
          capturedDraft = draft
        }}
      >
        <StorefrontEditor.Sidebar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await page.getByRole('button', { name: /^operating hours$/i }).click()
    await page.getByRole('button', { name: /add day/i }).click()

    await page.getByLabelText(/^day 1$/i).click()
    await page.getByRole('option', { name: 'Friday' }).click()
    await page.getByRole('switch', { name: /^closed 1$/i }).click()

    expect(capturedDraft).not.toBeNull()
    const draft = capturedDraft as unknown as StorefrontConfig
    const hoursBlock = draft.sections.find(s => s.type === 'operating_hours')
    expect(hoursBlock?.content?.schedules).toEqual([
      { close: '21:00', day: 'friday', isClosed: true, open: '08:00' },
    ])
    expect(
      StorefrontConfigSchema.safeParse({ sections: draft.sections, theme: draft.theme }).success,
    ).toBe(true)
  })

  it('preserves Draft status pill on reload via initialHasDraftChanges and clears it on publish', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockResolvedValue({ data: mockInitialConfig })
    mockPublish.mockResolvedValue({ data: mockInitialConfig })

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
        <StorefrontEditor.Root initialConfig={mockInitialConfig} locale="id" tenant={mockTenant}>
          <StorefrontEditor.Toolbar />
          <StorefrontEditor.Sidebar />
        </StorefrontEditor.Root>
      </NextIntlClientProvider>,
    )

    await expect.element(page.getByTestId('draft-status-pill')).toHaveTextContent('Draf')
    await expect.element(page.getByRole('button', { name: 'Publikasikan' })).toBeVisible()
    await expect.element(page.getByText('Blok Etalase')).toBeVisible()
  })
})
