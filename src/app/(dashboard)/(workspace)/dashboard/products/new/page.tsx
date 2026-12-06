import { NextIntlClientProvider } from 'next-intl'

import { requireActiveTenantContext } from '@/features/auth/server'
import { canCreateProduct, resolveTenantEntitlements } from '@/features/billing'
import { ProductCapacityGate, ProductForm } from '@/features/catalog'
import { getTenantCatalogCounts, getTenantCategories } from '@/features/catalog/server'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export default async function NewProductPage() {
  const [{ currentTenant: tenant, session }, platformLocale] = await Promise.all([
    requireActiveTenantContext(),
    getPlatformRequestLocale(),
  ])

  const [categories, catalogCounts] = await Promise.all([
    getTenantCategories(tenant.id, session.user.id),
    getTenantCatalogCounts(tenant.id),
  ])

  const entitlements = resolveTenantEntitlements(tenant)

  const messages = getMessagesForLocale(platformLocale)
  const isAtProductCap = !canCreateProduct(entitlements, catalogCounts.productCount)

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      messages={
        isAtProductCap
          ? {
              billing: {
                tierBadges: messages.billing.tierBadges,
              },
              catalog: {
                capacityGate: messages.catalog.capacityGate,
                errors: messages.catalog.errors,
              },
            }
          : {
              catalog: {
                breadcrumbLabel: messages.catalog.breadcrumbLabel,
                deleteDialog: messages.catalog.deleteDialog,
                discardDialog: messages.catalog.discardDialog,
                errors: messages.catalog.errors,
                form: messages.catalog.form,
                mediaGallery: messages.catalog.mediaGallery,
                product: messages.catalog.product,
                validation: messages.catalog.validation,
                variantsBuilder: messages.catalog.variantsBuilder,
              },
              common: {
                actions: messages.common.actions,
                validation: messages.common.validation,
              },
            }
      }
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
