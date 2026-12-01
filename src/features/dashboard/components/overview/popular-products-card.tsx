import type { PopularProductItem } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Package } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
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
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-base font-semibold">
            {t('overview.popularProducts.title')}
          </CardTitle>
          <CardDescription>{t('overview.popularProducts.description')}</CardDescription>
        </div>
        <Link
          className={buttonVariants({ size: 'sm', variant: 'outline' })}
          href="/dashboard/products"
        >
          {t('overview.popularProducts.allProducts')}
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
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-separator text-secondary border-b text-xs font-semibold tracking-wider uppercase">
                  <th className="pr-4 pb-2.5" scope="col">
                    {t('overview.popularProducts.columns.product')}
                  </th>
                  <th className="pr-4 pb-2.5" scope="col">
                    {t('overview.popularProducts.columns.price')}
                  </th>
                  <th className="pr-4 pb-2.5 text-right" scope="col">
                    {t('overview.popularProducts.columns.clicks')}
                  </th>
                  <th className="pb-2.5 text-right" scope="col">
                    {t('overview.popularProducts.columns.whatsapp')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {popularProducts.map(product => (
                  <tr key={product.productId} className="border-separator border-b last:border-0">
                    <td className="py-3 pr-4">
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
                    </td>
                    <td className="text-primary py-3 pr-4 font-medium whitespace-nowrap tabular-nums">
                      {formatCurrency(product.basePrice)}
                    </td>
                    <td className="text-primary py-3 pr-4 text-right font-semibold tabular-nums">
                      {formatter.number(product.clicks)}
                    </td>
                    <td className="text-primary py-3 text-right font-semibold tabular-nums">
                      {formatter.number(product.dispatches)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
