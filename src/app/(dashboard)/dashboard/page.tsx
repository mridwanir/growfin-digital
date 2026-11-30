import { getLocale } from 'next-intl/server'

import { DashboardOverview } from '@/features/dashboard'
import { getDashboardOverviewData } from '@/features/dashboard/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

export default async function DashboardPage() {
  const [{ currentTenant, metrics }, rawLocale] = await Promise.all([
    getDashboardOverviewData(),
    getLocale(),
  ])

  const platformLocale = resolveSupportedLocale(rawLocale)

  return <DashboardOverview locale={platformLocale} metrics={metrics} tenant={currentTenant} />
}
