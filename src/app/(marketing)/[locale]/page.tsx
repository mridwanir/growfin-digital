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
      bentoLabels={{
        headline: t('bento.headline'),
        subhead: t('bento.subhead'),
        cards: {
          editor: {
            description: t('bento.cards.editor.description'),
            imageAlt: t('bento.cards.editor.imageAlt'),
            title: t('bento.cards.editor.title'),
          },
          googleMaps: {
            description: t('bento.cards.googleMaps.description'),
            imageAlt: t('bento.cards.googleMaps.imageAlt'),
            title: t('bento.cards.googleMaps.title'),
          },
          pricingInventory: {
            description: t('bento.cards.pricingInventory.description'),
            imageAlt: t('bento.cards.pricingInventory.imageAlt'),
            title: t('bento.cards.pricingInventory.title'),
          },
          whatsappAnalytics: {
            description: t('bento.cards.whatsappAnalytics.description'),
            imageAlt: t('bento.cards.whatsappAnalytics.imageAlt'),
            title: t('bento.cards.whatsappAnalytics.title'),
          },
        },
      }}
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
      themesLabels={{
        headline: t('themes.headline'),
        pauseLabel: t('themes.pauseLabel'),
        playLabel: t('themes.playLabel'),
        regionLabel: t('themes.regionLabel'),
        subhead: t('themes.subhead'),
        items: {
          botanicalBrew: {
            description: t('themes.items.botanicalBrew.description'),
            imageAlt: t('themes.items.botanicalBrew.imageAlt'),
            title: t('themes.items.botanicalBrew.title'),
          },
          brightRetail: {
            description: t('themes.items.brightRetail.description'),
            imageAlt: t('themes.items.brightRetail.imageAlt'),
            title: t('themes.items.brightRetail.title'),
          },
          darkKinetic: {
            description: t('themes.items.darkKinetic.description'),
            imageAlt: t('themes.items.darkKinetic.imageAlt'),
            title: t('themes.items.darkKinetic.title'),
          },
          galleryGrid: {
            description: t('themes.items.galleryGrid.description'),
            imageAlt: t('themes.items.galleryGrid.imageAlt'),
            title: t('themes.items.galleryGrid.title'),
          },
          monoMinimal: {
            description: t('themes.items.monoMinimal.description'),
            imageAlt: t('themes.items.monoMinimal.imageAlt'),
            title: t('themes.items.monoMinimal.title'),
          },
          pantryList: {
            description: t('themes.items.pantryList.description'),
            imageAlt: t('themes.items.pantryList.imageAlt'),
            title: t('themes.items.pantryList.title'),
          },
          roastCraft: {
            description: t('themes.items.roastCraft.description'),
            imageAlt: t('themes.items.roastCraft.imageAlt'),
            title: t('themes.items.roastCraft.title'),
          },
          warmEditorial: {
            description: t('themes.items.warmEditorial.description'),
            imageAlt: t('themes.items.warmEditorial.imageAlt'),
            title: t('themes.items.warmEditorial.title'),
          },
        },
      }}
    />
  )
}
