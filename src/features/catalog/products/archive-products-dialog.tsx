'use client'

import { AlertCircle, Archive } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Spinner } from '@/components/ui/spinner'
import { getActionErrorMessage } from '@/lib/safe-action-client'

import { archiveProductsAction } from '../actions'

export interface ArchiveProductTarget {
  id: string
  name: string
}

export interface ArchiveProductsDialogProps {
  onArchived?: (archivedIds: string[]) => void
  onOpenChange: (open: boolean) => void
  open: boolean
  products: ArchiveProductTarget[]
}

export function ArchiveProductsDialog({
  onArchived,
  onOpenChange,
  open,
  products,
}: ArchiveProductsDialogProps) {
  const tCatalog = useTranslations('catalog')
  const tCommon = useTranslations('common')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const count = products.length
  const isSingle = count === 1
  const singleProduct = isSingle ? products[0] : null

  const handleOpenChange = (nextOpen: boolean) => {
    if (isPending) {
      return
    }
    if (!nextOpen) {
      setErrorMessage(null)
    }
    onOpenChange(nextOpen)
  }

  const handleConfirmArchive = () => {
    if (count === 0 || isPending) {
      return
    }

    setErrorMessage(null)
    const targetIds = products.map(product => product.id)

    startTransition(async () => {
      const result = await archiveProductsAction({ productIds: targetIds })

      if (result.data === undefined) {
        setErrorMessage(getActionErrorMessage(result, tCatalog('errors.archiveProductsFailed')))
        return
      }

      setErrorMessage(null)
      onOpenChange(false)
      onArchived?.(targetIds)
    })
  }

  const title = singleProduct
    ? tCatalog('archiveDialog.singleTitle', { name: singleProduct.name })
    : tCatalog('archiveDialog.bulkTitle', { count: String(count) })

  const warningCopy = singleProduct
    ? tCatalog('archiveDialog.singleWarning')
    : tCatalog('archiveDialog.bulkWarning', { count: String(count) })

  const confirmLabel = isSingle
    ? tCatalog('archiveDialog.confirmSingle')
    : tCatalog('archiveDialog.confirmBulk', { count: String(count) })

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Archive aria-hidden="true" className="text-danger-text" />
          </AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{warningCopy}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-4">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" className="size-4" />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          {count > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-secondary text-xs font-medium tracking-wide uppercase">
                {tCatalog('archiveDialog.affectedLabel')}
              </p>
              <ul className="border-subtle bg-sunken flex max-h-44 flex-col gap-1.5 overflow-y-auto overscroll-contain rounded-md border p-3">
                {products.map(product => (
                  <li key={product.id} className="text-primary text-sm font-medium">
                    {product.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{tCommon('actions.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            focusableWhenDisabled
            disabled={isPending || count === 0}
            type="button"
            variant="destructive"
            onClick={handleConfirmArchive}
          >
            {isPending ? (
              <>
                <Spinner aria-hidden="true" className="size-4" role={undefined} />
                <span>{tCatalog('archiveDialog.archiving')}</span>
              </>
            ) : (
              <>
                <Archive aria-hidden="true" className="size-4" data-icon="inline-start" />
                <span>{confirmLabel}</span>
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
