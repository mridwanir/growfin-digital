import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import {
  buildFooterLabels,
  buildLegalLabels,
  buildMarketingMetadata,
  buildNavbarLabels,
  buildPrivacySections,
  LegalDocumentContent,
  LegalPageShell,
} from '@/features/marketing'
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

  setRequestLocale(rawLocale)
  const t = await getTranslations({ locale: rawLocale, namespace: 'marketing' })

  return (
    <LegalPageShell
      description={t('pages.privacy.subtitle')}
      footerLabels={buildFooterLabels(t)}
      heading={t('pages.privacy.heading')}
      labels={buildLegalLabels(t)}
      locale={rawLocale}
      navbarLabels={buildNavbarLabels(t)}
    >
      <LegalDocumentContent intro={t('privacy.intro')} sections={buildPrivacySections(t)} />
    </LegalPageShell>
  )
}
