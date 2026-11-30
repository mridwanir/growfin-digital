import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'

import { MeracikWordmark } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { LocaleSwitcher } from '@/components/ui/locale-switcher'
import { buildMarketingMetadata } from '@/features/storefront/utils/seo'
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
    <main className="bg-page text-body flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
        <MeracikWordmark size="md" />
        <LocaleSwitcher currentLocale={rawLocale} mode="marketing" />
      </header>
      <div className="flex flex-1 flex-col items-center justify-center p-8">
        <div className="flex w-full max-w-md flex-col gap-6 text-center">
          <div className="flex flex-col gap-2">
            <h1>
              <MeracikWordmark size="xl" />
            </h1>
            <p className="text-secondary text-sm">{t('home.subtitle')}</p>
          </div>
          <div className="flex justify-center gap-3">
            <Button variant="primary">{t('home.ctaPrimary')}</Button>
            <Button variant="outline">{t('home.ctaSecondary')}</Button>
          </div>
        </div>
      </div>
    </main>
  )
}
