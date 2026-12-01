import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import { DRAFT_PREVIEW_CAPABILITIES, PLAN_DEFINITIONS } from '@/features/billing'
import { buildMarketingMetadata, MarketingLandingPage } from '@/features/marketing'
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

  return (
    <MarketingLandingPage
      locale={rawLocale}
      heroLabels={{
        headline: t('hero.headline'),
        imageAlt: t('hero.imageAlt'),
        primaryCta: t('hero.primaryCta'),
        secondaryCta: t('hero.secondaryCta'),
        subhead: t('hero.subhead'),
        trustLine: t('hero.trustLine', {
          maxProducts: String(DRAFT_PREVIEW_CAPABILITIES.maxProducts),
          starterPrice: PLAN_DEFINITIONS.starter.priceDisplay,
        }),
      }}
      merchantStripLabels={{
        caption: t('merchantStrip.caption'),
        businessTypes: {
          beauty_wellness: t('merchantStrip.businessTypes.beauty_wellness'),
          fnb: t('merchantStrip.businessTypes.fnb'),
          hospitality: t('merchantStrip.businessTypes.hospitality'),
          retail: t('merchantStrip.businessTypes.retail'),
          services: t('merchantStrip.businessTypes.services'),
        },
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
    />
  )
}
