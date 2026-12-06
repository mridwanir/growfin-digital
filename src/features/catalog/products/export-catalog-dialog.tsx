'use client'

import type { CatalogCsvColumnGroup, ExportCatalogScope } from '../csv'
import type { CatalogProduct } from '../types'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { DownloadIcon, FileSpreadsheetIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useId, useState } from 'react'

import { ChoiceCard } from '@/components/shared/choice-card'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { RadioGroup } from '@/components/ui/radio-group'
import { formatDateStampInTimeZone, triggerCsvDownload } from '@/lib/csv-download'

import { DEFAULT_CSV_COLUMN_GROUPS, serializeProductsToCsv } from '../csv'
import { isProductLowStock } from '../kpis'

export interface ExportCatalogDialogProps {
  filteredProducts: CatalogProduct[]
  onExportDownload?: (csvContent: string, filename: string) => void
  onOpenChange: (open: boolean) => void
  open: boolean
  products: CatalogProduct[]
  timeZone?: IndonesianTimeZone | null
}

const COLUMN_GROUP_ORDER: readonly CatalogCsvColumnGroup[] = [
  'sku_pricing',
  'inventory_variants',
  'category_status',
]

interface ExportCatalogDialogBodyProps {
  filteredProducts: CatalogProduct[]
  onExportDownload?: (csvContent: string, filename: string) => void
  onOpenChange: (open: boolean) => void
  products: CatalogProduct[]
  timeZone?: IndonesianTimeZone | null
}

function createExportFilename(prefix: string, timeZone?: string): string {
  return `${prefix}-${formatDateStampInTimeZone(new Date(), timeZone)}.csv`
}

function ExportCatalogDialogBody({
  filteredProducts,
  onExportDownload,
  onOpenChange,
  products,
  timeZone,
}: ExportCatalogDialogBodyProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()
  const scopeLegendId = useId()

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
    let targetProducts: CatalogProduct[]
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

    const filename = createExportFilename(t('csv.filenamePrefix'), timeZone ?? undefined)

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
          <legend className="text-primary text-sm font-medium" id={scopeLegendId}>
            {t('exportDialog.scopeLabel')}
          </legend>
          <RadioGroup
            aria-labelledby={scopeLegendId}
            className="flex flex-col gap-2"
            name="export-catalog-scope"
            value={effectiveScope}
            onValueChange={nextValue => setScope(nextValue as ExportCatalogScope)}
          >
            {scopeOptions.map(option => (
              <ChoiceCard
                key={option.value}
                className="p-3"
                description={option.description}
                title={option.title}
                value={option.value}
                variant="radio"
              />
            ))}
          </RadioGroup>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-primary text-sm font-medium">
            {t('exportDialog.columnsLabel')}
          </legend>
          <div className="flex flex-col gap-2">
            {columnGroupOptions.map(group => (
              <ChoiceCard
                key={group.id}
                checked={selectedGroups.has(group.id)}
                className="p-3"
                description={group.description}
                title={group.title}
                variant="checkbox"
                onCheckedChange={nextChecked => handleToggleGroup(group.id, nextChecked === true)}
              />
            ))}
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
  timeZone,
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
            timeZone={timeZone}
            onExportDownload={onExportDownload}
            onOpenChange={onOpenChange}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
