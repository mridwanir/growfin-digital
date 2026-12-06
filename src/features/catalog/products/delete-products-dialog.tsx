'use client'

import { AlertCircle, Trash2 } from 'lucide-react'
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

import { bulkDeleteProductsAction, deleteProductAction } from '../actions'

export interface DeleteProductTarget {
  id: string
  name: string
}

export interface DeleteProductsDialogProps {
  onDeleted?: (deletedIds: string[]) => void
  onOpenChange: (open: boolean) => void
  open: boolean
  products: DeleteProductTarget[]
}

export function DeleteProductsDialog({
  onDeleted,
  onOpenChange,
  open,
  products,
}: DeleteProductsDialogProps) {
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

  const handleConfirmDelete = () => {
    if (count === 0 || isPending) {
      return
    }

    setErrorMessage(null)
    const targetIds = products.map(product => product.id)

    startTransition(async () => {
      const result = isSingle
        ? await deleteProductAction({ productId: targetIds[0] })
        : await bulkDeleteProductsAction({ productIds: targetIds })

      if (result.data === undefined) {
        setErrorMessage(
          getActionErrorMessage(
            result,
            tCatalog(isSingle ? 'errors.deleteProductFailed' : 'errors.bulkDeleteProductsFailed'),
          ),
        )
        return
      }

      setErrorMessage(null)
      onOpenChange(false)
      onDeleted?.(targetIds)
    })
  }

  const title = singleProduct
    ? tCatalog('deleteDialog.singleTitle', { name: singleProduct.name })
    : tCatalog('deleteDialog.bulkTitle', { count: String(count) })

  const warningCopy = singleProduct
    ? tCatalog('deleteDialog.singleWarning')
    : tCatalog('deleteDialog.bulkWarning', { count: String(count) })

  const confirmLabel = isSingle
    ? tCatalog('deleteDialog.confirmSingle')
    : tCatalog('deleteDialog.confirmBulk', { count: String(count) })

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2 aria-hidden="true" className="text-danger-text" />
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
                {tCatalog('deleteDialog.affectedLabel')}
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
            onClick={handleConfirmDelete}
          >
            {isPending ? (
              <>
                <Spinner aria-hidden="true" className="size-4" role={undefined} />
                <span>{tCatalog('deleteDialog.deleting')}</span>
              </>
            ) : (
              <>
                <Trash2 aria-hidden="true" className="size-4" data-icon="inline-start" />
                <span>{confirmLabel}</span>
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
