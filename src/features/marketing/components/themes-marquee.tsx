import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import { getTranslations } from 'next-intl/server'
import Image from 'next/image'

type ThemeItemKey =
  | 'roastCraft'
  | 'botanicalBrew'
  | 'warmEditorial'
  | 'brightRetail'
  | 'galleryGrid'
  | 'darkKinetic'
  | 'pantryList'
  | 'monoMinimal'

interface ThemeItemCopy {
  description: string
  imageAlt: string
  title: string
}

export interface ThemesMarqueeProps {
  locale: AppLocale
}
interface ThemeCardConfig {
  key: ThemeItemKey
  src: string
}

const THEME_CARDS: readonly ThemeCardConfig[] = [
  { key: 'roastCraft', src: '/images/marketing/themes/theme-roast-craft.png' },
  { key: 'botanicalBrew', src: '/images/marketing/themes/theme-botanical.png' },
  { key: 'warmEditorial', src: '/images/marketing/themes/theme-editorial.png' },
  { key: 'brightRetail', src: '/images/marketing/themes/theme-bright.png' },
  { key: 'galleryGrid', src: '/images/marketing/themes/theme-gallery.png' },
  { key: 'darkKinetic', src: '/images/marketing/themes/theme-kinetic.png' },
  { key: 'pantryList', src: '/images/marketing/themes/theme-pantry.png' },
  { key: 'monoMinimal', src: '/images/marketing/themes/theme-minimal.png' },
]

function ThemeCardList({
  ariaHidden,
  className,
  inert,
  items,
}: {
  ariaHidden?: boolean
  className?: string
  inert?: boolean
  items: Record<ThemeItemKey, ThemeItemCopy>
}) {
  return (
    <ul
      aria-hidden={ariaHidden}
      className={cn('flex shrink-0 gap-6 pr-6', className)}
      inert={inert}
    >
      {THEME_CARDS.map(theme => {
        const itemCopy = items[theme.key]

        return (
          <li
            key={theme.key}
            className="border-subtle bg-card w-[300px] shrink-0 rounded-lg border p-3 pb-3.5 motion-reduce:snap-start sm:w-[360px]"
          >
            <div className="outline-image-outline overflow-hidden rounded-md outline-1 -outline-offset-1">
              <Image
                alt={ariaHidden ? '' : itemCopy.imageAlt}
                className="block h-auto w-full"
                height={854}
                loading="eager"
                quality={90}
                sizes="(min-width: 640px) 360px, 300px"
                src={theme.src}
                width={684}
              />
            </div>
            <div className="mt-3 px-1">
              <h3 className="font-heading text-primary text-base font-semibold">
                {itemCopy.title}
              </h3>
              <p className="text-ui text-secondary mt-0.5">{itemCopy.description}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export async function ThemesMarquee({ locale }: ThemesMarqueeProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })
  const items: Record<ThemeItemKey, ThemeItemCopy> = {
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
  }

  return (
    <section
      className="bg-page border-separator scroll-mt-24 overflow-hidden border-y pt-20 pb-24"
      id="themes"
    >
      <div className="max-w-content desktop:px-24 mx-auto px-4 md:px-8">
        <div className="flex max-w-[840px] flex-col gap-2">
          <h2 className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance">
            {t('themes.headline')}
          </h2>
          <p className="text-body-l text-secondary text-pretty">{t('themes.subhead')}</p>
        </div>
      </div>

      <div
        aria-label={t('themes.regionLabel')}
        aria-roledescription="carousel"
        className="relative mt-12"
        role="region"
      >
        <div
          aria-hidden="true"
          className="from-page pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-linear-to-r to-transparent motion-reduce:hidden sm:w-24"
        />
        <div
          aria-hidden="true"
          className="from-page pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-linear-to-l to-transparent motion-reduce:hidden sm:w-24"
        />

        <div
          className="group focus-visible:outline-focus overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:snap-x motion-reduce:snap-mandatory motion-reduce:overflow-x-auto motion-reduce:px-4 md:motion-reduce:px-8"
          data-marquee-viewport=""
          tabIndex={0}
        >
          <div
            className="animate-marquee group-focus-within:paused group-hover:paused flex w-max motion-reduce:w-auto motion-reduce:animate-none"
            data-marquee-track=""
          >
            <ThemeCardList items={items} />
            <ThemeCardList ariaHidden inert className="motion-reduce:hidden" items={items} />
          </div>
        </div>
      </div>
    </section>
  )
}
