'use client'

import type { SidebarBlockItem } from './store'
import type { StorefrontBlockType, StorefrontRegion } from '@/features/storefront'

import { cn } from 'cn'
import { ChevronDown, ChevronRight, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { getRegionBlocks, getThemeManifest, STOREFRONT_REGIONS } from '@/features/storefront'

import { useEditorActions, useEditorStore } from './context'

export interface StorefrontEditorSidebarProps {
  className?: string
}

const REGION_LABEL_KEYS: Record<
  StorefrontRegion,
  'sidebar.regions.footer' | 'sidebar.regions.header' | 'sidebar.regions.sections'
> = {
  footer: 'sidebar.regions.footer',
  header: 'sidebar.regions.header',
  sections: 'sidebar.regions.sections',
}

type SectionTranslationKey =
  | 'sections.announcement_bar'
  | 'sections.catalog_grid'
  | 'sections.featured_categories'
  | 'sections.gallery'
  | 'sections.header_nav'
  | 'sections.hero'
  | 'sections.operating_hours'
  | 'sections.reviews'
  | 'sections.storefront_footer'
  | 'sections.story'
  | 'sections.whatsapp_button'

const SECTION_TRANSLATION_KEYS: Record<StorefrontBlockType, SectionTranslationKey> = {
  announcement_bar: 'sections.announcement_bar',
  catalog_grid: 'sections.catalog_grid',
  featured_categories: 'sections.featured_categories',
  gallery: 'sections.gallery',
  header_nav: 'sections.header_nav',
  hero: 'sections.hero',
  operating_hours: 'sections.operating_hours',
  reviews: 'sections.reviews',
  storefront_footer: 'sections.storefront_footer',
  story: 'sections.story',
  whatsapp_button: 'sections.whatsapp_button',
}

export function StorefrontEditorSidebar({ className }: StorefrontEditorSidebarProps) {
  const { categories, layoutId, selectedBlockId, sidebarBlocks } = useEditorStore(
    useShallow(state => ({
      categories: state.categories,
      layoutId: state.theme.layoutId,
      selectedBlockId: state.selectedBlockId,
      sidebarBlocks: state.sidebarBlocks,
    })),
  )
  const { addBlock, deleteBlock, moveBlock, setSelectedBlockId, toggleBlockVisibility } =
    useEditorActions()

  const t = useTranslations('editor')
  const manifest = getThemeManifest(layoutId)
  const [expandedRegions, setExpandedRegions] = useState<Record<StorefrontRegion, boolean>>({
    footer: true,
    header: true,
    sections: true,
  })
  const [openAddRegion, setOpenAddRegion] = useState<StorefrontRegion | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const moveButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const pendingFocusRef = useRef<{ blockId: string; direction: 'down' | 'up' } | null>(null)

  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!pending) return
    pendingFocusRef.current = null
    moveButtonRefs.current.get(`${pending.blockId}:${pending.direction}`)?.focus()
  }, [sidebarBlocks])

  const categoryNameById = new Map(categories.map(category => [category.id, category.name]))

  function toggleRegionExpanded(region: StorefrontRegion) {
    setExpandedRegions(prev => ({
      ...prev,
      [region]: !prev[region],
    }))
  }

  function getBlockLabel(blockType: StorefrontBlockType): string {
    const key = SECTION_TRANSLATION_KEYS[blockType]
    return key ? t(key) : blockType
  }

  function getScopedCategoryHint(block: SidebarBlockItem): string | null {
    if (block.type !== 'catalog_grid' || !block.categoryId) return null
    return categoryNameById.get(block.categoryId) ?? null
  }

  function handleMoveBlock(
    block: SidebarBlockItem,
    index: number,
    regionTotal: number,
    regionLabel: string,
    direction: 'down' | 'up',
  ) {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= regionTotal) {
      return
    }
    if (targetIndex === 0) {
      pendingFocusRef.current = { blockId: block.id, direction: 'down' }
    } else if (targetIndex === regionTotal - 1) {
      pendingFocusRef.current = { blockId: block.id, direction: 'up' }
    }
    moveBlock(block.id, direction)
    setStatusMessage(
      t('sidebar.moveBlockStatus', {
        region: regionLabel,
        section: getBlockLabel(block.type),
        to: String(targetIndex + 1),
        total: String(regionTotal),
      }),
    )
  }

  return (
    <aside
      aria-label={t('sidebar.ariaLabel')}
      className={cn('border-separator bg-card flex w-72 shrink-0 flex-col border-r', className)}
      data-slot="storefront-editor-sidebar"
    >
      <div className="border-separator border-b px-4 py-3">
        <h2 className="text-primary text-sm font-semibold">{t('sidebar.title')}</h2>
        <p className="text-secondary text-xs">{t('sidebar.description')}</p>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
        {STOREFRONT_REGIONS.map(region => {
          const regionLabel = t(REGION_LABEL_KEYS[region])
          const regionBlocks = getRegionBlocks(sidebarBlocks, region)
          const allowedBlockTypes = manifest.allowedBlocks[region] ?? []
          const isExpanded = expandedRegions[region]

          return (
            <section
              key={region}
              aria-label={regionLabel}
              className="border-subtle rounded-lg border"
              data-region={region}
              data-testid={`sidebar-region-${region}`}
            >
              <div className="bg-sunken flex items-center justify-between gap-2 rounded-t-lg px-2.5 py-2">
                <button
                  aria-controls={`region-list-${region}`}
                  aria-expanded={isExpanded}
                  className="focus-visible:outline-focus text-primary flex flex-1 items-center gap-1.5 rounded-sm text-left text-xs font-semibold tracking-wide uppercase focus-visible:outline-2 focus-visible:outline-offset-2"
                  type="button"
                  onClick={() => toggleRegionExpanded(region)}
                >
                  {isExpanded ? (
                    <ChevronDown aria-hidden="true" className="text-secondary size-3.5 shrink-0" />
                  ) : (
                    <ChevronRight aria-hidden="true" className="text-secondary size-3.5 shrink-0" />
                  )}
                  <span>{regionLabel}</span>
                  <span className="text-secondary ml-1 font-normal">({regionBlocks.length})</span>
                </button>

                <Popover
                  open={openAddRegion === region}
                  onOpenChange={open => setOpenAddRegion(open ? region : null)}
                >
                  <PopoverTrigger
                    render={
                      <Button
                        aria-label={t('sidebar.addBlockToRegion', { region: regionLabel })}
                        className="h-7 gap-1 px-2 text-xs"
                        size="sm"
                        type="button"
                        variant="ghost"
                      />
                    }
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    <span>{t('sidebar.addBlock')}</span>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    className="w-56 p-1.5"
                    data-testid={`add-block-popover-${region}`}
                  >
                    <div className="flex flex-col gap-0.5">
                      {allowedBlockTypes.map(blockType => (
                        <button
                          key={blockType}
                          className="hover:bg-sunken focus-visible:outline-focus text-primary flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                          data-testid={`add-block-option-${region}-${blockType}`}
                          type="button"
                          onClick={() => {
                            addBlock(region, blockType)
                            setOpenAddRegion(null)
                          }}
                        >
                          {getBlockLabel(blockType)}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              {isExpanded && (
                <div
                  className="flex flex-col gap-1.5 p-2"
                  data-testid={`region-list-${region}`}
                  id={`region-list-${region}`}
                >
                  {regionBlocks.length === 0 ? (
                    <p className="text-secondary p-2 text-center text-xs">
                      {t('sidebar.emptyRegion')}
                    </p>
                  ) : (
                    regionBlocks.map((block, index) => {
                      const label = getBlockLabel(block.type)
                      const categoryHint = getScopedCategoryHint(block)
                      const isSelected = selectedBlockId === block.id
                      const isFirst = index === 0
                      const isLast = index === regionBlocks.length - 1

                      return (
                        <div
                          key={block.id}
                          data-block-id={block.id}
                          data-selected={isSelected}
                          className={cn(
                            'flex items-center justify-between gap-1 rounded-lg border p-2 transition-colors',
                            isSelected
                              ? 'border-accent-border bg-accent-subtle'
                              : 'border-subtle hover:bg-sunken',
                            !block.isVisible && 'opacity-60',
                          )}
                        >
                          <button
                            className="focus-visible:outline-focus text-primary min-w-0 flex-1 rounded-sm text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
                            type="button"
                            onClick={() => setSelectedBlockId(block.id)}
                          >
                            <span className="block truncate">{label}</span>
                            {categoryHint && (
                              <span className="text-secondary block truncate text-[11px] font-normal">
                                {categoryHint}
                              </span>
                            )}
                          </button>

                          <div className="flex shrink-0 items-center gap-3">
                            <Button
                              ref={el => {
                                const refKey = `${block.id}:up`
                                if (el) {
                                  moveButtonRefs.current.set(refKey, el)
                                } else {
                                  moveButtonRefs.current.delete(refKey)
                                }
                              }}
                              aria-label={t('sidebar.moveBlockUp', { section: label })}
                              className="text-secondary hover:text-primary"
                              disabled={isFirst}
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                handleMoveBlock(
                                  block,
                                  index,
                                  regionBlocks.length,
                                  regionLabel,
                                  'up',
                                )
                              }
                            >
                              <ChevronUp />
                            </Button>

                            <Button
                              ref={el => {
                                const refKey = `${block.id}:down`
                                if (el) {
                                  moveButtonRefs.current.set(refKey, el)
                                } else {
                                  moveButtonRefs.current.delete(refKey)
                                }
                              }}
                              aria-label={t('sidebar.moveBlockDown', { section: label })}
                              className="text-secondary hover:text-primary"
                              disabled={isLast}
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                handleMoveBlock(
                                  block,
                                  index,
                                  regionBlocks.length,
                                  regionLabel,
                                  'down',
                                )
                              }
                            >
                              <ChevronDown />
                            </Button>

                            <Switch
                              aria-label={t('sidebar.toggleVisibility', { section: label })}
                              checked={block.isVisible}
                              size="sm"
                              onCheckedChange={checked => toggleBlockVisibility(block.id, checked)}
                            />

                            <Button
                              aria-label={t('sidebar.deleteBlock', { section: label })}
                              className="text-secondary hover:text-primary"
                              size="icon-sm"
                              type="button"
                              variant="ghost"
                              onClick={() => deleteBlock(block.id)}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>
      <p aria-live="polite" className="sr-only" role="status">
        {statusMessage}
      </p>
    </aside>
  )
}
