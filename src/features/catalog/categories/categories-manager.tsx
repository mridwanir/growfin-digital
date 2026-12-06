'use client'

import type { CatalogCategory } from '../types'

import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  FolderTree,
  GripVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useMemo, useOptimistic, useState, useTransition } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { buildDashboardSettingsHref } from '@/features/dashboard/search-params'
import { getActionErrorMessage } from '@/lib/safe-action-client'

import { reorderProductCategoriesAction } from '../actions'
import { CategoryFormDialog } from './category-form-dialog'
import { DeleteCategoryDialog } from './delete-category-dialog'

export interface CategoriesManagerProps {
  initialCategories: CatalogCategory[]
  maxCategories: number
}

interface FormDialogState {
  category?: CatalogCategory
  mode: 'create' | 'edit'
  open: boolean
}

function sortCategoriesByOrder(list: CatalogCategory[]): CatalogCategory[] {
  return [...list].toSorted((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
}

function reorderListByIndices(
  list: CatalogCategory[],
  fromIndex: number,
  toIndex: number,
): CatalogCategory[] {
  const next = [...list]
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) {
    return list
  }
  next.splice(toIndex, 0, moved)
  return next.map((item, idx) => ({ ...item, sortOrder: idx }))
}

export function CategoriesManager({ initialCategories, maxCategories }: CategoriesManagerProps) {
  const t = useTranslations('catalog.categoriesManager')
  const tCatalog = useTranslations('catalog')
  const formatter = useFormatter()
  const [categories, setCategories] = useState<CatalogCategory[]>(() =>
    sortCategoriesByOrder(initialCategories),
  )
  const [optimisticCategories, applyOptimisticReorder] = useOptimistic(
    categories,
    (_current, nextOrder: CatalogCategory[]) => nextOrder,
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [reorderError, setReorderError] = useState<string | null>(null)
  const [statusAnnouncement, setStatusAnnouncement] = useState('')
  const [isReordering, startReorderTransition] = useTransition()

  const [draggedCategoryId, setDraggedCategoryId] = useState<string | null>(null)
  const [dragOverCategoryId, setDragOverCategoryId] = useState<string | null>(null)

  const [formDialog, setFormDialog] = useState<FormDialogState>({
    mode: 'create',
    open: false,
  })
  const [deletingCategory, setDeletingCategory] = useState<CatalogCategory | null>(null)

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const isFiltered = normalizedQuery.length > 0

  const filteredCategories = useMemo(() => {
    if (!isFiltered) {
      return optimisticCategories
    }
    return optimisticCategories.filter(
      category =>
        category.name.toLowerCase().includes(normalizedQuery) ||
        category.slug.toLowerCase().includes(normalizedQuery),
    )
  }, [isFiltered, normalizedQuery, optimisticCategories])

  const categoryCount = categories.length
  const isAtCap = categoryCount >= maxCategories

  function commitReorder(nextOrdered: CatalogCategory[]) {
    setReorderError(null)
    setStatusAnnouncement(t('reorderSaving'))

    startReorderTransition(async () => {
      applyOptimisticReorder(nextOrdered)

      const result = await reorderProductCategoriesAction({
        orderedIds: nextOrdered.map(item => item.id),
      })
      if (result.data === undefined) {
        setReorderError(getActionErrorMessage(result, t('reorderErrorFallback')))
        setStatusAnnouncement('')
        return
      }

      setCategories(sortCategoriesByOrder(result.data))
      setStatusAnnouncement(t('reorderSaved'))
    })
  }

  function handleMove(index: number, direction: 'down' | 'up') {
    if (isFiltered || isReordering) {
      return
    }
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= optimisticCategories.length) {
      return
    }
    const nextOrder = reorderListByIndices(optimisticCategories, index, targetIndex)
    commitReorder(nextOrder)
  }

  function handleDragStart(event: React.DragEvent<HTMLTableRowElement>, categoryId: string) {
    if (isFiltered || isReordering) {
      event.preventDefault()
      return
    }
    setDraggedCategoryId(categoryId)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', categoryId)
  }

  function handleDragOver(event: React.DragEvent<HTMLTableRowElement>, categoryId: string) {
    if (isFiltered || isReordering || !draggedCategoryId || draggedCategoryId === categoryId) {
      return
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (dragOverCategoryId !== categoryId) {
      setDragOverCategoryId(categoryId)
    }
  }

  function handleDrop(event: React.DragEvent<HTMLTableRowElement>, targetCategoryId: string) {
    event.preventDefault()
    const sourceId = draggedCategoryId || event.dataTransfer.getData('text/plain')
    setDraggedCategoryId(null)
    setDragOverCategoryId(null)

    if (isFiltered || isReordering || !sourceId || sourceId === targetCategoryId) {
      return
    }

    const fromIndex = optimisticCategories.findIndex(item => item.id === sourceId)
    const toIndex = optimisticCategories.findIndex(item => item.id === targetCategoryId)
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
      return
    }

    commitReorder(reorderListByIndices(optimisticCategories, fromIndex, toIndex))
  }

  function handleDragEnd() {
    setDraggedCategoryId(null)
    setDragOverCategoryId(null)
  }

  function handleCategorySaved(saved: CatalogCategory) {
    setCategories(prev => {
      const exists = prev.some(item => item.id === saved.id)
      const next = exists
        ? prev.map(item => (item.id === saved.id ? saved : item))
        : [...prev, saved]
      return sortCategoriesByOrder(next)
    })
  }

  const nextSortOrder =
    categories.length > 0 ? Math.max(...categories.map(item => item.sortOrder)) + 1 : 0

  return (
    <div className="flex flex-col gap-6">
      <div aria-live="polite" className="sr-only" role="status">
        {statusAnnouncement}
      </div>

      <header className="flex flex-col gap-4">
        <nav aria-label={tCatalog('breadcrumbLabel')}>
          <ol className="text-secondary flex flex-wrap items-center gap-1.5 text-sm">
            <li>
              <Link
                className="hover:text-primary focus-visible:outline-focus rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                href="/dashboard"
              >
                {t('breadcrumbHome')}
              </Link>
            </li>
            <li aria-hidden="true" className="flex items-center">
              <ChevronRight className="size-3.5" />
            </li>
            <li>
              <Link
                className="hover:text-primary focus-visible:outline-focus rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                href="/dashboard/products"
              >
                {t('breadcrumbProducts')}
              </Link>
            </li>
            <li aria-hidden="true" className="flex items-center">
              <ChevronRight className="size-3.5" />
            </li>
            <li aria-current="page" className="text-primary font-medium">
              {t('breadcrumbCategories')}
            </li>
          </ol>
        </nav>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
                {t('title')}
              </h1>
              <Badge className="tabular-nums" tone={isAtCap ? 'warning' : 'neutral'}>
                {t('quotaBadge', {
                  cap: formatter.number(maxCategories),
                  count: formatter.number(categoryCount),
                })}
              </Badge>
            </div>
            <p className="text-secondary text-sm text-pretty">{t('subtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              className={buttonVariants({ size: 'default', variant: 'outline' })}
              href="/dashboard/products"
            >
              <ArrowLeft aria-hidden="true" data-icon="inline-start" />
              <span>{t('backToProducts')}</span>
            </Link>

            <Button
              disabled={isAtCap}
              size="default"
              type="button"
              variant="default"
              onClick={() => setFormDialog({ mode: 'create', open: true })}
            >
              <Plus aria-hidden="true" data-icon="inline-start" />
              <span>{t('newCategory')}</span>
            </Button>
          </div>
        </div>

        {isAtCap && (
          <div className="text-secondary flex flex-wrap items-center gap-2 text-sm">
            <span>{t('limitReached')}</span>
            <Link
              className="text-accent-text hover:text-accent-text-active focus-visible:outline-focus rounded-xs font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              href={buildDashboardSettingsHref('billing')}
            >
              {t('upgradePlan')}
            </Link>
          </div>
        )}
      </header>

      {reorderError && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{reorderError}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search
                aria-hidden="true"
                className="text-secondary pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
              />
              <Input
                aria-label={t('searchLabel')}
                className="pl-10"
                placeholder={t('searchPlaceholder')}
                type="search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
              />
            </div>

            {isFiltered && categories.length > 1 && (
              <p className="text-secondary text-xs text-pretty">{t('searchReorderHint')}</p>
            )}
          </div>

          {categories.length === 0 ? (
            <Empty className="border-subtle border py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FolderTree aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t('emptyTitle')}</EmptyTitle>
                <EmptyDescription>{t('emptyDescription')}</EmptyDescription>
              </EmptyHeader>
              {!isAtCap && (
                <EmptyContent>
                  <Button
                    type="button"
                    variant="default"
                    onClick={() => setFormDialog({ mode: 'create', open: true })}
                  >
                    <Plus aria-hidden="true" data-icon="inline-start" />
                    <span>{t('newCategory')}</span>
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : filteredCategories.length === 0 ? (
            <Empty className="border-subtle border py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>{t('filteredEmptyTitle', { query: searchQuery.trim() })}</EmptyTitle>
              </EmptyHeader>
              <EmptyContent>
                <Button type="button" variant="outline" onClick={() => setSearchQuery('')}>
                  {t('clearSearch')}
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Table aria-label={t('tableAriaLabel')}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-xs font-semibold tracking-wider uppercase"
                    scope="col"
                  >
                    {t('columns.order')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-xs font-semibold tracking-wider uppercase"
                    scope="col"
                  >
                    {t('columns.category')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto py-3 pr-4 pl-0 text-right text-xs font-semibold tracking-wider uppercase"
                    scope="col"
                  >
                    {t('columns.products')}
                  </TableHead>
                  <TableHead
                    className="text-secondary h-auto px-0 py-3 text-right text-xs font-semibold tracking-wider uppercase"
                    scope="col"
                  >
                    {t('columns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCategories.map((category, visibleIndex) => {
                  const isDraggable = !isFiltered && !isReordering
                  const isDragged = draggedCategoryId === category.id
                  const isDropTarget = dragOverCategoryId === category.id
                  const isFirst = isFiltered || visibleIndex === 0
                  const isLast = isFiltered || visibleIndex === filteredCategories.length - 1

                  return (
                    <TableRow
                      key={category.id}
                      draggable={isDraggable}
                      onDragEnd={handleDragEnd}
                      onDragOver={event => handleDragOver(event, category.id)}
                      onDragStart={event => handleDragStart(event, category.id)}
                      onDrop={event => handleDrop(event, category.id)}
                      className={[
                        isDragged ? 'opacity-45' : '',
                        isDropTarget ? 'bg-accent-subtle hover:bg-accent-subtle' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <TableCell className="py-3 pr-4 pl-0 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={
                              isDraggable
                                ? 'text-secondary cursor-grab p-1 active:cursor-grabbing'
                                : 'text-disabled p-1'
                            }
                          >
                            <GripVertical className="size-4" />
                          </span>
                          <Button
                            aria-label={t('moveUpLabel', { name: category.name })}
                            className="text-secondary hover:text-primary"
                            disabled={isFirst || isReordering}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                            onClick={() => handleMove(visibleIndex, 'up')}
                          >
                            <ArrowUp aria-hidden="true" />
                          </Button>
                          <Button
                            aria-label={t('moveDownLabel', { name: category.name })}
                            className="text-secondary hover:text-primary"
                            disabled={isLast || isReordering}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                            onClick={() => handleMove(visibleIndex, 'down')}
                          >
                            <ArrowDown aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>

                      <TableCell className="py-3 pr-4 pl-0">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-primary text-sm font-medium">{category.name}</span>
                          <span className="text-secondary font-mono text-xs">{category.slug}</span>
                        </div>
                      </TableCell>

                      <TableCell className="text-primary py-3 pr-4 pl-0 text-right text-sm font-medium whitespace-nowrap tabular-nums">
                        {formatter.number(category.productCount)}
                      </TableCell>

                      <TableCell className="px-0 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-3">
                          <Button
                            aria-label={t('editLabel', { name: category.name })}
                            className="text-secondary hover:text-primary"
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                            onClick={() =>
                              setFormDialog({
                                category,
                                mode: 'edit',
                                open: true,
                              })
                            }
                          >
                            <Pencil aria-hidden="true" />
                          </Button>
                          <Button
                            aria-label={t('deleteLabel', { name: category.name })}
                            className="text-secondary hover:text-primary"
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                            onClick={() => setDeletingCategory(category)}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <CategoryFormDialog
        category={formDialog.category}
        mode={formDialog.mode}
        open={formDialog.open}
        sortOrder={nextSortOrder}
        onOpenChange={open => setFormDialog(prev => ({ ...prev, open }))}
        onSaved={handleCategorySaved}
      />

      <DeleteCategoryDialog
        category={deletingCategory}
        open={deletingCategory !== null}
        onDeleted={deletedId => setCategories(prev => prev.filter(item => item.id !== deletedId))}
        onOpenChange={open => {
          if (!open) {
            setDeletingCategory(null)
          }
        }}
      />
    </div>
  )
}
