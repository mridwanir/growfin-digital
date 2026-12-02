'use client'

import type { CartStore } from '../cart/store'

import { Search, ShoppingBag } from 'lucide-react'
import { useContext, useState } from 'react'
import { useStore } from 'zustand'

import { CartStoreContext } from '../cart/context'

export interface HeaderNavSearchTriggerProps {
  placeholder: string
}

export function HeaderNavSearchTrigger({ placeholder }: HeaderNavSearchTriggerProps) {
  const [query, setQuery] = useState('')

  return (
    <form
      className="relative mx-auto max-w-md flex-1"
      role="search"
      onSubmit={event => {
        event.preventDefault()
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('growfin:catalog-search', { detail: query }))
          const catalog = document.getElementById('catalog')
          catalog?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      }}
    >
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/40"
      />
      <input
        aria-label={placeholder}
        className="w-full rounded-full border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) py-2 pr-4 pl-10 text-sm text-white/90 outline-none placeholder:text-white/40 focus-visible:ring-2 focus-visible:ring-(--storefront-accent,#C6936B)"
        placeholder={placeholder}
        type="search"
        value={query}
        onChange={event => {
          const nextValue = event.target.value
          setQuery(nextValue)
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('growfin:catalog-search', { detail: nextValue }))
          }
        }}
      />
    </form>
  )
}

function ConnectedTrayCount({ store }: { store: CartStore }) {
  const count = useStore(store, state =>
    state.items.reduce((totalCount, item) => totalCount + item.quantity, 0),
  )

  if (count <= 0) {
    return null
  }

  return (
    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-(--rc-espresso,#110D0A) px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
      {count}
    </span>
  )
}

export interface HeaderNavTrayTriggerProps {
  label: string
}

export function HeaderNavTrayTrigger({ label }: HeaderNavTrayTriggerProps) {
  const store = useContext(CartStoreContext)

  return (
    <button
      aria-label={label}
      className="relative inline-flex shrink-0 items-center gap-2 rounded-full bg-(--storefront-accent,#C6936B) px-4 py-2 text-xs font-semibold text-(--rc-espresso,#110D0A) transition-colors hover:bg-(--storefront-accent-hover,#D4A37D) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--storefront-accent-hover,#D4A37D)"
      data-action="open-cart"
      type="button"
      onClick={() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('growfin:open-cart'))
        }
      }}
    >
      <ShoppingBag aria-hidden="true" className="size-3.5" />
      <span>{label}</span>
      {store ? <ConnectedTrayCount store={store} /> : null}
    </button>
  )
}
