import { cn } from 'cn'
import Image from 'next/image'

export type BentoCardKey = 'editor' | 'googleMaps' | 'pricingInventory' | 'whatsappAnalytics'

export interface BentoCardLabels {
  description: string
  imageAlt: string
  title: string
}

export interface BentoFeaturesLabels {
  cards: Record<BentoCardKey, BentoCardLabels>
  headline: string
  subhead: string
}

export interface BentoFeaturesProps {
  labels: BentoFeaturesLabels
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

export function BentoFeatures({ labels }: BentoFeaturesProps) {
  return (
    <section className="bg-page desktop:px-24 scroll-mt-24 px-4 pt-24 pb-20 md:px-8" id="features">
      <div className="max-w-content mx-auto">
        <div className="flex max-w-[720px] flex-col gap-3">
          <h2 className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance">
            {labels.headline}
          </h2>
          <p className="text-body-l text-secondary max-w-[620px] text-pretty">{labels.subhead}</p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {BENTO_CARDS.map(card => {
            const cardLabels = labels.cards[card.key]

            return (
              <article
                key={card.key}
                className={cn(
                  'border-subtle bg-card shadow-raised flex flex-col overflow-hidden rounded-lg border px-7 pt-7 lg:h-[460px]',
                  card.spanClassName,
                )}
              >
                <div className="flex flex-col gap-2">
                  <h3 className="font-heading text-h3 text-primary font-semibold">
                    {cardLabels.title}
                  </h3>
                  <p className="text-secondary text-base">{cardLabels.description}</p>
                </div>

                <div className="relative mt-6 flex-1 overflow-hidden">
                  <Image
                    alt={cardLabels.imageAlt}
                    className="border-subtle h-auto w-full rounded-t-md border border-b-0 object-cover object-top"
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
            )
          })}
        </div>
      </div>
    </section>
  )
}
