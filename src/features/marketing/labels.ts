import type { BentoFeaturesLabels } from './components/bento-features'
import type { FaqSectionLabels } from './components/faq-section'
import type { FinalCtaLabels } from './components/final-cta'
import type { FooterLabels } from './components/footer'
import type { HelpCenterLabels } from './components/help-center'
import type { HeroLabels } from './components/hero-section'
import type { MarketingLandingPageProps } from './components/landing-page'
import type { LegalDocumentSectionItem } from './components/legal-document-content'
import type { LegalShellLabels } from './components/legal-page-shell'
import type { MerchantStripLabels } from './components/merchant-strip'
import type { NavbarLabels } from './components/navbar'
import type { PricingSectionLabels } from './components/pricing-section'
import type { ThemesMarqueeLabels } from './components/themes-marquee'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { DRAFT_PREVIEW_CAPABILITIES, PLAN_DEFINITIONS } from '@/features/billing'
import { toIntlLocale } from '@/lib/i18n/locales'

const TERMS_SECTION_KEYS = [
  'platformScope',
  'merchantResponsibility',
  'zeroCommission',
  'domainsAndRenewals',
  'midtransBilling',
  'suspensionRules',
  'governingLaw',
] as const

const PRIVACY_SECTION_KEYS = [
  'accountData',
  'googleMapsLookup',
  'catalogStorage',
  'visitorHashAnalytics',
  'dataRightsAndContact',
] as const

export function buildNavbarLabels(t: LocaleTranslator<'marketing'>): NavbarLabels {
  return {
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
  }
}

export function buildFooterLabels(t: LocaleTranslator<'marketing'>): FooterLabels {
  return {
    contactEmail: t('footer.contactEmail'),
    contactWhatsApp: t('footer.contactWhatsApp'),
    copyright: t('footer.copyright'),
    legalColumn: t('footer.legalColumn'),
    localeLabel: t('footer.localeLabel'),
    pageColumn: t('footer.pageColumn'),
    platformColumn: t('footer.platformColumn'),
    tagline: t('footer.tagline'),
    links: {
      editor: t('footer.links.editor'),
      emailSupport: t('footer.links.emailSupport'),
      faq: t('footer.links.faq'),
      features: t('footer.links.features'),
      googleMaps: t('footer.links.googleMaps'),
      help: t('footer.links.help'),
      login: t('footer.links.login'),
      pricing: t('footer.links.pricing'),
      privacy: t('footer.links.privacy'),
      register: t('footer.links.register'),
      terms: t('footer.links.terms'),
      themes: t('footer.links.themes'),
      whatsappSupport: t('footer.links.whatsappSupport'),
    },
  }
}

export function buildLegalLabels(t: LocaleTranslator<'marketing'>): LegalShellLabels {
  return {
    backToHome: t('legal.backToHome'),
    lastUpdatedLabel: t('legal.lastUpdatedLabel'),
    lastUpdatedValue: t('legal.lastUpdatedValue'),
  }
}

export function buildTermsSections(t: LocaleTranslator<'marketing'>): LegalDocumentSectionItem[] {
  return TERMS_SECTION_KEYS.map(key => ({
    id: `terms-${key}`,
    body: t(`terms.sections.${key}.body`),
    title: t(`terms.sections.${key}.title`),
  }))
}

export function buildPrivacySections(t: LocaleTranslator<'marketing'>): LegalDocumentSectionItem[] {
  return PRIVACY_SECTION_KEYS.map(key => ({
    id: `privacy-${key}`,
    body: t(`privacy.sections.${key}.body`),
    title: t(`privacy.sections.${key}.title`),
  }))
}

export function buildHelpPageLabels(t: LocaleTranslator<'marketing'>): HelpCenterLabels {
  return {
    backToDashboard: t('help.backToDashboard'),
    emailCta: t('help.emailCta'),
    faqHeading: t('help.faqHeading'),
    faqSubhead: t('help.faqSubhead'),
    guidesHeading: t('help.guidesHeading'),
    guidesSubhead: t('help.guidesSubhead'),
    subtitle: t('help.subtitle'),
    supportHeading: t('help.supportHeading'),
    supportSubhead: t('help.supportSubhead'),
    title: t('help.title'),
    whatsappCta: t('help.whatsappCta'),
    whatsappMessage: t('help.whatsappMessage'),
    faqs: {
      analyticsPrivacy: {
        answer: t('help.faqs.analyticsPrivacy.answer'),
        question: t('help.faqs.analyticsPrivacy.question'),
      },
      customDomain: {
        answer: t('help.faqs.customDomain.answer'),
        question: t('help.faqs.customDomain.question'),
      },
      draftStatus: {
        answer: t('help.faqs.draftStatus.answer'),
        question: t('help.faqs.draftStatus.question'),
      },
      whatsappButton: {
        answer: t('help.faqs.whatsappButton.answer'),
        question: t('help.faqs.whatsappButton.question'),
      },
    },
    guides: {
      billing: {
        ctaLabel: t('help.guides.billing.ctaLabel'),
        description: t('help.guides.billing.description'),
        title: t('help.guides.billing.title'),
      },
      editor: {
        ctaLabel: t('help.guides.editor.ctaLabel'),
        description: t('help.guides.editor.description'),
        title: t('help.guides.editor.title'),
      },
      googleMaps: {
        ctaLabel: t('help.guides.googleMaps.ctaLabel'),
        description: t('help.guides.googleMaps.description'),
        title: t('help.guides.googleMaps.title'),
      },
      products: {
        ctaLabel: t('help.guides.products.ctaLabel'),
        description: t('help.guides.products.description'),
        title: t('help.guides.products.title'),
      },
      whatsapp: {
        ctaLabel: t('help.guides.whatsapp.ctaLabel'),
        description: t('help.guides.whatsapp.description'),
        title: t('help.guides.whatsapp.title'),
      },
    },
  }
}

export function buildLandingPageLabels(
  t: LocaleTranslator<'marketing'>,
  locale: AppLocale,
): Omit<MarketingLandingPageProps, 'locale'> {
  const numberFormatter = new Intl.NumberFormat(toIntlLocale(locale))

  function planLimitArgs(tier: keyof typeof PLAN_DEFINITIONS) {
    const caps = PLAN_DEFINITIONS[tier].capabilities
    return {
      maxCategories: numberFormatter.format(caps.maxCategories),
      maxProducts: numberFormatter.format(caps.maxProducts),
    }
  }

  const bentoLabels: BentoFeaturesLabels = {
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
  }

  const faqLabels: FaqSectionLabels = {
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
  }

  const finalCtaLabels: FinalCtaLabels = {
    headline: t('finalCta.headline'),
    imageAlt: t('finalCta.imageAlt'),
    primaryCta: t('finalCta.primaryCta'),
    secondaryCta: t('finalCta.secondaryCta'),
    subhead: t('finalCta.subhead'),
  }

  const heroLabels: HeroLabels = {
    headline: t('hero.headline'),
    imageAlt: t('hero.imageAlt'),
    primaryCta: t('hero.primaryCta'),
    secondaryCta: t('hero.secondaryCta'),
    subhead: t('hero.subhead'),
    trustLine: t('hero.trustLine', {
      maxProducts: numberFormatter.format(DRAFT_PREVIEW_CAPABILITIES.maxProducts),
      starterPrice: PLAN_DEFINITIONS.starter.priceDisplay,
    }),
  }

  const merchantStripLabels: MerchantStripLabels = {
    caption: t('merchantStrip.caption'),
    businessTypes: {
      beauty_wellness: t('merchantStrip.businessTypes.beauty_wellness'),
      fnb: t('merchantStrip.businessTypes.fnb'),
      hospitality: t('merchantStrip.businessTypes.hospitality'),
      retail: t('merchantStrip.businessTypes.retail'),
      services: t('merchantStrip.businessTypes.services'),
    },
  }

  const pricingLabels: PricingSectionLabels = {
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
  }

  const themesLabels: ThemesMarqueeLabels = {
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
  }

  return {
    bentoLabels,
    faqLabels,
    finalCtaLabels,
    footerLabels: buildFooterLabels(t),
    heroLabels,
    merchantStripLabels,
    navbarLabels: buildNavbarLabels(t),
    pricingLabels,
    themesLabels,
  }
}
