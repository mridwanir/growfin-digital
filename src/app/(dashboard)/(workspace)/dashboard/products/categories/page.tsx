import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'

import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements } from '@/features/billing'
import { CategoriesManager } from '@/features/catalog'
import { getTenantCategories } from '@/features/catalog/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

export default async function ProductCategoriesPage() {
  const [{ currentTenant: tenant, session }, rawLocale] = await Promise.all([
    requireActiveTenantContext(),
    getLocale(),
  ])

  const categories = await getTenantCategories(tenant.id, session.user.id)
  const entitlements = resolveTenantEntitlements(tenant)
  const platformLocale = resolveSupportedLocale(rawLocale)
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
      <CategoriesManager
        initialCategories={categories ?? []}
        maxCategories={entitlements.capabilities.maxCategories}
      />
    </NextIntlClientProvider>
  )
}
