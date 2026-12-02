'use client'

import type { ReactNode } from 'react'

import type { StorefrontBlockType } from '../types'

import { cn } from 'cn'

export interface PreviewBlockFrameProps {
  blockId: string
  blockType: StorefrontBlockType
  children: ReactNode
  isSelected: boolean
  label: string
  onSelectBlock?: (blockId: string) => void
}

export function PreviewBlockFrame({
  blockId,
  blockType,
  children,
  isSelected,
  label,
  onSelectBlock,
}: PreviewBlockFrameProps) {
  const isStickyHeader = blockType === 'header_nav'
  const isFloatingFab = blockType === 'whatsapp_button'

  return (
    <div
      data-preview-block-id={blockId}
      data-preview-block-type={blockType}
      data-selected={isSelected ? 'true' : 'false'}
      onClick={event => {
        if (!onSelectBlock) return
        if (event.target instanceof Element && event.target.closest('a')) {
          event.preventDefault()
        }
        event.stopPropagation()
        onSelectBlock(blockId)
      }}
      className={cn(
        'relative isolate',
        isStickyHeader && 'sticky top-0 z-30',
        isFloatingFab && 'fixed right-5 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30',
        onSelectBlock && 'cursor-pointer',
      )}
    >
      {children}
      {isSelected && (
        <>
          <div
            aria-hidden="true"
            className="ring-focus pointer-events-none absolute inset-0 z-20 ring-2 ring-inset"
            data-slot="preview-block-selection-ring"
          />
          <span
            className="bg-accent-solid text-on-accent pointer-events-none absolute top-0 left-0 z-20 rounded-br-lg px-2.5 py-1 text-xs font-semibold"
            data-slot="preview-block-selection-pill"
          >
            {label}
          </span>
        </>
      )}
    </div>
  )
}
