import { ArrowLeft, ArrowUpRight, Lock } from 'lucide-react'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { requireActiveTenantContext } from '@/features/auth/server'
import { canCreateProduct, resolveTenantEntitlements } from '@/features/billing'
import { ProductForm } from '@/features/catalog'
import { getTenantCatalogCounts, getTenantCategories } from '@/features/catalog/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator, getMessagesForLocale } from '@/lib/i18n/messages'

export default async function NewProductPage() {
  const [{ currentTenant: tenant, session }, rawLocale] = await Promise.all([
    requireActiveTenantContext(),
    getLocale(),
  ])

  const [categories, catalogCounts] = await Promise.all([
    getTenantCategories(tenant.id, session.user.id),
    getTenantCatalogCounts(tenant.id),
  ])

  const entitlements = resolveTenantEntitlements(tenant)
  const platformLocale = resolveSupportedLocale(rawLocale)

  if (!canCreateProduct(entitlements, catalogCounts.productCount)) {
    const tCatalog = createLocaleTranslator(platformLocale, 'catalog')
    const tBilling = createLocaleTranslator(platformLocale, 'billing')
    const tierKey = entitlements.isDraftPreview || !entitlements.tier ? 'draft' : entitlements.tier
    const tierLabel = tBilling(`tierBadges.${tierKey}`)
    const maxProducts = entitlements.capabilities.maxProducts

    return (
      <div className="mx-auto max-w-2xl py-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="bg-warning-subtle text-warning-text border-warning-border flex size-10 shrink-0 items-center justify-center rounded-md border">
                <Lock aria-hidden="true" className="size-5" />
              </div>
              <div className="flex flex-col gap-1">
                <CardTitle>{tCatalog('capacityGate.title')}</CardTitle>
                <CardDescription>
                  {tCatalog('capacityGate.description', {
                    cap: String(maxProducts),
                    tier: tierLabel,
                  })}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-secondary text-sm tabular-nums">
              {tCatalog('errors.productLimitReached', {
                count: String(catalogCounts.productCount),
                max: String(maxProducts),
              })}
            </p>
          </CardContent>
          <CardFooter className="flex flex-wrap items-center gap-3">
            <Link
              className={buttonVariants({ size: 'md', variant: 'primary' })}
              href="/dashboard/settings?tab=billing"
            >
              <span>{tCatalog('capacityGate.upgradeCta')}</span>
              <ArrowUpRight className="size-4" data-icon="inline-end" />
            </Link>
            <Link
              className={buttonVariants({ size: 'md', variant: 'outline' })}
              href="/dashboard/products"
            >
              <ArrowLeft className="size-4" data-icon="inline-start" />
              <span>{tCatalog('capacityGate.backCta')}</span>
            </Link>
          </CardFooter>
        </Card>
      </div>
    )
  }

  const messages = getMessagesForLocale(platformLocale)

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      timeZone="Asia/Jakarta"
      messages={{
        catalog: messages.catalog,
        common: messages.common,
      }}
    >
      <ProductForm
        categories={categories ?? []}
        mode="create"
        tenantTransactionIntent={tenant.transactionIntent ?? 'direct_order'}
      />
    </NextIntlClientProvider>
  )
}
