import { getLocale } from 'next-intl/server'

import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements } from '@/features/billing'
import { ProductsClient } from '@/features/dashboard'
import { getTenantCategories, getTenantProducts } from '@/features/dashboard/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export default async function TenantProductsPage() {
  const [{ currentTenant: tenant, session }, rawLocale] = await Promise.all([
    requireActiveTenantContext(),
    getLocale(),
  ])

  const [categories, products] = await Promise.all([
    getTenantCategories(tenant.id, session.user.id),
    getTenantProducts(tenant.id, session.user.id),
  ])

  const entitlements = resolveTenantEntitlements(tenant)
  const platformLocale = resolveSupportedLocale(rawLocale)
  const t = createLocaleTranslator(platformLocale, 'dashboard')
  const maxCategories = entitlements.capabilities.maxCategories
  const maxProducts = entitlements.capabilities.maxProducts

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
          {t('products.pageTitle', { name: tenant.name })}
        </h1>
        <p className="text-secondary mt-1 text-sm text-pretty">{t('products.pageDescription')}</p>
      </div>

      <ProductsClient
        initialCategories={categories || []}
        initialProducts={products || []}
        locale={platformLocale}
        maxCategories={maxCategories}
        maxProducts={maxProducts}
        tenantId={tenant.id}
        tenantSlug={tenant.slug}
        quotaLabels={{
          categoryLimitReached: t('products.quota.categoryLimitReached'),
          productLimitReached: t('products.quota.productLimitReached'),
          upgradeLink: t('products.quota.upgradeLink'),
          categoriesBadge: t('products.quota.categoriesBadge', {
            cap: String(maxCategories),
            count: String(categories?.length ?? 0),
          }),
          productsBadge: t('products.quota.productsBadge', {
            cap: String(maxProducts),
            count: String(products?.length ?? 0),
          }),
        }}
      />
    </div>
  )
}
