import { NextIntlClientProvider } from 'next-intl'
import { Suspense } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import { getTenantCatalogCounts } from '@/features/catalog/server'
import { DashboardOverview, loadDashboardSearchParams } from '@/features/dashboard'
import { getDashboardOverviewData } from '@/features/dashboard/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

function DashboardOverviewFallback() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  )
}

export default async function DashboardPage(props?: {
  searchParams?: Promise<{ range?: string }>
}) {
  const { range } = await loadDashboardSearchParams(props?.searchParams ?? Promise.resolve({}))

  const [{ metrics, range: resolvedRange, tenant, userName }, platformLocale] = await Promise.all([
    getDashboardOverviewData(range),
    getPlatformRequestLocale(),
  ])

  const { productCount } = await getTenantCatalogCounts(tenant.id)
  const messages = getMessagesForLocale(platformLocale)
  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      timeZone="Asia/Jakarta"
      messages={{
        billing: messages.billing,
        common: messages.common,
        dashboard: messages.dashboard,
      }}
    >
      <Suspense fallback={<DashboardOverviewFallback />}>
        <DashboardOverview
          baseDomain={baseDomain}
          locale={platformLocale}
          metrics={metrics}
          productCount={productCount}
          range={resolvedRange}
          tenant={tenant}
          userName={userName}
        />
      </Suspense>
    </NextIntlClientProvider>
  )
}
