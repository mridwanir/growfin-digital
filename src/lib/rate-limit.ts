import type { Redis } from '@upstash/redis'

import type { BoundedCounterEntry } from '@/lib/bounded-map'

import { Ratelimit } from '@upstash/ratelimit'
import { after, NextResponse } from 'next/server'

import {
  BoundedExpirationMap,
  consumeBoundedFixedWindow,
  DEFAULT_MAX_BOUNDED_ENTRIES,
  pruneAndBoundExpiringMap,
  setBoundedExpiringEntry,
} from '@/lib/bounded-map'
import { getRedisClient } from '@/lib/redis'

import 'server-only'

export const MAX_FALLBACK_ENTRIES = DEFAULT_MAX_BOUNDED_ENTRIES

const RATELIMIT_TIMEOUT_MS = 1_000

export type RateLimitPolicy =
  | 'analytics'
  | 'slugAvailability'
  | 'checkout'
  | 'checkoutVerify'
  | 'storage'
  | 'onboardingLookup'
  | 'generate'

type SingleRateLimitPolicy = Exclude<RateLimitPolicy, 'generate'>

export interface RateLimitResult {
  success: boolean
  limit: number
  remaining: number
  reset: number
  pending: Promise<unknown>
  reason?: 'timeout' | 'cacheBlock' | 'denyList' | 'fallback' | 'failOpen'
}

interface LocalSlidingEntry {
  timestamps: number[]
  resetAt: number
}

interface SinglePolicyDescriptor {
  algorithm: 'fixed' | 'sliding'
  limit: number
  outageBehavior: 'failOpen' | 'fallback'
  prefix: string
  useEphemeralCache: boolean
  window: `${number} ${'s' | 'm' | 'h'}`
  windowMs: number
}

const SINGLE_POLICY_DESCRIPTORS: Record<SingleRateLimitPolicy, SinglePolicyDescriptor> = {
  analytics: {
    algorithm: 'fixed',
    limit: 60,
    outageBehavior: 'failOpen',
    prefix: 'ratelimit:analytics',
    useEphemeralCache: true,
    window: '60 s',
    windowMs: 60_000,
  },
  checkout: {
    algorithm: 'sliding',
    limit: 10,
    outageBehavior: 'failOpen',
    prefix: 'ratelimit:checkout',
    useEphemeralCache: false,
    window: '60 s',
    windowMs: 60_000,
  },
  checkoutVerify: {
    algorithm: 'sliding',
    limit: 30,
    outageBehavior: 'failOpen',
    prefix: 'ratelimit:checkout-verify',
    useEphemeralCache: false,
    window: '60 s',
    windowMs: 60_000,
  },
  onboardingLookup: {
    algorithm: 'sliding',
    limit: 15,
    outageBehavior: 'fallback',
    prefix: 'ratelimit:onboarding-lookup',
    useEphemeralCache: false,
    window: '60 s',
    windowMs: 60_000,
  },
  slugAvailability: {
    algorithm: 'sliding',
    limit: 60,
    outageBehavior: 'fallback',
    prefix: 'ratelimit:slug-availability',
    useEphemeralCache: true,
    window: '60 s',
    windowMs: 60_000,
  },
  storage: {
    algorithm: 'sliding',
    limit: 30,
    outageBehavior: 'failOpen',
    prefix: 'ratelimit:storage',
    useEphemeralCache: false,
    window: '60 s',
    windowMs: 60_000,
  },
}

const GENERATE_POLICY_DESCRIPTOR = {
  outage: {
    limit: 2,
    windowMs: 60_000,
  },
  window10m: {
    limit: 5,
    prefix: 'ratelimit:generate:10m',
    window: '10 m' as const,
    windowMs: 10 * 60_000,
  },
  window24h: {
    limit: 20,
    prefix: 'ratelimit:generate:24h',
    window: '24 h' as const,
    windowMs: 24 * 60 * 60_000,
  },
}

type SinglePolicyState =
  | {
      algorithm: 'fixed'
      descriptor: SinglePolicyDescriptor
      ephemeralCache: BoundedExpirationMap | false
      map: Map<string, BoundedCounterEntry>
    }
  | {
      algorithm: 'sliding'
      descriptor: SinglePolicyDescriptor
      ephemeralCache: BoundedExpirationMap | false
      map: Map<string, LocalSlidingEntry>
    }

function createSinglePolicyState(descriptor: SinglePolicyDescriptor): SinglePolicyState {
  const ephemeralCache = descriptor.useEphemeralCache
    ? new BoundedExpirationMap(MAX_FALLBACK_ENTRIES)
    : false

  if (descriptor.algorithm === 'fixed') {
    return {
      algorithm: 'fixed',
      descriptor,
      ephemeralCache,
      map: new Map<string, BoundedCounterEntry>(),
    }
  }
  return {
    algorithm: 'sliding',
    descriptor,
    ephemeralCache,
    map: new Map<string, LocalSlidingEntry>(),
  }
}

const singlePolicyStates: Record<SingleRateLimitPolicy, SinglePolicyState> = {
  analytics: createSinglePolicyState(SINGLE_POLICY_DESCRIPTORS.analytics),
  checkout: createSinglePolicyState(SINGLE_POLICY_DESCRIPTORS.checkout),
  checkoutVerify: createSinglePolicyState(SINGLE_POLICY_DESCRIPTORS.checkoutVerify),
  onboardingLookup: createSinglePolicyState(SINGLE_POLICY_DESCRIPTORS.onboardingLookup),
  slugAvailability: createSinglePolicyState(SINGLE_POLICY_DESCRIPTORS.slugAvailability),
  storage: createSinglePolicyState(SINGLE_POLICY_DESCRIPTORS.storage),
}

const generateLocalMaps = {
  outage: new Map<string, LocalSlidingEntry>(),
  window10m: new Map<string, LocalSlidingEntry>(),
  window24h: new Map<string, LocalSlidingEntry>(),
}

interface LimiterBundle {
  generate10m: Ratelimit
  generate24h: Ratelimit
  single: Record<SingleRateLimitPolicy, Ratelimit>
}

let limiterCache = new WeakMap<Redis, LimiterBundle>()

function createRatelimitInstance(
  redis: Redis,
  config: Pick<SinglePolicyDescriptor, 'algorithm' | 'limit' | 'prefix' | 'window'>,
  ephemeralCache: BoundedExpirationMap | false,
): Ratelimit {
  return new Ratelimit({
    ephemeralCache,
    prefix: config.prefix,
    redis,
    timeout: RATELIMIT_TIMEOUT_MS,
    limiter:
      config.algorithm === 'fixed'
        ? Ratelimit.fixedWindow(config.limit, config.window)
        : Ratelimit.slidingWindow(config.limit, config.window),
  })
}

function getLimiterBundle(redis: Redis): LimiterBundle {
  const existing = limiterCache.get(redis)
  if (existing) return existing

  const bundle: LimiterBundle = {
    generate10m: createRatelimitInstance(
      redis,
      { algorithm: 'sliding', ...GENERATE_POLICY_DESCRIPTOR.window10m },
      false,
    ),
    generate24h: createRatelimitInstance(
      redis,
      { algorithm: 'sliding', ...GENERATE_POLICY_DESCRIPTOR.window24h },
      false,
    ),
    single: {
      analytics: createRatelimitInstance(
        redis,
        singlePolicyStates.analytics.descriptor,
        singlePolicyStates.analytics.ephemeralCache,
      ),
      checkout: createRatelimitInstance(
        redis,
        singlePolicyStates.checkout.descriptor,
        singlePolicyStates.checkout.ephemeralCache,
      ),
      checkoutVerify: createRatelimitInstance(
        redis,
        singlePolicyStates.checkoutVerify.descriptor,
        singlePolicyStates.checkoutVerify.ephemeralCache,
      ),
      onboardingLookup: createRatelimitInstance(
        redis,
        singlePolicyStates.onboardingLookup.descriptor,
        singlePolicyStates.onboardingLookup.ephemeralCache,
      ),
      slugAvailability: createRatelimitInstance(
        redis,
        singlePolicyStates.slugAvailability.descriptor,
        singlePolicyStates.slugAvailability.ephemeralCache,
      ),
      storage: createRatelimitInstance(
        redis,
        singlePolicyStates.storage.descriptor,
        singlePolicyStates.storage.ephemeralCache,
      ),
    },
  }

  limiterCache.set(redis, bundle)
  return bundle
}

function checkLocalFixedWindow(
  map: Map<string, BoundedCounterEntry>,
  identifier: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const consumed = consumeBoundedFixedWindow(map, identifier, limit, windowMs, MAX_FALLBACK_ENTRIES)
  return {
    limit,
    pending: Promise.resolve(),
    reason: 'fallback',
    remaining: consumed.remaining,
    reset: consumed.resetAt,
    success: consumed.success,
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
    setBoundedExpiringEntry(
      map,
      identifier,
      { resetAt, timestamps: active },
      MAX_FALLBACK_ENTRIES,
      entry => entry.resetAt,
      now,
    )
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
  pruneAndBoundExpiringMap(map, identifier, MAX_FALLBACK_ENTRIES, entry => entry.resetAt, now)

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
  setBoundedExpiringEntry(
    map,
    identifier,
    { resetAt, timestamps: nextTimestamps },
    MAX_FALLBACK_ENTRIES,
    entry => entry.resetAt,
    now,
  )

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
  const { window10m, window24h } = GENERATE_POLICY_DESCRIPTOR

  pruneAndBoundExpiringMap(
    generateLocalMaps.window10m,
    identifier,
    MAX_FALLBACK_ENTRIES,
    entry => entry.resetAt,
    now,
  )
  pruneAndBoundExpiringMap(
    generateLocalMaps.window24h,
    identifier,
    MAX_FALLBACK_ENTRIES,
    entry => entry.resetAt,
    now,
  )

  const eval10m = evaluateSlidingWindow(
    generateLocalMaps.window10m,
    identifier,
    window10m.limit,
    window10m.windowMs,
    now,
  )
  const eval24h = evaluateSlidingWindow(
    generateLocalMaps.window24h,
    identifier,
    window24h.limit,
    window24h.windowMs,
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
      limit: !eval10m.allowed ? window10m.limit : window24h.limit,
      pending: Promise.resolve(),
      reason: 'fallback',
      remaining: 0,
      reset: blockingReset,
      success: false,
    }
  }

  const next10m = [...eval10m.timestamps, now]
  const next24h = [...eval24h.timestamps, now]
  setBoundedExpiringEntry(
    generateLocalMaps.window10m,
    identifier,
    { resetAt: next10m[0] + window10m.windowMs, timestamps: next10m },
    MAX_FALLBACK_ENTRIES,
    entry => entry.resetAt,
    now,
  )
  setBoundedExpiringEntry(
    generateLocalMaps.window24h,
    identifier,
    { resetAt: next24h[0] + window24h.windowMs, timestamps: next24h },
    MAX_FALLBACK_ENTRIES,
    entry => entry.resetAt,
    now,
  )

  return {
    limit: window10m.limit,
    pending: Promise.resolve(),
    reason: 'fallback',
    remaining: Math.min(window10m.limit - next10m.length, window24h.limit - next24h.length),
    reset: next10m[0] + window10m.windowMs,
    success: true,
  }
}

function checkLocalFallback(policy: RateLimitPolicy, identifier: string): RateLimitResult {
  if (policy === 'generate') {
    return checkLocalGenerateDualWindow(identifier)
  }

  const state = singlePolicyStates[policy]
  if (state.algorithm === 'fixed') {
    return checkLocalFixedWindow(
      state.map,
      identifier,
      state.descriptor.limit,
      state.descriptor.windowMs,
    )
  }
  return checkLocalSlidingWindow(
    state.map,
    identifier,
    state.descriptor.limit,
    state.descriptor.windowMs,
  )
}

function handleRedisOutage(policy: RateLimitPolicy, identifier: string): RateLimitResult {
  if (policy === 'generate') {
    return checkLocalSlidingWindow(
      generateLocalMaps.outage,
      identifier,
      GENERATE_POLICY_DESCRIPTOR.outage.limit,
      GENERATE_POLICY_DESCRIPTOR.outage.windowMs,
    )
  }

  const state = singlePolicyStates[policy]
  if (state.descriptor.outageBehavior === 'fallback') {
    return checkLocalFallback(policy, identifier)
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
    const res10m = await bundle.generate10m.limit(identifier)
    scheduleBackgroundTask(res10m.pending)

    if (res10m.reason === 'timeout') {
      return handleRedisOutage('generate', identifier)
    }

    if (!res10m.success) {
      return {
        limit: res10m.limit,
        pending: res10m.pending,
        reason: res10m.reason,
        remaining: 0,
        reset: res10m.reset,
        success: false,
      }
    }

    const res24h = await bundle.generate24h.limit(identifier)
    scheduleBackgroundTask(res24h.pending)
    const pending = Promise.all([res10m.pending, res24h.pending])

    if (res24h.reason === 'timeout') {
      return handleRedisOutage('generate', identifier)
    }

    if (!res24h.success) {
      return {
        limit: res24h.limit,
        pending,
        reason: res24h.reason,
        remaining: 0,
        reset: res24h.reset,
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
    const response = await bundle.single[policy].limit(identifier)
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
  for (const state of Object.values(singlePolicyStates)) {
    if (state.ephemeralCache) {
      state.ephemeralCache.clear()
    }
    state.map.clear()
  }
  for (const map of Object.values(generateLocalMaps)) {
    map.clear()
  }
  limiterCache = new WeakMap<Redis, LimiterBundle>()
}
