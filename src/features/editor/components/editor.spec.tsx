import type { Tenant } from '@/db/schema/auth'
import type { StorefrontConfig, StorefrontSection } from '@/db/schema/storefront'

import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { MERACIK_PREVIEW_UPDATE } from '@/features/storefront'

import {
  discardStorefrontDraftAction,
  publishStorefrontDraftAction,
  saveStorefrontDraftAction,
} from '../actions'
import { StorefrontEditor, useStorefrontEditor } from './index'

import '@/styles/globals.css'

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
        </div>
      )
    }

    render(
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

    // Toolbar elements
    await expect.element(page.getByRole('button', { name: /desktop/i })).toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: /mobile/i })).toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: /publish/i })).toBeInTheDocument()

    // Sidebar section items
    await expect.element(page.getByText('Header nav')).toBeInTheDocument()
    await expect.element(page.getByText('Hero')).toBeInTheDocument()
    await expect.element(page.getByText('Catalog grid')).toBeInTheDocument()
    await expect.element(page.getByText('Reviews')).toBeInTheDocument()
    // Canvas iframe
    const iframe = page.getByTitle('Storefront Preview').element() as HTMLIFrameElement
    expect(iframe).toBeInTheDocument()
    expect(iframe.src).toContain('/preview/kopi-artisan-senopati')
  })

  it('reorders sections in Sidebar updating sortOrder sequentially', async () => {
    let capturedDraft: StorefrontConfig | null = null

    render(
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

    // Move first section (Hero) down
    const moveHeroDownBtn = page.getByRole('button', { name: /move hero down/i })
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

    render(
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

    const toggleHeroSwitch = page.getByRole('switch', { name: /toggle hero visibility/i })
    await expect.element(toggleHeroSwitch).toBeInTheDocument()
    await toggleHeroSwitch.click()
    expect(capturedDraft).not.toBeNull()
    const heroSection = (capturedDraft as unknown as StorefrontConfig).sections.find(
      s => s.id === 'sec-hero',
    )
    expect(heroSection?.isVisible).toBe(false)
  })

  it('selects a section and renders contextual form inputs in Inspector', async () => {
    render(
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

    render(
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
    render(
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
    render(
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
      success: true,
    })

    render(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    expect(mockSave).not.toHaveBeenCalled()

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.fill('Kopi Susu Mantap')

    await vi.waitFor(
      () => {
        expect(mockSave).toHaveBeenCalledTimes(1)
      },
      { timeout: 2000 },
    )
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
  })

  it('reflects saving during save and saved once persisted in the status badge', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockReset()

    const { promise: savePromise, resolve: resolveSave } = Promise.withResolvers<{
      data: StorefrontConfig
      success: true
    }>()
    mockSave.mockReturnValue(savePromise)

    render(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByText('Saved')).toBeInTheDocument()

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.fill('Kopi Tubruk')

    await expect.element(page.getByText('Saving...')).toBeInTheDocument()

    resolveSave({ data: mockInitialConfig, success: true })

    await expect.element(page.getByText('Saved')).toBeInTheDocument()
  })

  it('reflects error state with destructive badge and icon on save failure', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockReset()
    mockSave.mockResolvedValue({
      error: 'Database connection failed',
      success: false,
    })

    render(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    const titleInput = page.getByLabelText(/title/i).first()
    await titleInput.fill('Failed Save Test')

    const errorBadge = page.getByText('Save error')
    await expect.element(errorBadge).toBeInTheDocument()
    const errorBadgeEl = page.getByTestId('save-status-error')
    await expect.element(errorBadgeEl).toBeInTheDocument()
    await expect.element(errorBadgeEl).toHaveAttribute('data-tone', 'danger')
  })

  it('invokes publishStorefrontDraftAction in a transition and displays success notification upon completion', async () => {
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockPublish.mockReset()

    const { promise: publishPromise, resolve: resolvePublish } = Promise.withResolvers<{
      data: StorefrontConfig
      success: true
    }>()
    mockPublish.mockReturnValue(publishPromise)
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockResolvedValue({
      data: mockInitialConfig,
      success: true,
    })

    render(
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

    resolvePublish({ data: mockInitialConfig, success: true })

    const notification = page.getByRole('status')
    await expect.element(notification).toBeInTheDocument()
    await expect.element(notification).toHaveTextContent('Storefront published successfully')
    await expect
      .element(notification)
      .toHaveClass('bg-success-subtle', 'text-success-text', 'border-success-border')
    expect(notification.element().className).not.toContain('dark:')
  })

  it('displays error notification when publishStorefrontDraftAction fails', async () => {
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockPublish.mockReset()
    mockPublish.mockResolvedValue({
      error: 'Network connection lost during publish',
      success: false,
    })

    render(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
      </StorefrontEditor.Root>,
    )

    const publishBtn = page.getByRole('button', { name: /publish/i })
    await publishBtn.click()

    const alert = page.getByRole('alert')
    await expect.element(alert).toBeInTheDocument()
    await expect.element(alert).toHaveTextContent('Network connection lost during publish')
  })

  it('disables custom CTA label inputs with billing upgrade link on draft and Starter, and enables them on Growth', async () => {
    const { rerender } = await render(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={mockTenant}>
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByLabelText(/primary button text/i)).toBeDisabled()
    await expect.element(page.getByLabelText(/whatsapp button text/i)).toBeDisabled()
    const upgradeLink = page.getByRole('link', { name: 'Available on Growth & above' })
    await expect.element(upgradeLink).toBeVisible()
    expect(upgradeLink.element().getAttribute('href')).toBe('/dashboard/settings?tab=billing')

    const starterTenant: Tenant = {
      ...mockTenant,
      packageTier: 'starter',
      status: 'published',
    }
    await rerender(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={starterTenant}>
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByLabelText(/primary button text/i)).toBeDisabled()
    await expect.element(page.getByLabelText(/whatsapp button text/i)).toBeDisabled()

    const growthTenant: Tenant = {
      ...mockTenant,
      packageTier: 'growth',
      status: 'published',
    }
    await rerender(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} tenant={growthTenant}>
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await expect.element(page.getByLabelText(/primary button text/i)).toBeEnabled()
    await expect.element(page.getByLabelText(/whatsapp button text/i)).toBeEnabled()
    await expect
      .element(page.getByRole('link', { name: 'Available on Growth & above' }))
      .not.toBeInTheDocument()

    await rerender(
      <StorefrontEditor.Root initialConfig={mockInitialConfig} locale="id" tenant={starterTenant}>
        <StorefrontEditor.Inspector />
      </StorefrontEditor.Root>,
    )

    await expect
      .element(page.getByRole('link', { name: 'Tersedia di paket Growth ke atas' }))
      .toBeVisible()
  })

  it('supports Undo/Redo via toolbar buttons and keyboard shortcuts, syncing iframe and triggering 800ms autosave', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    mockSave.mockReset()
    mockSave.mockResolvedValue({ data: mockInitialConfig, success: true })

    await render(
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

    // Wait for initial edit autosave so we can verify undo triggers its own 800ms autosave
    await vi.waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1), { timeout: 2000 })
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

    await vi.waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1), { timeout: 2000 })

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
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true, ctrlKey: true }))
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
  })

  it('discards draft changes back to normalized published snapshot, clears pending save timer, and surfaces discard errors', async () => {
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
      success: true
    }>()
    mockDiscard.mockReturnValueOnce(discardPromise)

    await render(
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

    // Click Discard changes immediately before 800ms timer fires
    const discardBtn = page.getByRole('button', { name: /discard changes/i })
    await discardBtn.click()
    await expect.element(page.getByRole('button', { name: /discarding/i })).toBeDisabled()
    expect(mockDiscard).toHaveBeenCalledTimes(1)

    resolveDiscard({ data: restoredConfig, success: true })

    await expect.element(titleInput).toHaveValue('Published Baseline Hero')
    await expect.element(page.getByTestId('draft-status-pill')).not.toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: /^undo$/i })).toBeDisabled()
    await expect.element(page.getByRole('button', { name: /^redo$/i })).toBeDisabled()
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
      error: 'No published configuration found to discard to',
      success: false,
    })
    await discardBtn.click()
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('No published configuration found to discard to')
  })
})
