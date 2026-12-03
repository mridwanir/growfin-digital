import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import { getTranslations } from 'next-intl/server'
import Image from 'next/image'

type BentoCardKey = 'editor' | 'googleMaps' | 'pricingInventory' | 'whatsappAnalytics'

export interface BentoFeaturesProps {
  locale: AppLocale
}

interface BentoCardConfig {
  height: number
  key: BentoCardKey
  sizes: string
  spanClassName: string
  src: string
  width: number
}
const BENTO_CARDS: readonly BentoCardConfig[] = [
  {
    key: 'editor',
    height: 2032,
    sizes: '(min-width: 1024px) 720px, 100vw',
    spanClassName: 'lg:col-span-7',
    src: '/images/marketing/mockups/bento-storefront-editor.png',
    width: 3840,
  },
  {
    key: 'googleMaps',
    height: 1036,
    sizes: '(min-width: 1024px) 504px, 100vw',
    spanClassName: 'lg:col-span-5',
    src: '/images/marketing/mockups/bento-google-maps-import.png',
    width: 960,
  },
  {
    key: 'pricingInventory',
    height: 1576,
    sizes: '(min-width: 1024px) 504px, 100vw',
    spanClassName: 'lg:col-span-5',
    src: '/images/marketing/mockups/bento-product-pricing-inventory.png',
    width: 1032,
  },
  {
    key: 'whatsappAnalytics',
    height: 1954,
    sizes: '(min-width: 1024px) 720px, 100vw',
    spanClassName: 'lg:col-span-7',
    src: '/images/marketing/mockups/bento-whatsapp-analytics.png',
    width: 3200,
  },
]

export async function BentoFeatures({ locale }: BentoFeaturesProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })

  return (
    <section className="bg-page desktop:px-24 scroll-mt-24 px-4 pt-24 pb-20 md:px-8" id="features">
      <div className="max-w-content mx-auto">
        <div className="flex max-w-[720px] flex-col gap-3">
          <h2 className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance">
            {t('bento.headline')}
          </h2>
          <p className="text-body-l text-secondary max-w-[620px] text-pretty">
            {t('bento.subhead')}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {BENTO_CARDS.map(card => (
            <article
              key={card.key}
              className={cn(
                'border-subtle bg-card shadow-raised flex flex-col overflow-hidden rounded-lg border px-7 pt-7 lg:h-[460px]',
                card.spanClassName,
              )}
            >
              <div className="flex flex-col gap-2">
                <h3 className="font-heading text-h3 text-primary font-semibold">
                  {t(`bento.cards.${card.key}.title`)}
                </h3>
                <p className="text-secondary text-base">
                  {t(`bento.cards.${card.key}.description`)}
                </p>
              </div>

              <div className="relative mt-6 flex-1 overflow-hidden">
                <Image
                  alt={t(`bento.cards.${card.key}.imageAlt`)}
                  className="h-auto w-full rounded-t-md object-cover object-top"
                  height={card.height}
                  quality={90}
                  sizes={card.sizes}
                  src={card.src}
                  width={card.width}
                />
                <div
                  aria-hidden="true"
                  className="via-card/85 to-card pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-b from-transparent"
                />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
