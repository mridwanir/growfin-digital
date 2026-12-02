'use client'

import type { SerializedProduct } from '../types'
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
import { formatCurrency } from '@/lib/i18n/format'

import { getProductStockState } from '../kpis'
import { CATALOG_PAGE_SIZE } from '../schemas'

export interface ProductsTableProps {
  currentPage: number
  onDeleteProduct: (product: SerializedProduct) => void
  onPageChange: (page: number) => void
  onToggleSelectAllOnPage: (checked: boolean) => void
  onToggleSelectProduct: (productId: string, checked: boolean) => void
  onUpdateStock: (product: SerializedProduct) => void
  products: SerializedProduct[]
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
  onDeleteProduct,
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
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-separator bg-sunken/60 border-b">
              <th className="w-12 px-4 py-3">
                <Checkbox
                  aria-label={t('actions.selectAll')}
                  checked={allOnPageSelected}
                  indeterminate={someOnPageSelected}
                  onCheckedChange={checked => onToggleSelectAllOnPage(checked)}
                />
              </th>
              <th className="text-secondary text-caption tracking-caps px-4 py-3 font-semibold uppercase">
                {t('table.columnProduct')}
              </th>
              <th className="text-secondary text-caption tracking-caps px-4 py-3 font-semibold uppercase">
                {t('table.columnStatus')}
              </th>
              <th className="text-secondary text-caption tracking-caps px-4 py-3 font-semibold uppercase">
                {t('table.columnInventory')}
              </th>
              <th className="text-secondary text-caption tracking-caps px-4 py-3 font-semibold uppercase">
                {t('table.columnCategory')}
              </th>
              <th className="text-secondary text-caption tracking-caps px-4 py-3 text-right font-semibold uppercase">
                {t('table.columnPrice')}
              </th>
              <th className="text-secondary text-caption tracking-caps w-16 px-4 py-3 text-right font-semibold uppercase">
                <span className="sr-only">{t('table.columnActions')}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-separator divide-y">
            {products.map(product => {
              const isSelected = selectedIds.has(product.id)
              const stockState = getProductStockState(product)
              const discountPercent = getDiscountPercent(product.basePrice, product.originalPrice)

              return (
                <tr
                  key={product.id}
                  className="hover:bg-card-hover cursor-pointer transition-colors"
                  onClick={event => handleRowClick(event, product.id)}
                >
                  <td className="px-4 py-3 align-middle" onClick={e => e.stopPropagation()}>
                    <Checkbox
                      aria-label={t('actions.selectProduct', { name: product.name })}
                      checked={isSelected}
                      onCheckedChange={checked => onToggleSelectProduct(product.id, checked)}
                    />
                  </td>

                  <td className="px-4 py-3 align-middle">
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
                  </td>

                  <td className="px-4 py-3 align-middle">
                    <Badge size="sm" tone={getStatusBadgeTone(product.status)}>
                      {renderStatusIcon(product.status)}
                      <span>{t(`statusBadges.${product.status}`)}</span>
                    </Badge>
                  </td>

                  <td className="px-4 py-3 align-middle whitespace-nowrap">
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
                        <span>
                          {t('table.inStock', { count: formatter.number(product.stock) })}
                        </span>
                      </span>
                    )}
                    {stockState === 'in_stock' && product.stock !== null && (
                      <span className="text-body text-sm tabular-nums">
                        {t('table.inStock', { count: formatter.number(product.stock) })}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 align-middle">
                    <span className="text-body text-sm">
                      {product.categoryName ?? t('table.uncategorized')}
                    </span>
                  </td>

                  <td className="px-4 py-3 text-right align-middle whitespace-nowrap">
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
                  </td>

                  <td
                    className="px-4 py-3 text-right align-middle"
                    onClick={e => e.stopPropagation()}
                  >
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
                          onClick={() => onDeleteProduct(product)}
                        >
                          <Trash2Icon aria-hidden="true" />
                          <span>{t('actions.delete')}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {totalFiltered > 0 && (
        <div className="border-separator flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <p className="text-secondary text-xs tabular-nums">
            {t('pagination.summary', {
              end: formatter.number(endItem),
              start: formatter.number(startItem),
              total: formatter.number(totalFiltered),
            })}
          </p>

          <div className="flex items-center gap-2">
            <Button
              disabled={currentPage <= 1}
              size="sm"
              type="button"
              variant="outline"
              onClick={() => onPageChange(currentPage - 1)}
            >
              {t('pagination.previous')}
            </Button>
            <span className="text-secondary px-1 text-xs font-medium tabular-nums">
              {t('pagination.pageOf', {
                page: formatter.number(currentPage),
                totalPages: formatter.number(totalPages),
              })}
            </span>
            <Button
              disabled={currentPage >= totalPages}
              size="sm"
              type="button"
              variant="outline"
              onClick={() => onPageChange(currentPage + 1)}
            >
              {t('pagination.next')}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
