'use client'

import type { Options } from 'nuqs'

import type { CatalogCategory, CatalogFilterState, CatalogProduct } from '../types'
import type { ProductStatus } from '@/db/schema/catalog'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { ChevronRightIcon, DownloadIcon, FolderTreeIcon, PackageIcon, PlusIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQueryStates } from 'nuqs'
import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { buildDashboardSettingsHref } from '@/features/dashboard/search-params'

import { catalogSearchParams, filterAndSortCatalogProducts } from '../filters'
import { computeCatalogKpis } from '../kpis'
import { ArchiveProductsDialog } from './archive-products-dialog'
import { BulkActionsBar } from './bulk-actions-bar'
import { ExportCatalogDialog } from './export-catalog-dialog'
import { KpiSummaryRow } from './kpi-summary-row'
import { ProductsTable } from './products-table'
import { ToolbarFilters } from './toolbar-filters'
import { UpdateStockDialog } from './update-stock-dialog'

export interface ProductsWorkspaceProps {
  initialCategories: CatalogCategory[]
  initialProducts: CatalogProduct[]
  maxProducts: number
  timeZone?: IndonesianTimeZone | null
}

export function ProductsWorkspace({
  initialCategories,
  initialProducts,
  maxProducts,
  timeZone,
}: ProductsWorkspaceProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()
  const router = useRouter()

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [filterState, setFilterState] = useQueryStates(catalogSearchParams, {
    clearOnDefault: true,
    history: 'replace',
    shallow: true,
  })
  const [stockDialogProducts, setStockDialogProducts] = useState<CatalogProduct[]>([])
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false)
  const [archiveDialogProducts, setArchiveDialogProducts] = useState<CatalogProduct[]>([])

  const products = initialProducts

  const handleFilterChange = (
    patch: Partial<CatalogFilterState>,
    options?: Pick<Options, 'limitUrlUpdates'>,
  ) => {
    void setFilterState(
      {
        ...patch,
        page: patch.page !== undefined ? Math.max(1, patch.page) : 1,
      },
      options,
    )
  }

  const handleClearAll = () => {
    void setFilterState({
      category: [],
      page: 1,
      q: '',
      status: [],
      stock: [],
    })
  }

  const handlePageChange = (nextPage: number) => {
    void setFilterState({
      page: Math.max(1, nextPage),
    })
  }
  const kpis = computeCatalogKpis(products, initialCategories)
  const { currentPage, filteredProducts, pagedProducts, totalFiltered, totalPages } =
    filterAndSortCatalogProducts(products, filterState)

  const statusCounts: Record<ProductStatus, number> = {
    active: kpis.activeCount,
    archived: kpis.archivedCount,
    draft: kpis.draftCount,
  }

  const isAtProductCap = products.length >= maxProducts
  const selectedProducts = products.filter(product => selectedIds.has(product.id))

  const handleToggleSelectAllOnPage = (checked: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      for (const item of pagedProducts) {
        if (checked) {
          next.add(item.id)
        } else {
          next.delete(item.id)
        }
      }
      return next
    })
  }

  const handleToggleSelectProduct = (productId: string, checked: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (checked) {
        next.add(productId)
      } else {
        next.delete(productId)
      }
      return next
    })
  }

  const clearSelection = () => setSelectedIds(new Set())

  const handleOpenExport = () => {
    setIsExportDialogOpen(true)
  }

  const handleOpenUpdateStock = (targetProducts: CatalogProduct[]) => {
    setStockDialogProducts(targetProducts)
  }

  const handleOpenArchive = (targetProducts: CatalogProduct[]) => {
    setArchiveDialogProducts(targetProducts)
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-1.5">
          <nav
            aria-label={t('breadcrumbLabel')}
            className="text-secondary flex items-center gap-1.5 text-xs font-medium"
          >
            <Link
              className="hover:text-primary focus-visible:outline-focus rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/dashboard"
            >
              {t('workspace.breadcrumbHome')}
            </Link>
            <ChevronRightIcon aria-hidden="true" className="size-3.5" />
            <span className="text-primary">{t('workspace.breadcrumbProducts')}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
              {t('workspace.title')}
            </h1>
            <Badge tone={isAtProductCap ? 'warning' : 'neutral'}>
              {t('workspace.quotaBadge', {
                cap: formatter.number(maxProducts),
                count: formatter.number(products.length),
              })}
            </Badge>
          </div>

          <p className="text-secondary text-sm text-pretty">{t('workspace.subtitle')}</p>

          {isAtProductCap && (
            <p className="text-warning-text flex flex-wrap items-center gap-2 text-xs font-medium">
              <span>{t('workspace.productLimitReached')}</span>
              <Link
                className="text-accent-text hover:text-accent-text-active focus-visible:outline-focus underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                href={buildDashboardSettingsHref('billing')}
              >
                {t('actions.upgradePlan')}
              </Link>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            className={buttonVariants({ size: 'default', variant: 'outline' })}
            href="/dashboard/products/categories"
          >
            <FolderTreeIcon aria-hidden="true" data-icon="inline-start" />
            {t('actions.manageCategories')}
          </Link>

          <Button size="default" type="button" variant="outline" onClick={handleOpenExport}>
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
            {t('actions.exportCatalog')}
          </Button>

          {isAtProductCap ? (
            <Button disabled size="default" type="button" variant="default">
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              {t('actions.addProduct')}
            </Button>
          ) : (
            <Link
              className={buttonVariants({ size: 'default', variant: 'default' })}
              href="/dashboard/products/new"
            >
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              {t('actions.addProduct')}
            </Link>
          )}
        </div>
      </header>

      <KpiSummaryRow kpis={kpis} />

      <ToolbarFilters
        categories={initialCategories}
        filterState={filterState}
        statusCounts={statusCounts}
        onClearAll={handleClearAll}
        onFilterChange={handleFilterChange}
      />

      {selectedProducts.length > 0 && (
        <BulkActionsBar
          categories={initialCategories}
          selectedProducts={selectedProducts}
          onClearSelection={clearSelection}
          onOpenArchive={handleOpenArchive}
          onOpenUpdateStock={handleOpenUpdateStock}
        />
      )}

      {products.length === 0 ? (
        <Card>
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PackageIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t('table.emptyTitle')}</EmptyTitle>
              <EmptyDescription>{t('table.emptyDescription')}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {isAtProductCap ? (
                <Link
                  className={buttonVariants({ size: 'default', variant: 'default' })}
                  href={buildDashboardSettingsHref('billing')}
                >
                  {t('actions.upgradePlan')}
                </Link>
              ) : (
                <Link
                  className={buttonVariants({ size: 'default', variant: 'default' })}
                  href="/dashboard/products/new"
                >
                  <PlusIcon aria-hidden="true" data-icon="inline-start" />
                  {t('actions.addProduct')}
                </Link>
              )}
            </EmptyContent>
          </Empty>
        </Card>
      ) : pagedProducts.length === 0 ? (
        <Card>
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PackageIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>
                {filterState.q.length > 0
                  ? t('table.noMatchTitle', { query: filterState.q })
                  : t('table.noMatchFilteredTitle')}
              </EmptyTitle>
              <EmptyDescription>{t('table.noMatchDescription')}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="default" type="button" variant="outline" onClick={handleClearAll}>
                {t('actions.clearSearchAndFilters')}
              </Button>
            </EmptyContent>
          </Empty>
        </Card>
      ) : (
        <ProductsTable
          currentPage={currentPage}
          products={pagedProducts}
          selectedIds={selectedIds}
          totalFiltered={totalFiltered}
          totalPages={totalPages}
          onArchiveProduct={product => handleOpenArchive([product])}
          onPageChange={handlePageChange}
          onToggleSelectAllOnPage={handleToggleSelectAllOnPage}
          onToggleSelectProduct={handleToggleSelectProduct}
          onUpdateStock={product => handleOpenUpdateStock([product])}
        />
      )}

      <UpdateStockDialog
        open={stockDialogProducts.length > 0}
        products={stockDialogProducts}
        onOpenChange={open => {
          if (!open) {
            setStockDialogProducts([])
          }
        }}
        onUpdated={clearSelection}
      />

      <ExportCatalogDialog
        filteredProducts={filteredProducts}
        open={isExportDialogOpen}
        products={products}
        timeZone={timeZone}
        onOpenChange={setIsExportDialogOpen}
      />

      <ArchiveProductsDialog
        open={archiveDialogProducts.length > 0}
        products={archiveDialogProducts}
        onArchived={archivedIds => {
          const archivedSet = new Set(archivedIds)
          setSelectedIds(prev => {
            const next = new Set(prev)
            for (const id of archivedSet) {
              next.delete(id)
            }
            return next
          })
          setArchiveDialogProducts([])
          router.refresh()
        }}
        onOpenChange={open => {
          if (!open) {
            setArchiveDialogProducts([])
          }
        }}
      />
    </div>
  )
}
