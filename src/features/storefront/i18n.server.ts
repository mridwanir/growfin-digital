import type { StorefrontChromeLabels, StorefrontIntentChromeLabels } from './i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { createTranslator } from 'next-intl'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import {
  mapStorefrontMessagesToChromeLabels,
  mergeStorefrontChromeLabels,
  pickStorefrontIntentChrome,
} from './i18n'

import 'server-only'

export interface StorefrontChromeLabelOptions {
  brandName?: string
  tenantName?: string
  year?: number
}

function resolveCurrentJakartaYear(): number {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
    }).format(new Date()),
  )
}

export function getStorefrontChromeLabels(
  locale?: AppLocale | string | null,
  options?: StorefrontChromeLabelOptions,
): StorefrontChromeLabels {
  const resolvedLocale = resolveSupportedLocale(locale)
  const storefront = getMessagesForLocale(resolvedLocale).storefront
  const chrome = mapStorefrontMessagesToChromeLabels(storefront)

  const tenantName = options?.tenantName?.trim() || options?.brandName?.trim()
  if (!tenantName) {
    return chrome
  }

  const year = options?.year ?? resolveCurrentJakartaYear()
  const t = createTranslator({
    locale: resolvedLocale,
    messages: { storefront },
    namespace: 'storefront',
  })

  return {
    ...chrome,
    expired: {
      ...chrome.expired,
      description: t('expired.description', { businessName: tenantName }),
      supportWhatsAppGreeting: t('expired.supportWhatsAppGreeting', { businessName: tenantName }),
    },
    footer: {
      ...chrome.footer,
      copyright: t('footer.copyright', { name: tenantName, year: String(year) }),
    },
    hero: {
      ...chrome.hero,
      defaultWhatsAppGreeting: t('hero.defaultWhatsAppGreeting', { name: tenantName }),
    },
    whatsappButton: {
      ...chrome.whatsappButton,
      defaultGreeting: t('whatsappButton.defaultGreeting', { name: tenantName }),
    },
  }
}

export function getStorefrontIntentChromeLabels(
  locale?: AppLocale | string | null,
  options?: StorefrontChromeLabelOptions,
): StorefrontIntentChromeLabels {
  return pickStorefrontIntentChrome(getStorefrontChromeLabels(locale, options))
}

export function resolveStorefrontChromeLabels(
  locale?: AppLocale | string | null,
  chrome?: Partial<StorefrontChromeLabels>,
  options?: StorefrontChromeLabelOptions,
): StorefrontChromeLabels {
  return mergeStorefrontChromeLabels(chrome, getStorefrontChromeLabels(locale, options))
}
