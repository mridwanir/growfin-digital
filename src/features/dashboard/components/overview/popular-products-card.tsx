import type { PopularProductItem } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { ArrowRight, Package } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { createLocaleFormatter, formatCurrency } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export interface PopularProductsCardProps {
  locale?: AppLocale
  popularProducts: PopularProductItem[]
  storefrontUrl: string
}

export function PopularProductsCard({
  locale,
  popularProducts,
  storefrontUrl,
}: PopularProductsCardProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const formatter = createLocaleFormatter(resolvedLocale)

  return (
    <Card className="h-full [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="font-heading text-h3 text-primary font-semibold">
          {t('overview.popularProducts.title')}
        </CardTitle>
        <Link
          className="text-accent-text hover:text-accent-text-active focus-visible:outline-focus inline-flex shrink-0 items-center gap-1 rounded-xs text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          href="/dashboard/products"
        >
          {t('overview.popularProducts.allProducts')}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </CardHeader>

      <CardContent>
        {popularProducts.length === 0 ? (
          <Empty className="border-subtle border py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Package aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t('overview.popularProducts.emptyTitle')}</EmptyTitle>
              <EmptyDescription>
                {t('overview.popularProducts.emptyDescription', { url: storefrontUrl })}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead
                  className="text-secondary h-auto pr-4 pb-2.5 pl-0 text-xs font-semibold tracking-wider uppercase"
                  scope="col"
                >
                  {t('overview.popularProducts.columns.product')}
                </TableHead>
                <TableHead
                  className="text-secondary h-auto pr-4 pb-2.5 pl-0 text-xs font-semibold tracking-wider uppercase"
                  scope="col"
                >
                  {t('overview.popularProducts.columns.price')}
                </TableHead>
                <TableHead
                  className="text-secondary h-auto pr-4 pb-2.5 pl-0 text-right text-xs font-semibold tracking-wider uppercase"
                  scope="col"
                >
                  {t('overview.popularProducts.columns.clicks')}
                </TableHead>
                <TableHead
                  className="text-secondary h-auto px-0 pb-2.5 text-right text-xs font-semibold tracking-wider uppercase"
                  scope="col"
                >
                  {t('overview.popularProducts.columns.whatsapp')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {popularProducts.map(product => (
                <TableRow key={product.productId} className="hover:bg-transparent">
                  <TableCell className="py-3 pr-4 pl-0">
                    <div className="flex items-center gap-3">
                      {product.imageUrl ? (
                        <Image
                          alt={product.name}
                          className="outline-image-outline size-10 shrink-0 rounded-sm object-cover outline-1 -outline-offset-1"
                          height={40}
                          src={product.imageUrl}
                          width={40}
                        />
                      ) : (
                        <div className="bg-sunken border-subtle text-secondary flex size-10 shrink-0 items-center justify-center rounded-sm border">
                          <Package aria-hidden="true" className="size-4" />
                        </div>
                      )}
                      <div className="flex min-w-0 flex-col">
                        <span className="text-primary truncate font-medium">{product.name}</span>
                        <span className="text-secondary truncate text-xs">
                          {product.categoryName ?? t('overview.popularProducts.uncategorized')}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-primary py-3 pr-4 pl-0 font-medium whitespace-nowrap tabular-nums">
                    {formatCurrency(product.basePrice)}
                  </TableCell>
                  <TableCell className="text-primary py-3 pr-4 pl-0 text-right font-semibold tabular-nums">
                    {formatter.number(product.clicks)}
                  </TableCell>
                  <TableCell className="text-primary px-0 py-3 text-right font-semibold tabular-nums">
                    {formatter.number(product.dispatches)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
