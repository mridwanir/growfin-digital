'use client'

import { AlertCircle, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { Spinner } from '@/components/ui/spinner'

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
          result.serverError ??
            result.validationErrors?.formErrors?.[0] ??
            Object.values(result.validationErrors?.fieldErrors ?? {}).flat()[0] ??
            tCatalog(isSingle ? 'errors.deleteProductFailed' : 'errors.bulkDeleteProductsFailed'),
        )
        return
      }

      onOpenChange(false)
      onDeleted?.(targetIds)
    })
  }

  if (count === 0) {
    return null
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
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent closeLabel={tCommon('actions.close')}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{warningCopy}</DialogDescription>
        </DialogHeader>

        <DialogBody className="flex flex-col gap-4">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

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
        </DialogBody>

        <DialogFooter>
          <Button
            disabled={isPending}
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            {tCommon('actions.cancel')}
          </Button>
          <Button
            disabled={isPending}
            type="button"
            variant="destructive"
            onClick={handleConfirmDelete}
          >
            {isPending ? (
              <>
                <Spinner className="size-4" />
                <span>{tCatalog('deleteDialog.deleting')}</span>
              </>
            ) : (
              <>
                <Trash2 className="size-4" data-icon="inline-start" />
                <span>{confirmLabel}</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
