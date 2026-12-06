import type { AppLocale } from '@/lib/i18n/locales'

import { getTranslations } from 'next-intl/server'

import { buildNavbarLabels } from '../labels'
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
  locale: AppLocale
}

export async function MarketingLandingPage({ locale }: MarketingLandingPageProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })

  return (
    <div className="bg-page text-body flex min-h-screen flex-col">
      <Navbar labels={buildNavbarLabels(t)} locale={locale} />
      <main className="flex-1" id="main-content">
        <HeroSection locale={locale} />
        <MerchantStrip locale={locale} />
        <BentoFeatures locale={locale} />
        <ThemesMarquee locale={locale} />
        <PricingSection locale={locale} />
        <FaqSection locale={locale} />
        <FinalCta locale={locale} />
      </main>
      <Footer locale={locale} />
    </div>
  )
}
