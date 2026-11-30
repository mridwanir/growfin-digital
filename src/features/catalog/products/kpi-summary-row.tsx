'use client'

import type { CatalogKpis } from '../kpis'

import { useFormatter, useTranslations } from 'next-intl'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCurrency } from '@/lib/i18n/format'

export interface KpiSummaryRowProps {
  kpis: CatalogKpis
}

export function KpiSummaryRow({ kpis }: KpiSummaryRowProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()

  const formattedPercent = formatter.number(kpis.activePercentage / 100, {
    maximumFractionDigits: 1,
    style: 'percent',
  })

  const formattedInventoryValue = formatCurrency(kpis.inventoryValueIdr)

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card size="sm">
        <CardHeader className="pb-1">
          <CardDescription>{t('kpis.totalProductsTitle')}</CardDescription>
          <CardTitle className="text-2xl font-bold tabular-nums">
            {formatter.number(kpis.totalProducts)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-secondary text-xs tabular-nums">
            {t('kpis.totalProductsSubtitle', {
              count: formatter.number(kpis.categoryCount),
            })}
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader className="pb-1">
          <CardDescription>{t('kpis.activeProductsTitle')}</CardDescription>
          <CardTitle className="text-2xl font-bold tabular-nums">
            {formatter.number(kpis.activeCount)}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-0.5">
          <p className="text-primary text-xs font-medium tabular-nums">
            {t('kpis.activeProductsPercent', { percent: formattedPercent })}
          </p>
          <p className="text-secondary text-xs tabular-nums">
            {t('kpis.activeProductsBreakdown', {
              archived: formatter.number(kpis.archivedCount),
              drafts: formatter.number(kpis.draftCount),
            })}
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader className="pb-1">
          <CardDescription>{t('kpis.lowStockTitle')}</CardDescription>
          <CardTitle className="text-2xl font-bold tabular-nums">
            {formatter.number(kpis.lowStockCount)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-secondary text-xs tabular-nums">
            {t('kpis.lowStockSubtitle', {
              count: formatter.number(kpis.outOfStockCount),
            })}
          </p>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader className="pb-1">
          <CardDescription>{t('kpis.inventoryValueTitle')}</CardDescription>
          <CardTitle
            className="truncate text-2xl font-bold tabular-nums"
            title={formattedInventoryValue}
          >
            {formattedInventoryValue}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-secondary text-xs tabular-nums">
            {kpis.trackedProductCount === 0
              ? t('kpis.inventoryValueNotTracked')
              : t('kpis.inventoryValueUnits', {
                  products: formatter.number(kpis.trackedProductCount),
                  units: formatter.number(kpis.trackedUnits),
                })}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
