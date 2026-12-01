import { NextIntlClientProvider } from 'next-intl'

import { resolveAnalyticsRange } from '@/features/analytics'
import { getTenantCatalogCounts } from '@/features/catalog/server'
import { DashboardOverview } from '@/features/dashboard'
import { getDashboardOverviewData } from '@/features/dashboard/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export default async function DashboardPage(props?: {
  searchParams?: Promise<{ range?: string }>
}) {
  const resolvedSearchParams = props?.searchParams ? await props.searchParams : undefined
  const range = resolveAnalyticsRange(resolvedSearchParams?.range)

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
      <DashboardOverview
        baseDomain={baseDomain}
        locale={platformLocale}
        metrics={metrics}
        productCount={productCount}
        range={resolvedRange}
        tenant={tenant}
        userName={userName}
      />
    </NextIntlClientProvider>
  )
}
