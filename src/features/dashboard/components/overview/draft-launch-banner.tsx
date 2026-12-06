import type { AppLocale } from '@/lib/i18n/locales'

import { Info } from 'lucide-react'
import Link from 'next/link'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { serializeSettingsTabHref } from '../../search-params'

export interface DraftLaunchBannerProps {
  baseDomain: string
  locale?: AppLocale
  slug: string
}

export function DraftLaunchBanner({ baseDomain, locale, slug }: DraftLaunchBannerProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const previewDomain = `${slug}.${baseDomain}`

  return (
    <Alert className="border-info-border bg-info-subtle text-primary p-4">
      <Info aria-hidden="true" className="text-info-text size-4" />
      <AlertTitle className="text-primary font-semibold">
        {t('overview.draftBanner.title')}
      </AlertTitle>
      <AlertDescription className="text-body flex flex-col gap-3">
        <p>{t('overview.draftBanner.description', { domain: previewDomain })}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
            href="/dashboard/editor"
          >
            {t('overview.draftBanner.steps.customize')}
          </Link>
          <Link
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
            href="/dashboard/products"
          >
            {t('overview.draftBanner.steps.reviewProducts')}
          </Link>
          <Link
            className={buttonVariants({ size: 'sm', variant: 'default' })}
            href={serializeSettingsTabHref('billing')}
          >
            {t('overview.draftBanner.steps.choosePlan')}
          </Link>
        </div>
      </AlertDescription>
    </Alert>
  )
}
