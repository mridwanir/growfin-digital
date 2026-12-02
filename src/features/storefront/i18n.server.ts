import type { StorefrontChromeLabels, StorefrontIntentChromeLabels } from './i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import {
  mapStorefrontMessagesToChromeLabels,
  mergeStorefrontChromeLabels,
  pickStorefrontIntentChrome,
} from './i18n'

import 'server-only'

export function getStorefrontChromeLabels(
  locale?: AppLocale | string | null,
): StorefrontChromeLabels {
  const resolvedLocale = resolveSupportedLocale(locale)
  const storefront = getMessagesForLocale(resolvedLocale).storefront
  return mapStorefrontMessagesToChromeLabels(storefront)
}

export function getStorefrontIntentChromeLabels(
  locale?: AppLocale | string | null,
): StorefrontIntentChromeLabels {
  return pickStorefrontIntentChrome(getStorefrontChromeLabels(locale))
}

export function resolveStorefrontChromeLabels(
  locale?: AppLocale | string | null,
  chrome?: Partial<StorefrontChromeLabels>,
): StorefrontChromeLabels {
  return mergeStorefrontChromeLabels(chrome, getStorefrontChromeLabels(locale))
}
