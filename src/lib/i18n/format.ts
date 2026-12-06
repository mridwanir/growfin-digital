import type { AppLocale } from './locales'
import type { IndonesianTimeZone } from './timezone'

import { createFormatter } from 'use-intl/core'

import { DEFAULT_TIME_ZONE, resolveIndonesianTimeZone } from './timezone'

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
 * Creates a non-React `use-intl/core` formatter bound to the active Indonesian `Tenant Timezone`
 * (`Asia/Jakarta` default).
 */
export function createLocaleFormatter(
  locale: AppLocale,
  timeZone: IndonesianTimeZone | string | null = DEFAULT_TIME_ZONE,
) {
  return createFormatter({
    locale,
    timeZone: resolveIndonesianTimeZone(timeZone),
  })
}
