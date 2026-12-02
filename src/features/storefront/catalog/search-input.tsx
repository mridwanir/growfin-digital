'use client'

import type { ProductCatalogSearchInputProps } from './types'

import { cn } from 'cn'
import { SearchIcon, XIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { useProductCatalog } from './context'

export function ProductCatalogSearchInput({
  value: controlledValue,
  onChange: controlledOnChange,
  placeholder = 'Cari produk...',
  clearSearchLabel = 'Hapus pencarian',
  showIcon = true,
  clearable = true,
  className,
  id = 'catalog-search-input',
  ...props
}: ProductCatalogSearchInputProps) {
  const { searchQuery, setSearchQuery } = useProductCatalog()

  const value = controlledValue !== undefined ? controlledValue : searchQuery
  const onChange = controlledOnChange !== undefined ? controlledOnChange : setSearchQuery

  const handleClear = () => {
    onChange('')
  }

  return (
    <div
      className={cn('relative flex w-full max-w-sm items-center', className)}
      data-slot="catalog-search"
    >
      {showIcon && (
        <SearchIcon
          aria-hidden="true"
          className="text-secondary pointer-events-none absolute left-3 size-4"
          data-icon="inline-start"
        />
      )}

      <input
        aria-label={placeholder}
        id={id}
        placeholder={placeholder}
        role="searchbox"
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        className={cn(
          'border-control bg-card text-primary placeholder:text-secondary hover:border-control-hover focus-visible:outline-focus h-11 w-full rounded-md border py-2 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45',
          showIcon ? 'pl-9' : 'pl-3',
          clearable && value ? 'pr-11' : 'pr-3',
        )}
        {...props}
      />

      {clearable && Boolean(value) && (
        <Button
          aria-label={clearSearchLabel}
          className="text-secondary hover:text-primary absolute right-1 size-9 rounded-full after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2"
          size="icon-sm"
          type="button"
          variant="ghost"
          onClick={handleClear}
        >
          <XIcon />
        </Button>
      )}
    </div>
  )
}
