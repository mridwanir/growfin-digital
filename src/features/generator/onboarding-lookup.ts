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

import { MapsUrlError, parseGoogleMapsInput } from './maps-url'
import { lookupGoogleMapsBusiness } from './places-client'

import 'server-only'

export const ONBOARDING_LOOKUP_RATE_LIMIT_MAX = 15
export const ONBOARDING_LOOKUP_RATE_LIMIT_WINDOW_MS = 60_000
export const ONBOARDING_LOOKUP_CACHE_TTL_MS = 15 * 60_000
const ONBOARDING_LOOKUP_CACHE_MAX_ENTRIES = 500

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
      status: 'error'
    }

export interface ResolveOnboardingMapsLinkParams {
  locale?: AppLocale
  lookupOptions?: Omit<LookupGoogleMapsBusinessOptions, 'locale'>
  rawInput: string
  sessionId?: string | null
  userId: string
}

const lookupCache = new Map<string, CachedLookupEntry>()
const userRequestTimestamps = new Map<string, number[]>()

export function resetOnboardingLookupStateForTests(): void {
  lookupCache.clear()
  userRequestTimestamps.clear()
}

function getCachedEntry(key: string, now: number): CachedLookupValue | null {
  const entry = lookupCache.get(key)
  if (!entry) {
    return null
  }
  if (entry.expiresAt <= now) {
    lookupCache.delete(key)
    return null
  }
  return entry.value
}

function setCachedEntry(key: string, value: CachedLookupValue, now: number): void {
  if (lookupCache.has(key)) {
    lookupCache.delete(key)
  } else if (lookupCache.size >= ONBOARDING_LOOKUP_CACHE_MAX_ENTRIES) {
    const oldestKey = lookupCache.keys().next().value
    if (oldestKey !== undefined) {
      lookupCache.delete(oldestKey)
    }
  }

  lookupCache.set(key, {
    expiresAt: now + ONBOARDING_LOOKUP_CACHE_TTL_MS,
    value,
  })
}

function consumeUserRateLimit(userId: string, now: number): boolean {
  const cutoff = now - ONBOARDING_LOOKUP_RATE_LIMIT_WINDOW_MS
  const existing = userRequestTimestamps.get(userId) ?? []
  const recent = existing.filter(timestamp => timestamp > cutoff)

  if (recent.length >= ONBOARDING_LOOKUP_RATE_LIMIT_MAX) {
    userRequestTimestamps.set(userId, recent)
    return false
  }

  recent.push(now)
  userRequestTimestamps.set(userId, recent)
  return true
}

function mapErrorCodeToHttpStatus(code: PlacesLookupErrorCode): 400 | 404 | 429 | 502 | 504 {
  switch (code) {
    case 'INVALID_INPUT':
    case 'UNSUPPORTED_HOST':
    case 'SSRF_BLOCKED':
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

  const now = Date.now()
  const scopeKey = params.sessionId ?? params.userId
  const primaryCacheKey = `${scopeKey}:${locale}:${parsed.normalizedInput}`
  const hintPlaceId = parsed.kind === 'place_id' ? parsed.placeId : parsed.hints.placeId
  const placeCacheKey = hintPlaceId ? `${scopeKey}:${locale}:place:${hintPlaceId}` : null

  const cachedValue =
    getCachedEntry(primaryCacheKey, now) ??
    (placeCacheKey ? getCachedEntry(placeCacheKey, now) : null)

  if (cachedValue) {
    return {
      ...cachedValue,
      cached: true,
    }
  }

  if (!consumeUserRateLimit(params.userId, now)) {
    return {
      code: 'RATE_LIMITED',
      fallbackToManual: true,
      httpStatus: 429,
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
    const resolvedAt = Date.now()
    setCachedEntry(primaryCacheKey, value, resolvedAt)
    setCachedEntry(`${scopeKey}:${locale}:place:${result.profile.googlePlaceId}`, value, resolvedAt)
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
    setCachedEntry(primaryCacheKey, value, Date.now())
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
