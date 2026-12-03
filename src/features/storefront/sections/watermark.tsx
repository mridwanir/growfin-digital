import type { StorefrontWatermarkLabels } from '../i18n'

import Link from 'next/link'

import { MeracikWordmark } from '@/components/brand/meracik-wordmark'
import { cn } from '@/lib/utils'

export interface MeracikWatermarkProps {
  className?: string
  href?: string
  labels: StorefrontWatermarkLabels
}

export function MeracikWatermark({
  className,
  href = 'https://meracik.web.id',
  labels,
}: MeracikWatermarkProps) {
  return (
    <aside
      aria-label={labels.asideLabel}
      className={cn(
        'pointer-events-auto fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-45 -translate-x-1/2',
        className,
      )}
    >
      <Link
        aria-label={labels.linkLabel}
        className="group border-subtle bg-raised/90 text-body hover:border-accent-border hover:bg-raised focus-visible:outline-focus shadow-floating flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium whitespace-nowrap backdrop-blur-md transition-all duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-95"
        href={href}
        rel="noopener noreferrer"
        target="_blank"
      >
        <span
          aria-hidden="true"
          className="text-warning-solid text-sm leading-none font-extrabold drop-shadow select-none"
        >
          ⚡
        </span>
        <span className="text-secondary">
          {labels.madeWith} <MeracikWordmark size="sm" />
        </span>
        <span aria-hidden="true" className="text-secondary font-bold select-none">
          —
        </span>
        <span className="text-accent-text decoration-accent-text/40 group-hover:text-accent-text-active font-bold underline underline-offset-2">
          {labels.createFreeCta}
        </span>
      </Link>
    </aside>
  )
}
