'use client'

import type { CatalogCategory } from '../types'

import { AlertCircle, AlertTriangle } from 'lucide-react'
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
import { getActionErrorMessage } from '@/lib/safe-action-client'

import { deleteProductCategoryAction } from '../actions'

export interface DeleteCategoryDialogProps {
  category: CatalogCategory | null
  onDeleted: (categoryId: string) => void
  onOpenChange: (open: boolean) => void
  open: boolean
}

export function DeleteCategoryDialog({
  category,
  onDeleted,
  onOpenChange,
  open,
}: DeleteCategoryDialogProps) {
  const t = useTranslations('catalog.deleteCategoryDialog')

  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) {
      return
    }
    if (!nextOpen) {
      setError(null)
    }
    onOpenChange(nextOpen)
  }

  function handleConfirmDelete() {
    if (!category || isPending) {
      return
    }

    setError(null)
    const targetId = category.id

    startTransition(async () => {
      const result = await deleteProductCategoryAction({ categoryId: targetId })
      if (result.data === undefined) {
        setError(getActionErrorMessage(result, t('deleteFailedFallback')))
        return
      }
      setError(null)
      onDeleted(targetId)
      onOpenChange(false)
    })
  }

  const impactMessage = category
    ? category.productCount > 0
      ? t('warningWithProducts', { name: category.name, count: category.productCount })
      : t('warningNoProducts', { name: category.name })
    : ''

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogMedia>
            <AlertTriangle aria-hidden="true" className="text-danger-text" />
          </AlertDialogMedia>
          <AlertDialogTitle>{t('title')}</AlertDialogTitle>
          <AlertDialogDescription>{impactMessage}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex flex-col gap-3">
          <p className="text-secondary text-sm text-pretty">{t('consequence')}</p>
          {error && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            focusableWhenDisabled
            disabled={isPending || !category}
            type="button"
            variant="destructive"
            onClick={handleConfirmDelete}
          >
            {isPending ? t('deleting') : t('confirmDelete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
