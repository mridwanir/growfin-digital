import type { Metadata } from 'next'

import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'

import { OnboardingWizard, RegisterAccountView, sanitizePlanHint } from '@/features/auth'
import { getMerchantTenants, getSession } from '@/features/auth/server'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const platformLocale = await getPlatformRequestLocale()
  const [tAuth, tCommon] = await Promise.all([
    getTranslations({ locale: platformLocale, namespace: 'auth' }),
    getTranslations({ locale: platformLocale, namespace: 'common' }),
  ])

  return {
    description: tAuth('onboarding.step1.subtitle'),
    title: `${tAuth('onboarding.step1.title')} - ${tCommon('brand.name')}`,
  }
}
export const instant = false
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: Promise<{ plan?: string | string[] }>
}) {
  const resolvedSearchParams = searchParams ? await searchParams : {}
  const planHint = sanitizePlanHint(resolvedSearchParams.plan)
  const { data: session } = await getSession()

  if (session?.user) {
    const tenants = await getMerchantTenants(session.user.id)
    if (tenants.length > 0) {
      redirect('/dashboard')
    }

    return (
      <OnboardingWizard
        initialStep={1}
        userEmail={session.user.email}
        userName={session.user.name}
      />
    )
  }

  return <RegisterAccountView initialPlan={planHint} onSuccessRedirect={false} />
}
