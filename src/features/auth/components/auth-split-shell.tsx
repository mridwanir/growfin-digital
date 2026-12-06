'use client'

import type { ReactNode } from 'react'

import { ArrowLeft } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

import { BrandMark, MeracikWordmark } from '@/components/brand'
import { PlatformLocaleSwitcher } from '@/components/shared/platform-locale-switcher'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { cn } from '@/lib/utils'

import { getLegalRoutesForLocale, getSupportRouteForLocale } from '../utils'

export type AuthShowcaseVariant = 'login' | 'register' | 'setup'
export type AuthStepNumber = 1 | 2 | 3

export interface AuthSplitShellProps {
  children: ReactNode
  contentWidth?: 'medium' | 'narrow' | 'wide'
  dense?: boolean
  onBack?: () => void
  showcaseVariant: AuthShowcaseVariant
  step?: AuthStepNumber | null
}

const CONTENT_WIDTH_CLASSES = {
  medium: 'max-w-[480px]',
  narrow: 'max-w-[440px]',
  wide: 'max-w-[600px]',
} as const

const FOOTER_LINK_CLASS =
  'text-caption text-secondary hover:text-primary focus-visible:outline-focus py-1 font-medium transition-colors focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2'

export function AuthSplitShell({
  children,
  contentWidth = 'narrow',
  dense = false,
  onBack,
  showcaseVariant,
  step = null,
}: AuthSplitShellProps) {
  const t = useTranslations('auth')
  const locale = resolveSupportedLocale(useLocale())
  const { privacyHref, termsHref } = getLegalRoutesForLocale(locale)
  const supportHref = getSupportRouteForLocale(locale)

  const stepTone = step === 3 ? 'accent' : 'neutral'
  const desktopStepLabel = step !== null ? t(`shell.steps.${step}`) : null
  const mobileStepLabel =
    step !== null ? t('shell.mobileStepBadge', { current: String(step), total: '5' }) : null
  return (
    <div className="bg-page flex min-h-screen flex-col lg:grid lg:grid-cols-2">
      <div className="bg-page flex min-h-screen flex-col justify-between">
        <header className="bg-card border-separator sticky top-0 z-20 flex h-14 items-center justify-between border-b px-4 lg:hidden">
          <div className="flex items-center gap-2">
            {onBack ? (
              <Button
                aria-label={t('shell.back')}
                className="size-9 rounded-md"
                size="icon-sm"
                type="button"
                variant="ghost"
                onClick={onBack}
              >
                <ArrowLeft aria-hidden="true" className="size-4.5" />
              </Button>
            ) : (
              <Link
                aria-label={t('shell.back')}
                href="/"
                className={buttonVariants({
                  className: 'size-9 rounded-md',
                  size: 'icon-sm',
                  variant: 'ghost',
                })}
              >
                <ArrowLeft aria-hidden="true" className="size-4.5" />
              </Link>
            )}
            <Link
              className="focus-visible:outline-focus inline-flex items-center gap-1.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/"
            >
              <BrandMark className="h-[22px] w-auto" />
              <MeracikWordmark size="sm" />
            </Link>
          </div>
          <div className="flex items-center gap-2">
            {mobileStepLabel && (
              <Badge size="sm" tone={stepTone}>
                {mobileStepLabel}
              </Badge>
            )}
            <PlatformLocaleSwitcher currentLocale={locale} variant="pill" />
          </div>
        </header>

        <div
          className={cn(
            'flex flex-1 flex-col justify-between lg:px-16',
            dense ? 'lg:py-8' : 'lg:py-10',
          )}
        >
          <div className="hidden lg:flex lg:h-10 lg:items-center lg:justify-between">
            {onBack ? (
              <Button
                className="text-ui px-3 font-medium"
                size="default"
                type="button"
                variant="ghost"
                onClick={onBack}
              >
                <ArrowLeft aria-hidden="true" data-icon="inline-start" />
                {t('shell.back')}
              </Button>
            ) : (
              <Link
                href="/"
                className={buttonVariants({
                  className: 'text-ui px-3 font-medium',
                  size: 'default',
                  variant: 'ghost',
                })}
              >
                <ArrowLeft aria-hidden="true" data-icon="inline-start" />
                {t('shell.back')}
              </Link>
            )}
            <div className="flex items-center gap-3">
              {desktopStepLabel && (
                <Badge size="md" tone={stepTone}>
                  {desktopStepLabel}
                </Badge>
              )}
              <PlatformLocaleSwitcher currentLocale={locale} variant="pill" />
            </div>
          </div>

          <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 lg:px-0 lg:py-8">
            <div className={cn('w-full', CONTENT_WIDTH_CLASSES[contentWidth])}>{children}</div>
          </main>

          <footer className="flex flex-wrap items-center justify-between gap-4 px-4 pt-2 pb-6 sm:px-6 lg:p-0">
            <p className="text-caption text-secondary">{t('shell.footer.copyright')}</p>
            <nav aria-label={t('shell.footer.navLabel')} className="flex items-center gap-4">
              <Link className={FOOTER_LINK_CLASS} href={supportHref}>
                {t('shell.footer.support')}
              </Link>
              <Link className={FOOTER_LINK_CLASS} href={termsHref}>
                {t('shell.footer.terms')}
              </Link>
              <Link className={FOOTER_LINK_CLASS} href={privacyHref}>
                {t('shell.footer.privacy')}
              </Link>
            </nav>
          </footer>
        </div>
      </div>

      <aside
        aria-label={t('shell.showcase.regionLabel')}
        className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:p-6"
      >
        <div className="bg-accent-solid text-on-accent flex h-full flex-col justify-between overflow-hidden rounded-xl py-11">
          <div className="flex flex-col gap-4 px-14">
            <div className="flex items-center gap-3">
              <BrandMark className="text-on-accent h-[35px] w-14" variant="white" />
              <span className="font-heading text-on-accent text-[22px] leading-7 font-semibold tracking-[-0.01em]">
                MeracikWeb
              </span>
            </div>
            <h2 className="font-heading text-h1 text-on-accent font-bold text-balance">
              {t(`shell.showcase.variants.${showcaseVariant}.headline`)}
            </h2>
            <p className="text-body-l text-on-accent/95 max-w-[540px] text-pretty">
              {t(`shell.showcase.variants.${showcaseVariant}.lead`)}
            </p>
          </div>

          <div className="relative mt-6 min-h-0 flex-1 overflow-hidden pl-14">
            <Image
              alt={t('shell.showcase.previewAlt')}
              className="border-image-outline shadow-floating h-auto w-[115%] max-w-none rounded-tl-lg border"
              height={1080}
              quality={90}
              sizes="(min-width: 1024px) 55vw, 0px"
              src="/images/marketing/mockups/hero-dashboard-preview.png"
              width={1920}
            />
          </div>

          <div className="px-14">
            <div className="border-accent-border flex items-center gap-6 border-t pt-6">
              <Image
                alt={t('shell.showcase.quoteAuthor')}
                className="border-accent-border size-14 shrink-0 rounded-full border object-cover"
                height={1080}
                quality={90}
                src="/images/auth/raka-aditama.jpg"
                width={1080}
              />
              <div className="flex flex-col gap-2">
                <blockquote className="text-on-accent text-base font-medium">
                  {t('shell.showcase.quoteText')}
                </blockquote>
                <p className="text-ui text-on-accent/90">{t('shell.showcase.quoteAuthor')}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
