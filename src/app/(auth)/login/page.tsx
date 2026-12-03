import type { Metadata } from 'next'

import { getTranslations } from 'next-intl/server'

import { LoginForm } from '@/features/auth'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const platformLocale = await getPlatformRequestLocale()
  const tAuth = await getTranslations({ locale: platformLocale, namespace: 'auth' })

  return {
    description: tAuth('login.signInDescription'),
    title: tAuth('login.signInTitle'),
  }
}
export default function LoginPage() {
  return <LoginForm />
}
