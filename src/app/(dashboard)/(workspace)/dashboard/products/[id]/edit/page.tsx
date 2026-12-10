import { NextIntlClientProvider } from 'next-intl'
import { notFound } from 'next/navigation'
import { z } from 'zod'

import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements } from '@/features/billing'
import { ProductForm, resolveProductFeatureAccess } from '@/features/catalog'
import { getProductById, getTenantCategories } from '@/features/catalog/server'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

interface EditProductPageProps {
  params: Promise<{ id: string }>
}

const uuidSchema = z.string().uuid()

export default async function EditProductPage({ params }: EditProductPageProps) {
  const [{ id }, { currentTenant: tenant, session }, platformLocale] = await Promise.all([
    params,
    requireActiveTenantContext(),
    getPlatformRequestLocale(),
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

  const messages = getMessagesForLocale(platformLocale)
  const featureAccess = resolveProductFeatureAccess(
    resolveTenantEntitlements(tenant),
    messages.billing.tierBadges,
  )

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      messages={{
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
      }}
    >
      <ProductForm
        key={product.id}
        categories={(categories ?? []).filter(category => !category.archivedAt)}
        featureAccess={featureAccess}
        initialProduct={product}
        mode="edit"
        tenantTransactionIntent={tenant.transactionIntent ?? 'direct_order'}
      />
    </NextIntlClientProvider>
  )
}
