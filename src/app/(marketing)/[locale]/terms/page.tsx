import type { Metadata } from 'next'

import type { TermsSectionItem } from '@/features/marketing'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import { buildMarketingMetadata, LegalPageShell, TermsContent } from '@/features/marketing'
import { isSupportedLocale, resolveSupportedLocale } from '@/lib/i18n/locales'

interface TermsPageProps {
  params: Promise<{ locale: string }>
}

const TERMS_SECTION_KEYS = [
  'platformScope',
  'merchantResponsibility',
  'zeroCommission',
  'domainsAndRenewals',
  'midtransBilling',
  'suspensionRules',
  'governingLaw',
] as const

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

  const sections: TermsSectionItem[] = TERMS_SECTION_KEYS.map(key => ({
    id: `terms-${key}`,
    body: t(`terms.sections.${key}.body`),
    title: t(`terms.sections.${key}.title`),
  }))

  return (
    <LegalPageShell
      description={t('pages.terms.subtitle')}
      heading={t('pages.terms.heading')}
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
      <TermsContent intro={t('terms.intro')} sections={sections} />
    </LegalPageShell>
  )
}
