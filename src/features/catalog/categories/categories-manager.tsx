'use client'

import type { CatalogCategory } from '../types'

import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUp,
  ArrowUpToLine,
  ChevronRight,
  FolderTree,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
} from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { toast } from '@/components/ui/toast'
import { buildDashboardSettingsHref } from '@/features/dashboard/search-params'
import { getActionErrorMessage } from '@/lib/safe-action-client'

import { reorderProductCategoriesAction } from '../actions'
import { ArchiveCategoryDialog } from './archive-category-dialog'
import { ArchivedCategoriesSection } from './archived-categories-section'
import { CategoryFormDialog } from './category-form-dialog'

export interface CategoriesManagerProps {
  initialCategories: CatalogCategory[]
  maxCategories: number
}

interface FormDialogState {
  category?: CatalogCategory
  mode: 'create' | 'edit'
  open: boolean
}

const REORDER_BATCH_DEBOUNCE_MS = 300
const LONG_CATEGORY_LIST_THRESHOLD = 15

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
    sortCategoriesByOrder(initialCategories.filter(category => !category.archivedAt)),
  )
  const [archivedCategories, setArchivedCategories] = useState<CatalogCategory[]>(() =>
    initialCategories.filter(category => Boolean(category.archivedAt)),
  )
  const committedCategoriesRef = useRef<CatalogCategory[]>(
    sortCategoriesByOrder(initialCategories.filter(category => !category.archivedAt)),
  )
  const pendingTargetOrderRef = useRef<CatalogCategory[] | null>(null)
  const reorderTimerRef = useRef<number | undefined>(undefined)
  const isPersistingRef = useRef(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [reorderError, setReorderError] = useState<string | null>(null)
  const [statusAnnouncement, setStatusAnnouncement] = useState('')

  const [formDialog, setFormDialog] = useState<FormDialogState>({
    mode: 'create',
    open: false,
  })
  const [deletingCategory, setDeletingCategory] = useState<CatalogCategory | null>(null)

  useEffect(() => {
    return () => {
      window.clearTimeout(reorderTimerRef.current)
      reorderTimerRef.current = undefined
    }
  }, [])

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const isFiltered = normalizedQuery.length > 0

  const filteredCategories = useMemo(() => {
    if (!isFiltered) {
      return categories
    }
    return categories.filter(
      category =>
        category.name.toLowerCase().includes(normalizedQuery) ||
        category.slug.toLowerCase().includes(normalizedQuery),
    )
  }, [categories, isFiltered, normalizedQuery])

  const categoryCount = categories.length
  const isAtCap = categoryCount >= maxCategories
  const supportsJumpReorder =
    maxCategories > LONG_CATEGORY_LIST_THRESHOLD || categories.length > LONG_CATEGORY_LIST_THRESHOLD

  async function flushPendingReorder() {
    if (isPersistingRef.current) {
      return
    }
    const targetOrder = pendingTargetOrderRef.current
    if (!targetOrder) {
      return
    }

    isPersistingRef.current = true
    setStatusAnnouncement(t('reorderSaving'))

    try {
      const result = await reorderProductCategoriesAction({
        orderedIds: targetOrder.map(item => item.id),
      })

      if (result.data === undefined) {
        if (pendingTargetOrderRef.current === targetOrder) {
          pendingTargetOrderRef.current = null
          setCategories(committedCategoriesRef.current)
          setReorderError(getActionErrorMessage(result, t('reorderErrorFallback')))
          setStatusAnnouncement('')
        }
        return
      }

      const persisted = sortCategoriesByOrder(result.data)
      committedCategoriesRef.current = persisted

      if (pendingTargetOrderRef.current === targetOrder) {
        pendingTargetOrderRef.current = null
        setCategories(persisted)
        setStatusAnnouncement(t('reorderSaved'))
        toast.add({
          type: 'success',
          title: t('reorderSaved'),
        })
      }
    } finally {
      isPersistingRef.current = false
      if (pendingTargetOrderRef.current !== null && reorderTimerRef.current === undefined) {
        void flushPendingReorder()
      }
    }
  }

  function scheduleReorderPersist(
    nextOrder: CatalogCategory[],
    movedName: string,
    toIndex: number,
  ) {
    setCategories(nextOrder)
    setReorderError(null)
    setStatusAnnouncement(
      t('reorderMoved', {
        name: movedName,
        position: formatter.number(toIndex + 1),
        total: formatter.number(nextOrder.length),
      }),
    )

    pendingTargetOrderRef.current = nextOrder
    window.clearTimeout(reorderTimerRef.current)
    reorderTimerRef.current = window.setTimeout(() => {
      reorderTimerRef.current = undefined
      void flushPendingReorder()
    }, REORDER_BATCH_DEBOUNCE_MS)
  }

  function handleMove(index: number, direction: 'down' | 'up') {
    if (isFiltered) {
      return
    }
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    const movedCategory = categories[index]
    if (!movedCategory || targetIndex < 0 || targetIndex >= categories.length) {
      return
    }
    const nextOrder = reorderListByIndices(categories, index, targetIndex)
    scheduleReorderPersist(nextOrder, movedCategory.name, targetIndex)
  }

  function handleMoveToEdge(index: number, edge: 'bottom' | 'top') {
    if (isFiltered) {
      return
    }
    const targetIndex = edge === 'top' ? 0 : categories.length - 1
    const movedCategory = categories[index]
    if (!movedCategory || index === targetIndex || targetIndex < 0) {
      return
    }
    const nextOrder = reorderListByIndices(categories, index, targetIndex)
    scheduleReorderPersist(nextOrder, movedCategory.name, targetIndex)
  }

  function handleCategorySaved(saved: CatalogCategory) {
    const applySaved = (prev: CatalogCategory[]) => {
      const exists = prev.some(item => item.id === saved.id)
      const next = exists
        ? prev.map(item => (item.id === saved.id ? saved : item))
        : [...prev, saved]
      return sortCategoriesByOrder(next)
    }
    committedCategoriesRef.current = applySaved(committedCategoriesRef.current)
    if (pendingTargetOrderRef.current !== null) {
      pendingTargetOrderRef.current = applySaved(pendingTargetOrderRef.current)
    }
    setCategories(applySaved)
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
                  const isFirst = isFiltered || visibleIndex === 0
                  const isLast = isFiltered || visibleIndex === filteredCategories.length - 1

                  return (
                    <TableRow key={category.id}>
                      <TableCell className="py-3 pr-4 pl-0 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <Button
                            focusableWhenDisabled
                            aria-label={t('moveUpLabel', { name: category.name })}
                            className="text-secondary hover:text-primary"
                            disabled={isFirst}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                            onClick={() => handleMove(visibleIndex, 'up')}
                          >
                            <ArrowUp aria-hidden="true" />
                          </Button>
                          <Button
                            focusableWhenDisabled
                            aria-label={t('moveDownLabel', { name: category.name })}
                            className="text-secondary hover:text-primary"
                            disabled={isLast}
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                            onClick={() => handleMove(visibleIndex, 'down')}
                          >
                            <ArrowDown aria-hidden="true" />
                          </Button>
                          {supportsJumpReorder && (
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    focusableWhenDisabled
                                    aria-label={t('orderMenuLabel', { name: category.name })}
                                    className="text-secondary hover:text-primary"
                                    disabled={isFiltered}
                                    size="icon-sm"
                                    type="button"
                                    variant="ghost"
                                  >
                                    <MoreHorizontal aria-hidden="true" />
                                  </Button>
                                }
                              />
                              <DropdownMenuContent align="start" className="w-auto min-w-44">
                                <DropdownMenuItem
                                  disabled={isFirst}
                                  onClick={() => handleMoveToEdge(visibleIndex, 'top')}
                                >
                                  <ArrowUpToLine aria-hidden="true" />
                                  <span>{t('moveToTop')}</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={isLast}
                                  onClick={() => handleMoveToEdge(visibleIndex, 'bottom')}
                                >
                                  <ArrowDownToLine aria-hidden="true" />
                                  <span>{t('moveToBottom')}</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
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
                            aria-label={t('archiveLabel', { name: category.name })}
                            className="text-secondary hover:text-primary"
                            size="icon-sm"
                            type="button"
                            variant="ghost"
                            onClick={() => setDeletingCategory(category)}
                          >
                            <Archive aria-hidden="true" />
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

      <ArchivedCategoriesSection
        categories={archivedCategories}
        onRestored={restored => {
          setArchivedCategories(prev => prev.filter(item => item.id !== restored.id))
          const next = { ...restored, archivedAt: null, sortOrder: categories.length }
          committedCategoriesRef.current = [...committedCategoriesRef.current, next]
          setCategories(prev => sortCategoriesByOrder([...prev, next]))
        }}
      />

      <CategoryFormDialog
        category={formDialog.category}
        mode={formDialog.mode}
        open={formDialog.open}
        sortOrder={nextSortOrder}
        onOpenChange={open => setFormDialog(prev => ({ ...prev, open }))}
        onSaved={handleCategorySaved}
      />

      <ArchiveCategoryDialog
        category={deletingCategory}
        open={deletingCategory !== null}
        onArchived={archivedId => {
          const archivedCategory = categories.find(item => item.id === archivedId)
          if (archivedCategory) {
            setArchivedCategories(prev => [
              ...prev,
              { ...archivedCategory, archivedAt: new Date() },
            ])
          }
          committedCategoriesRef.current = committedCategoriesRef.current.filter(
            item => item.id !== archivedId,
          )
          if (pendingTargetOrderRef.current !== null) {
            pendingTargetOrderRef.current = pendingTargetOrderRef.current.filter(
              item => item.id !== archivedId,
            )
          }
          setCategories(prev => prev.filter(item => item.id !== archivedId))
        }}
        onOpenChange={open => {
          if (!open) {
            setDeletingCategory(null)
          }
        }}
      />
    </div>
  )
}
