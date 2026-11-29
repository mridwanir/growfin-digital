'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect } from 'react'

export interface PrototypeVariantOption {
  key: string
  label: string
}

export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: PrototypeVariantOption[]
  current: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const activeIndex = Math.max(
    0,
    variants.findIndex(v => v.key === current),
  )
  const activeVariant = variants[activeIndex] ?? variants[0]

  const navigateToIndex = useCallback(
    (nextIndex: number) => {
      if (variants.length === 0) return
      const wrappedIndex = (nextIndex + variants.length) % variants.length
      const nextVariant = variants[wrappedIndex]
      if (!nextVariant) return

      const params = new URLSearchParams(searchParams.toString())
      params.set('variant', nextVariant.key)
      const query = params.toString()
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams, variants],
  )

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' || variants.length <= 1) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

      const target = event.target
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[contenteditable="true"], [contenteditable=""]')
        ) {
          return
        }
      }

      event.preventDefault()
      if (event.key === 'ArrowLeft') {
        navigateToIndex(activeIndex - 1)
      } else {
        navigateToIndex(activeIndex + 1)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeIndex, navigateToIndex, variants.length])

  if (process.env.NODE_ENV === 'production' || !activeVariant) {
    return null
  }

  return (
    <div
      role="navigation"
      aria-label="Prototype variant switcher"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full border border-zinc-700/80 bg-zinc-950/95 px-2 py-1.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-md"
    >
      <button
        type="button"
        onClick={() => navigateToIndex(activeIndex - 1)}
        aria-label="Previous prototype variant"
        className="flex size-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronLeft className="size-4" />
      </button>

      <span className="px-2.5 whitespace-nowrap select-none">
        <span className="font-semibold text-white">{activeVariant.key}</span>{' '}
        <span className="text-zinc-300">({activeVariant.label})</span>
      </span>

      <button
        type="button"
        onClick={() => navigateToIndex(activeIndex + 1)}
        aria-label="Next prototype variant"
        className="flex size-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  )
}
