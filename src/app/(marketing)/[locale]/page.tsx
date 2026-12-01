import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import { DRAFT_PREVIEW_CAPABILITIES, PLAN_DEFINITIONS } from '@/features/billing'
import {
  buildFooterLabels,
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
  const numberFormatter = new Intl.NumberFormat(rawLocale === 'id' ? 'id-ID' : 'en-US')

  function planLimitArgs(tier: keyof typeof PLAN_DEFINITIONS) {
    const caps = PLAN_DEFINITIONS[tier].capabilities
    return {
      maxCategories: numberFormatter.format(caps.maxCategories),
      maxProducts: numberFormatter.format(caps.maxProducts),
    }
  }

  return (
    <MarketingLandingPage
      footerLabels={buildFooterLabels(t)}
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
      faqLabels={{
        cta: t('faq.cta'),
        headline: t('faq.headline'),
        subhead: t('faq.subhead'),
        items: {
          'faq-1': {
            answer: t('faq.items.faq-1.answer'),
            question: t('faq.items.faq-1.question'),
          },
          'faq-2': {
            answer: t('faq.items.faq-2.answer'),
            question: t('faq.items.faq-2.question'),
          },
          'faq-3': {
            answer: t('faq.items.faq-3.answer'),
            question: t('faq.items.faq-3.question'),
          },
          'faq-4': {
            answer: t('faq.items.faq-4.answer'),
            question: t('faq.items.faq-4.question'),
          },
          'faq-5': {
            answer: t('faq.items.faq-5.answer'),
            question: t('faq.items.faq-5.question'),
          },
        },
      }}
      finalCtaLabels={{
        headline: t('finalCta.headline'),
        imageAlt: t('finalCta.imageAlt'),
        primaryCta: t('finalCta.primaryCta'),
        secondaryCta: t('finalCta.secondaryCta'),
        subhead: t('finalCta.subhead'),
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
      pricingLabels={{
        enterprisePrice: t('pricing.enterprisePrice'),
        enterpriseWhatsAppMessage: t('pricing.enterpriseWhatsAppMessage'),
        headline: t('pricing.headline'),
        lifetimeSuffix: t('pricing.lifetimeSuffix'),
        mostPopular: t('pricing.mostPopular'),
        subhead: t('pricing.subhead'),
        plans: {
          enterprise: {
            cta: t('pricing.plans.enterprise.cta'),
            description: t('pricing.plans.enterprise.description'),
            bullets: {
              b1: t('pricing.plans.enterprise.bullets.b1', planLimitArgs('enterprise')),
              b2: t('pricing.plans.enterprise.bullets.b2'),
              b3: t('pricing.plans.enterprise.bullets.b3'),
              b4: t('pricing.plans.enterprise.bullets.b4'),
              b5: t('pricing.plans.enterprise.bullets.b5'),
            },
          },
          growth: {
            cta: t('pricing.plans.growth.cta'),
            description: t('pricing.plans.growth.description'),
            bullets: {
              b1: t('pricing.plans.growth.bullets.b1'),
              b2: t('pricing.plans.growth.bullets.b2', planLimitArgs('growth')),
              b3: t('pricing.plans.growth.bullets.b3'),
              b4: t('pricing.plans.growth.bullets.b4'),
              b5: t('pricing.plans.growth.bullets.b5'),
            },
          },
          scale: {
            cta: t('pricing.plans.scale.cta'),
            description: t('pricing.plans.scale.description'),
            bullets: {
              b1: t('pricing.plans.scale.bullets.b1'),
              b2: t('pricing.plans.scale.bullets.b2', planLimitArgs('scale')),
              b3: t('pricing.plans.scale.bullets.b3'),
              b4: t('pricing.plans.scale.bullets.b4'),
              b5: t('pricing.plans.scale.bullets.b5'),
            },
          },
          starter: {
            cta: t('pricing.plans.starter.cta'),
            description: t('pricing.plans.starter.description'),
            bullets: {
              b1: t('pricing.plans.starter.bullets.b1'),
              b2: t('pricing.plans.starter.bullets.b2', planLimitArgs('starter')),
              b3: t('pricing.plans.starter.bullets.b3'),
              b4: t('pricing.plans.starter.bullets.b4'),
              b5: t('pricing.plans.starter.bullets.b5'),
            },
          },
        },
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
