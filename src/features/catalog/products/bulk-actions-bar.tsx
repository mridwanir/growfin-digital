'use client'

import type { CatalogCategory, CatalogProduct } from '../types'
import type { ProductStatus } from '@/db/schema/catalog'

import {
  AlertCircleIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  ChevronDownIcon,
  FolderInputIcon,
  PackageCheckIcon,
  TagIcon,
} from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { PRODUCT_STATUSES } from '@/db/schema/catalog'
import { getActionErrorMessage } from '@/lib/safe-action-client'

import { bulkUpdateProductsAction, restoreProductsAction } from '../actions'

export interface BulkActionsBarProps {
  categories: CatalogCategory[]
  onClearSelection: () => void
  onOpenArchive: (products: CatalogProduct[]) => void
  onOpenUpdateStock: (products: CatalogProduct[]) => void
  onUpdated?: () => void
  selectedProducts: CatalogProduct[]
}

export function BulkActionsBar({
  categories,
  onClearSelection,
  onOpenArchive,
  onOpenUpdateStock,
  onUpdated,
  selectedProducts,
}: BulkActionsBarProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  if (selectedProducts.length === 0) {
    return null
  }

  const selectedIds = selectedProducts.map(product => product.id)

  const handleBulkStatus = (status: ProductStatus) => {
    setErrorMessage(null)
    startTransition(async () => {
      const result = await bulkUpdateProductsAction({
        operation: { type: 'status', status },
        productIds: selectedIds,
      })

      if (result.data === undefined) {
        setErrorMessage(getActionErrorMessage(result, t('errors.bulkUpdateProductsFailed')))
        return
      }

      onClearSelection()
      router.refresh()
      onUpdated?.()
    })
  }

  const archivedIds = selectedProducts
    .filter(product => product.status === 'archived')
    .map(product => product.id)

  const handleRestore = () => {
    setErrorMessage(null)
    startTransition(async () => {
      const result = await restoreProductsAction({ productIds: archivedIds })

      if (result.data === undefined) {
        setErrorMessage(getActionErrorMessage(result, t('errors.restoreProductsFailed')))
        return
      }

      onClearSelection()
      router.refresh()
      onUpdated?.()
    })
  }

  const handleBulkCategory = (categoryId: string | null) => {
    setErrorMessage(null)
    startTransition(async () => {
      const result = await bulkUpdateProductsAction({
        operation: { type: 'category', categoryId },
        productIds: selectedIds,
      })

      if (result.data === undefined) {
        setErrorMessage(getActionErrorMessage(result, t('errors.bulkUpdateProductsFailed')))
        return
      }

      onClearSelection()
      router.refresh()
      onUpdated?.()
    })
  }

  return (
    <div className="border-accent-border bg-accent-subtle flex flex-col gap-3 rounded-lg border px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span aria-live="polite" className="text-primary text-sm font-medium tabular-nums">
            {t('bulkBar.selectedCount', { count: formatter.number(selectedProducts.length) })}
          </span>
          <Button
            disabled={isPending}
            size="sm"
            type="button"
            variant="ghost"
            onClick={() => {
              setErrorMessage(null)
              onClearSelection()
            }}
          >
            {t('bulkBar.clear')}
          </Button>
          {isPending && (
            <span className="text-secondary text-xs font-medium">{t('bulkBar.updating')}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button disabled={isPending} size="sm" type="button" variant="outline">
                  <TagIcon aria-hidden="true" data-icon="inline-start" />
                  <span>{t('bulkBar.setStatus')}</span>
                  <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-auto min-w-40">
              {PRODUCT_STATUSES.map(status => (
                <DropdownMenuItem key={status} onClick={() => handleBulkStatus(status)}>
                  <span>{t(`statusBadges.${status}`)}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            disabled={isPending}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => onOpenUpdateStock(selectedProducts)}
          >
            <PackageCheckIcon aria-hidden="true" data-icon="inline-start" />
            <span>{t('bulkBar.updateStock')}</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button disabled={isPending} size="sm" type="button" variant="outline">
                  <FolderInputIcon aria-hidden="true" data-icon="inline-start" />
                  <span>{t('bulkBar.setCategory')}</span>
                  <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              className="max-h-72 w-auto min-w-48 overflow-y-auto overscroll-contain"
            >
              <DropdownMenuItem onClick={() => handleBulkCategory(null)}>
                <span>{t('bulkBar.uncategorized')}</span>
              </DropdownMenuItem>
              {categories.length > 0 && <DropdownMenuSeparator />}
              {categories.map(category => (
                <DropdownMenuItem key={category.id} onClick={() => handleBulkCategory(category.id)}>
                  <span>{category.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {archivedIds.length > 0 && (
            <Button
              disabled={isPending}
              size="sm"
              type="button"
              variant="outline"
              onClick={handleRestore}
            >
              <ArchiveRestoreIcon aria-hidden="true" data-icon="inline-start" />
              <span>{t('bulkBar.restore')}</span>
            </Button>
          )}

          <Button
            disabled={isPending}
            size="sm"
            type="button"
            variant="destructive"
            onClick={() => onOpenArchive(selectedProducts)}
          >
            <ArchiveIcon aria-hidden="true" data-icon="inline-start" />
            <span>{t('bulkBar.archive')}</span>
          </Button>
        </div>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircleIcon aria-hidden="true" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}
