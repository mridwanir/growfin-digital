import type { Metadata } from 'next'

import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import {
  buildMarketingMetadata,
  LegalDocumentContent,
  LegalPageShell,
} from '@/features/marketing/server'
import { isSupportedLocale, resolveSupportedLocale } from '@/lib/i18n/locales'

interface PrivacyPageProps {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: PrivacyPageProps): Promise<Metadata> {
  const { locale } = await params
  const resolvedLocale = resolveSupportedLocale(locale)
  return buildMarketingMetadata(resolvedLocale, 'privacy')
}

export default async function PrivacyPage() {
  const rawLocale: unknown = await getRootLocale()

  if (!isSupportedLocale(rawLocale)) {
    notFound()
  }

  return (
    <LegalPageShell document="privacy" locale={rawLocale}>
      <LegalDocumentContent document="privacy" locale={rawLocale} />
    </LegalPageShell>
  )
}
