'use client'

import type { CartStore } from '../cart'

import { cn } from 'cn'
import { ShoppingBag } from 'lucide-react'
import { useContext } from 'react'
import { useStore } from 'zustand'

import { CartStoreContext } from '../cart'
import { useOptionalStorefrontIntent } from './context'

function ConnectedTrayCount({ store }: { store: CartStore }) {
  const count = useStore(store, state =>
    state.items.reduce((totalCount, item) => totalCount + item.quantity, 0),
  )

  if (count <= 0) {
    return null
  }

  return (
    <span
      className="inline-flex min-w-5 items-center justify-center rounded-full bg-(--rc-espresso,#110D0A) px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums"
      data-slot="tray-trigger-count"
    >
      {count}
    </span>
  )
}

export interface StorefrontIntentTrayTriggerProps {
  className?: string
  fallbackLabel?: string
  label?: string
  onClick?: () => void
}

export function StorefrontIntentTrayTrigger({
  className,
  fallbackLabel,
  label,
  onClick,
}: StorefrontIntentTrayTriggerProps) {
  const intent = useOptionalStorefrontIntent()
  const store = useContext(CartStoreContext)
  const resolvedLabel =
    label ?? (intent ? intent.adapter.getTrayLabel(intent.chrome) : undefined) ?? fallbackLabel
  if (!resolvedLabel) {
    throw new Error(
      'StorefrontIntent.TrayTrigger requires StorefrontIntent.Root or an explicit label/fallbackLabel prop',
    )
  }

  return (
    <button
      aria-label={resolvedLabel}
      data-action="open-cart"
      data-slot="tray-trigger"
      type="button"
      onClick={() => {
        onClick?.()
        intent?.setSheetOpen(true)
      }}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full bg-(--storefront-accent,#C6936B) px-4 py-2 text-xs font-semibold text-(--rc-espresso,#110D0A) transition-colors hover:bg-(--storefront-accent-hover,#D4A37D) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--storefront-accent-hover,#D4A37D)',
        className,
      )}
    >
      <ShoppingBag aria-hidden="true" className="size-3.5" />
      <span>{resolvedLabel}</span>
      {store ? <ConnectedTrayCount store={store} /> : null}
    </button>
  )
}
