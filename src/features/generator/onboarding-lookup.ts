import type { ParsedGoogleMapsInput } from './maps-url'
import type {
  LookupGoogleMapsBusinessOptions,
  PlaceCandidate,
  PlacesLookupErrorCode,
  PlacesLookupWarning,
} from './places-client'
import type { VerifiedBusinessProfile } from './places-mapper'
import type { AppLocale } from '@/lib/i18n/locales'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { checkRateLimit, resetRateLimitFallbackForTests } from '@/lib/rate-limit'
import { createRedisTtlCache } from '@/lib/redis'

import { MapsUrlError, parseGoogleMapsInput } from './maps-url'
import { lookupGoogleMapsBusiness } from './places-client'

import 'server-only'

export const ONBOARDING_LOOKUP_RATE_LIMIT_MAX = 15
export const ONBOARDING_LOOKUP_CACHE_TTL_MS = 15 * 60_000
const ONBOARDING_LOOKUP_CACHE_TTL_SECONDS = 900
type CachedLookupValue =
  | {
      movedFromPlaceId?: string
      profile: VerifiedBusinessProfile
      status: 'resolved'
      warnings: PlacesLookupWarning[]
    }
  | {
      candidates: PlaceCandidate[]
      status: 'candidates'
    }

export type OnboardingLookupResponse =
  | (CachedLookupValue & { cached: boolean })
  | {
      code: PlacesLookupErrorCode
      error: string
      fallbackToManual: true
      httpStatus: 400 | 404 | 429 | 502 | 504
      retryAfterSeconds?: number
      status: 'error'
    }
export interface ResolveOnboardingMapsLinkParams {
  locale?: AppLocale
  lookupOptions?: Omit<LookupGoogleMapsBusinessOptions, 'locale'>
  rateLimitIp?: string
  rawInput: string
  sessionId?: string | null
  userId?: string | null
}

function isCachedLookupValue(value: unknown): value is CachedLookupValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    (value.status === 'resolved' || value.status === 'candidates')
  )
}

const lookupCache = createRedisTtlCache<CachedLookupValue>({
  keyPrefix: 'onboarding:lookup:',
  maxFallbackEntries: 500,
  ttlSeconds: ONBOARDING_LOOKUP_CACHE_TTL_SECONDS,
  validate: isCachedLookupValue,
})

export function resetOnboardingLookupStateForTests(): void {
  lookupCache.clearFallback()
  resetRateLimitFallbackForTests()
}
function mapErrorCodeToHttpStatus(code: PlacesLookupErrorCode): 400 | 404 | 429 | 502 | 504 {
  switch (code) {
    case 'INVALID_INPUT':
    case 'UNSUPPORTED_HOST':
      return 400
    case 'NOT_FOUND':
      return 404
    case 'RATE_LIMITED':
      return 429
    case 'TIMEOUT':
      return 504
    case 'UPSTREAM_ERROR':
      return 502
  }
}
export async function resolveOnboardingMapsLink(
  params: ResolveOnboardingMapsLinkParams,
): Promise<OnboardingLookupResponse> {
  const locale = resolveSupportedLocale(params.locale)

  let parsed: ParsedGoogleMapsInput
  try {
    parsed = parseGoogleMapsInput(params.rawInput)
  } catch (error) {
    if (error instanceof MapsUrlError) {
      const code: PlacesLookupErrorCode =
        error.code === 'UNSUPPORTED_HOST' ? 'UNSUPPORTED_HOST' : 'INVALID_INPUT'
      return {
        code,
        error: error.message,
        fallbackToManual: true,
        httpStatus: 400,
        status: 'error',
      }
    }
    throw error
  }
  const rateLimitIdentifier = params.rateLimitIp || params.userId || '127.0.0.1'
  const scopeKey = params.sessionId || params.userId || rateLimitIdentifier
  const primaryCacheKey = `${scopeKey}:${locale}:${parsed.normalizedInput}`
  const hintPlaceId = parsed.kind === 'place_id' ? parsed.placeId : parsed.hints.placeId
  const placeCacheKey = hintPlaceId ? `${scopeKey}:${locale}:place:${hintPlaceId}` : null

  const cachedValue =
    (await lookupCache.get(primaryCacheKey)) ??
    (placeCacheKey ? await lookupCache.get(placeCacheKey) : null)

  if (cachedValue) {
    return {
      ...cachedValue,
      cached: true,
    }
  }

  const rateLimit = await checkRateLimit('onboardingLookup', rateLimitIdentifier)
  if (!rateLimit.success) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rateLimit.reset - Date.now()) / 1000))
    return {
      code: 'RATE_LIMITED',
      fallbackToManual: true,
      httpStatus: 429,
      retryAfterSeconds,
      status: 'error',
      error:
        'Too many Google Maps lookups. Please wait a minute or enter your business details manually.',
    }
  }

  const result = await lookupGoogleMapsBusiness(parsed.normalizedInput, {
    ...params.lookupOptions,
    locale,
  })

  if (result.status === 'resolved') {
    const value: CachedLookupValue = {
      profile: result.profile,
      status: 'resolved',
      warnings: result.warnings,
      ...(result.movedFromPlaceId ? { movedFromPlaceId: result.movedFromPlaceId } : {}),
    }
    await Promise.all([
      lookupCache.set(primaryCacheKey, value),
      lookupCache.set(`${scopeKey}:${locale}:place:${result.profile.googlePlaceId}`, value),
    ])
    return {
      ...value,
      cached: false,
    }
  }

  if (result.status === 'candidates') {
    const value: CachedLookupValue = {
      candidates: result.candidates,
      status: 'candidates',
    }
    await lookupCache.set(primaryCacheKey, value)
    return {
      ...value,
      cached: false,
    }
  }

  return {
    code: result.code,
    error: result.message,
    fallbackToManual: true,
    httpStatus: mapErrorCodeToHttpStatus(result.code),
    status: 'error',
  }
}
