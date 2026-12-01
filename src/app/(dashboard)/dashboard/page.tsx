import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'

import { getTenantCatalogCounts } from '@/features/catalog/server'
import { DashboardOverview } from '@/features/dashboard'
import { getDashboardOverviewData } from '@/features/dashboard/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

export default async function DashboardPage() {
  const [{ currentTenant, metrics }, rawLocale] = await Promise.all([
    getDashboardOverviewData(),
    getLocale(),
  ])

  const { productCount } = await getTenantCatalogCounts(currentTenant.id)
  const platformLocale = resolveSupportedLocale(rawLocale)
  const messages = getMessagesForLocale(platformLocale)

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      timeZone="Asia/Jakarta"
      messages={{
        common: messages.common,
        dashboard: messages.dashboard,
      }}
    >
      <DashboardOverview
        locale={platformLocale}
        metrics={metrics}
        productCount={productCount}
        tenant={currentTenant}
      />
    </NextIntlClientProvider>
  )
}
