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
import { getRedisClient } from '@/lib/redis'

import { MapsUrlError, parseGoogleMapsInput } from './maps-url'
import { lookupGoogleMapsBusiness } from './places-client'

import 'server-only'

export const ONBOARDING_LOOKUP_RATE_LIMIT_MAX = 15
export const ONBOARDING_LOOKUP_CACHE_TTL_MS = 15 * 60_000
const ONBOARDING_LOOKUP_CACHE_TTL_SECONDS = 900
const FALLBACK_LOOKUP_CACHE_MAX_ENTRIES = 500
const LOOKUP_CACHE_KEY_PREFIX = 'onboarding:lookup:'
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

interface CachedLookupEntry {
  expiresAt: number
  value: CachedLookupValue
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
  rawInput: string
  sessionId?: string | null
  userId: string
}

const fallbackLookupCache = new Map<string, CachedLookupEntry>()

export function resetOnboardingLookupStateForTests(): void {
  fallbackLookupCache.clear()
  resetRateLimitFallbackForTests()
}

function isCachedLookupValue(value: unknown): value is CachedLookupValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    (value.status === 'resolved' || value.status === 'candidates')
  )
}

async function readLookupCache(key: string): Promise<CachedLookupValue | null> {
  const redis = getRedisClient()
  if (redis) {
    try {
      const cached = await redis.get<unknown>(`${LOOKUP_CACHE_KEY_PREFIX}${key}`)
      if (isCachedLookupValue(cached)) {
        return cached
      }
      return null
    } catch {
      // Degrade cleanly to per-isolate fallback cache on Redis outage
    }
  }

  const now = Date.now()
  const entry = fallbackLookupCache.get(key)
  if (!entry) {
    return null
  }
  if (entry.expiresAt <= now) {
    fallbackLookupCache.delete(key)
    return null
  }
  return entry.value
}

async function writeLookupCache(key: string, value: CachedLookupValue): Promise<void> {
  const redis = getRedisClient()
  if (redis) {
    try {
      await redis.set(`${LOOKUP_CACHE_KEY_PREFIX}${key}`, value, {
        ex: ONBOARDING_LOOKUP_CACHE_TTL_SECONDS,
      })
      return
    } catch {
      // Degrade cleanly to per-isolate fallback cache on Redis outage
    }
  }

  const now = Date.now()
  if (fallbackLookupCache.has(key)) {
    fallbackLookupCache.delete(key)
  } else if (fallbackLookupCache.size >= FALLBACK_LOOKUP_CACHE_MAX_ENTRIES) {
    const oldestKey = fallbackLookupCache.keys().next().value
    if (oldestKey !== undefined) {
      fallbackLookupCache.delete(oldestKey)
    }
  }

  fallbackLookupCache.set(key, {
    expiresAt: now + ONBOARDING_LOOKUP_CACHE_TTL_MS,
    value,
  })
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
  const scopeKey = params.sessionId ?? params.userId
  const primaryCacheKey = `${scopeKey}:${locale}:${parsed.normalizedInput}`
  const hintPlaceId = parsed.kind === 'place_id' ? parsed.placeId : parsed.hints.placeId
  const placeCacheKey = hintPlaceId ? `${scopeKey}:${locale}:place:${hintPlaceId}` : null

  const cachedValue =
    (await readLookupCache(primaryCacheKey)) ??
    (placeCacheKey ? await readLookupCache(placeCacheKey) : null)

  if (cachedValue) {
    return {
      ...cachedValue,
      cached: true,
    }
  }

  const rateLimit = await checkRateLimit('onboardingLookup', params.userId)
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
      writeLookupCache(primaryCacheKey, value),
      writeLookupCache(`${scopeKey}:${locale}:place:${result.profile.googlePlaceId}`, value),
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
    await writeLookupCache(primaryCacheKey, value)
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
