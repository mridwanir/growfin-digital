'use client'

import { Search } from 'lucide-react'
import { useState } from 'react'

import { useOptionalStorefrontCatalogFilter } from '../catalog/filter-context'

export interface HeaderNavSearchTriggerProps {
  placeholder: string
}

export function HeaderNavSearchTrigger({ placeholder }: HeaderNavSearchTriggerProps) {
  const filterContext = useOptionalStorefrontCatalogFilter()
  const [localQuery, setLocalQuery] = useState('')
  const query = filterContext ? filterContext.searchQuery : localQuery
  const setQuery = filterContext ? filterContext.setSearchQuery : setLocalQuery

  return (
    <form
      className="relative mx-auto max-w-md flex-1"
      role="search"
      onSubmit={event => {
        event.preventDefault()
        if (typeof window !== 'undefined') {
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
        className="w-full rounded-full border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) py-2 pr-4 pl-10 text-base text-white/90 outline-none placeholder:text-white/40 focus-visible:ring-2 focus-visible:ring-(--storefront-accent,#C6936B)"
        placeholder={placeholder}
        type="search"
        value={query}
        onChange={event => {
          setQuery(event.target.value)
        }}
      />
    </form>
  )
}
