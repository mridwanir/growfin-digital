import type { ReactNode } from 'react'

import type { BentoFeaturesLabels } from './bento-features'
import type { HeroLabels } from './hero-section'
import type { MerchantStripLabels } from './merchant-strip'
import type { NavbarLabels } from './navbar'
import type { ThemesMarqueeLabels } from './themes-marquee'
import type { AppLocale } from '@/lib/i18n/locales'

import { BentoFeatures } from './bento-features'
import { HeroSection } from './hero-section'
import { MerchantStrip } from './merchant-strip'
import { Navbar } from './navbar'
import { ThemesMarquee } from './themes-marquee'

export interface MarketingLandingPageProps {
  bentoLabels: BentoFeaturesLabels
  children?: ReactNode
  heroLabels: HeroLabels
  locale: AppLocale
  merchantStripLabels: MerchantStripLabels
  navbarLabels: NavbarLabels
  themesLabels: ThemesMarqueeLabels
}

export function MarketingLandingPage({
  bentoLabels,
  children,
  heroLabels,
  locale,
  merchantStripLabels,
  navbarLabels,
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
        {children}
      </main>
    </div>
  )
}
