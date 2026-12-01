import type { ReactNode } from 'react'

import type { HeroLabels } from './hero-section'
import type { MerchantStripLabels } from './merchant-strip'
import type { NavbarLabels } from './navbar'
import type { AppLocale } from '@/lib/i18n/locales'

import { HeroSection } from './hero-section'
import { MerchantStrip } from './merchant-strip'
import { Navbar } from './navbar'

export interface MarketingLandingPageProps {
  children?: ReactNode
  heroLabels: HeroLabels
  locale: AppLocale
  merchantStripLabels: MerchantStripLabels
  navbarLabels: NavbarLabels
}

export function MarketingLandingPage({
  children,
  heroLabels,
  locale,
  merchantStripLabels,
  navbarLabels,
}: MarketingLandingPageProps) {
  return (
    <div className="bg-page text-body flex min-h-screen flex-col">
      <Navbar labels={navbarLabels} locale={locale} />
      <main className="flex-1" id="main-content">
        <HeroSection labels={heroLabels} />
        <MerchantStrip labels={merchantStripLabels} />
        {children}
      </main>
    </div>
  )
}
