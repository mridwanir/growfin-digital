import type { Tenant } from '@/db/schema/auth'
import type { Category } from '@/db/schema/catalog'
import type { StorefrontConfig } from '@/db/schema/storefront'
import type { StorefrontBlock } from '@/features/storefront'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  discardStorefrontDraftAction,
  publishStorefrontDraftAction,
  saveStorefrontDraftAction,
} from '../actions'
import { createEditorStore, EDITOR_AUTOSAVE_DELAY_MS } from './store'

vi.mock('../actions', () => ({
  discardStorefrontDraftAction: vi.fn(),
  publishStorefrontDraftAction: vi.fn(),
  saveStorefrontDraftAction: vi.fn(),
}))

const mockTenant: Tenant = {
  id: 'tenant-store-1',
  name: 'Kopi Senopati',
  address: 'Jl. Senopati No. 12',
  businessType: 'fnb',
  category: 'Cafe & Coffee Shop',
  city: 'Jakarta Selatan',
  createdAt: new Date('2026-01-01T00:00:00Z'),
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
  slug: 'kopi-senopati',
  status: 'published',
  timeZone: 'Asia/Jakarta',
  transactionIntent: 'direct_order',
  updatedAt: new Date('2026-01-01T00:00:00Z'),
}

const mockCategories: Category[] = [
  {
    id: 'cat-1',
    name: 'Espresso',
    archivedAt: null,
    organizationId: mockTenant.id,
    slug: 'espresso',
    sortOrder: 1,
  },
]

const initialBlocks: StorefrontBlock[] = [
  {
    id: 'blk-header',
    type: 'header_nav',
    content: { showSearch: true, showTray: true },
    isVisible: true,
    region: 'header',
    sortOrder: 1,
  },
  {
    id: 'blk-hero',
    type: 'hero',
    content: { subtitle: 'Fresh brew', title: 'Initial Hero' },
    isVisible: true,
    region: 'sections',
    sortOrder: 1,
  },
  {
    id: 'blk-catalog',
    type: 'catalog_grid',
    content: { title: 'Menu' },
    isVisible: true,
    region: 'sections',
    sortOrder: 2,
  },
  {
    id: 'blk-footer',
    type: 'storefront_footer',
    content: { tagline: 'Since 2020' },
    isVisible: true,
    region: 'footer',
    sortOrder: 1,
  },
]

const initialConfig: StorefrontConfig = {
  id: 'cfg-store-1',
  blocks: initialBlocks,
  organizationId: mockTenant.id,
  status: 'published',
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  theme: {
    fontFamily: 'font-sans',
    layoutId: 'roast-craft',
    themeColor: '#C6936B',
  },
}

describe('createEditorStore (provider-scoped Zustand vanilla store)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2026-06-01T10:00:00Z'))
    vi.mocked(saveStorefrontDraftAction).mockReset()
    vi.mocked(publishStorefrontDraftAction).mockReset()
    vi.mocked(discardStorefrontDraftAction).mockReset()
    vi.mocked(saveStorefrontDraftAction).mockResolvedValue({ data: initialConfig })
    vi.mocked(publishStorefrontDraftAction).mockResolvedValue({ data: initialConfig })
    vi.mocked(discardStorefrontDraftAction).mockResolvedValue({ data: initialConfig })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('initializes snapshot, default selectedBlockId in sections region, and clean status', () => {
    const store = createEditorStore({
      categories: mockCategories,
      initialConfig,
      initialHasDraftChanges: false,
      tenant: mockTenant,
    })

    const state = store.getState()
    expect(EDITOR_AUTOSAVE_DELAY_MS).toBe(800)
    expect(state.selectedBlockId).toBe('blk-hero')
    expect(state.activeViewport).toBe('desktop')
    expect(state.saveStatus).toBe('saved')
    expect(state.hasUnpublishedEdits).toBe(false)
    expect(state.history.past).toEqual([])
    expect(state.history.future).toEqual([])
    expect(state.blocks).toHaveLength(4)
    expect('organizationId' in state).toBe(false)
    expect('configId' in state).toBe(false)
    expect('configStatus' in state).toBe(false)
    expect(state.sidebarBlocks).toHaveLength(4)
  })

  it('keeps sidebarBlocks reference stable on content and theme edits while updating on structural or categoryId changes', () => {
    const store = createEditorStore({
      categories: mockCategories,
      initialConfig,
      tenant: mockTenant,
    })

    const initialSidebarBlocks = store.getState().sidebarBlocks

    // Content edit on hero block must preserve sidebarBlocks reference
    store.getState().updateBlockContent('blk-hero', { title: 'Edited Hero Title' })
    expect(store.getState().sidebarBlocks).toBe(initialSidebarBlocks)

    // Theme color edit must preserve sidebarBlocks reference
    store.getState().updateTheme({ themeColor: '#112233' })
    expect(store.getState().sidebarBlocks).toBe(initialSidebarBlocks)

    // Undo of a content/theme edit must preserve sidebarBlocks reference
    store.getState().undo()
    expect(store.getState().sidebarBlocks).toBe(initialSidebarBlocks)

    // Structural edit (toggleBlockVisibility) updates sidebarBlocks
    store.getState().toggleBlockVisibility('blk-catalog', false)
    const afterToggle = store.getState().sidebarBlocks
    expect(afterToggle).not.toBe(initialSidebarBlocks)
    expect(afterToggle.find(b => b.id === 'blk-catalog')?.isVisible).toBe(false)

    // Changing catalog_grid categoryId updates sidebarBlocks
    store.getState().updateBlockContent('blk-catalog', { categoryId: 'cat-1' })
    const afterCategoryScope = store.getState().sidebarBlocks
    expect(afterCategoryScope).not.toBe(afterToggle)
    expect(afterCategoryScope.find(b => b.id === 'blk-catalog')?.categoryId).toBe('cat-1')

    // Undo restores previous categoryId in sidebarBlocks
    store.getState().undo()
    expect(store.getState().sidebarBlocks.find(b => b.id === 'blk-catalog')?.categoryId).toBeNull()
  })

  it('executes Block-named structural actions and schedules 800ms debounced autosave', async () => {
    const store = createEditorStore({
      categories: mockCategories,
      initialConfig,
      tenant: mockTenant,
    })

    // moveBlock moves blk-hero down after blk-catalog
    store.getState().moveBlock('blk-hero', 'down')
    const afterMoveBlocks = store.getState().blocks.filter(b => b.region === 'sections')
    expect(afterMoveBlocks.map(b => [b.id, b.sortOrder])).toEqual([
      ['blk-catalog', 1],
      ['blk-hero', 2],
    ])
    expect(store.getState().hasUnpublishedEdits).toBe(true)

    // toggleBlockVisibility updates isVisible
    store.getState().toggleBlockVisibility('blk-catalog', false)
    expect(store.getState().blocks.find(b => b.id === 'blk-catalog')?.isVisible).toBe(false)

    // addBlock adds allowlisted block and selects it
    store.getState().addBlock('sections', 'reviews')
    const addedReview = store.getState().blocks.find(b => b.type === 'reviews')
    expect(addedReview).toBeDefined()
    expect(store.getState().selectedBlockId).toBe(addedReview?.id)

    // deleteBlock removes selected block and selects fallback neighbor
    store.getState().deleteBlock(addedReview!.id)
    expect(store.getState().blocks.some(b => b.id === addedReview!.id)).toBe(false)
    expect(store.getState().selectedBlockId).toBe('blk-hero')
    // reorderBlocks normalizes and reindexes
    store.getState().reorderBlocks([
      { ...initialBlocks[2]!, sortOrder: 1 },
      { ...initialBlocks[1]!, sortOrder: 2 },
    ])
    expect(store.getState().blocks.map(b => [b.id, b.sortOrder])).toEqual([
      ['blk-catalog', 1],
      ['blk-hero', 2],
    ])

    // Only one debounced autosave fires after 800ms of inactivity
    await vi.advanceTimersByTimeAsync(799)
    expect(saveStorefrontDraftAction).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(saveStorefrontDraftAction).toHaveBeenCalledTimes(1)
    expect(store.getState().saveStatus).toBe('saved')
  })

  it('coalesces rapid updateBlockContent and updateTheme edits within 500ms and breaks on selection change or undo', async () => {
    const store = createEditorStore({
      initialConfig,
      tenant: mockTenant,
    })

    // First keystroke makes canUndo true (past length 1)
    store
      .getState()
      .updateBlockContent('blk-hero', { title: 'A' }, { coalesceKey: 'blk-hero:title' })
    expect(store.getState().history.past).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(200)
    store
      .getState()
      .updateBlockContent('blk-hero', { title: 'AB' }, { coalesceKey: 'blk-hero:title' })
    await vi.advanceTimersByTimeAsync(200)
    store
      .getState()
      .updateBlockContent('blk-hero', { title: 'ABC' }, { coalesceKey: 'blk-hero:title' })

    // Still 1 undo step for the whole typing burst
    expect(store.getState().history.past).toHaveLength(1)
    expect(store.getState().blocks.find(b => b.id === 'blk-hero')?.content.title).toBe('ABC')

    // Changing selectedBlockId breaks coalescing boundary even within 500ms
    store.getState().setSelectedBlockId('blk-catalog')
    store.getState().setSelectedBlockId('blk-hero')
    await vi.advanceTimersByTimeAsync(100)
    store
      .getState()
      .updateBlockContent('blk-hero', { title: 'ABCD' }, { coalesceKey: 'blk-hero:title' })
    expect(store.getState().history.past).toHaveLength(2)

    // updateTheme coalesces rapid color edits within 500ms
    store.getState().updateTheme({ themeColor: '#111111' }, { coalesceKey: 'theme:themeColor' })
    await vi.advanceTimersByTimeAsync(150)
    store.getState().updateTheme({ themeColor: '#222222' }, { coalesceKey: 'theme:themeColor' })
    expect(store.getState().history.past).toHaveLength(3)
    expect(store.getState().theme.themeColor).toBe('#222222')

    // Undo restores pre-color snapshot, redo restores #222222
    store.getState().undo()
    expect(store.getState().theme.themeColor).toBe('#C6936B')
    store.getState().redo()
    expect(store.getState().theme.themeColor).toBe('#222222')
  })

  it('flushes pending dirty autosave immediately on flushPendingAutosave and no-ops when clean', async () => {
    const store = createEditorStore({
      initialConfig,
      tenant: mockTenant,
    })

    // Clean store -> no-op
    store.getState().flushPendingAutosave()
    expect(saveStorefrontDraftAction).not.toHaveBeenCalled()

    // Dirty edit schedules 800ms timer
    store.getState().updateBlockContent('blk-hero', { title: 'Flush Me' })
    await vi.advanceTimersByTimeAsync(300)
    expect(saveStorefrontDraftAction).not.toHaveBeenCalled()

    // Simulate <Activity> hide / unmount flush
    store.getState().flushPendingAutosave()
    await Promise.resolve()

    expect(saveStorefrontDraftAction).toHaveBeenCalledTimes(1)
    expect(saveStorefrontDraftAction).toHaveBeenCalledWith(
      expect.objectContaining({
        blocks: expect.arrayContaining([
          expect.objectContaining({
            id: 'blk-hero',
            content: expect.objectContaining({ title: 'Flush Me' }),
          }),
        ]),
      }),
    )

    // Advancing past original 800ms must not trigger a duplicate save
    await vi.advanceTimersByTimeAsync(800)
    expect(saveStorefrontDraftAction).toHaveBeenCalledTimes(1)
  })

  it('cancels pending autosave timer before discardDraft and resets directly via resetFromDiscard', async () => {
    const restoredConfig: StorefrontConfig = {
      ...initialConfig,
      theme: { layoutId: 'roast-craft', themeColor: '#000000' },
      updatedAt: new Date('2026-05-01T00:00:00Z'),
      blocks: [
        {
          id: 'blk-catalog',
          type: 'catalog_grid',
          content: { title: 'Published Menu' },
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
      ],
    }
    vi.mocked(discardStorefrontDraftAction).mockResolvedValueOnce({ data: restoredConfig })

    const store = createEditorStore({
      initialConfig,
      initialHasDraftChanges: true,
      tenant: mockTenant,
    })

    store.getState().updateBlockContent('blk-hero', { title: 'Throwaway Edit' })
    await vi.advanceTimersByTimeAsync(400)

    await store.getState().discardDraft()

    expect(discardStorefrontDraftAction).toHaveBeenCalledTimes(1)
    expect(saveStorefrontDraftAction).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(saveStorefrontDraftAction).not.toHaveBeenCalled()

    const state = store.getState()
    expect(state.hasUnpublishedEdits).toBe(false)
    expect(state.history.past).toEqual([])
    expect(state.history.future).toEqual([])
    expect(state.saveStatus).toBe('saved')
    expect(state.selectedBlockId).toBe('blk-catalog')
    expect(state.theme.themeColor).toBe('#000000')
  })

  it('cancels pending autosave timer before publishDraft, saves then publishes, and surfaces errors', async () => {
    const store = createEditorStore({
      initialConfig,
      initialHasDraftChanges: true,
      tenant: mockTenant,
    })

    store.getState().updateBlockContent('blk-hero', { title: 'Publish Ready' })
    await vi.advanceTimersByTimeAsync(200)

    const published = await store.getState().publishDraft()

    expect(published).toBe('published')
    expect(saveStorefrontDraftAction).toHaveBeenCalledTimes(1)
    expect(publishStorefrontDraftAction).toHaveBeenCalledTimes(1)
    expect(store.getState().hasUnpublishedEdits).toBe(false)
    expect('publishNotification' in store.getState()).toBe(false)

    // No trailing timer fires after publish
    await vi.advanceTimersByTimeAsync(1000)
    expect(saveStorefrontDraftAction).toHaveBeenCalledTimes(1)

    // Save failure before publish surfaces error and skips publish action
    vi.mocked(saveStorefrontDraftAction).mockResolvedValueOnce({
      serverError: 'Save failed before publish',
    })
    const failedPublish = await store.getState().publishDraft()
    expect(failedPublish).toBe('failed')
    expect(store.getState().saveStatus).toBe('error')
    expect(store.getState().publishError).toBe('Save failed before publish')
    expect(publishStorefrontDraftAction).toHaveBeenCalledTimes(1)
  })

  it('saves draft without publishing and returns requires_plan for unpaid or draft-preview tenants', async () => {
    const draftCases: Array<Pick<Tenant, 'packageTier' | 'status'>> = [
      { packageTier: null, status: 'draft' },
      { packageTier: null, status: 'published' },
      { packageTier: 'instan', status: 'draft' },
    ]

    for (const draftCase of draftCases) {
      vi.mocked(saveStorefrontDraftAction).mockClear()
      vi.mocked(publishStorefrontDraftAction).mockClear()

      const store = createEditorStore({
        initialConfig,
        initialHasDraftChanges: true,
        tenant: {
          ...mockTenant,
          packageTier: draftCase.packageTier,
          status: draftCase.status,
        },
      })

      store.getState().updateBlockContent('blk-hero', { title: 'Draft For Checkout' })
      await vi.advanceTimersByTimeAsync(200)

      const result = await store.getState().publishDraft()

      expect(result).toBe('requires_plan')
      expect(saveStorefrontDraftAction).toHaveBeenCalledTimes(1)
      expect(publishStorefrontDraftAction).not.toHaveBeenCalled()
      expect(store.getState().saveStatus).toBe('saved')
      expect(store.getState().hasUnpublishedEdits).toBe(true)
      expect(store.getState().isPublishing).toBe(false)
      expect(store.getState().publishError).toBeNull()

      // No trailing autosave timer fires after gated publish
      await vi.advanceTimersByTimeAsync(1000)
      expect(saveStorefrontDraftAction).toHaveBeenCalledTimes(1)
    }

    // Save failure on unpaid tenant returns failed with inline error and skips navigation
    const unpaidStore = createEditorStore({
      initialConfig,
      initialHasDraftChanges: true,
      tenant: {
        ...mockTenant,
        packageTier: null,
        status: 'draft',
      },
    })
    vi.mocked(saveStorefrontDraftAction).mockResolvedValueOnce({
      serverError: 'Unable to save draft',
    })
    const failedResult = await unpaidStore.getState().publishDraft()
    expect(failedResult).toBe('failed')
    expect(unpaidStore.getState().saveStatus).toBe('error')
    expect(unpaidStore.getState().publishError).toBe('Unable to save draft')
    expect(unpaidStore.getState().isPublishing).toBe(false)
    expect(publishStorefrontDraftAction).not.toHaveBeenCalled()
  })
})
