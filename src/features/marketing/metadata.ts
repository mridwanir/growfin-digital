import type { Metadata } from 'next'

import type { AppLocale } from '@/lib/i18n/locales'

import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveSupportedLocale, toOpenGraphLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import 'server-only'

export type MarketingRouteSegment = '' | 'help' | 'terms' | 'privacy'

export function buildMarketingMetadata(
  locale: AppLocale,
  routeSegment: MarketingRouteSegment = '',
): Metadata {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'marketing')
  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN
  const metadataBase = new URL(`https://${baseDomain}`)

  const pageKey = routeSegment || 'home'
  const title = t(`pages.${pageKey}.title`)
  const description = t(`pages.${pageKey}.description`)

  const idPath = routeSegment ? `/${routeSegment}` : '/'
  const enPath = routeSegment ? `/en/${routeSegment}` : '/en'
  const canonicalPath = resolvedLocale === 'en' ? enPath : idPath
  const ogLocale = toOpenGraphLocale(resolvedLocale)
  const alternateLocale = resolvedLocale === 'en' ? ['id_ID'] : ['en_US']

  return {
    description,
    metadataBase,
    title,
    alternates: {
      canonical: canonicalPath,
      languages: {
        id: idPath,
        en: enPath,
        'x-default': idPath,
      },
    },
    openGraph: {
      type: 'website',
      alternateLocale,
      description,
      locale: ogLocale,
      siteName: 'MeracikWeb',
      title,
      url: canonicalPath,
    },
    twitter: {
      card: 'summary_large_image',
      description,
      title,
    },
  }
}
