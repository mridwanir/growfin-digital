import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import {
  buildFooterLabels,
  buildLegalLabels,
  buildMarketingMetadata,
  buildNavbarLabels,
  buildTermsSections,
  LegalDocumentContent,
  LegalPageShell,
} from '@/features/marketing'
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

  setRequestLocale(rawLocale)
  const t = await getTranslations({ locale: rawLocale, namespace: 'marketing' })

  return (
    <LegalPageShell
      description={t('pages.terms.subtitle')}
      footerLabels={buildFooterLabels(t)}
      heading={t('pages.terms.heading')}
      labels={buildLegalLabels(t)}
      locale={rawLocale}
      navbarLabels={buildNavbarLabels(t)}
    >
      <LegalDocumentContent intro={t('terms.intro')} sections={buildTermsSections(t)} />
    </LegalPageShell>
  )
}
