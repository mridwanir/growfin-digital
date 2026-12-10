import { NextIntlClientProvider } from 'next-intl'

import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements } from '@/features/billing'
import { CategoriesManager } from '@/features/catalog'
import { getTenantCategories } from '@/features/catalog/server'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export default async function ProductCategoriesPage() {
  const [{ currentTenant: tenant, session }, platformLocale] = await Promise.all([
    requireActiveTenantContext(),
    getPlatformRequestLocale(),
  ])

  const categories = await getTenantCategories(tenant.id, session.user.id)
  const entitlements = resolveTenantEntitlements(tenant)
  const messages = getMessagesForLocale(platformLocale)

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      messages={{
        catalog: {
          archiveCategoryDialog: messages.catalog.archiveCategoryDialog,
          breadcrumbLabel: messages.catalog.breadcrumbLabel,
          categoriesManager: messages.catalog.categoriesManager,
          categoryFormDialog: messages.catalog.categoryFormDialog,
        },
        common: {
          actions: messages.common.actions,
        },
      }}
    >
      <CategoriesManager
        initialCategories={categories ?? []}
        maxCategories={entitlements.capabilities.limits.maxCategories}
      />
    </NextIntlClientProvider>
  )
}
