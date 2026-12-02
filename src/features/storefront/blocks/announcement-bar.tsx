import type { AnnouncementBarContent, StorefrontBlock } from '../types'

import { cn } from 'cn'

export interface AnnouncementBarBlockProps {
  block: StorefrontBlock<AnnouncementBarContent>
  className?: string
}

export function AnnouncementBarBlock({ block, className }: AnnouncementBarBlockProps) {
  const text = block.content?.text?.trim() || ''
  const linkLabel = block.content?.linkLabel?.trim() || ''
  const linkHref = block.content?.linkHref?.trim() || '#'

  if (!text && !linkLabel) {
    return null
  }

  return (
    <div
      data-block-id={block.id}
      data-slot="announcement-bar"
      className={cn(
        'relative border-b border-(--rc-border-dark,#2A221C) bg-(--rc-espresso,#110D0A) px-4 py-2 text-center font-sans text-xs font-medium text-(--rc-cream,#FAF7F2)/85 sm:px-6',
        className,
      )}
    >
      {text && <span>{text}</span>}
      {linkLabel && (
        <a
          className="ml-2 font-semibold text-(--storefront-accent-hover,#D4A37D) underline underline-offset-2 transition-colors hover:text-white"
          href={linkHref}
        >
          {linkLabel}
        </a>
      )}
    </div>
  )
}
