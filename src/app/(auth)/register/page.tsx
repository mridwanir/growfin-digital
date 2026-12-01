/* oxlint-disable react/only-export-components -- Next.js route segment config */
import type { Metadata } from 'next'

import { redirect } from 'next/navigation'

import { RegisterAccountView, sanitizePlanHint } from '@/features/auth'
import { getMerchantTenants, getSession } from '@/features/auth/server'

export const metadata: Metadata = {
  description: 'Buat akun merchant MeracikWeb untuk mulai meluncurkan toko online Anda.',
  title: 'Daftar Akun - MeracikWeb',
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
