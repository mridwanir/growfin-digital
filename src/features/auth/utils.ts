import type { AppLocale } from '@/lib/i18n/locales'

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

export type RegisterablePlan = 'starter' | 'growth' | 'scale'

const REGISTERABLE_PLANS: Record<RegisterablePlan, true> = {
  growth: true,
  scale: true,
  starter: true,
}

export function sanitizePlanHint(
  rawPlan: string | string[] | null | undefined,
): RegisterablePlan | null {
  const candidate = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (typeof candidate !== 'string') {
    return null
  }
  const normalized = candidate.trim().toLowerCase()
  return Object.hasOwn(REGISTERABLE_PLANS, normalized) ? (normalized as RegisterablePlan) : null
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
