'use client'

import type { ReactNode } from 'react'

import type { CatalogKpis, NormalizedCatalogFilterState } from '../kpis'
import type { CatalogFilterState, SerializedCategory, SerializedProduct } from '../types'
import type { ProductStatus } from '@/db/schema/catalog'

import { ChevronRightIcon, DownloadIcon, FolderTreeIcon, PackageIcon, PlusIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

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

import {
  buildCatalogSearchParams,
  computeCatalogKpis,
  filterAndSortCatalogProducts,
  parseCatalogSearchParams,
} from '../kpis'
import { BulkActionsBar } from './bulk-actions-bar'
import { DeleteProductsDialog } from './delete-products-dialog'
import { ExportCatalogDialog } from './export-catalog-dialog'
import { KpiSummaryRow } from './kpi-summary-row'
import { ProductsTable } from './products-table'
import { ToolbarFilters } from './toolbar-filters'
import { UpdateStockDialog } from './update-stock-dialog'

export interface ProductsWorkspaceProps {
  initialCategories: SerializedCategory[]
  initialProducts: SerializedProduct[]
  initialSearchParams?: Record<string, string | string[] | undefined>
  maxProducts: number
  onDeleteProductsClick?: (products: SerializedProduct[]) => void
  onExportClick?: (context: {
    filteredProducts: SerializedProduct[]
    kpis: CatalogKpis
    products: SerializedProduct[]
  }) => void
  onUpdateStockClick?: (products: SerializedProduct[]) => void
  renderBulkActionsBar?: (context: {
    selectedProducts: SerializedProduct[]
    clearSelection: () => void
  }) => ReactNode
}

export function ProductsWorkspace({
  initialCategories,
  initialProducts,
  initialSearchParams,
  maxProducts,
  onDeleteProductsClick,
  onExportClick,
  onUpdateStockClick,
  renderBulkActionsBar,
}: ProductsWorkspaceProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()
  const pathname = usePathname() || '/dashboard/products'
  const router = useRouter()

  const [products, setProducts] = useState<SerializedProduct[]>(initialProducts)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [filterState, setFilterState] = useState<NormalizedCatalogFilterState>(() =>
    parseCatalogSearchParams(initialSearchParams ?? {}),
  )
  const [stockDialogProducts, setStockDialogProducts] = useState<SerializedProduct[]>([])
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false)
  const [deleteDialogProducts, setDeleteDialogProducts] = useState<SerializedProduct[]>([])

  const initialParamsKey = buildCatalogSearchParams(
    parseCatalogSearchParams(initialSearchParams ?? {}),
  ).toString()

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- sync refreshed server products snapshot
    setProducts(initialProducts)
  }, [initialProducts])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- sync URL-driven initialSearchParams prop
    setFilterState(parseCatalogSearchParams(new URLSearchParams(initialParamsKey)))
  }, [initialParamsKey])

  useEffect(() => {
    const handlePopState = () => {
      setFilterState(parseCatalogSearchParams(new URLSearchParams(window.location.search)))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const syncUrl = (nextState: NormalizedCatalogFilterState) => {
    const params = buildCatalogSearchParams(nextState)
    const queryString = params.toString()
    const targetUrl = queryString.length > 0 ? `${pathname}?${queryString}` : pathname
    router.replace(targetUrl, { scroll: false })
  }

  const handleFilterChange = (patch: Partial<CatalogFilterState>) => {
    const nextState: NormalizedCatalogFilterState = {
      ...filterState,
      ...patch,
      page: patch.page !== undefined ? Math.max(1, patch.page) : 1,
    }
    setFilterState(nextState)
    syncUrl(nextState)
  }

  const handleClearAll = () => {
    const resetState: NormalizedCatalogFilterState = {
      category: [],
      page: 1,
      q: '',
      sort: filterState.sort,
      status: [],
      stock: [],
    }
    setFilterState(resetState)
    syncUrl(resetState)
  }

  const handlePageChange = (nextPage: number) => {
    const nextState: NormalizedCatalogFilterState = {
      ...filterState,
      page: Math.max(1, nextPage),
    }
    setFilterState(nextState)
    syncUrl(nextState)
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
    if (onExportClick) {
      onExportClick({ filteredProducts, kpis, products })
      return
    }
    setIsExportDialogOpen(true)
  }

  const handleOpenUpdateStock = (targetProducts: SerializedProduct[]) => {
    if (onUpdateStockClick) {
      onUpdateStockClick(targetProducts)
      return
    }
    setStockDialogProducts(targetProducts)
  }

  const handleOpenDelete = (targetProducts: SerializedProduct[]) => {
    if (onDeleteProductsClick) {
      onDeleteProductsClick(targetProducts)
      return
    }
    setDeleteDialogProducts(targetProducts)
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-1.5">
          <nav
            aria-label="Breadcrumb"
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
                href="/dashboard/settings?tab=billing"
              >
                {t('actions.upgradePlan')}
              </Link>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            className={buttonVariants({ size: 'md', variant: 'outline' })}
            href="/dashboard/products/categories"
          >
            <FolderTreeIcon aria-hidden="true" data-icon="inline-start" />
            {t('actions.manageCategories')}
          </Link>

          <Button size="md" type="button" variant="outline" onClick={handleOpenExport}>
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
            {t('actions.exportCatalog')}
          </Button>

          {isAtProductCap ? (
            <Button disabled size="md" type="button" variant="primary">
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              {t('actions.addProduct')}
            </Button>
          ) : (
            <Link
              className={buttonVariants({ size: 'md', variant: 'primary' })}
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

      {selectedProducts.length > 0 &&
        (renderBulkActionsBar ? (
          renderBulkActionsBar({ clearSelection, selectedProducts })
        ) : (
          <BulkActionsBar
            categories={initialCategories}
            selectedProducts={selectedProducts}
            onClearSelection={clearSelection}
            onOpenDelete={handleOpenDelete}
            onOpenUpdateStock={handleOpenUpdateStock}
          />
        ))}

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
                  className={buttonVariants({ size: 'md', variant: 'primary' })}
                  href="/dashboard/settings?tab=billing"
                >
                  {t('actions.upgradePlan')}
                </Link>
              ) : (
                <Link
                  className={buttonVariants({ size: 'md', variant: 'primary' })}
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
              <Button size="md" type="button" variant="outline" onClick={handleClearAll}>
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
          onDeleteProduct={product => handleOpenDelete([product])}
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
        onOpenChange={setIsExportDialogOpen}
      />

      <DeleteProductsDialog
        open={deleteDialogProducts.length > 0}
        products={deleteDialogProducts}
        onDeleted={deletedIds => {
          const deletedSet = new Set(deletedIds)
          setSelectedIds(prev => {
            const next = new Set(prev)
            for (const id of deletedSet) {
              next.delete(id)
            }
            return next
          })
          setDeleteDialogProducts([])
          router.refresh()
        }}
        onOpenChange={open => {
          if (!open) {
            setDeleteDialogProducts([])
          }
        }}
      />
    </div>
  )
}
