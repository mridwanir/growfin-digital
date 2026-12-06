import type { Metadata } from 'next'

import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'

import { ChoosePlanStep, sanitizePlanHint } from '@/features/auth'
import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export const instant = false

export async function generateMetadata(): Promise<Metadata> {
  const platformLocale = await getPlatformRequestLocale()
  const [tAuth, tCommon] = await Promise.all([
    getTranslations({ locale: platformLocale, namespace: 'auth' }),
    getTranslations({ locale: platformLocale, namespace: 'common' }),
  ])

  return {
    description: tAuth('onboarding.publish.metaDescription'),
    title: `${tAuth('onboarding.publish.metaTitle')} - ${tCommon('brand.name')}`,
  }
}

export default async function OnboardingPublishPage({
  searchParams,
}: {
  searchParams?: Promise<{ plan?: string | string[] }>
}) {
  const [{ currentTenant, session }, resolvedSearchParams] = await Promise.all([
    requireActiveTenantContext(),
    searchParams ? searchParams : Promise.resolve<{ plan?: string | string[] }>({}),
  ])

  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(currentTenant))
  if (!entitlements.isDraftPreview && !entitlements.isPlanExpired) {
    redirect('/dashboard')
  }

  return (
    <ChoosePlanStep
      baseDomain={env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN}
      initialPlan={sanitizePlanHint(resolvedSearchParams.plan)}
      midtransClientKey={env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY}
      midtransIsProduction={env.MIDTRANS_IS_PRODUCTION}
      userEmail={session.user.email}
      tenant={{
        name: currentTenant.name,
        customDomain: currentTenant.customDomain,
        domainActiveUntil: currentTenant.domainActiveUntil,
        packageTier: currentTenant.packageTier,
        siteActiveUntil: currentTenant.siteActiveUntil,
        slug: currentTenant.slug,
        status: currentTenant.status,
      }}
    />
  )
}
