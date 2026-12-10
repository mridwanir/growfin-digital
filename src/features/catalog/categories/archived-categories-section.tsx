'use client'

import type { CatalogCategory } from '../types'

import { ArchiveRestore } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { getActionErrorMessage } from '@/lib/safe-action-client'

import { restoreProductCategoryAction } from '../actions'

export interface ArchivedCategoriesSectionProps {
  categories: CatalogCategory[]
  onRestored: (category: CatalogCategory) => void
}

export function ArchivedCategoriesSection({
  categories,
  onRestored,
}: ArchivedCategoriesSectionProps) {
  const t = useTranslations('catalog.categoriesManager.archived')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  if (categories.length === 0) {
    return null
  }

  const handleRestore = (category: CatalogCategory) => {
    setError(null)
    startTransition(async () => {
      const result = await restoreProductCategoryAction({ categoryId: category.id })
      if (result.data === undefined) {
        setError(getActionErrorMessage(result, t('restoreFailedFallback')))
        return
      }
      onRestored(category)
    })
  }

  return (
    <section aria-labelledby="archived-categories-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-primary text-base font-semibold" id="archived-categories-heading">
          {t('title')}
        </h2>
        <p className="text-secondary text-sm text-pretty">{t('description')}</p>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="p-0">
          <ul className="divide-subtle flex flex-col divide-y">
            {categories.map(category => (
              <li key={category.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-primary text-sm font-medium">{category.name}</span>
                <Button
                  aria-label={t('restoreLabel', { name: category.name })}
                  disabled={isPending}
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => handleRestore(category)}
                >
                  <ArchiveRestore aria-hidden="true" data-icon="inline-start" />
                  <span>{t('restore')}</span>
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}
