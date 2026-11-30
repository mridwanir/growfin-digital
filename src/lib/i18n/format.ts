import type { AppLocale } from './locales'

import { createFormatter } from 'use-intl/core'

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
