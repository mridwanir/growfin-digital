import { NextIntlClientProvider } from 'next-intl'

import { requireActiveTenantContext } from '@/features/auth/server'
import { canCreateProduct, resolveTenantEntitlements } from '@/features/billing'
import { ProductCapacityGate, ProductForm, resolveProductFeatureAccess } from '@/features/catalog'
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
                archiveDialog: messages.catalog.archiveDialog,
                breadcrumbLabel: messages.catalog.breadcrumbLabel,
                discardDialog: messages.catalog.discardDialog,
                errors: messages.catalog.errors,
                form: messages.catalog.form,
                gating: messages.catalog.gating,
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
          maxProducts={entitlements.capabilities.limits.maxProducts}
          productCount={catalogCounts.productCount}
          tier={entitlements.tier}
        />
      ) : (
        <ProductForm
          categories={(categories ?? []).filter(category => !category.archivedAt)}
          featureAccess={resolveProductFeatureAccess(entitlements, messages.billing.tierBadges)}
          mode="create"
          tenantTransactionIntent={tenant.transactionIntent ?? 'direct_order'}
        />
      )}
    </NextIntlClientProvider>
  )
}
