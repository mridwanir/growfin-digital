import type { AppLocale } from './locales'

import { createFormatter } from 'next-intl'

const JAKARTA_TIME_ZONE = 'Asia/Jakarta' as const

/**
 * Formats an integer IDR amount using uniform dot-separated grouping (`Rp 299.000`) across both
 * `id` and `en` locales.
 */
export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) {
    return 'Rp 0'
  }
  const rounded = Math.round(amount)
  const isNegative = rounded < 0
  const formatted = Math.abs(rounded).toLocaleString('id-ID')
  return isNegative ? `-Rp ${formatted}` : `Rp ${formatted}`
}

/**
 * Creates a non-React `use-intl/core` formatter bound to `Asia/Jakarta` (`WIB`).
 */
export function createLocaleFormatter(locale: AppLocale) {
  return createFormatter({
    locale,
    timeZone: JAKARTA_TIME_ZONE,
  })
}

export function formatWibDateTime(dateValue: Date | string | number, locale: AppLocale): string {
  const date =
    typeof dateValue === 'string' || typeof dateValue === 'number' ? new Date(dateValue) : dateValue
  const formatter = createLocaleFormatter(locale)
  const datePart = formatter.dateTime(date, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const timePart = formatter.dateTime(date, {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart}, ${timePart} WIB`
}
