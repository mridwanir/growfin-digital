'use client'

import type { Options } from 'nuqs'

import type { NormalizedCatalogFilterState } from '../filters'
import type {
  CatalogCategory,
  CatalogFilterState,
  CatalogProductSort,
  CatalogStockFilter,
} from '../types'
import type { ProductStatus } from '@/db/schema/catalog'

import { ListFilterIcon, SearchIcon, XIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { debounce } from 'nuqs'
import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { PRODUCT_STATUSES } from '@/db/schema/catalog'

import { CATALOG_SORT_OPTIONS } from '../schemas'

const POPOVER_STOCK_FILTERS: readonly CatalogStockFilter[] = ['low', 'out']
export interface ToolbarFiltersProps {
  categories: CatalogCategory[]
  filterState: NormalizedCatalogFilterState
  onClearAll: () => void
  onFilterChange: (
    patch: Partial<CatalogFilterState>,
    options?: Pick<Options, 'limitUrlUpdates'>,
  ) => void
  statusCounts: Record<ProductStatus, number>
}
function toggleArrayValue<T extends string>(items: T[], value: T, checked: boolean): T[] {
  if (checked) {
    return items.includes(value) ? items : [...items, value]
  }
  return items.filter(item => item !== value)
}

export function ToolbarFilters({
  categories,
  filterState,
  onClearAll,
  onFilterChange,
  statusCounts,
}: ToolbarFiltersProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()

  const [popoverOpen, setPopoverOpen] = useState(false)
  const [draftStatus, setDraftStatus] = useState<ProductStatus[]>(filterState.status)
  const [draftCategory, setDraftCategory] = useState<string[]>(filterState.category)
  const [draftStock, setDraftStock] = useState<CatalogStockFilter[]>(filterState.stock)

  const activeFacetCount =
    filterState.status.length + filterState.category.length + filterState.stock.length
  const hasAnyActiveFilter = filterState.q.length > 0 || activeFacetCount > 0

  const categoryNameById = new Map<string, string>()
  for (const cat of categories) {
    categoryNameById.set(cat.id, cat.name)
  }

  const handlePopoverOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftStatus(filterState.status)
      setDraftCategory(filterState.category)
      setDraftStock(filterState.stock)
    }
    setPopoverOpen(nextOpen)
  }

  const handleResetDraft = () => {
    setDraftStatus([])
    setDraftCategory([])
    setDraftStock([])
  }

  const handleApplyFilters = () => {
    onFilterChange({
      category: draftCategory,
      status: draftStatus,
      stock: draftStock,
    })
    setPopoverOpen(false)
  }

  const getStockLabel = (stockFilter: CatalogStockFilter): string => {
    switch (stockFilter) {
      case 'low':
        return t('filters.stockLow')
      case 'out':
        return t('filters.stockOut')
      case 'untracked':
        return t('filters.stockUntracked')
    }
  }

  const activeChips: Array<{ key: string; label: string; onRemove: () => void }> = []

  if (filterState.q.length > 0) {
    activeChips.push({
      key: 'q',
      label: t('filters.chipSearch', { query: filterState.q }),
      onRemove: () => onFilterChange({ q: '' }),
    })
  }

  for (const statusValue of filterState.status) {
    const label = t(`statusBadges.${statusValue}`)
    activeChips.push({
      key: `status-${statusValue}`,
      label: t('filters.chipStatus', { label }),
      onRemove: () =>
        onFilterChange({
          status: filterState.status.filter(item => item !== statusValue),
        }),
    })
  }

  for (const categoryValue of filterState.category) {
    const label =
      categoryValue === 'uncategorized'
        ? t('filters.uncategorized')
        : (categoryNameById.get(categoryValue) ?? categoryValue)
    activeChips.push({
      key: `category-${categoryValue}`,
      label: t('filters.chipCategory', { label }),
      onRemove: () =>
        onFilterChange({
          category: filterState.category.filter(item => item !== categoryValue),
        }),
    })
  }

  for (const stockValue of filterState.stock) {
    const label = getStockLabel(stockValue)
    activeChips.push({
      key: `stock-${stockValue}`,
      label: t('filters.chipStock', { label }),
      onRemove: () =>
        onFilterChange({
          stock: filterState.stock.filter(item => item !== stockValue),
        }),
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <SearchIcon
            aria-hidden="true"
            className="text-secondary pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          />
          <Input
            aria-label={t('table.searchPlaceholder')}
            className="pl-10"
            placeholder={t('table.searchPlaceholder')}
            type="search"
            value={filterState.q}
            onChange={e =>
              onFilterChange(
                { q: e.target.value },
                { limitUrlUpdates: e.target.value === '' ? undefined : debounce(300) },
              )
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Popover open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
            <PopoverTrigger
              render={
                <Button size="default" type="button" variant="outline">
                  <ListFilterIcon aria-hidden="true" data-icon="inline-start" />
                  {activeFacetCount > 0
                    ? t('filters.buttonWithCount', { count: formatter.number(activeFacetCount) })
                    : t('filters.button')}
                </Button>
              }
            />
            <PopoverContent
              align="end"
              className="max-h-[min(75dvh,30rem)] w-80 overflow-y-auto overscroll-contain p-4"
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <span className="text-primary text-xs font-semibold tracking-wider uppercase">
                    {t('filters.statusLabel')}
                  </span>
                  <div className="flex flex-col gap-2">
                    {PRODUCT_STATUSES.map(statusOption => {
                      const checked = draftStatus.includes(statusOption)
                      return (
                        <label
                          key={statusOption}
                          className="text-body flex cursor-pointer items-center justify-between gap-2 text-sm select-none"
                        >
                          <span className="flex items-center gap-2.5">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={nextChecked =>
                                setDraftStatus(prev =>
                                  toggleArrayValue(prev, statusOption, nextChecked),
                                )
                              }
                            />
                            <span>{t(`statusBadges.${statusOption}`)}</span>
                          </span>
                          <span className="text-secondary text-xs tabular-nums">
                            {formatter.number(statusCounts[statusOption])}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <Separator />

                <div className="flex flex-col gap-2">
                  <span className="text-primary text-xs font-semibold tracking-wider uppercase">
                    {t('filters.categoryLabel')}
                  </span>
                  <div className="flex flex-col gap-2">
                    <label className="text-body flex cursor-pointer items-center gap-2.5 text-sm select-none">
                      <Checkbox
                        checked={draftCategory.includes('uncategorized')}
                        onCheckedChange={nextChecked =>
                          setDraftCategory(prev =>
                            toggleArrayValue(prev, 'uncategorized', nextChecked),
                          )
                        }
                      />
                      <span>{t('filters.uncategorized')}</span>
                    </label>
                    {categories.map(category => {
                      const checked = draftCategory.includes(category.id)
                      return (
                        <label
                          key={category.id}
                          className="text-body flex cursor-pointer items-center justify-between gap-2 text-sm select-none"
                        >
                          <span className="flex items-center gap-2.5">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={nextChecked =>
                                setDraftCategory(prev =>
                                  toggleArrayValue(prev, category.id, nextChecked),
                                )
                              }
                            />
                            <span className="truncate">{category.name}</span>
                          </span>
                          <span className="text-secondary text-xs tabular-nums">
                            {formatter.number(category.productCount)}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <Separator />

                <div className="flex flex-col gap-2">
                  <span className="text-primary text-xs font-semibold tracking-wider uppercase">
                    {t('filters.stockLabel')}
                  </span>
                  <div className="flex flex-col gap-2">
                    {POPOVER_STOCK_FILTERS.map(stockOption => {
                      const checked = draftStock.includes(stockOption)
                      return (
                        <label
                          key={stockOption}
                          className="text-body flex cursor-pointer items-center gap-2.5 text-sm select-none"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={nextChecked =>
                              setDraftStock(prev =>
                                toggleArrayValue(prev, stockOption, nextChecked),
                              )
                            }
                          />
                          <span>{getStockLabel(stockOption)}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <Separator />

                <div className="flex items-center justify-between gap-2">
                  <Button size="sm" type="button" variant="ghost" onClick={handleResetDraft}>
                    {t('filters.reset')}
                  </Button>
                  <Button size="sm" type="button" variant="default" onClick={handleApplyFilters}>
                    {t('filters.apply')}
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <Select
            value={filterState.sort}
            onValueChange={nextSort => {
              if (nextSort) {
                onFilterChange({ sort: nextSort as CatalogProductSort })
              }
            }}
          >
            <SelectTrigger aria-label={t('sort.label')} className="min-w-44">
              <SelectValue>{t(`sort.${filterState.sort}`)}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
              {CATALOG_SORT_OPTIONS.map(sortOption => (
                <SelectItem key={sortOption} value={sortOption}>
                  {t(`sort.${sortOption}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {hasAnyActiveFilter && (
        <div className="flex flex-wrap items-center gap-2">
          {activeChips.map(chip => (
            <Badge key={chip.key} className="gap-1.5 pr-1.5" size="md" tone="neutral">
              <span>{chip.label}</span>
              <button
                aria-label={t('filters.removeFilter', { label: chip.label })}
                className="text-secondary hover:text-primary focus-visible:outline-focus inline-flex size-4 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-1"
                type="button"
                onClick={() => chip.onRemove()}
              >
                <XIcon aria-hidden="true" className="size-3" />
              </button>
            </Badge>
          ))}
          <Button size="sm" type="button" variant="ghost" onClick={onClearAll}>
            {t('filters.clearAll')}
          </Button>
        </div>
      )}
    </div>
  )
}
