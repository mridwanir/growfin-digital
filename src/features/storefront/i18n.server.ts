import type { StorefrontChromeLabels, StorefrontIntentChromeLabels } from './i18n'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { createTranslator } from 'next-intl'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'
import { resolveIndonesianTimeZone } from '@/lib/i18n/timezone'

import { mapStorefrontMessagesToChromeLabels, pickStorefrontIntentChrome } from './i18n'

import 'server-only'

export interface StorefrontChromeLabelOptions {
  brandName?: string
  tenantName?: string
  timeZone?: IndonesianTimeZone | string | null
  year?: number
}

function resolveCurrentYearInTimeZone(timeZone: IndonesianTimeZone): number {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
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

  const tenantName =
    options?.tenantName?.trim() || options?.brandName?.trim() || chrome.expired.fallbackBusinessName
  const resolvedTimeZone = resolveIndonesianTimeZone(options?.timeZone)
  const year = options?.year ?? resolveCurrentYearInTimeZone(resolvedTimeZone)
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
    operatingHours: {
      ...chrome.operatingHours,
      timezoneLabel:
        chrome.operatingHours.timezoneLabels?.[resolvedTimeZone] ??
        chrome.operatingHours.timezoneLabel,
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

function mergeChromeLabels(
  baseChrome: StorefrontChromeLabels,
  chrome?: Partial<StorefrontChromeLabels>,
): StorefrontChromeLabels {
  if (!chrome) {
    return baseChrome
  }

  return {
    ...baseChrome,
    ...chrome,
    catalog: { ...baseChrome.catalog, ...chrome.catalog },
    customization: { ...baseChrome.customization, ...chrome.customization },
    expired: { ...baseChrome.expired, ...chrome.expired },
    featuredCategories: { ...baseChrome.featuredCategories, ...chrome.featuredCategories },
    gallery: { ...baseChrome.gallery, ...chrome.gallery },
    headerNav: { ...baseChrome.headerNav, ...chrome.headerNav },
    hero: { ...baseChrome.hero, ...chrome.hero },
    intake: { ...baseChrome.intake, ...chrome.intake },
    mobileCartBar: { ...baseChrome.mobileCartBar, ...chrome.mobileCartBar },
    reviews: { ...baseChrome.reviews, ...chrome.reviews },
    story: { ...baseChrome.story, ...chrome.story },
    validation: { ...baseChrome.validation, ...chrome.validation },
    watermark: { ...baseChrome.watermark, ...chrome.watermark },
    whatsappButton: { ...baseChrome.whatsappButton, ...chrome.whatsappButton },
    cart: {
      ...baseChrome.cart,
      ...chrome.cart,
      modes: { ...baseChrome.cart.modes, ...chrome.cart?.modes },
    },
    floatingSafetyTrigger: {
      ...baseChrome.floatingSafetyTrigger,
      ...chrome.floatingSafetyTrigger,
    },
    footer: {
      ...baseChrome.footer,
      ...chrome.footer,
      navigation: { ...baseChrome.footer.navigation, ...chrome.footer?.navigation },
    },
    intents: {
      appointment_booking: {
        ...baseChrome.intents.appointment_booking,
        ...chrome.intents?.appointment_booking,
      },
      direct_order: {
        ...baseChrome.intents.direct_order,
        ...chrome.intents?.direct_order,
      },
      inquiry_quote: {
        ...baseChrome.intents.inquiry_quote,
        ...chrome.intents?.inquiry_quote,
      },
      reservation: {
        ...baseChrome.intents.reservation,
        ...chrome.intents?.reservation,
      },
    },
    operatingHours: {
      ...baseChrome.operatingHours,
      ...chrome.operatingHours,
      weekdays: chrome.operatingHours?.weekdays ?? baseChrome.operatingHours.weekdays,
      timezoneLabels:
        chrome.operatingHours?.timezoneLabels ?? baseChrome.operatingHours.timezoneLabels,
    },
    whatsapp: {
      ...baseChrome.whatsapp,
      ...chrome.whatsapp,
      modes: { ...baseChrome.whatsapp.modes, ...chrome.whatsapp?.modes },
    },
    whatsappIntents: {
      appointment_booking: {
        ...baseChrome.whatsappIntents.appointment_booking,
        ...chrome.whatsappIntents?.appointment_booking,
      },
      inquiry_quote: {
        ...baseChrome.whatsappIntents.inquiry_quote,
        ...chrome.whatsappIntents?.inquiry_quote,
      },
      reservation: {
        ...baseChrome.whatsappIntents.reservation,
        ...chrome.whatsappIntents?.reservation,
      },
    },
  }
}

export function resolveStorefrontChromeLabels(
  locale?: AppLocale | string | null,
  chrome?: Partial<StorefrontChromeLabels>,
  options?: StorefrontChromeLabelOptions,
): StorefrontChromeLabels {
  return mergeChromeLabels(getStorefrontChromeLabels(locale, options), chrome)
}
