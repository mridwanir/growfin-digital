import { NextIntlClientProvider } from 'next-intl'
import { Suspense } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements } from '@/features/billing'
import { ProductsWorkspace } from '@/features/catalog'
import { getTenantCategories, getTenantProducts } from '@/features/catalog/server'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

function ProductsWorkspaceFallback() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  )
}

export default async function TenantProductsPage() {
  const [{ currentTenant: tenant, session }, platformLocale] = await Promise.all([
    requireActiveTenantContext(),
    getPlatformRequestLocale(),
  ])
  const [categories, products] = await Promise.all([
    getTenantCategories(tenant.id, session.user.id),
    getTenantProducts(tenant.id, session.user.id),
  ])

  const entitlements = resolveTenantEntitlements(tenant)
  const messages = getMessagesForLocale(platformLocale)

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      messages={{
        catalog: {
          actions: messages.catalog.actions,
          archiveDialog: messages.catalog.archiveDialog,
          breadcrumbLabel: messages.catalog.breadcrumbLabel,
          bulkBar: messages.catalog.bulkBar,
          csv: messages.catalog.csv,
          errors: messages.catalog.errors,
          exportDialog: messages.catalog.exportDialog,
          filters: messages.catalog.filters,
          kpis: messages.catalog.kpis,
          pagination: messages.catalog.pagination,
          sort: messages.catalog.sort,
          statusBadges: messages.catalog.statusBadges,
          table: messages.catalog.table,
          updateStockDialog: messages.catalog.updateStockDialog,
          workspace: messages.catalog.workspace,
        },
        common: {
          actions: messages.common.actions,
        },
      }}
    >
      <Suspense fallback={<ProductsWorkspaceFallback />}>
        <ProductsWorkspace
          initialCategories={(categories ?? []).filter(category => !category.archivedAt)}
          initialProducts={products ?? []}
          maxProducts={entitlements.capabilities.limits.maxProducts}
          timeZone={tenant.timeZone}
        />
      </Suspense>
    </NextIntlClientProvider>
  )
}
