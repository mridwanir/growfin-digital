import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'

import { requireActiveTenantContext } from '@/features/auth/server'
import { canCreateProduct, resolveTenantEntitlements } from '@/features/billing'
import { ProductCapacityGate, ProductForm } from '@/features/catalog'
import { getTenantCatalogCounts, getTenantCategories } from '@/features/catalog/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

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

  const messages = getMessagesForLocale(platformLocale)
  const isAtProductCap = !canCreateProduct(entitlements, catalogCounts.productCount)

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      timeZone="Asia/Jakarta"
      messages={{
        billing: messages.billing,
        catalog: messages.catalog,
        common: messages.common,
      }}
    >
      {isAtProductCap ? (
        <ProductCapacityGate
          isDraftPreview={entitlements.isDraftPreview}
          maxProducts={entitlements.capabilities.maxProducts}
          productCount={catalogCounts.productCount}
          tier={entitlements.tier}
        />
      ) : (
        <ProductForm
          categories={categories ?? []}
          mode="create"
          tenantTransactionIntent={tenant.transactionIntent ?? 'direct_order'}
        />
      )}
    </NextIntlClientProvider>
  )
}
