export const SUPPORTED_LOCALES = ['id', 'en'] as const

export const DEFAULT_LOCALE = 'id' as const

export type AppLocale = (typeof SUPPORTED_LOCALES)[number]

export const NEXT_LOCALE_COOKIE = 'NEXT_LOCALE'

export function isSupportedLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && SUPPORTED_LOCALES.includes(value as AppLocale)
}

export function resolveSupportedLocale(value: unknown): AppLocale {
  return isSupportedLocale(value) ? value : DEFAULT_LOCALE
}

export function resolveTenantLocale(
  tenant?: { defaultLocale?: unknown } | null,
  explicitLocale?: AppLocale,
): AppLocale {
  if (explicitLocale) {
    return resolveSupportedLocale(explicitLocale)
  }
  return resolveSupportedLocale(tenant?.defaultLocale)
}

export function toOpenGraphLocale(locale: AppLocale): 'id_ID' | 'en_US' {
  return locale === 'en' ? 'en_US' : 'id_ID'
}

export function toIntlLocale(locale: AppLocale): 'id-ID' | 'en-US' {
  return locale === 'en' ? 'en-US' : 'id-ID'
}

export function persistLocaleCookie(nextLocale: AppLocale): void {
  document.cookie = `${NEXT_LOCALE_COOKIE}=${nextLocale}; Path=/; Max-Age=31536000; SameSite=Lax`
}
