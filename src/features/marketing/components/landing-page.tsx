import type { BentoFeaturesLabels } from './bento-features'
import type { FaqSectionLabels } from './faq-section'
import type { FinalCtaLabels } from './final-cta'
import type { FooterLabels } from './footer'
import type { HeroLabels } from './hero-section'
import type { MerchantStripLabels } from './merchant-strip'
import type { NavbarLabels } from './navbar'
import type { PricingSectionLabels } from './pricing-section'
import type { ThemesMarqueeLabels } from './themes-marquee'
import type { AppLocale } from '@/lib/i18n/locales'

import { BentoFeatures } from './bento-features'
import { FaqSection } from './faq-section'
import { FinalCta } from './final-cta'
import { Footer } from './footer'
import { HeroSection } from './hero-section'
import { MerchantStrip } from './merchant-strip'
import { Navbar } from './navbar'
import { PricingSection } from './pricing-section'
import { ThemesMarquee } from './themes-marquee'

export interface MarketingLandingPageProps {
  bentoLabels: BentoFeaturesLabels
  faqLabels: FaqSectionLabels
  finalCtaLabels: FinalCtaLabels
  footerLabels: FooterLabels
  heroLabels: HeroLabels
  locale: AppLocale
  merchantStripLabels: MerchantStripLabels
  navbarLabels: NavbarLabels
  pricingLabels: PricingSectionLabels
  themesLabels: ThemesMarqueeLabels
}

export function MarketingLandingPage({
  bentoLabels,
  faqLabels,
  finalCtaLabels,
  footerLabels,
  heroLabels,
  locale,
  merchantStripLabels,
  navbarLabels,
  pricingLabels,
  themesLabels,
}: MarketingLandingPageProps) {
  return (
    <div className="bg-page text-body flex min-h-screen flex-col">
      <Navbar labels={navbarLabels} locale={locale} />
      <main className="flex-1" id="main-content">
        <HeroSection labels={heroLabels} />
        <MerchantStrip labels={merchantStripLabels} />
        <BentoFeatures labels={bentoLabels} />
        <ThemesMarquee labels={themesLabels} />
        <PricingSection labels={pricingLabels} locale={locale} />
        <FaqSection labels={faqLabels} />
        <FinalCta labels={finalCtaLabels} />
      </main>
      <Footer labels={footerLabels} locale={locale} />
    </div>
  )
}
