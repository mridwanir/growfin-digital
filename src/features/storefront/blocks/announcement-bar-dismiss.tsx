'use client'

import { X } from 'lucide-react'

export interface AnnouncementBarDismissProps {
  label: string
}

export function AnnouncementBarDismiss({ label }: AnnouncementBarDismissProps) {
  return (
    <button
      aria-label={label}
      className="absolute top-1/2 right-4 -translate-y-1/2 rounded-full p-1 text-white/50 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      type="button"
      onClick={event => {
        const bar = event.currentTarget.closest('[data-slot="announcement-bar"]')
        if (bar instanceof HTMLElement) {
          bar.hidden = true
        }
      }}
    >
      <X aria-hidden="true" className="size-3.5" />
    </button>
  )
}
