'use client'

import type { CatalogProduct } from '../types'
import type { ProductStatus } from '@/db/schema/catalog'

import {
  AlertCircleIcon,
  AlertTriangleIcon,
  ArchiveIcon,
  CheckCircle2Icon,
  FileEditIcon,
  ImageIcon,
  MoreHorizontalIcon,
  PackageCheckIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { DataPagination } from '@/components/shared/data-pagination'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCurrency } from '@/lib/i18n/format'

import { getProductStockState } from '../kpis'
import { CATALOG_PAGE_SIZE } from '../schemas'

export interface ProductsTableProps {
  currentPage: number
  onArchiveProduct: (product: CatalogProduct) => void
  onPageChange: (page: number) => void
  onToggleSelectAllOnPage: (checked: boolean) => void
  onToggleSelectProduct: (productId: string, checked: boolean) => void
  onUpdateStock: (product: CatalogProduct) => void
  products: CatalogProduct[]
  selectedIds: Set<string>
  totalFiltered: number
  totalPages: number
}

function getStatusBadgeTone(status: ProductStatus): 'success' | 'warning' | 'neutral' {
  switch (status) {
    case 'active':
      return 'success'
    case 'draft':
      return 'warning'
    case 'archived':
      return 'neutral'
  }
}

function renderStatusIcon(status: ProductStatus) {
  switch (status) {
    case 'active':
      return <CheckCircle2Icon aria-hidden="true" className="size-3.5" />
    case 'draft':
      return <FileEditIcon aria-hidden="true" className="size-3.5" />
    case 'archived':
      return <ArchiveIcon aria-hidden="true" className="size-3.5" />
  }
}

function getDiscountPercent(basePrice: number, originalPrice: number | null): number | null {
  if (originalPrice === null || originalPrice <= basePrice || originalPrice <= 0) {
    return null
  }
  return Math.round(((originalPrice - basePrice) / originalPrice) * 100)
}

export function ProductsTable({
  currentPage,
  onArchiveProduct,
  onPageChange,
  onToggleSelectAllOnPage,
  onToggleSelectProduct,
  onUpdateStock,
  products,
  selectedIds,
  totalFiltered,
  totalPages,
}: ProductsTableProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()
  const router = useRouter()

  const selectedOnPageCount = products.filter(product => selectedIds.has(product.id)).length
  const allOnPageSelected = products.length > 0 && selectedOnPageCount === products.length
  const someOnPageSelected = selectedOnPageCount > 0 && !allOnPageSelected

  const startItem = totalFiltered === 0 ? 0 : (currentPage - 1) * CATALOG_PAGE_SIZE + 1
  const endItem = Math.min(currentPage * CATALOG_PAGE_SIZE, totalFiltered)

  const handleRowClick = (event: React.MouseEvent<HTMLTableRowElement>, productId: string) => {
    const target = event.target as HTMLElement | null
    if (
      target?.closest(
        'a, button, input, label, [role="checkbox"], [role="menuitem"], [data-slot="checkbox"], [data-slot="dropdown-menu-content"]',
      )
    ) {
      return
    }
    router.push(`/dashboard/products/${productId}/edit`)
  }

  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-sunken/60 hover:bg-sunken/60">
            <TableHead className="h-auto w-12 px-4 py-3" scope="col">
              <Checkbox
                aria-label={t('actions.selectAll')}
                checked={allOnPageSelected}
                indeterminate={someOnPageSelected}
                onCheckedChange={checked => onToggleSelectAllOnPage(checked)}
              />
            </TableHead>
            <TableHead
              className="text-secondary text-caption tracking-caps h-auto px-4 py-3 font-semibold uppercase"
              scope="col"
            >
              {t('table.columnProduct')}
            </TableHead>
            <TableHead
              className="text-secondary text-caption tracking-caps h-auto px-4 py-3 font-semibold uppercase"
              scope="col"
            >
              {t('table.columnStatus')}
            </TableHead>
            <TableHead
              className="text-secondary text-caption tracking-caps h-auto px-4 py-3 font-semibold uppercase"
              scope="col"
            >
              {t('table.columnInventory')}
            </TableHead>
            <TableHead
              className="text-secondary text-caption tracking-caps h-auto px-4 py-3 font-semibold uppercase"
              scope="col"
            >
              {t('table.columnCategory')}
            </TableHead>
            <TableHead
              className="text-secondary text-caption tracking-caps h-auto px-4 py-3 text-right font-semibold uppercase"
              scope="col"
            >
              {t('table.columnPrice')}
            </TableHead>
            <TableHead
              className="text-secondary text-caption tracking-caps h-auto w-16 px-4 py-3 text-right font-semibold uppercase"
              scope="col"
            >
              <span className="sr-only">{t('table.columnActions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map(product => {
            const isSelected = selectedIds.has(product.id)
            const stockState = getProductStockState(product)
            const discountPercent = getDiscountPercent(product.basePrice, product.originalPrice)

            return (
              <TableRow
                key={product.id}
                className="cursor-pointer"
                data-state={isSelected ? 'selected' : undefined}
                onClick={event => handleRowClick(event, product.id)}
              >
                <TableCell className="px-4 py-3" onClick={e => e.stopPropagation()}>
                  <Checkbox
                    aria-label={t('actions.selectProduct', { name: product.name })}
                    checked={isSelected}
                    onCheckedChange={checked => onToggleSelectProduct(product.id, checked)}
                  />
                </TableCell>

                <TableCell className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {product.imageUrl ? (
                      <Image
                        alt=""
                        className="outline-image-outline size-10 shrink-0 rounded-sm object-cover outline-1 -outline-offset-1"
                        height={40}
                        src={product.imageUrl}
                        width={40}
                      />
                    ) : (
                      <div className="bg-sunken text-secondary flex size-10 shrink-0 items-center justify-center rounded-sm">
                        <ImageIcon aria-hidden="true" className="size-4" />
                      </div>
                    )}
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <Link
                        className="text-primary hover:text-accent-text focus-visible:outline-focus truncate font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
                        href={`/dashboard/products/${product.id}/edit`}
                        onClick={e => e.stopPropagation()}
                      >
                        {product.name}
                      </Link>
                      {product.sku && (
                        <span className="text-secondary truncate font-mono text-xs">
                          {product.sku}
                        </span>
                      )}
                    </div>
                  </div>
                </TableCell>

                <TableCell className="px-4 py-3">
                  <Badge size="sm" tone={getStatusBadgeTone(product.status)}>
                    {renderStatusIcon(product.status)}
                    <span>{t(`statusBadges.${product.status}`)}</span>
                  </Badge>
                </TableCell>

                <TableCell className="px-4 py-3 whitespace-nowrap">
                  {stockState === 'unlimited' && (
                    <span className="text-secondary text-sm">{t('table.unlimitedStock')}</span>
                  )}
                  {stockState === 'out' && (
                    <span className="text-danger-text inline-flex items-center gap-1.5 text-sm font-medium">
                      <AlertCircleIcon aria-hidden="true" className="size-4 shrink-0" />
                      <span>{t('table.outOfStock')}</span>
                    </span>
                  )}
                  {stockState === 'low' && product.stock !== null && (
                    <span className="text-warning-text inline-flex items-center gap-1.5 text-sm font-medium tabular-nums">
                      <AlertTriangleIcon aria-hidden="true" className="size-4 shrink-0" />
                      <span>{t('table.inStock', { count: formatter.number(product.stock) })}</span>
                    </span>
                  )}
                  {stockState === 'in_stock' && product.stock !== null && (
                    <span className="text-body text-sm tabular-nums">
                      {t('table.inStock', { count: formatter.number(product.stock) })}
                    </span>
                  )}
                </TableCell>

                <TableCell className="px-4 py-3">
                  <span className="text-body text-sm">
                    {product.categoryName ?? t('table.uncategorized')}
                  </span>
                </TableCell>

                <TableCell className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-primary font-medium tabular-nums">
                      {formatCurrency(product.basePrice)}
                    </span>
                    {discountPercent !== null && product.originalPrice !== null && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-secondary text-xs tabular-nums line-through">
                          {formatCurrency(product.originalPrice)}
                        </span>
                        <Badge size="sm" tone="accent">
                          {t('table.discountBadge', {
                            percent: formatter.number(discountPercent),
                          })}
                        </Badge>
                      </div>
                    )}
                  </div>
                </TableCell>

                <TableCell className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          aria-label={t('actions.rowMenuLabel', { name: product.name })}
                          className="text-secondary hover:text-primary"
                          size="icon-sm"
                          variant="ghost"
                        >
                          <MoreHorizontalIcon aria-hidden="true" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="w-auto min-w-44">
                      <DropdownMenuItem
                        render={<Link href={`/dashboard/products/${product.id}/edit`} />}
                      >
                        <PencilIcon aria-hidden="true" />
                        <span>{t('actions.edit')}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onUpdateStock(product)}>
                        <PackageCheckIcon aria-hidden="true" />
                        <span>{t('actions.updateStock')}</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => onArchiveProduct(product)}
                      >
                        <Trash2Icon aria-hidden="true" />
                        <span>{t('actions.archive')}</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      {totalFiltered > 0 && (
        <DataPagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={onPageChange}
          labels={{
            ariaLabel: t('pagination.ariaLabel'),
            next: t('pagination.next'),
            previous: t('pagination.previous'),
            pageOf: t('pagination.pageOf', {
              page: formatter.number(currentPage),
              totalPages: formatter.number(totalPages),
            }),
            summary: t('pagination.summary', {
              end: formatter.number(endItem),
              start: formatter.number(startItem),
              total: formatter.number(totalFiltered),
            }),
          }}
        />
      )}
    </Card>
  )
}
