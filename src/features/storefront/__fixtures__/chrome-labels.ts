import type { StorefrontChromeLabels, StorefrontIntentChromeLabels } from '../i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import enStorefront from '@/lib/i18n/messages/en/storefront.json'
import idStorefront from '@/lib/i18n/messages/id/storefront.json'

import { mapStorefrontMessagesToChromeLabels, pickStorefrontIntentChrome } from '../i18n'

export function createTestStorefrontChromeLabels(locale: AppLocale = 'id'): StorefrontChromeLabels {
  return mapStorefrontMessagesToChromeLabels(locale === 'en' ? enStorefront : idStorefront)
}

export function createTestStorefrontIntentChromeLabels(
  locale: AppLocale = 'id',
): StorefrontIntentChromeLabels {
  return pickStorefrontIntentChrome(createTestStorefrontChromeLabels(locale))
}
