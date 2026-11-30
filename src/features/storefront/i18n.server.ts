import type { StorefrontChromeLabels } from './i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import { mapStorefrontMessagesToChromeLabels } from './i18n'

import 'server-only'

export function getStorefrontChromeLabels(
  locale?: AppLocale | string | null,
): StorefrontChromeLabels {
  const resolvedLocale = resolveSupportedLocale(locale)
  const storefront = getMessagesForLocale(resolvedLocale).storefront
  return mapStorefrontMessagesToChromeLabels(storefront)
}
