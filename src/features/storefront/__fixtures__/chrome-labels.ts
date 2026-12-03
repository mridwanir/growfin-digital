import type { StorefrontChromeLabels, StorefrontIntentChromeLabels } from '../i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { createTranslator } from 'use-intl/core'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { mapStorefrontMessagesToChromeLabels, pickStorefrontIntentChrome } from '../i18n'

export interface TestStorefrontChromeLabelOptions {
  brandName?: string
  locale?: AppLocale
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

export function createTestStorefrontChromeLabels(
  localeOrOptions: AppLocale | TestStorefrontChromeLabelOptions = 'id',
  options?: Omit<TestStorefrontChromeLabelOptions, 'locale'>,
): StorefrontChromeLabels {
  const locale =
    typeof localeOrOptions === 'string' ? localeOrOptions : (localeOrOptions.locale ?? 'id')
  const resolvedOptions = typeof localeOrOptions === 'string' ? options : localeOrOptions
  const storefront = getTestMessagesForLocale(locale).storefront
  const chrome = mapStorefrontMessagesToChromeLabels(storefront)

  const tenantName =
    resolvedOptions?.tenantName?.trim() ||
    resolvedOptions?.brandName?.trim() ||
    chrome.expired.fallbackBusinessName

  const year = resolvedOptions?.year ?? resolveCurrentJakartaYear()
  const t = createTranslator({
    locale,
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

export function createTestStorefrontIntentChromeLabels(
  localeOrOptions: AppLocale | TestStorefrontChromeLabelOptions = 'id',
  options?: Omit<TestStorefrontChromeLabelOptions, 'locale'>,
): StorefrontIntentChromeLabels {
  return pickStorefrontIntentChrome(createTestStorefrontChromeLabels(localeOrOptions, options))
}
