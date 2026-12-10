import type { Metadata } from 'next'

import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'

import { DraftPreviewStep, sanitizePlanHint } from '@/features/auth'
import { requireActiveTenantContext } from '@/features/auth/server'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { getStorefrontDraftDataBySlug } from '@/features/storefront/server'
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
    description: tAuth('onboarding.preview.metaDescription'),
    title: `${tAuth('onboarding.preview.metaTitle')} - ${tCommon('brand.name')}`,
  }
}

export default async function OnboardingPreviewPage({
  searchParams,
}: {
  searchParams?: Promise<{ plan?: string | string[] }>
}) {
  const [{ currentTenant }, resolvedSearchParams] = await Promise.all([
    requireActiveTenantContext(),
    searchParams ? searchParams : Promise.resolve<{ plan?: string | string[] }>({}),
  ])

  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(currentTenant))
  if (currentTenant.status !== 'draft' || entitlements.tier !== 'trial') {
    redirect('/dashboard')
  }

  const draftData = await getStorefrontDraftDataBySlug(currentTenant.slug)
  if (!draftData) {
    notFound()
  }

  const planHint = sanitizePlanHint(resolvedSearchParams.plan)

  return (
    <DraftPreviewStep
      baseDomain={env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN}
      initialPlan={planHint}
      tenant={{
        name: draftData.tenant.name,
        slug: draftData.tenant.slug,
      }}
    />
  )
}
