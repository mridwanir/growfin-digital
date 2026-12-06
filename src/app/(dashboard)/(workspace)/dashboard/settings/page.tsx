import type { SubscriptionPaymentRecord, TenantSettingsData } from '@/features/dashboard'

import { NextIntlClientProvider } from 'next-intl'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import { requireActiveTenantContext } from '@/features/auth/server'
import { getTenantSubscriptionPayments } from '@/features/billing/server'
import { getTenantCatalogCounts } from '@/features/catalog/server'
import { CustomDomainTab, PlanBillingTab, SettingsClient } from '@/features/dashboard'
import { getTenantSettings } from '@/features/dashboard/server'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { createLocaleTranslator, getMessagesForLocale } from '@/lib/i18n/messages'
import { getPlatformRequestLocale } from '@/lib/i18n/server'
import { resolveIndonesianTimeZone } from '@/lib/i18n/timezone'

function SettingsClientFallback() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <Skeleton className="h-11 w-full rounded-lg sm:w-96" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  )
}

export default async function TenantSettingsPage() {
  const [{ currentTenant: tenant, session }, platformLocale] = await Promise.all([
    requireActiveTenantContext(),
    getPlatformRequestLocale(),
  ])

  const [fullSettings, catalogCounts, payments] = await Promise.all([
    getTenantSettings(tenant.id, session.user.id),
    getTenantCatalogCounts(tenant.id),
    getTenantSubscriptionPayments(tenant.id),
  ])

  if (!fullSettings) {
    redirect('/dashboard')
  }

  const messages = getMessagesForLocale(platformLocale)
  const t = createLocaleTranslator(platformLocale, 'dashboard')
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
    domainActiveUntil: fullSettings.domainActiveUntil,
    operatingHours: fullSettings.operatingHours,
    packageTier: fullSettings.packageTier,
    phone: fullSettings.phone,
    siteActiveUntil: fullSettings.siteActiveUntil,
    slug: fullSettings.slug,
    status: fullSettings.status,
    timeZone: fullSettings.timeZone,
    transactionIntent: fullSettings.transactionIntent,
  }

  const paymentRecords: SubscriptionPaymentRecord[] = payments.map(payment => ({
    id: payment.id,
    amount: payment.amount,
    createdAt: payment.createdAt,
    paidAt: payment.paidAt,
    paymentGatewayRef: payment.paymentGatewayRef,
    paymentKind: payment.paymentKind,
    paymentMethod: payment.paymentMethod,
    snapshotTier: payment.snapshotTier,
    status: payment.status,
  }))

  return (
    <NextIntlClientProvider
      locale={platformLocale}
      timeZone={resolveIndonesianTimeZone(fullSettings.timeZone)}
      messages={{
        billing: {
          checkout: messages.billing.checkout,
          planBilling: messages.billing.planBilling,
          statuses: messages.billing.statuses,
          tierBadges: messages.billing.tierBadges,
          tiers: messages.billing.tiers,
        },
        common: {
          actions: messages.common.actions,
        },
        dashboard: {
          errors: messages.dashboard.errors,
          settings: messages.dashboard.settings,
        },
      }}
    >
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
            {t('settings.pageTitle', { name: fullSettings.name })}
          </h1>
          <p className="text-secondary mt-1 text-sm text-pretty">{t('settings.pageDescription')}</p>
        </div>

        <Suspense fallback={<SettingsClientFallback />}>
          <SettingsClient
            baseDomain={baseDomain}
            initialTenant={initialTenant}
            tenantId={tenant.id}
            tenantSlug={tenant.slug}
            billingContent={
              <PlanBillingTab
                baseDomain={baseDomain}
                categoryCount={catalogCounts.categoryCount}
                midtransClientKey={env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY}
                midtransIsProduction={env.MIDTRANS_IS_PRODUCTION}
                payments={paymentRecords}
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
        </Suspense>
      </div>
    </NextIntlClientProvider>
  )
}
