import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'

import { resolveAnalyticsRange } from '@/features/analytics'
import { getTenantCatalogCounts } from '@/features/catalog/server'
import { DashboardOverview } from '@/features/dashboard'
import { getDashboardOverviewData } from '@/features/dashboard/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

export default async function DashboardPage(props?: {
  searchParams?: Promise<{ range?: string }>
}) {
  const resolvedSearchParams = props?.searchParams ? await props.searchParams : undefined
  const range = resolveAnalyticsRange(resolvedSearchParams?.range)

  const [{ metrics, range: resolvedRange, tenant, userName }, rawLocale] = await Promise.all([
    getDashboardOverviewData(range),
    getLocale(),
  ])

  const { productCount } = await getTenantCatalogCounts(tenant.id)
  const platformLocale = resolveSupportedLocale(rawLocale)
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
