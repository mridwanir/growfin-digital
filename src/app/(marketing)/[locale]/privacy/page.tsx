import type { Metadata } from 'next'

import type { PrivacySectionItem } from '@/features/marketing'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import { buildMarketingMetadata, LegalPageShell, PrivacyContent } from '@/features/marketing'
import { isSupportedLocale, resolveSupportedLocale } from '@/lib/i18n/locales'

interface PrivacyPageProps {
  params: Promise<{ locale: string }>
}

const PRIVACY_SECTION_KEYS = [
  'accountData',
  'googleMapsLookup',
  'catalogStorage',
  'visitorHashAnalytics',
  'dataRightsAndContact',
] as const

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

  const sections: PrivacySectionItem[] = PRIVACY_SECTION_KEYS.map(key => ({
    id: `privacy-${key}`,
    body: t(`privacy.sections.${key}.body`),
    title: t(`privacy.sections.${key}.title`),
  }))

  return (
    <LegalPageShell
      description={t('pages.privacy.subtitle')}
      heading={t('pages.privacy.heading')}
      locale={rawLocale}
      labels={{
        backToHome: t('legal.backToHome'),
        copyright: t('legal.copyright'),
        helpLink: t('legal.helpLink'),
        lastUpdatedLabel: t('legal.lastUpdatedLabel'),
        lastUpdatedValue: t('legal.lastUpdatedValue'),
        privacyLink: t('legal.privacyLink'),
        supportLabel: t('legal.supportLabel'),
        termsLink: t('legal.termsLink'),
      }}
      navbarLabels={{
        closeMenu: t('navbar.closeMenu'),
        faq: t('navbar.faq'),
        features: t('navbar.features'),
        help: t('navbar.help'),
        login: t('navbar.login'),
        menuDescription: t('navbar.menuDescription'),
        menuTitle: t('navbar.menuTitle'),
        openMenu: t('navbar.openMenu'),
        pricing: t('navbar.pricing'),
        register: t('navbar.register'),
        skipToContent: t('navbar.skipToContent'),
        themes: t('navbar.themes'),
      }}
    >
      <PrivacyContent intro={t('privacy.intro')} sections={sections} />
    </LegalPageShell>
  )
}
