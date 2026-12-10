import type { SelfServeSubscriptionTier } from '@/features/billing'
import type { AppLocale } from '@/lib/i18n/locales'

import { isSelfServeTier } from '@/features/billing'

export function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function deriveUserNameFromEmail(email: string): string {
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  const rawLocalPart = atIndex >= 0 ? trimmed.slice(0, atIndex) : trimmed
  const cleaned = rawLocalPart.replace(/\s+/g, ' ').trim()
  return cleaned || 'Merchant'
}

/**
 * A plan hint (`?plan=`) is any plan that can be bought in self-serve checkout.
 */
export type RegisterablePlan = SelfServeSubscriptionTier

export function sanitizePlanHint(
  rawPlan: string | string[] | null | undefined,
): RegisterablePlan | null {
  const candidate = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (typeof candidate !== 'string') {
    return null
  }
  const normalized = candidate.trim().toLowerCase()
  return isSelfServeTier(normalized) ? normalized : null
}

export function getLegalRoutesForLocale(locale: AppLocale): {
  privacyHref: string
  termsHref: string
} {
  if (locale === 'en') {
    return {
      privacyHref: '/en/privacy',
      termsHref: '/en/terms',
    }
  }
  return {
    privacyHref: '/privacy',
    termsHref: '/terms',
  }
}

export function getSupportRouteForLocale(locale: AppLocale): string {
  return locale === 'en' ? '/en/help' : '/help'
}
