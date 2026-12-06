/* oxlint-disable react/iframe-missing-sandbox -- preview iframe requires scripts and same-origin rendering */
'use client'

import type { RegisterablePlan } from '../utils'

import { ArrowRight, Eye, Monitor, Pencil, Smartphone } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { BrandMark, MeracikWordmark } from '@/components/brand'
import { PlatformLocaleSwitcher } from '@/components/shared/platform-locale-switcher'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { cn } from '@/lib/utils'

import { persistSelectedPlan, readSelectedPlan } from '../onboarding-draft'
import { sanitizePlanHint } from '../utils'

export interface DraftPreviewStepProps {
  baseDomain?: string
  initialPlan?: RegisterablePlan | null
  tenant: {
    name: string
    slug: string
  }
}

type PreviewViewport = 'desktop' | 'mobile'

function subscribeNoop() {
  return () => {}
}

export function DraftPreviewStep({
  baseDomain = DEFAULT_BASE_DOMAIN,
  initialPlan = null,
  tenant,
}: DraftPreviewStepProps) {
  const t = useTranslations('auth')
  const activeLocale = resolveSupportedLocale(useLocale())
  const sanitizedInitialPlan = sanitizePlanHint(initialPlan)

  const [viewport, setViewport] = useState<PreviewViewport>('desktop')
  const storedPlan = useSyncExternalStore(subscribeNoop, readSelectedPlan, () => null)
  useEffect(() => {
    if (sanitizedInitialPlan) {
      persistSelectedPlan(sanitizedInitialPlan)
    }
  }, [sanitizedInitialPlan])

  const resolvedPlan = sanitizedInitialPlan ?? storedPlan

  const storefrontHost = `${tenant.slug}.${baseDomain}`
  const publishHref = resolvedPlan
    ? `/onboarding/publish?plan=${resolvedPlan}`
    : '/onboarding/publish'

  return (
    <div className="bg-sunken flex h-dvh flex-col overflow-hidden">
      <header
        className="bg-card border-separator flex h-[52px] shrink-0 items-center justify-between gap-2 border-b px-3 lg:hidden"
        data-testid="draft-preview-mobile-header"
      >
        <div className="flex min-w-0 items-center gap-2">
          <BrandMark className="h-[22px] w-auto shrink-0" />
          <Badge size="sm" tone="warning">
            <Eye aria-hidden="true" />
            {t('onboarding.preview.draftBadge')}
          </Badge>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <PlatformLocaleSwitcher currentLocale={activeLocale} variant="pill" />
          <Link
            className="text-caption text-secondary hover:text-primary focus-visible:outline-focus shrink-0 font-medium whitespace-nowrap transition-colors focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/dashboard"
          >
            {t('onboarding.preview.skipToDashboard')}
          </Link>
        </div>
      </header>

      <header
        className="bg-card border-separator hidden h-16 shrink-0 items-center justify-between gap-2 border-b px-4 lg:flex xl:gap-4 xl:px-5"
        data-testid="draft-preview-desktop-header"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex shrink-0 items-center gap-2">
            <BrandMark className="h-[26px] w-auto" />
            <MeracikWordmark className="text-[18px] leading-6" size="md" />
          </div>
          <span aria-hidden="true" className="bg-separator h-6 w-px shrink-0" />
          <Badge size="md" tone="neutral">
            {t('onboarding.preview.stepBadge')}
          </Badge>
          <Badge size="md" tone="warning">
            <Eye aria-hidden="true" />
            {t('onboarding.preview.draftBadge')}
          </Badge>
          <span className="text-caption text-secondary hidden min-w-0 truncate font-medium xl:inline">
            {storefrontHost}
          </span>
        </div>

        <div
          aria-label={t('onboarding.preview.viewport.groupLabel')}
          className="bg-sunken inline-flex shrink-0 items-center gap-0.5 rounded-full p-[3px]"
          role="group"
        >
          <button
            aria-pressed={viewport === 'desktop'}
            type="button"
            onClick={() => setViewport('desktop')}
            className={cn(
              'text-caption focus-visible:outline-focus inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-full px-3 transition-colors select-none focus-visible:outline-2 focus-visible:outline-offset-2',
              viewport === 'desktop'
                ? 'bg-card text-primary shadow-raised font-semibold'
                : 'text-secondary hover:text-primary bg-transparent font-medium',
            )}
          >
            <Monitor aria-hidden="true" className="size-3.5" />
            <span>{t('onboarding.preview.viewport.desktop')}</span>
          </button>
          <button
            aria-pressed={viewport === 'mobile'}
            type="button"
            onClick={() => setViewport('mobile')}
            className={cn(
              'text-caption focus-visible:outline-focus inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-full px-3 transition-colors select-none focus-visible:outline-2 focus-visible:outline-offset-2',
              viewport === 'mobile'
                ? 'bg-card text-primary shadow-raised font-semibold'
                : 'text-secondary hover:text-primary bg-transparent font-medium',
            )}
          >
            <Smartphone aria-hidden="true" className="size-3.5" />
            <span>{t('onboarding.preview.viewport.mobile')}</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <PlatformLocaleSwitcher currentLocale={activeLocale} variant="pill" />
          <Link
            href="/dashboard"
            className={buttonVariants({
              className: 'text-accent-text px-2 font-medium xl:px-2.5',
              size: 'default',
              variant: 'link',
            })}
          >
            {t('onboarding.preview.skipToDashboard')}
          </Link>
          <Link
            href="/dashboard/editor"
            className={buttonVariants({
              className: 'px-3 xl:px-4',
              size: 'default',
              variant: 'outline',
            })}
          >
            <Pencil aria-hidden="true" data-icon="inline-start" />
            {t('onboarding.preview.customizeInEditor')}
          </Link>
          <Link
            href={publishHref}
            className={buttonVariants({
              className: 'px-3 xl:px-4',
              size: 'default',
              variant: 'default',
            })}
          >
            {t('onboarding.preview.choosePlanPublish')}
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </Link>
        </div>
      </header>

      <main
        aria-label={t('onboarding.preview.stageLabel')}
        className={cn(
          'bg-sunken flex min-h-0 flex-1 flex-col overflow-auto',
          viewport === 'desktop'
            ? 'lg:px-8 lg:pt-6 xl:px-[90px]'
            : 'lg:items-center lg:justify-center lg:p-6',
        )}
      >
        <div
          data-testid="draft-preview-device-frame"
          data-viewport={viewport}
          className={cn(
            'bg-card flex min-h-0 flex-col overflow-hidden',
            viewport === 'mobile'
              ? 'lg:border-subtle lg:shadow-floating w-full flex-1 lg:h-[780px] lg:max-h-full lg:w-full lg:max-w-[375px] lg:flex-none lg:rounded-lg lg:border'
              : 'lg:border-subtle lg:shadow-raised w-full flex-1 lg:mx-auto lg:max-w-[1260px] lg:rounded-t-lg lg:border lg:border-b-0',
          )}
        >
          <iframe
            className="bg-card size-full flex-1 border-0"
            sandbox="allow-scripts allow-same-origin allow-forms"
            src={`/preview/${tenant.slug}`}
            title={t('onboarding.preview.iframeTitle', { name: tenant.name })}
          />
        </div>
      </main>

      <footer
        className="bg-card border-separator sticky bottom-0 z-20 flex shrink-0 items-center gap-2.5 border-t px-4 pt-3 pb-5 lg:hidden"
        data-testid="draft-preview-mobile-footer"
      >
        <Link
          className={buttonVariants({ className: 'shrink-0', size: 'lg', variant: 'outline' })}
          href="/dashboard/editor"
        >
          <Pencil aria-hidden="true" data-icon="inline-start" />
          {t('onboarding.preview.mobileEdit')}
        </Link>
        <Link
          href={publishHref}
          className={buttonVariants({
            className: 'min-w-0 flex-1',
            size: 'lg',
            variant: 'default',
          })}
        >
          <span className="truncate">{t('onboarding.preview.choosePlanPublish')}</span>
          <ArrowRight aria-hidden="true" data-icon="inline-end" />
        </Link>
      </footer>
    </div>
  )
}
