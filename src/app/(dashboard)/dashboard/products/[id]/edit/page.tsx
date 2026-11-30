import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { z } from 'zod'

import { requireActiveTenantContext } from '@/features/auth/server'
import { ProductForm } from '@/features/catalog'
import { getProductById, getTenantCategories } from '@/features/catalog/server'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

interface EditProductPageProps {
  params: Promise<{ id: string }>
}

const uuidSchema = z.string().uuid()

export default async function EditProductPage({ params }: EditProductPageProps) {
  const [{ id }, { currentTenant: tenant, session }, rawLocale] = await Promise.all([
    params,
    requireActiveTenantContext(),
    getLocale(),
  ])

  const parsedId = uuidSchema.safeParse(id)
  if (!parsedId.success) {
    notFound()
  }

  const [product, categories] = await Promise.all([
    getProductById(tenant.id, session.user.id, parsedId.data),
    getTenantCategories(tenant.id, session.user.id),
  ])

  if (!product) {
    notFound()
  }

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
      <ProductForm
        categories={categories ?? []}
        initialProduct={product}
        mode="edit"
        tenantTransactionIntent={tenant.transactionIntent ?? 'direct_order'}
      />
    </NextIntlClientProvider>
  )
}
