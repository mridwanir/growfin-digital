import { NextIntlClientProvider } from 'next-intl'

import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements } from '@/features/billing'
import { ProductsWorkspace } from '@/features/catalog'
import { getTenantCategories, getTenantProducts } from '@/features/catalog/server'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

interface TenantProductsPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function TenantProductsPage(props?: TenantProductsPageProps) {
  const [{ currentTenant: tenant, session }, platformLocale, resolvedSearchParams] =
    await Promise.all([
      requireActiveTenantContext(),
      getPlatformRequestLocale(),
      props?.searchParams ?? Promise.resolve(undefined),
    ])

  const [categories, products] = await Promise.all([
    getTenantCategories(tenant.id, session.user.id),
    getTenantProducts(tenant.id, session.user.id),
  ])

  const entitlements = resolveTenantEntitlements(tenant)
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
      <ProductsWorkspace
        initialCategories={categories ?? []}
        initialProducts={products ?? []}
        initialSearchParams={resolvedSearchParams}
        maxProducts={entitlements.capabilities.maxProducts}
      />
    </NextIntlClientProvider>
  )
}
