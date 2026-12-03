import type { Metadata } from 'next'

import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'

import { RegisterAccountView, sanitizePlanHint } from '@/features/auth'
import { getMerchantTenants, getSession } from '@/features/auth/server'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const platformLocale = await getPlatformRequestLocale()
  const tAuth = await getTranslations({ locale: platformLocale, namespace: 'auth' })

  return {
    description: tAuth('register.subtitle'),
    title: tAuth('register.title'),
  }
}
export const instant = false

export default async function RegisterPage({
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
    redirect(planHint ? `/onboarding?plan=${planHint}` : '/onboarding')
  }

  return <RegisterAccountView initialPlan={planHint} />
}
