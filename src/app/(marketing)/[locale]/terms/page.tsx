import type { Metadata } from 'next'

import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import {
  buildMarketingMetadata,
  LegalDocumentContent,
  LegalPageShell,
} from '@/features/marketing/server'
import { isSupportedLocale, resolveSupportedLocale } from '@/lib/i18n/locales'

interface TermsPageProps {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: TermsPageProps): Promise<Metadata> {
  const { locale } = await params
  const resolvedLocale = resolveSupportedLocale(locale)
  return buildMarketingMetadata(resolvedLocale, 'terms')
}

export default async function TermsPage() {
  const rawLocale: unknown = await getRootLocale()

  if (!isSupportedLocale(rawLocale)) {
    notFound()
  }

  return (
    <LegalPageShell document="terms" locale={rawLocale}>
      <LegalDocumentContent document="terms" locale={rawLocale} />
    </LegalPageShell>
  )
}
