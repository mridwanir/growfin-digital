import type { Redis } from '@upstash/redis'

import { Ratelimit } from '@upstash/ratelimit'
import { after, NextResponse } from 'next/server'

import { getRedisClient } from '@/lib/redis'

import 'server-only'

export const MAX_FALLBACK_ENTRIES = 10_000

const RATELIMIT_TIMEOUT_MS = 1_000

export type RateLimitPolicy =
  | 'analytics'
  | 'slugAvailability'
  | 'checkout'
  | 'checkoutVerify'
  | 'storage'
  | 'onboardingLookup'
  | 'generate'

export interface RateLimitResult {
  success: boolean
  limit: number
  remaining: number
  reset: number
  pending: Promise<unknown>
  reason?: 'timeout' | 'cacheBlock' | 'denyList' | 'fallback' | 'failOpen'
}

interface LocalFixedEntry {
  count: number
  resetAt: number
}

interface LocalSlidingEntry {
  timestamps: number[]
  resetAt: number
}

const ephemeralCaches = {
  analytics: new Map<string, number>(),
  slugAvailability: new Map<string, number>(),
}

const localFixedMaps = {
  analytics: new Map<string, LocalFixedEntry>(),
  slugAvailability: new Map<string, LocalFixedEntry>(),
}

const localSlidingMaps = {
  checkout: new Map<string, LocalSlidingEntry>(),
  checkoutVerify: new Map<string, LocalSlidingEntry>(),
  generate10m: new Map<string, LocalSlidingEntry>(),
  generate24h: new Map<string, LocalSlidingEntry>(),
  generateOutage: new Map<string, LocalSlidingEntry>(),
  onboardingLookup: new Map<string, LocalSlidingEntry>(),
  storage: new Map<string, LocalSlidingEntry>(),
}

interface LimiterBundle {
  analytics: Ratelimit
  slugAvailability: Ratelimit
  checkout: Ratelimit
  checkoutVerify: Ratelimit
  storage: Ratelimit
  onboardingLookup: Ratelimit
  generate10m: Ratelimit
  generate24h: Ratelimit
}

let limiterCache = new WeakMap<Redis, LimiterBundle>()

function getLimiterBundle(redis: Redis): LimiterBundle {
  const existing = limiterCache.get(redis)
  if (existing) return existing

  const bundle: LimiterBundle = {
    analytics: new Ratelimit({
      ephemeralCache: ephemeralCaches.analytics,
      limiter: Ratelimit.fixedWindow(60, '60 s'),
      prefix: 'ratelimit:analytics',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
    checkout: new Ratelimit({
      ephemeralCache: false,
      limiter: Ratelimit.slidingWindow(10, '60 s'),
      prefix: 'ratelimit:checkout',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
    checkoutVerify: new Ratelimit({
      ephemeralCache: false,
      limiter: Ratelimit.slidingWindow(30, '60 s'),
      prefix: 'ratelimit:checkout-verify',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
    generate10m: new Ratelimit({
      ephemeralCache: false,
      limiter: Ratelimit.slidingWindow(5, '10 m'),
      prefix: 'ratelimit:generate:10m',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
    generate24h: new Ratelimit({
      ephemeralCache: false,
      limiter: Ratelimit.slidingWindow(20, '24 h'),
      prefix: 'ratelimit:generate:24h',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
    onboardingLookup: new Ratelimit({
      ephemeralCache: false,
      limiter: Ratelimit.slidingWindow(15, '60 s'),
      prefix: 'ratelimit:onboarding-lookup',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
    slugAvailability: new Ratelimit({
      ephemeralCache: ephemeralCaches.slugAvailability,
      limiter: Ratelimit.fixedWindow(60, '60 s'),
      prefix: 'ratelimit:slug-availability',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
    storage: new Ratelimit({
      ephemeralCache: false,
      limiter: Ratelimit.slidingWindow(30, '60 s'),
      prefix: 'ratelimit:storage',
      redis,
      timeout: RATELIMIT_TIMEOUT_MS,
    }),
  }

  limiterCache.set(redis, bundle)
  return bundle
}

function pruneAndBoundMap<T extends { resetAt: number }>(
  map: Map<string, T>,
  incomingKey: string,
  now: number,
): void {
  if (map.has(incomingKey) || map.size < MAX_FALLBACK_ENTRIES) {
    return
  }

  for (const [key, entry] of map) {
    if (entry.resetAt <= now) {
      map.delete(key)
    }
  }

  while (map.size >= MAX_FALLBACK_ENTRIES) {
    const oldestKey = map.keys().next().value
    if (oldestKey === undefined) break
    map.delete(oldestKey)
  }
}

function checkLocalFixedWindow(
  map: Map<string, LocalFixedEntry>,
  identifier: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now()
  pruneAndBoundMap(map, identifier, now)

  const existing = map.get(identifier)
  if (!existing || now >= existing.resetAt) {
    const resetAt = now + windowMs
    map.delete(identifier)
    map.set(identifier, { count: 1, resetAt })
    return {
      limit,
      pending: Promise.resolve(),
      reason: 'fallback',
      remaining: Math.max(0, limit - 1),
      reset: resetAt,
      success: true,
    }
  }

  if (existing.count >= limit) {
    return {
      limit,
      pending: Promise.resolve(),
      reason: 'fallback',
      remaining: 0,
      reset: existing.resetAt,
      success: false,
    }
  }

  const nextCount = existing.count + 1
  map.delete(identifier)
  map.set(identifier, { count: nextCount, resetAt: existing.resetAt })
  return {
    limit,
    pending: Promise.resolve(),
    reason: 'fallback',
    remaining: Math.max(0, limit - nextCount),
    reset: existing.resetAt,
    success: true,
  }
}

function evaluateSlidingWindow(
  map: Map<string, LocalSlidingEntry>,
  identifier: string,
  limit: number,
  windowMs: number,
  now: number,
): { allowed: boolean; resetAt: number; timestamps: number[] } {
  const cutoff = now - windowMs
  const existing = map.get(identifier)
  const active = existing ? existing.timestamps.filter(ts => ts > cutoff) : []

  if (active.length >= limit) {
    const resetAt = (active[0] ?? now) + windowMs
    map.delete(identifier)
    map.set(identifier, { resetAt, timestamps: active })
    return { allowed: false, resetAt, timestamps: active }
  }

  const resetAt = (active[0] ?? now) + windowMs
  return { allowed: true, resetAt, timestamps: active }
}

function checkLocalSlidingWindow(
  map: Map<string, LocalSlidingEntry>,
  identifier: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now()
  pruneAndBoundMap(map, identifier, now)

  const evaluation = evaluateSlidingWindow(map, identifier, limit, windowMs, now)
  if (!evaluation.allowed) {
    return {
      limit,
      pending: Promise.resolve(),
      reason: 'fallback',
      remaining: 0,
      reset: evaluation.resetAt,
      success: false,
    }
  }

  const nextTimestamps = [...evaluation.timestamps, now]
  const resetAt = nextTimestamps[0] + windowMs
  map.delete(identifier)
  map.set(identifier, { resetAt, timestamps: nextTimestamps })

  return {
    limit,
    pending: Promise.resolve(),
    reason: 'fallback',
    remaining: Math.max(0, limit - nextTimestamps.length),
    reset: resetAt,
    success: true,
  }
}

function checkLocalGenerateDualWindow(identifier: string): RateLimitResult {
  const now = Date.now()
  const window10m = 10 * 60_000
  const window24h = 24 * 60 * 60_000

  pruneAndBoundMap(localSlidingMaps.generate10m, identifier, now)
  pruneAndBoundMap(localSlidingMaps.generate24h, identifier, now)

  const eval10m = evaluateSlidingWindow(localSlidingMaps.generate10m, identifier, 5, window10m, now)
  const eval24h = evaluateSlidingWindow(
    localSlidingMaps.generate24h,
    identifier,
    20,
    window24h,
    now,
  )

  if (!eval10m.allowed || !eval24h.allowed) {
    const blockingReset =
      !eval10m.allowed && !eval24h.allowed
        ? Math.max(eval10m.resetAt, eval24h.resetAt)
        : !eval10m.allowed
          ? eval10m.resetAt
          : eval24h.resetAt

    return {
      limit: !eval10m.allowed ? 5 : 20,
      pending: Promise.resolve(),
      reason: 'fallback',
      remaining: 0,
      reset: blockingReset,
      success: false,
    }
  }

  const next10m = [...eval10m.timestamps, now]
  const next24h = [...eval24h.timestamps, now]
  localSlidingMaps.generate10m.delete(identifier)
  localSlidingMaps.generate10m.set(identifier, {
    resetAt: next10m[0] + window10m,
    timestamps: next10m,
  })
  localSlidingMaps.generate24h.delete(identifier)
  localSlidingMaps.generate24h.set(identifier, {
    resetAt: next24h[0] + window24h,
    timestamps: next24h,
  })

  return {
    limit: 5,
    pending: Promise.resolve(),
    reason: 'fallback',
    remaining: Math.min(5 - next10m.length, 20 - next24h.length),
    reset: next10m[0] + window10m,
    success: true,
  }
}

function checkLocalFallback(policy: RateLimitPolicy, identifier: string): RateLimitResult {
  switch (policy) {
    case 'analytics':
      return checkLocalFixedWindow(localFixedMaps.analytics, identifier, 60, 60_000)
    case 'slugAvailability':
      return checkLocalFixedWindow(localFixedMaps.slugAvailability, identifier, 60, 60_000)
    case 'checkout':
      return checkLocalSlidingWindow(localSlidingMaps.checkout, identifier, 10, 60_000)
    case 'checkoutVerify':
      return checkLocalSlidingWindow(localSlidingMaps.checkoutVerify, identifier, 30, 60_000)
    case 'storage':
      return checkLocalSlidingWindow(localSlidingMaps.storage, identifier, 30, 60_000)
    case 'onboardingLookup':
      return checkLocalSlidingWindow(localSlidingMaps.onboardingLookup, identifier, 15, 60_000)
    case 'generate':
      return checkLocalGenerateDualWindow(identifier)
  }
}

function handleRedisOutage(policy: RateLimitPolicy, identifier: string): RateLimitResult {
  if (policy === 'generate') {
    return checkLocalSlidingWindow(localSlidingMaps.generateOutage, identifier, 2, 60_000)
  }
  if (policy === 'onboardingLookup') {
    return checkLocalSlidingWindow(localSlidingMaps.onboardingLookup, identifier, 15, 60_000)
  }
  return {
    limit: 0,
    pending: Promise.resolve(),
    reason: 'failOpen',
    remaining: 0,
    reset: 0,
    success: true,
  }
}

async function checkGenerateWithRedis(
  bundle: LimiterBundle,
  identifier: string,
): Promise<RateLimitResult> {
  try {
    const [res10m, res24h] = await Promise.all([
      bundle.generate10m.limit(identifier),
      bundle.generate24h.limit(identifier),
    ])

    const pending = Promise.all([res10m.pending, res24h.pending])
    scheduleBackgroundTask(pending)

    if (res10m.reason === 'timeout' || res24h.reason === 'timeout') {
      return handleRedisOutage('generate', identifier)
    }

    if (!res10m.success || !res24h.success) {
      const blockingReset =
        !res10m.success && !res24h.success
          ? Math.max(res10m.reset, res24h.reset)
          : !res10m.success
            ? res10m.reset
            : res24h.reset

      return {
        limit: !res10m.success ? res10m.limit : res24h.limit,
        pending,
        reason: !res10m.success ? res10m.reason : res24h.reason,
        remaining: 0,
        reset: blockingReset,
        success: false,
      }
    }

    return {
      limit: res10m.limit,
      pending,
      remaining: Math.min(res10m.remaining, res24h.remaining),
      reset: res10m.reset,
      success: true,
    }
  } catch {
    return handleRedisOutage('generate', identifier)
  }
}

export function scheduleBackgroundTask(task: Promise<unknown>): void {
  const safeTask = task.catch(() => {})
  try {
    after(() => safeTask)
  } catch {
    // No Next.js request context (for example direct Route Handler invocation in tests).
  }
}

export async function checkRateLimit(
  policy: RateLimitPolicy,
  identifier: string,
): Promise<RateLimitResult> {
  const redis = getRedisClient()
  if (!redis) {
    return checkLocalFallback(policy, identifier)
  }

  const bundle = getLimiterBundle(redis)
  if (policy === 'generate') {
    return checkGenerateWithRedis(bundle, identifier)
  }

  try {
    const response = await bundle[policy].limit(identifier)
    scheduleBackgroundTask(response.pending)

    if (response.reason === 'timeout') {
      return handleRedisOutage(policy, identifier)
    }

    return {
      limit: response.limit,
      pending: response.pending,
      reason: response.reason,
      remaining: response.remaining,
      reset: response.reset,
      success: response.success,
    }
  } catch {
    return handleRedisOutage(policy, identifier)
  }
}

export function createRateLimitResponse(
  result: Pick<RateLimitResult, 'limit' | 'remaining' | 'reset'>,
): NextResponse {
  const retryAfterSeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
  return NextResponse.json(
    { error: 'Too Many Requests' },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
        'X-RateLimit-Limit': String(result.limit),
        'X-RateLimit-Remaining': String(result.remaining),
        'X-RateLimit-Reset': String(Math.ceil(result.reset / 1000)),
      },
    },
  )
}

export function resetRateLimitFallbackForTests(): void {
  for (const map of Object.values(ephemeralCaches)) {
    map.clear()
  }
  for (const map of Object.values(localFixedMaps)) {
    map.clear()
  }
  for (const map of Object.values(localSlidingMaps)) {
    map.clear()
  }
  limiterCache = new WeakMap<Redis, LimiterBundle>()
}
