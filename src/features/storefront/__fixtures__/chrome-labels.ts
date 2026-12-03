import type { StorefrontChromeLabels, StorefrontIntentChromeLabels } from '../i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { createTranslator } from 'use-intl/core'

import enStorefront from '@/lib/i18n/messages/en/storefront.json'
import idStorefront from '@/lib/i18n/messages/id/storefront.json'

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
  const storefront = locale === 'en' ? enStorefront : idStorefront
  const chrome = mapStorefrontMessagesToChromeLabels(storefront)

  const tenantName = resolvedOptions?.tenantName?.trim() || resolvedOptions?.brandName?.trim()
  if (!tenantName) {
    return chrome
  }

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
