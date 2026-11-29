'use client'

// PROTOTYPE WORKBENCH: /prototype/storefront-engine
// Three structurally distinct Roast Craft variants switchable via ?variant=A|B|C
// with a collapsible Prototype Engine Bar for block building, undo/redo, viewport, theme, intent, and state.

import type {
  BlockType,
  StorefrontBlock,
  StorefrontRegion,
  TransactionIntent,
} from '@/features/storefront/prototype-engine'

import { cn } from 'cn'
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Layers,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Redo2,
  RotateCcw,
  Smartphone,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { PrototypeSwitcher } from '@/components/ui/prototype-switcher'
import {
  BLOCK_CATALOG,
  CatalogFilterProvider,
  createHistory,
  INITIAL_ROAST_CRAFT_BLOCKS,
  MOCK_CATEGORIES,
  MOCK_PRODUCTS,
  MOCK_TENANT_BASE,
  MOCK_TESTIMONIALS,
  ROAST_CRAFT_MANIFEST,
  TRANSACTION_INTENT_ADAPTERS,
  UPCOMING_THEMES,
  addBlock,
  deleteBlock,
  getRegionBlocks,
  moveBlock,
  pushHistory,
  redoHistory,
  StorefrontIntent,
  toggleBlockVisibility,
  undoHistory,
  updateBlockContent,
} from '@/features/storefront/prototype-engine'

import { VariantA } from './variants/variant-a'
import { VariantB } from './variants/variant-b'
import { VariantC } from './variants/variant-c'

const VARIANT_OPTIONS = [
  { key: 'A', label: 'Light Roastery Editorial' },
  { key: 'B', label: 'Caramel & Espresso Origin' },
  { key: 'C', label: 'Azure Studio Clean' },
] as const

const REGION_LABELS: Record<StorefrontRegion, string> = {
  header: 'HEADER',
  sections: 'SECTIONS',
  footer: 'FOOTER',
}

const INTENT_OPTIONS: { key: TransactionIntent; label: string }[] = [
  { key: 'direct_order', label: 'Direct order' },
  { key: 'appointment_booking', label: 'Appointment & booking' },
  { key: 'inquiry_quote', label: 'Inquiry & quote' },
  { key: 'reservation', label: 'Room or table reservations' },
]

export function PrototypeWorkbench() {
  const searchParams = useSearchParams()
  const variantParam = searchParams.get('variant')
  const variant = (variantParam ?? 'B').toUpperCase()

  // ─── Block state with undo/redo ──────────────────────────────────
  const [history, setHistory] = useState(() => createHistory([...INITIAL_ROAST_CRAFT_BLOCKS]))
  const blocks = history.present

  const pushBlocks = useCallback(
    (next: StorefrontBlock[]) => setHistory(prev => pushHistory(prev, next)),
    [],
  )
  const handleUndo = useCallback(() => setHistory(prev => undoHistory(prev)), [])
  const handleRedo = useCallback(() => setHistory(prev => redoHistory(prev)), [])
  const handleReset = useCallback(
    () => setHistory(createHistory([...INITIAL_ROAST_CRAFT_BLOCKS])),
    [],
  )

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const isInput =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      if (isInput) return

      if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        handleUndo()
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'z' && e.shiftKey) {
        e.preventDefault()
        handleRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleUndo, handleRedo])

  // ─── Workbench UI state ──────────────────────────────────────────
  const [barOpen, setBarOpen] = useState(true)
  const [builderOpen, setBuilderOpen] = useState(false)
  const [stateDrawerOpen, setStateDrawerOpen] = useState(false)
  const [themeModalOpen, setThemeModalOpen] = useState(false)
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop')
  const [intent, setIntent] = useState<TransactionIntent>('direct_order')
  const [whatsappEnabled, setWhatsappEnabled] = useState(true)
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)

  // ─── Block operations ────────────────────────────────────────────
  const handleAddBlock = useCallback(
    (region: StorefrontRegion, type: BlockType) => {
      pushBlocks(addBlock(blocks, region, type))
    },
    [blocks, pushBlocks],
  )
  const handleDeleteBlock = useCallback(
    (blockId: string) => {
      pushBlocks(deleteBlock(blocks, blockId))
      if (selectedBlockId === blockId) setSelectedBlockId(null)
    },
    [blocks, pushBlocks, selectedBlockId],
  )
  const handleMoveBlock = useCallback(
    (blockId: string, dir: 'up' | 'down') => {
      pushBlocks(moveBlock(blocks, blockId, dir))
    },
    [blocks, pushBlocks],
  )
  const handleToggleVisibility = useCallback(
    (blockId: string) => {
      pushBlocks(toggleBlockVisibility(blocks, blockId))
    },
    [blocks, pushBlocks],
  )
  const handleUpdateContent = useCallback(
    (blockId: string, patch: Record<string, unknown>) => {
      pushBlocks(updateBlockContent(blocks, blockId, patch))
    },
    [blocks, pushBlocks],
  )

  // ─── Render active variant ──────────────────────────────────────
  const variantProps = useMemo(
    () => ({
      blocks,
      tenant: MOCK_TENANT_BASE,
      categories: MOCK_CATEGORIES,
      products: MOCK_PRODUCTS,
      testimonials: MOCK_TESTIMONIALS,
      selectedBlockId,
      onSelectBlock: setSelectedBlockId,
    }),
    [blocks, selectedBlockId],
  )

  const VariantComponent = variant === 'C' ? VariantC : variant === 'B' ? VariantB : VariantA

  return (
    <div className="relative min-h-screen">
      {/* ─── Top bar ──────────────────────────────────────────────── */}
      <div className="sticky top-0 z-40 border-b bg-[#1A1A1A] text-white">
        <div className="flex items-center justify-between px-4 py-2">
          <button
            onClick={() => setBarOpen(!barOpen)}
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/70 hover:text-white"
          >
            {barOpen ? <PanelLeftClose className="size-3.5" /> : <PanelLeftOpen className="size-3.5" />}
            <span>PROTOTYPE BENCH · TICKET #57</span>
          </button>
          {barOpen && (
            <div className="flex items-center gap-2">
              {/* Builder drawer toggle */}
              <button
                onClick={() => setBuilderOpen(!builderOpen)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  builderOpen ? 'bg-white/20 text-white' : 'bg-white/10 text-white/70 hover:bg-white/15',
                )}
              >
                <Layers className="size-3.5" />
                3-Region Builder
              </button>
              {/* Undo/Redo/Reset */}
              <div className="flex items-center gap-1 rounded-md bg-white/10 px-1 py-0.5">
                <button onClick={handleUndo} disabled={history.past.length === 0} className="rounded p-1 text-white/70 hover:text-white disabled:opacity-30" title="Undo (Ctrl+Z)">
                  <Undo2 className="size-3.5" />
                </button>
                <button onClick={handleRedo} disabled={history.future.length === 0} className="rounded p-1 text-white/70 hover:text-white disabled:opacity-30" title="Redo (Ctrl+Shift+Z)">
                  <Redo2 className="size-3.5" />
                </button>
                <button onClick={handleReset} className="rounded p-1 text-white/70 hover:text-white" title="Reset">
                  <RotateCcw className="size-3.5" />
                </button>
              </div>
              {/* Viewport toggle */}
              <div className="flex items-center gap-1 rounded-md bg-white/10 px-1 py-0.5">
                <button
                  onClick={() => setViewport('desktop')}
                  className={cn('rounded p-1', viewport === 'desktop' ? 'bg-white/20 text-white' : 'text-white/50 hover:text-white')}
                  title="Desktop"
                >
                  <Monitor className="size-3.5" />
                </button>
                <button
                  onClick={() => setViewport('mobile')}
                  className={cn('rounded p-1', viewport === 'mobile' ? 'bg-white/20 text-white' : 'text-white/50 hover:text-white')}
                  title="Mobile (390px)"
                >
                  <Smartphone className="size-3.5" />
                </button>
              </div>
              {/* Theme switcher */}
              <button
                onClick={() => setThemeModalOpen(!themeModalOpen)}
                className="rounded-md bg-white/10 px-3 py-1.5 text-xs font-medium text-white/70 hover:bg-white/15 hover:text-white"
              >
                Theme
              </button>
              {/* Transaction intent */}
              <select
                value={intent}
                onChange={e => setIntent(e.target.value as TransactionIntent)}
                className="rounded-md border-0 bg-white/10 px-2 py-1.5 text-xs font-medium text-white/70 outline-none"
              >
                {INTENT_OPTIONS.map(o => (
                  <option key={o.key} value={o.key} className="bg-[#1A1A1A] text-white">
                    {o.label}
                  </option>
                ))}
              </select>
              {/* WhatsApp toggle */}
              <label className="flex items-center gap-1.5 text-xs text-white/60">
                <input
                  type="checkbox"
                  checked={whatsappEnabled}
                  onChange={e => setWhatsappEnabled(e.target.checked)}
                  className="rounded"
                />
                WA valid
              </label>
              {/* Live state */}
              <button
                onClick={() => setStateDrawerOpen(!stateDrawerOpen)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  stateDrawerOpen ? 'bg-emerald-600 text-white' : 'bg-white/10 text-white/70 hover:bg-white/15',
                )}
              >
                Live State
              </button>
            </div>
          )}
        </div>
      </div>

      <StorefrontIntent.Root
        tenant={MOCK_TENANT_BASE}
        intent={intent}
        whatsappEnabled={whatsappEnabled}
      >
        <CatalogFilterProvider>
          <div className="flex">
            {/* ─── Builder panel (left drawer) ─────────────────────────── */}
            {barOpen && builderOpen && (
              <aside className="sticky top-[41px] z-30 h-[calc(100vh-41px)] w-80 shrink-0 overflow-y-auto border-r bg-white p-4" style={{ borderColor: '#DCE0E6' }}>
                <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-gray-500">3-Region Builder</h3>
                {(['header', 'sections', 'footer'] as StorefrontRegion[]).map(region => {
                  const regionBlocks = getRegionBlocks(blocks, region)
                  const allowedTypes = ROAST_CRAFT_MANIFEST.allowedBlocks[region]
                  return (
                    <div key={region} className="mb-6">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-gray-400">{REGION_LABELS[region]}</span>
                        <AddBlockDropdown
                          region={region}
                          allowedTypes={allowedTypes}
                          existingBlocks={regionBlocks}
                          onAdd={handleAddBlock}
                        />
                      </div>
                      {regionBlocks.length === 0 && (
                        <p className="py-2 text-xs text-gray-400">No blocks in this region.</p>
                      )}
                      {regionBlocks.map((block, idx) => (
                        <div
                          key={block.id}
                          className={cn(
                            'mb-1 rounded-lg border p-2.5 transition-all',
                            selectedBlockId === block.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:bg-gray-50',
                            !block.isVisible && 'opacity-50',
                          )}
                          onClick={() => setSelectedBlockId(block.id)}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-gray-700">{BLOCK_CATALOG[block.type]?.label ?? block.type}</span>
                            <div className="flex items-center gap-0.5">
                              <button onClick={(e) => { e.stopPropagation(); handleMoveBlock(block.id, 'up') }} disabled={idx === 0} className="rounded p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20">
                                <ChevronUp className="size-3" />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleMoveBlock(block.id, 'down') }} disabled={idx === regionBlocks.length - 1} className="rounded p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-20">
                                <ChevronDown className="size-3" />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleToggleVisibility(block.id) }} className="rounded p-0.5 text-gray-400 hover:text-gray-700">
                                {block.isVisible ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleDeleteBlock(block.id) }} className="rounded p-0.5 text-gray-400 hover:text-red-600">
                                <Trash2 className="size-3" />
                              </button>
                            </div>
                          </div>
                          {selectedBlockId === block.id && (
                            <SelectedBlockEditor block={block} onUpdate={handleUpdateContent} />
                          )}
                        </div>
                      ))}
                    </div>
                  )
                })}
              </aside>
            )}

            {/* ─── Main viewport ───────────────────────────────────────── */}
            <main className={cn('flex-1 transition-all', viewport === 'mobile' ? 'mx-auto max-w-[390px]' : '')}>
              <VariantComponent {...variantProps} />
              <StorefrontIntent.Sheet />
            </main>

            {/* ─── State drawer (right) ─────────────────────────────────── */}
            {barOpen && stateDrawerOpen && (
              <aside className="sticky top-[41px] z-30 h-[calc(100vh-41px)] w-96 shrink-0 overflow-y-auto border-l bg-gray-50 p-4" style={{ borderColor: '#DCE0E6' }}>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-500">Live State</h3>
                <LiveStatePanel blocks={blocks} intent={intent} whatsappEnabled={whatsappEnabled} />
              </aside>
            )}
          </div>
        </CatalogFilterProvider>
      </StorefrontIntent.Root>

      {/* ─── Theme modal ───────────────────────────────────────── */}
      {themeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setThemeModalOpen(false)}>
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="mb-4 font-heading text-lg font-bold">Theme Switcher</h3>
            <div className="mb-3 rounded-lg border-2 border-blue-500 bg-blue-50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{ROAST_CRAFT_MANIFEST.name}</span>
                <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">Active</span>
              </div>
              <p className="mt-1 text-xs text-gray-500">{ROAST_CRAFT_MANIFEST.tagline}</p>
            </div>
            <div className="space-y-2">
              {UPCOMING_THEMES.map(t => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-gray-200 p-3 opacity-60">
                  <div className="flex items-center gap-3">
                    <div className="size-5 rounded-full" style={{ backgroundColor: t.accentColor }} />
                    <div>
                      <span className="text-sm font-medium">{t.name}</span>
                      <p className="text-xs text-gray-400">{t.tagline}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold text-gray-500">{t.badge}</span>
                </div>
              ))}
            </div>
            <button onClick={() => setThemeModalOpen(false)} className="mt-4 w-full rounded-lg bg-gray-900 py-2 text-sm font-semibold text-white">
              Close
            </button>
          </div>
        </div>
      )}

      {/* ─── Bottom switcher ───────────────────────────────────── */}
      <PrototypeSwitcher
        variants={VARIANT_OPTIONS.map(v => ({ key: v.key, label: v.label }))}
        current={variant}
      />
    </div>
  )
}

// ─── Add block dropdown ──────────────────────────────────────────────
function AddBlockDropdown({
  region,
  allowedTypes,
  existingBlocks,
  onAdd,
}: {
  region: StorefrontRegion
  allowedTypes: BlockType[]
  existingBlocks: StorefrontBlock[]
  onAdd: (region: StorefrontRegion, type: BlockType) => void
}) {
  const [open, setOpen] = useState(false)

  const deferredItem = { type: 'newsletter_signup' as const, label: 'Newsletter signup (deferred)' }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
      >
        <Plus className="size-3" />
        Add
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border bg-white py-1 shadow-lg" style={{ borderColor: '#DCE0E6' }}>
            {allowedTypes.map(type => {
              const def = BLOCK_CATALOG[type]
              if (!def) return null
              const maxReached =
                def.maxPerRegion != null &&
                existingBlocks.filter(b => b.type === type).length >= def.maxPerRegion
              return (
                <button
                  key={type}
                  disabled={maxReached}
                  onClick={() => { onAdd(region, type); setOpen(false) }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="font-medium text-gray-700">{def.label}</span>
                  {maxReached && <span className="ml-auto text-[10px] text-gray-400">max reached</span>}
                </button>
              )
            })}
            {/* Deferred item */}
            {region === 'sections' && (
              <button disabled className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs opacity-40">
                <span className="font-medium text-gray-500">{deferredItem.label}</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ─── Selected block content editor ───────────────────────────────────
function SelectedBlockEditor({
  block,
  onUpdate,
}: {
  block: StorefrontBlock
  onUpdate: (blockId: string, patch: Record<string, unknown>) => void
}) {
  const c = block.content as Record<string, unknown>

  // Show different editors based on block type
  if (block.type === 'catalog_grid') {
    return (
      <div className="mt-2 space-y-2 border-t border-gray-100 pt-2">
        <label className="block">
          <span className="text-[10px] font-medium uppercase tracking-wider text-gray-400">Title</span>
          <input
            type="text"
            value={String(c.title || '')}
            onChange={e => onUpdate(block.id, { title: e.target.value })}
            className="mt-0.5 w-full rounded border border-gray-200 px-2 py-1 text-xs outline-none focus:border-blue-400"
            onClick={e => e.stopPropagation()}
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-medium uppercase tracking-wider text-gray-400">Scope Category ID</span>
          <select
            value={String(c.categoryId || '')}
            onChange={e => onUpdate(block.id, { categoryId: e.target.value || null })}
            className="mt-0.5 w-full rounded border border-gray-200 px-2 py-1 text-xs outline-none focus:border-blue-400"
            onClick={e => e.stopPropagation()}
          >
            <option value="">All categories</option>
            {MOCK_CATEGORIES.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
        </label>
      </div>
    )
  }

  if (block.type === 'hero' || block.type === 'story' || block.type === 'announcement_bar') {
    const titleField = block.type === 'announcement_bar' ? 'text' : 'title'
    return (
      <div className="mt-2 border-t border-gray-100 pt-2">
        <label className="block">
          <span className="text-[10px] font-medium uppercase tracking-wider text-gray-400">
            {block.type === 'announcement_bar' ? 'Text' : 'Headline'}
          </span>
          <input
            type="text"
            value={String(c[titleField] || '')}
            onChange={e => onUpdate(block.id, { [titleField]: e.target.value })}
            className="mt-0.5 w-full rounded border border-gray-200 px-2 py-1 text-xs outline-none focus:border-blue-400"
            onClick={e => e.stopPropagation()}
          />
        </label>
      </div>
    )
  }

  return null
}

// ─── Live state panel ────────────────────────────────────────────────
function LiveStatePanel({
  blocks,
  intent,
  whatsappEnabled,
}: {
  blocks: StorefrontBlock[]
  intent: TransactionIntent
  whatsappEnabled: boolean
}) {
  const intentState = StorefrontIntent.useIntentState()
  const adapter = TRANSACTION_INTENT_ADAPTERS[intent]

  const regions = {
    header: getRegionBlocks(blocks, 'header'),
    sections: getRegionBlocks(blocks, 'sections'),
    footer: getRegionBlocks(blocks, 'footer'),
  }

  const orderSummary =
    intentState.items.length > 0
      ? adapter.formatWhatsAppSummary(intentState.items, intentState.total, {})
      : null

  return (
    <div className="space-y-4 text-xs">
      <section>
        <h4 className="mb-1 font-bold text-gray-500">Regions</h4>
        <pre className="max-h-60 overflow-auto rounded-lg bg-white p-3 text-[10px] leading-relaxed">
          {JSON.stringify(
            {
              header: regions.header.map(b => ({ id: b.id, type: b.type, visible: b.isVisible })),
              sections: regions.sections.map(b => ({ id: b.id, type: b.type, visible: b.isVisible })),
              footer: regions.footer.map(b => ({ id: b.id, type: b.type, visible: b.isVisible })),
            },
            null,
            2,
          )}
        </pre>
      </section>
      <section>
        <h4 className="mb-1 font-bold text-gray-500">Active Intent</h4>
        <div className="rounded-lg bg-white p-3">
          <p><span className="font-semibold">Intent:</span> {intent}</p>
          <p><span className="font-semibold">Label:</span> {adapter.label}</p>
          <p><span className="font-semibold">WhatsApp enabled:</span> {String(whatsappEnabled)}</p>
          <p><span className="font-semibold">WhatsApp valid:</span> {String(intentState.whatsappValid)}</p>
          <p><span className="font-semibold">WA Number:</span> {intentState.waNumber || '(none)'}</p>
        </div>
      </section>
      <section>
        <h4 className="mb-1 font-bold text-gray-500">Cart/Tray ({intentState.count} items)</h4>
        <pre className="max-h-40 overflow-auto rounded-lg bg-white p-3 text-[10px] leading-relaxed">
          {JSON.stringify(intentState.items, null, 2)}
        </pre>
        <p className="mt-1 font-semibold">Total: {intentState.total}</p>
      </section>
      {orderSummary && (
        <section>
          <h4 className="mb-1 font-bold text-gray-500">WhatsApp Order Summary</h4>
          <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 text-[10px] leading-relaxed">
            {orderSummary}
          </pre>
        </section>
      )}
    </div>
  )
}
