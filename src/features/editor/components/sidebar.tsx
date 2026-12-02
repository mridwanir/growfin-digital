'use client'

import type {
  SectionType,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontSection,
} from '@/db/schema/storefront'

import { cn } from 'cn'
import { ChevronDown, ChevronUp } from 'lucide-react'

import { IconButton } from '@/components/ui/icon-button'
import { Switch } from '@/components/ui/switch'

import { useStorefrontEditor } from './context'

const SECTION_LABELS: Partial<Record<StorefrontBlockType | SectionType, string>> = {
  announcement_bar: 'Announcement bar',
  catalog: 'Catalog',
  catalog_grid: 'Catalog grid',
  featured_categories: 'Featured categories',
  footer: 'Footer',
  gallery: 'Gallery',
  header_nav: 'Header nav',
  hero: 'Hero',
  operating_hours: 'Operating hours',
  reviews: 'Reviews',
  storefront_footer: 'Footer',
  story: 'Story',
  whatsapp_button: 'WhatsApp button',
}

export interface StorefrontEditorSidebarProps {
  className?: string
}

export function StorefrontEditorSidebar({ className }: StorefrontEditorSidebarProps) {
  const {
    moveSection,
    sections,
    selectedSectionId,
    setSelectedSectionId,
    toggleSectionVisibility,
  } = useStorefrontEditor()

  return (
    <aside
      aria-label="Storefront sections"
      className={cn('border-separator bg-card flex w-64 shrink-0 flex-col border-r', className)}
      data-slot="storefront-editor-sidebar"
    >
      <div className="border-separator border-b px-4 py-3">
        <h2 className="text-primary text-sm font-semibold">Sections</h2>
        <p className="text-secondary text-xs">Reorder sections or toggle their visibility.</p>
      </div>

      <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-2">
        {sections.map((section: StorefrontBlock | StorefrontSection, index: number) => {
          const label = SECTION_LABELS[section.type] ?? section.type
          const isSelected = selectedSectionId === section.id
          const isFirst = index === 0
          const isLast = index === sections.length - 1

          return (
            <div
              key={section.id}
              data-selected={isSelected}
              className={cn(
                'flex items-center justify-between gap-1 rounded-lg border p-2 transition-colors',
                isSelected
                  ? 'border-accent-border bg-accent-subtle'
                  : 'border-subtle hover:bg-sunken',
                !section.isVisible && 'opacity-60',
              )}
            >
              <button
                className="focus-visible:outline-focus text-primary flex flex-1 items-center gap-2 rounded-sm text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
                type="button"
                onClick={() => setSelectedSectionId(section.id)}
              >
                <span>{label}</span>
              </button>

              <div className="flex items-center gap-3">
                <IconButton
                  aria-label={`Move ${label} up`}
                  disabled={isFirst}
                  size="sm"
                  tone="subtle"
                  type="button"
                  onClick={() => moveSection(section.id, 'up')}
                >
                  <ChevronUp />
                </IconButton>

                <IconButton
                  aria-label={`Move ${label} down`}
                  disabled={isLast}
                  size="sm"
                  tone="subtle"
                  type="button"
                  onClick={() => moveSection(section.id, 'down')}
                >
                  <ChevronDown />
                </IconButton>

                <div className="ml-1 flex items-center">
                  <Switch
                    aria-label={`Toggle ${label} visibility`}
                    checked={section.isVisible}
                    size="sm"
                    onCheckedChange={checked => toggleSectionVisibility(section.id, checked)}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
