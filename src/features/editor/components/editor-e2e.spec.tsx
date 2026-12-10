import type { ReactNode } from 'react'

import type { Tenant } from '@/db/schema/auth'
import type { StorefrontBlock, StorefrontConfig } from '@/db/schema/storefront'

import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page } from 'vitest/browser'

import { Toaster } from '@/components/ui/toast'
import {
  MERACIK_PREVIEW_SELECT_BLOCK,
  MERACIK_PREVIEW_UPDATE,
  StorefrontPreviewClient,
} from '@/features/storefront'
import { createTestStorefrontChromeLabels } from '@/features/storefront/__fixtures__/chrome-labels'
import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import {
  discardStorefrontDraftAction,
  publishStorefrontDraftAction,
  saveStorefrontDraftAction,
} from '../actions'
import { StorefrontEditor } from './index'

import '@/styles/globals.css'

function renderEditor(ui: ReactNode) {
  const messages = getTestMessagesForLocale('en')
  return render(ui, {
    wrapper: ({ children }) => (
      <NextIntlClientProvider
        locale="en"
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
  id: 'fnb-tenant-123',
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
  packageTier: 'pro_basic',
  phone: '081234567890',
  siteActiveUntil: null,
  slug: 'kopi-artisan-senopati',
  status: 'published',
  timeZone: 'Asia/Jakarta',
  transactionIntent: 'direct_order',
  updatedAt: new Date(),
}

const mockPreviewChrome = createTestStorefrontChromeLabels({
  locale: 'id',
  tenantName: mockTenant.name,
})

const mockFnbCategories = [
  {
    id: 'cat-fnb-1',
    name: 'Kopi & Minuman',
    archivedAt: null,
    organizationId: 'fnb-tenant-123',
    slug: 'kopi-dan-minuman',
    sortOrder: 1,
  },
  {
    id: 'cat-fnb-2',
    name: 'Makanan & Snack',
    archivedAt: null,
    organizationId: 'fnb-tenant-123',
    slug: 'makanan-dan-snack',
    sortOrder: 2,
  },
]

const mockFnbProduct = {
  id: 'prod-coffee-1',
  name: 'Kopi Susu Gula Aren',
  basePrice: 20000,
  categoryId: 'cat-fnb-1',
  description: 'Espresso dengan susu segar dan gula aren asli',
  imageUrl: 'https://images.unsplash.com/photo-coffee',
  originalPrice: 25000,
  status: 'active' as const,
  addons: [
    { id: 'addon-shot', name: 'Ekstra Shot', price: 4000 },
    { id: 'addon-jelly', name: 'Jelly Karamel', price: 3000 },
  ],
  imageGallery: [
    'https://images.unsplash.com/photo-coffee-1',
    'https://images.unsplash.com/photo-coffee-2',
  ],
  variants: [
    {
      id: 'var-size',
      name: 'Ukuran',
      required: true,
      options: [
        { id: 'opt-reg', label: 'Regular', priceModifier: 0 },
        { id: 'opt-lrg', label: 'Large', priceModifier: 5000 },
      ],
    },
    {
      id: 'var-temp',
      name: 'Suhu',
      required: true,
      options: [
        { id: 'opt-cold', label: 'Dingin', priceModifier: 0 },
        { id: 'opt-hot', label: 'Panas', priceModifier: 0 },
      ],
    },
  ],
}

const initialBlocks: StorefrontBlock[] = [
  {
    id: 'sec-hero',
    type: 'hero',
    isVisible: true,
    region: 'sections',
    sortOrder: 1,
    content: {
      description: 'Nikmati seduhan kopi terbaik setiap hari.',
      primaryButtonText: 'Pesan Sekarang',
      showOperationalBadge: true,
      subtitle: 'Kopi Specialty & Artisan Roastery',
      title: 'Kopi Artisan Terbaik',
      whatsappButtonText: 'Chat WhatsApp',
    },
  },
  {
    id: 'sec-catalog',
    type: 'catalog_grid',
    isVisible: true,
    region: 'sections',
    sortOrder: 2,
    content: {
      description: 'Pilihan biji kopi dan minuman segar.',
      searchPlaceholder: 'Cari menu favorit...',
      title: 'Katalog Menu',
    },
  },
  {
    id: 'sec-reviews',
    type: 'reviews',
    isVisible: true,
    region: 'sections',
    sortOrder: 3,
    content: {
      description: 'Pendapat pelanggan setia kami.',
      googleMapsUrl: 'https://maps.google.com/?cid=12345',
      title: 'Ulasan Pelanggan',
    },
  },
]

const initialConfig: StorefrontConfig = {
  id: 'cfg-e2e-test',
  blocks: initialBlocks,
  organizationId: mockTenant.id,
  status: 'draft',
  updatedAt: new Date(),
  theme: {
    fontFamily: 'font-sans',
    layoutId: 'artisan',
    themeColor: '#059669',
  },
}

function forwardBridgeMessage(
  message: unknown,
  targetOriginOrOptions: string | WindowPostMessageOptions | undefined,
  source: MessageEventSource | null,
) {
  const origin =
    typeof targetOriginOrOptions === 'string'
      ? targetOriginOrOptions
      : (targetOriginOrOptions?.targetOrigin ?? '')
  window.dispatchEvent(
    new MessageEvent('message', {
      data: message,
      origin,
      source,
    }),
  )
}

describe('Storefront Editor and Preview end-to-end browser integration', () => {
  it('emits MERACIK_PREVIEW_UPDATE postMessage to iframe when editing inspector form inputs', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={initialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <div className="flex">
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Canvas />
          <StorefrontEditor.Inspector />
        </div>
      </StorefrontEditor.Root>,
    )

    const iframeLocator = page.getByTitle('Storefront Preview')
    await expect.element(iframeLocator).toBeInTheDocument()
    const iframe = iframeLocator.element() as HTMLIFrameElement

    const postMessageSpy = vi.fn()
    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage = postMessageSpy
    }

    // 1. Edit Hero Title
    const heroTitleInput = page.getByLabelText(/title/i).first()
    await heroTitleInput.fill('Kopi Specialty Nusantara')

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({ title: 'Kopi Specialty Nusantara' }),
            }),
          ]),
        }),
      }),
      window.location.origin,
    )

    // 2. Edit Hero Subtitle
    const heroSubtitleInput = page.getByLabelText(/subtitle/i)
    await heroSubtitleInput.fill('Roastery Asli Bandung')

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({
                subtitle: 'Roastery Asli Bandung',
                title: 'Kopi Specialty Nusantara',
              }),
            }),
          ]),
        }),
      }),
      window.location.origin,
    )

    // 3. Edit Hero Primary Button Text
    const primaryButtonInput = page.getByLabelText(/primary button text/i)
    await primaryButtonInput.fill('Order Online Sekarang')

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({ primaryButtonText: 'Order Online Sekarang' }),
            }),
          ]),
        }),
      }),
      window.location.origin,
    )

    // 4. Switch to Catalog grid section in Sidebar and edit Catalog Title
    const catalogSidebarBtn = page.getByRole('button', { name: /^catalog grid$/i })
    await catalogSidebarBtn.click()
    const catalogTitleInput = page.getByLabelText(/title/i).first()
    await catalogTitleInput.fill('Daftar Kopi & Minuman')

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-catalog',
              content: expect.objectContaining({ title: 'Daftar Kopi & Minuman' }),
            }),
          ]),
        }),
      }),
      window.location.origin,
    )

    // 5. Switch to Reviews section in Sidebar and edit Google Maps Link
    const reviewsSidebarBtn = page.getByRole('button', { name: /^reviews$/i })
    await reviewsSidebarBtn.click()

    const reviewsGmapsInput = page.getByLabelText(/google maps/i)
    await reviewsGmapsInput.fill('https://maps.google.com/?cid=99999')

    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-reviews',
              content: expect.objectContaining({
                googleMapsUrl: 'https://maps.google.com/?cid=99999',
              }),
            }),
          ]),
        }),
      }),
      window.location.origin,
    )
  })

  it('executes full roundtrip across inspector inputs, section reordering, visibility toggling, and draft state updates', async () => {
    renderEditor(
      <StorefrontEditor.Root initialConfig={initialConfig} tenant={mockTenant}>
        <StorefrontEditor.Toolbar />
        <div className="flex">
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Canvas />
          <StorefrontEditor.Inspector />
        </div>
      </StorefrontEditor.Root>,
    )

    const iframeLocator = page.getByTitle('Storefront Preview')
    await expect.element(iframeLocator).toBeInTheDocument()
    const iframe = iframeLocator.element() as HTMLIFrameElement

    const postMessageSpy = vi.fn()
    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage = postMessageSpy
    }

    // Step 1: Edit Hero content via Inspector
    const heroTitleInput = page.getByLabelText(/title/i).first()
    await heroTitleInput.fill('Seduhan Kopi Istimewa')
    await expect.element(heroTitleInput).toHaveValue('Seduhan Kopi Istimewa')

    // Step 2: Reorder sections in Sidebar - Move Hero banner down
    const moveHeroDownBtn = page.getByRole('button', { name: /move hero banner down/i })
    await moveHeroDownBtn.click()

    const reorderedIds = Array.from(
      document.querySelectorAll('[data-testid="region-list-sections"] [data-block-id]'),
    ).map(el => el.getAttribute('data-block-id'))
    expect(reorderedIds).toEqual(['sec-catalog', 'sec-hero', 'sec-reviews'])

    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({ id: 'sec-catalog', sortOrder: 1 }),
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({ title: 'Seduhan Kopi Istimewa' }),
              sortOrder: 2,
            }),
            expect.objectContaining({ id: 'sec-reviews', sortOrder: 3 }),
          ]),
        }),
      }),
      window.location.origin,
    )

    // Step 3: Toggle section visibility in Sidebar - Hide Reviews
    const toggleReviewsSwitch = page.getByRole('switch', { name: /toggle reviews visibility/i })
    await toggleReviewsSwitch.click()
    await expect.element(toggleReviewsSwitch).toHaveAttribute('aria-checked', 'false')

    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({ id: 'sec-reviews', isVisible: false }),
          ]),
        }),
      }),
      window.location.origin,
    )

    // Step 4: Select Catalog grid in Sidebar, Inspector switches and updates description
    const catalogSidebarBtn = page.getByRole('button', { name: /^catalog grid$/i })
    await catalogSidebarBtn.click()
    const catalogDescTextarea = page.getByLabelText(/description/i)
    await catalogDescTextarea.fill('Pilihan biji kopi arabika pilihan dari petani lokal')
    await expect
      .element(catalogDescTextarea)
      .toHaveValue('Pilihan biji kopi arabika pilihan dari petani lokal')

    // Verify earlier modifications are preserved in the bridge payload
    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({
              id: 'sec-catalog',
              sortOrder: 1,
              content: expect.objectContaining({
                description: 'Pilihan biji kopi arabika pilihan dari petani lokal',
              }),
            }),
            expect.objectContaining({
              id: 'sec-hero',
              content: expect.objectContaining({ title: 'Seduhan Kopi Istimewa' }),
              sortOrder: 2,
            }),
            expect.objectContaining({
              id: 'sec-reviews',
              isVisible: false,
              sortOrder: 3,
            }),
          ]),
        }),
      }),
      window.location.origin,
    )

    // Step 5: Toggle Reviews visibility back to true
    await toggleReviewsSwitch.click()
    await expect.element(toggleReviewsSwitch).toHaveAttribute('aria-checked', 'true')

    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: MERACIK_PREVIEW_UPDATE,
        payload: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({ id: 'sec-reviews', isVisible: true }),
          ]),
        }),
      }),
      window.location.origin,
    )
  })

  it('synchronizes real-time preview DOM when editor dispatches postMessage updates', async () => {
    function IntegratedEditorAndPreview() {
      return (
        <div className="flex flex-col gap-4">
          <StorefrontEditor.Root initialConfig={initialConfig} tenant={mockTenant}>
            <StorefrontEditor.Toolbar />
            <div className="flex">
              <StorefrontEditor.Sidebar />
              <StorefrontEditor.Canvas />
              <StorefrontEditor.Inspector />
            </div>
          </StorefrontEditor.Root>
          <div data-testid="live-preview-container">
            <StorefrontPreviewClient
              categories={mockFnbCategories}
              chrome={mockPreviewChrome}
              config={initialConfig}
              products={[mockFnbProduct]}
              tenant={mockTenant}
            />
          </div>
        </div>
      )
    }

    renderEditor(<IntegratedEditorAndPreview />)
    const iframeLocator = page.getByTitle('Storefront Preview')
    await expect.element(iframeLocator).toBeInTheDocument()
    const iframe = iframeLocator.element() as HTMLIFrameElement
    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage = (
        message: unknown,
        targetOriginOrOptions?: string | WindowPostMessageOptions,
      ) => {
        forwardBridgeMessage(message, targetOriginOrOptions, window.parent)
      }
    }

    // Initial preview DOM renders initial Hero title
    await expect.element(page.getByText('Kopi Artisan Terbaik')).toBeVisible()

    // 1. Edit Hero Title in Inspector -> Preview updates live
    const heroTitleInput = page.getByLabelText(/title/i).first()
    await heroTitleInput.fill('Live Synchronized Artisan Coffee')

    await expect.element(page.getByText('Live Synchronized Artisan Coffee')).toBeVisible()
    await expect.element(page.getByText('Kopi Artisan Terbaik')).not.toBeInTheDocument()

    // 2. Toggle Hero banner visibility in Sidebar -> Preview hides Hero section
    const toggleHeroSwitch = page.getByRole('switch', { name: /toggle hero banner visibility/i })
    await toggleHeroSwitch.click()

    await expect.element(page.getByText('Live Synchronized Artisan Coffee')).not.toBeInTheDocument()

    // 3. Toggle Hero visibility back on -> Preview restores Hero section
    await toggleHeroSwitch.click()
    await expect.element(page.getByText('Live Synchronized Artisan Coffee')).toBeVisible()
  })

  it('synchronizes Undo/Redo, Discard changes, and Publish across editor toolbar and live preview DOM', async () => {
    const mockSave = vi.mocked(saveStorefrontDraftAction)
    const mockDiscard = vi.mocked(discardStorefrontDraftAction)
    const mockPublish = vi.mocked(publishStorefrontDraftAction)
    mockSave.mockReset()
    mockDiscard.mockReset()
    mockPublish.mockReset()

    mockSave.mockResolvedValue({ data: initialConfig })
    mockDiscard.mockResolvedValue({ data: initialConfig })
    mockPublish.mockResolvedValue({ data: initialConfig })

    await renderEditor(
      <div className="flex flex-col gap-4">
        <StorefrontEditor.Root initialConfig={initialConfig} tenant={mockTenant}>
          <StorefrontEditor.Toolbar />
          <div className="flex">
            <StorefrontEditor.Sidebar />
            <StorefrontEditor.Canvas />
            <StorefrontEditor.Inspector />
          </div>
        </StorefrontEditor.Root>
        <div data-testid="live-preview-container">
          <StorefrontPreviewClient
            categories={mockFnbCategories}
            chrome={mockPreviewChrome}
            config={initialConfig}
            products={[mockFnbProduct]}
            tenant={mockTenant}
          />
        </div>
      </div>,
    )

    const iframeLocator = page.getByTitle('Storefront Preview')
    await expect.element(iframeLocator).toBeInTheDocument()
    const iframe = iframeLocator.element() as HTMLIFrameElement
    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage = (
        message: unknown,
        targetOriginOrOptions?: string | WindowPostMessageOptions,
      ) => {
        forwardBridgeMessage(message, targetOriginOrOptions, window.parent)
      }
    }

    await expect.element(page.getByText('Kopi Artisan Terbaik')).toBeVisible()

    // 1. Edit Hero Title -> Preview updates
    const heroTitleInput = page.getByLabelText(/title/i).first()
    await heroTitleInput.fill('Kopi Roastery Terbaru')
    await expect.element(page.getByText('Kopi Roastery Terbaru')).toBeVisible()

    // 2. Undo via Ctrl+Z -> Preview reverts to original Hero title
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true, ctrlKey: true }))
    await expect.element(page.getByText('Kopi Artisan Terbaik')).toBeVisible()
    await expect.element(page.getByText('Kopi Roastery Terbaru')).not.toBeInTheDocument()

    // 3. Redo via Ctrl+Y -> Preview restores edited Hero title
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', bubbles: true, ctrlKey: true }))
    await expect.element(page.getByText('Kopi Roastery Terbaru')).toBeVisible()

    // 4. Discard changes -> Resets preview DOM to published baseline and clears history
    await page.getByRole('button', { name: /discard changes/i }).click()
    expect(mockDiscard).toHaveBeenCalledTimes(1)
    await expect.element(page.getByText('Kopi Artisan Terbaik')).toBeVisible()
    await expect.element(page.getByRole('button', { name: /^undo$/i })).toBeDisabled()

    // 5. Publish -> Calls saveStorefrontDraftAction + publishStorefrontDraftAction and shows Toaster confirmation
    await page.getByRole('button', { name: /publish/i }).click()
    expect(mockPublish).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-slot="publish-toast"]')).toBeNull()
    const toastViewport = page.getByRole('region', {
      name: getTestMessagesForLocale('en').common.toast.viewportLabel,
    })
    await expect.element(toastViewport.getByText('Storefront published successfully')).toBeVisible()
  })

  it('synchronizes block selection pill and accent reset between StorefrontEditor and StorefrontPreviewClient', async () => {
    let previewIframeWindow: Window | null = null
    const parentPostMessageSpy = vi
      .spyOn(window.parent, 'postMessage')
      .mockImplementation(
        (message: unknown, targetOriginOrOptions?: string | WindowPostMessageOptions) => {
          forwardBridgeMessage(message, targetOriginOrOptions, previewIframeWindow)
        },
      )
    try {
      await renderEditor(
        <div className="flex flex-col gap-4">
          <StorefrontEditor.Root
            categories={mockFnbCategories}
            initialConfig={initialConfig}
            tenant={mockTenant}
          >
            <StorefrontEditor.Toolbar />
            <div className="flex">
              <StorefrontEditor.Sidebar />
              <StorefrontEditor.Canvas />
              <StorefrontEditor.Inspector />
            </div>
          </StorefrontEditor.Root>
          <div data-testid="live-preview-container">
            <StorefrontPreviewClient
              categories={mockFnbCategories}
              chrome={mockPreviewChrome}
              config={initialConfig}
              products={[mockFnbProduct]}
              tenant={mockTenant}
            />
          </div>
        </div>,
      )

      const iframe = page.getByTitle('Storefront Preview').element() as HTMLIFrameElement
      previewIframeWindow = iframe.contentWindow
      if (iframe.contentWindow) {
        iframe.contentWindow.postMessage = (
          message: unknown,
          targetOriginOrOptions?: string | WindowPostMessageOptions,
        ) => {
          forwardBridgeMessage(message, targetOriginOrOptions, window.parent)
        }
      }

      // Select Reviews in Sidebar -> Preview shows #0D65E9 pill on Reviews block
      await page.getByRole('button', { name: /^reviews$/i }).click()
      await expect
        .poll(
          () => document.querySelector('[data-slot="preview-block-selection-pill"]')?.textContent,
        )
        .toBe('Reviews')

      // Click Hero block inside Preview -> Preview updates pill to Hero banner & Inspector shows Hero title
      const previewHero = document.querySelector(
        '[data-preview-block-id="sec-hero"]',
      ) as HTMLElement
      expect(previewHero).not.toBeNull()
      previewHero.click()

      await expect
        .poll(
          () => document.querySelector('[data-slot="preview-block-selection-pill"]')?.textContent,
        )
        .toBe('Hero banner')
      await expect
        .element(page.getByLabelText(/title/i).first())
        .toHaveValue('Kopi Artisan Terbaik')

      // Reset accent color in Inspector -> Preview updates --storefront-accent to #C6936B
      await page.getByTestId('reset-accent-button').click()
      await expect
        .poll(() => {
          const themedEl = document.querySelector(
            '[data-testid="live-preview-container"] [style*="--storefront-accent"]',
          )
          return themedEl?.getAttribute('style') ?? ''
        })
        .toContain('#C6936B')

      // Untrusted empty-origin, cross-origin, and mismatched-source events are ignored by both frames
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: '',
          source: iframe.contentWindow,
          data: {
            type: MERACIK_PREVIEW_SELECT_BLOCK,
            payload: { blockId: 'sec-reviews' },
          },
        }),
      )
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://evil.example',
          source: window.parent,
          data: {
            type: MERACIK_PREVIEW_SELECT_BLOCK,
            payload: { blockId: 'sec-reviews' },
          },
        }),
      )
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: window,
          data: {
            type: MERACIK_PREVIEW_SELECT_BLOCK,
            payload: { blockId: 'sec-reviews' },
          },
        }),
      )

      const flushFrame = () => {
        const { promise, resolve } = Promise.withResolvers<void>()
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        return promise
      }
      await flushFrame()

      expect(
        document.querySelector('[data-slot="preview-block-selection-pill"]')?.textContent,
      ).toBe('Hero banner')
      await expect
        .element(page.getByLabelText(/title/i).first())
        .toHaveValue('Kopi Artisan Terbaik')
    } finally {
      parentPostMessageSpy.mockRestore()
    }
  })
})
