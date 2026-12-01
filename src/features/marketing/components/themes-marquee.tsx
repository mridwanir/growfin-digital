'use client'

import { cn } from 'cn'
import { Pause, Play } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'

import { Button } from '@/components/ui/button'

export type ThemeItemKey =
  | 'roastCraft'
  | 'botanicalBrew'
  | 'warmEditorial'
  | 'brightRetail'
  | 'galleryGrid'
  | 'darkKinetic'
  | 'pantryList'
  | 'monoMinimal'

export interface ThemeItemLabels {
  description: string
  imageAlt: string
  title: string
}

export interface ThemesMarqueeLabels {
  headline: string
  items: Record<ThemeItemKey, ThemeItemLabels>
  pauseLabel: string
  playLabel: string
  regionLabel: string
  subhead: string
}

export interface ThemesMarqueeProps {
  labels: ThemesMarqueeLabels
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
  labels,
}: {
  ariaHidden?: boolean
  className?: string
  inert?: boolean
  labels: ThemesMarqueeLabels
}) {
  return (
    <ul
      aria-hidden={ariaHidden}
      className={cn('flex shrink-0 gap-6 pr-6', className)}
      inert={inert}
    >
      {THEME_CARDS.map(theme => {
        const itemLabels = labels.items[theme.key]

        return (
          <li
            key={theme.key}
            className="border-subtle bg-card w-[300px] shrink-0 rounded-lg border p-3 pb-3.5 motion-reduce:snap-start sm:w-[360px]"
          >
            <div className="outline-image-outline overflow-hidden rounded-md outline-1 -outline-offset-1">
              <Image
                alt={ariaHidden ? '' : itemLabels.imageAlt}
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
                {itemLabels.title}
              </h3>
              <p className="text-ui text-secondary mt-0.5">{itemLabels.description}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function ThemesMarquee({ labels }: ThemesMarqueeProps) {
  const [paused, setPaused] = useState(false)

  return (
    <section
      className="bg-page border-separator scroll-mt-24 overflow-hidden border-y pt-20 pb-24"
      id="themes"
    >
      <div className="max-w-content desktop:px-24 mx-auto px-4 md:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex max-w-[840px] flex-col gap-2">
            <h2 className="font-heading text-h2 lg:text-h1 text-primary font-bold text-balance">
              {labels.headline}
            </h2>
            <p className="text-body-l text-secondary text-pretty">{labels.subhead}</p>
          </div>

          <Button
            aria-pressed={paused}
            className="shrink-0 self-start sm:self-end"
            size="sm"
            type="button"
            variant="outline"
            onClick={() => setPaused(prev => !prev)}
          >
            {paused ? (
              <Play aria-hidden="true" data-icon="inline-start" />
            ) : (
              <Pause aria-hidden="true" data-icon="inline-start" />
            )}
            <span>{paused ? labels.playLabel : labels.pauseLabel}</span>
          </Button>
        </div>
      </div>

      <div
        aria-label={labels.regionLabel}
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
            data-marquee-track=""
            data-paused={paused ? 'true' : 'false'}
            className={cn(
              'animate-marquee group-focus-within:paused group-hover:paused flex w-max motion-reduce:w-auto motion-reduce:animate-none',
              paused && 'paused',
            )}
          >
            <ThemeCardList labels={labels} />
            <ThemeCardList ariaHidden inert className="motion-reduce:hidden" labels={labels} />
          </div>
        </div>
      </div>
    </section>
  )
}
