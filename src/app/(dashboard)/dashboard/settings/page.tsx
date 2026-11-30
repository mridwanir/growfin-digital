import type { SerializedSubscriptionPayment, TenantSettingsData } from '@/features/dashboard'

import { NextIntlClientProvider } from 'next-intl'
import { getLocale } from 'next-intl/server'
import { redirect } from 'next/navigation'

import { requireActiveTenantContext } from '@/features/auth/server'
import { getTenantSubscriptionPayments } from '@/features/billing/server'
import { getTenantCatalogCounts } from '@/features/catalog/server'
import {
  CustomDomainTab,
  PlanBillingTab,
  resolveSettingsTab,
  SettingsClient,
} from '@/features/dashboard'
import { getTenantSettings } from '@/features/dashboard/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator, getMessagesForLocale } from '@/lib/i18n/messages'

interface TenantSettingsPageProps {
  searchParams?: Promise<{ tab?: string }>
}

export default async function TenantSettingsPage(props?: TenantSettingsPageProps) {
  const [{ currentTenant: tenant, session }, rawLocale, resolvedSearchParams] = await Promise.all([
    requireActiveTenantContext(),
    getLocale(),
    props?.searchParams,
  ])

  const [fullSettings, catalogCounts, payments] = await Promise.all([
    getTenantSettings(tenant.id, session.user.id),
    getTenantCatalogCounts(tenant.id),
    getTenantSubscriptionPayments(tenant.id),
  ])

  if (!fullSettings) {
    redirect('/dashboard')
  }

  const platformLocale = resolveSupportedLocale(rawLocale)
  const messages = getMessagesForLocale(platformLocale)
  const t = createLocaleTranslator(platformLocale, 'dashboard')
  const initialTab = resolveSettingsTab(resolvedSearchParams?.tab)
  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN

  const initialTenant: TenantSettingsData = {
    id: fullSettings.id,
    name: fullSettings.name,
    address: fullSettings.address,
    businessType: fullSettings.businessType,
    category: fullSettings.category,
    city: fullSettings.city,
    customDomain: fullSettings.customDomain,
    defaultLocale: fullSettings.defaultLocale,
    domainActiveUntil: fullSettings.domainActiveUntil?.toISOString() ?? null,
    operatingHours: fullSettings.operatingHours,
    packageTier: fullSettings.packageTier,
    phone: fullSettings.phone,
    siteActiveUntil: fullSettings.siteActiveUntil?.toISOString() ?? null,
    slug: fullSettings.slug,
    status: fullSettings.status,
    transactionIntent: fullSettings.transactionIntent,
  }

  const serializedPayments: SerializedSubscriptionPayment[] = payments.map(payment => ({
    id: payment.id,
    amount: payment.amount,
    createdAt: payment.createdAt.toISOString(),
    paidAt: payment.paidAt?.toISOString() ?? null,
    paymentGatewayRef: payment.paymentGatewayRef,
    paymentKind: payment.paymentKind,
    paymentMethod: payment.paymentMethod,
    snapshotTier: payment.snapshotTier,
    status: payment.status,
  }))

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      timeZone="Asia/Jakarta"
      messages={{
        billing: messages.billing,
        common: messages.common,
        dashboard: messages.dashboard,
      }}
    >
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
            {t('settings.pageTitle', { name: fullSettings.name })}
          </h1>
          <p className="text-secondary mt-1 text-sm text-pretty">{t('settings.pageDescription')}</p>
        </div>

        <SettingsClient
          baseDomain={baseDomain}
          initialTab={initialTab}
          initialTenant={initialTenant}
          tenantId={tenant.id}
          tenantSlug={tenant.slug}
          billingContent={
            <PlanBillingTab
              baseDomain={baseDomain}
              categoryCount={catalogCounts.categoryCount}
              midtransClientKey={env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY}
              midtransIsProduction={env.MIDTRANS_IS_PRODUCTION}
              payments={serializedPayments}
              productCount={catalogCounts.productCount}
              tenant={initialTenant}
            />
          }
          domainContent={
            <CustomDomainTab
              baseDomain={baseDomain}
              locale={platformLocale}
              tenant={initialTenant}
            />
          }
        />
      </div>
    </NextIntlClientProvider>
  )
}
