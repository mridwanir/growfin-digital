import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import {
  buildLandingPageLabels,
  buildMarketingMetadata,
  MarketingLandingPage,
} from '@/features/marketing'
import { isSupportedLocale, resolveSupportedLocale } from '@/lib/i18n/locales'

interface MarketingHomePageProps {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: MarketingHomePageProps): Promise<Metadata> {
  const { locale } = await params
  const resolvedLocale = resolveSupportedLocale(locale)
  return buildMarketingMetadata(resolvedLocale, '')
}

export default async function Home() {
  const rawLocale: unknown = await getRootLocale()

  if (!isSupportedLocale(rawLocale)) {
    notFound()
  }

  setRequestLocale(rawLocale)
  const t = await getTranslations({ locale: rawLocale, namespace: 'marketing' })

  return <MarketingLandingPage {...buildLandingPageLabels(t, rawLocale)} locale={rawLocale} />
}
