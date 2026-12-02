'use client'

import type { CatalogCategory } from '../types'

import { AlertCircle, AlertTriangle } from 'lucide-react'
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

import { deleteProductCategoryAction } from '../actions'

export interface DeleteCategoryDialogProps {
  category: CatalogCategory | null
  onDeleted: (categoryId: string) => void
  onOpenChange: (open: boolean) => void
  open: boolean
}

interface DeleteCategoryBodyProps {
  category: CatalogCategory | null
  onClose: () => void
  onDeleted: (categoryId: string) => void
}

function DeleteCategoryBody({ category, onClose, onDeleted }: DeleteCategoryBodyProps) {
  const t = useTranslations('catalog.deleteCategoryDialog')

  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleConfirmDelete() {
    if (!category) {
      return
    }

    setError(null)
    const targetId = category.id

    startTransition(async () => {
      const result = await deleteProductCategoryAction({ categoryId: targetId })
      if (result.data === undefined) {
        setError(
          result.serverError ??
            result.validationErrors?.formErrors?.[0] ??
            result.validationErrors?.fieldErrors?.categoryId?.[0] ??
            t('deleteFailedFallback'),
        )
        return
      }
      onDeleted(targetId)
      onClose()
    })
  }

  const impactMessage = category
    ? category.productCount > 0
      ? t('warningWithProducts', { name: category.name, count: category.productCount })
      : t('warningNoProducts', { name: category.name })
    : ''

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <AlertTriangle aria-hidden="true" className="text-danger-text size-5 shrink-0" />
          <span>{t('title')}</span>
        </DialogTitle>
        <DialogDescription>{impactMessage}</DialogDescription>
      </DialogHeader>

      <DialogBody className="flex flex-col gap-3">
        <p className="text-secondary text-sm text-pretty">{t('consequence')}</p>
        {error && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </DialogBody>

      <DialogFooter>
        <Button disabled={isPending} type="button" variant="outline" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button
          disabled={isPending || !category}
          type="button"
          variant="destructive"
          onClick={handleConfirmDelete}
        >
          {isPending ? t('deleting') : t('confirmDelete')}
        </Button>
      </DialogFooter>
    </>
  )
}

export function DeleteCategoryDialog({
  category,
  onDeleted,
  onOpenChange,
  open,
}: DeleteCategoryDialogProps) {
  const tCommon = useTranslations('common')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={tCommon('actions.close')}>
        <DeleteCategoryBody
          key={`${category?.id ?? 'none'}:${open ? 'open' : 'closed'}`}
          category={category}
          onClose={() => onOpenChange(false)}
          onDeleted={onDeleted}
        />
      </DialogContent>
    </Dialog>
  )
}
