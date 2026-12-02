'use client'

import type { CatalogCsvColumnGroup, ExportCatalogScope } from '../csv'
import type { SerializedProduct } from '../types'

import { DownloadIcon, FileSpreadsheetIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { SelectableCard } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import { DEFAULT_CSV_COLUMN_GROUPS, serializeProductsToCsv } from '../csv'
import { isProductLowStock } from '../kpis'

export interface ExportCatalogDialogProps {
  filteredProducts: SerializedProduct[]
  onExportDownload?: (csvContent: string, filename: string) => void
  onOpenChange: (open: boolean) => void
  open: boolean
  products: SerializedProduct[]
}

const COLUMN_GROUP_ORDER: readonly CatalogCsvColumnGroup[] = [
  'sku_pricing',
  'inventory_variants',
  'category_status',
]

interface ExportCatalogDialogBodyProps {
  filteredProducts: SerializedProduct[]
  onExportDownload?: (csvContent: string, filename: string) => void
  onOpenChange: (open: boolean) => void
  products: SerializedProduct[]
}

function createExportFilename(prefix: string): string {
  const dateStamp = new Date().toISOString().slice(0, 10)
  return `${prefix}-${dateStamp}.csv`
}

function triggerCsvDownload(csvContent: string, filename: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(objectUrl)
}

function ExportCatalogDialogBody({
  filteredProducts,
  onExportDownload,
  onOpenChange,
  products,
}: ExportCatalogDialogBodyProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()
  const baseId = useId()

  const lowStockProducts = products.filter(isProductLowStock)
  const [scope, setScope] = useState<ExportCatalogScope>('all')
  const [selectedGroups, setSelectedGroups] = useState<Set<CatalogCsvColumnGroup>>(
    () => new Set(DEFAULT_CSV_COLUMN_GROUPS),
  )

  const effectiveScope: ExportCatalogScope =
    scope === 'low_stock' && lowStockProducts.length === 0 ? 'all' : scope

  const handleToggleGroup = (group: CatalogCsvColumnGroup, checked: boolean) => {
    setSelectedGroups(prev => {
      const next = new Set(prev)
      if (checked) {
        next.add(group)
      } else {
        next.delete(group)
      }
      return next
    })
  }

  const handleDownload = () => {
    let targetProducts: SerializedProduct[]
    if (effectiveScope === 'low_stock') {
      targetProducts = lowStockProducts
    } else if (effectiveScope === 'filtered') {
      targetProducts = filteredProducts
    } else {
      targetProducts = products
    }

    const orderedGroups = COLUMN_GROUP_ORDER.filter(group => selectedGroups.has(group))
    const csvContent = serializeProductsToCsv(targetProducts, {
      columnGroups: orderedGroups,
      uncategorizedLabel: t('csv.uncategorized'),
      statusLabels: {
        active: t('statusBadges.active'),
        archived: t('statusBadges.archived'),
        draft: t('statusBadges.draft'),
      },
    })

    const filename = createExportFilename(t('csv.filenamePrefix'))

    triggerCsvDownload(csvContent, filename)
    onExportDownload?.(csvContent, filename)
    onOpenChange(false)
  }

  const scopeOptions: ReadonlyArray<{
    description: string
    title: string
    value: ExportCatalogScope
  }> = [
    {
      description: t('exportDialog.scopeAllDescription'),
      title: t('exportDialog.scopeAllTitle', { count: formatter.number(products.length) }),
      value: 'all',
    },
    ...(lowStockProducts.length > 0
      ? [
          {
            description: t('exportDialog.scopeLowStockDescription'),
            value: 'low_stock' as const,
            title: t('exportDialog.scopeLowStockTitle', {
              count: formatter.number(lowStockProducts.length),
            }),
          },
        ]
      : []),
    {
      description: t('exportDialog.scopeFilteredDescription'),
      value: 'filtered',
      title: t('exportDialog.scopeFilteredTitle', {
        count: formatter.number(filteredProducts.length),
      }),
    },
  ]

  const columnGroupOptions: ReadonlyArray<{
    id: CatalogCsvColumnGroup
    description: string
    title: string
  }> = [
    {
      id: 'sku_pricing',
      description: t('exportDialog.columnGroupSkuPricingDescription'),
      title: t('exportDialog.columnGroupSkuPricing'),
    },
    {
      id: 'inventory_variants',
      description: t('exportDialog.columnGroupInventoryVariantsDescription'),
      title: t('exportDialog.columnGroupInventoryVariants'),
    },
    {
      id: 'category_status',
      description: t('exportDialog.columnGroupCategoryStatusDescription'),
      title: t('exportDialog.columnGroupCategoryStatus'),
    },
  ]

  return (
    <>
      <DialogBody className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-primary text-sm font-medium">
            {t('exportDialog.scopeLabel')}
          </legend>
          <div className="flex flex-col gap-2">
            {scopeOptions.map(option => {
              const checked = effectiveScope === option.value
              const titleId = `${baseId}-scope-${option.value}-title`
              const descId = `${baseId}-scope-${option.value}-desc`
              return (
                <SelectableCard
                  key={option.value}
                  as="label"
                  className="gap-1 p-3"
                  selected={checked}
                >
                  <input
                    aria-describedby={descId}
                    aria-labelledby={titleId}
                    checked={checked}
                    className="sr-only"
                    name="export-catalog-scope"
                    type="radio"
                    value={option.value}
                    onChange={() => setScope(option.value)}
                  />
                  <span className="text-primary text-sm font-medium" id={titleId}>
                    {option.title}
                  </span>
                  <span className="text-secondary text-xs" id={descId}>
                    {option.description}
                  </span>
                </SelectableCard>
              )
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-primary text-sm font-medium">
            {t('exportDialog.columnsLabel')}
          </legend>
          <div className="flex flex-col gap-2">
            {columnGroupOptions.map(group => {
              const checked = selectedGroups.has(group.id)
              const titleId = `${baseId}-group-${group.id}-title`
              const descId = `${baseId}-group-${group.id}-desc`
              return (
                <label
                  key={group.id}
                  className="border-subtle bg-card hover:border-control-hover flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors select-none"
                >
                  <Checkbox
                    aria-describedby={descId}
                    aria-labelledby={titleId}
                    checked={checked}
                    className="mt-0.5"
                    onCheckedChange={nextChecked =>
                      handleToggleGroup(group.id, nextChecked === true)
                    }
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-primary text-sm font-medium" id={titleId}>
                      {group.title}
                    </span>
                    <span className="text-secondary text-xs" id={descId}>
                      {group.description}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <div className="border-subtle bg-sunken flex items-center justify-between rounded-lg border px-3.5 py-2.5">
          <span className="text-secondary text-xs font-semibold tracking-wider uppercase">
            {t('exportDialog.formatLabel')}
          </span>
          <span className="text-primary flex items-center gap-1.5 text-sm font-medium">
            <FileSpreadsheetIcon aria-hidden="true" className="text-secondary size-4" />
            <span>{t('exportDialog.formatValue')}</span>
          </span>
        </div>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t('exportDialog.cancel')}
        </Button>
        <Button type="button" variant="default" onClick={handleDownload}>
          <DownloadIcon aria-hidden="true" data-icon="inline-start" />
          <span>{t('exportDialog.download')}</span>
        </Button>
      </DialogFooter>
    </>
  )
}

export function ExportCatalogDialog({
  filteredProducts,
  onExportDownload,
  onOpenChange,
  open,
  products,
}: ExportCatalogDialogProps) {
  const t = useTranslations('catalog')
  const tCommon = useTranslations('common')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" closeLabel={tCommon('actions.close')}>
        <DialogHeader>
          <DialogTitle>{t('exportDialog.title')}</DialogTitle>
          <DialogDescription>{t('exportDialog.description')}</DialogDescription>
        </DialogHeader>

        {open && (
          <ExportCatalogDialogBody
            filteredProducts={filteredProducts}
            products={products}
            onExportDownload={onExportDownload}
            onOpenChange={onOpenChange}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
