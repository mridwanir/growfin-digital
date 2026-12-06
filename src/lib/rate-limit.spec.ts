import type * as NextServer from 'next/server'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  checkRateLimit,
  createRateLimitResponse,
  MAX_FALLBACK_ENTRIES,
  resetRateLimitFallbackForTests,
  scheduleBackgroundTask,
} from './rate-limit'
import {
  createRedisTtlCache,
  getRawRedisClient,
  getRedisClient,
  isRedisConfigured,
  resetRedisClientForTests,
} from './redis'

const { afterMock } = vi.hoisted(() => ({
  afterMock: vi.fn((_fn: () => unknown): void => {
    throw new Error('`after` was called outside a request scope.')
  }),
}))

vi.mock('server-only', () => ({}))

vi.mock('next/server', async importOriginal => {
  const actual = await importOriginal<typeof NextServer>()
  return {
    ...actual,
    after: afterMock,
  }
})

describe('Redis client and distributed rate limiter', () => {
  beforeEach(() => {
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
    afterMock.mockReset()
    afterMock.mockImplementation(() => {
      throw new Error('`after` was called outside a request scope.')
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
  })

  describe('redis client configuration', () => {
    it('returns false/null when Upstash credentials are unset', () => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')

      expect(isRedisConfigured()).toBe(false)
      expect(getRedisClient()).toBeNull()
      expect(getRawRedisClient()).toBeNull()
    })

    it('creates standard and raw Redis clients when configured and resets cleanly', async () => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token')

      expect(isRedisConfigured()).toBe(true)
      const client = getRedisClient()
      const rawClient = getRawRedisClient()
      expect(client).not.toBeNull()
      expect(rawClient).not.toBeNull()
      expect(getRedisClient()).toBe(client)

      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockImplementation(
          async () =>
            new Response(JSON.stringify([{ result: '{"hello":"world"}' }]), { status: 200 }),
        )

      expect(await client!.get('key')).toEqual({ hello: 'world' })
      expect(await rawClient!.get('key')).toBe('{"hello":"world"}')
      expect(fetchSpy).toHaveBeenCalledTimes(2)

      resetRedisClientForTests()
      expect(getRedisClient()).not.toBe(client)
    })
  })

  describe('scheduleBackgroundTask and after() guard', () => {
    it('schedules pending promise with next/server after() when inside a request context', async () => {
      const scheduled: Array<Promise<unknown>> = []
      afterMock.mockImplementationOnce(fn => {
        scheduled.push(Promise.resolve(fn()))
      })

      let settled = false
      const pending = Promise.resolve().then(() => {
        settled = true
      })

      scheduleBackgroundTask(pending)
      expect(afterMock).toHaveBeenCalledTimes(1)
      await Promise.all(scheduled)
      expect(settled).toBe(true)
    })

    it('guards safely outside a Next.js request context and swallows rejected pending tasks', async () => {
      const rejected = Promise.reject(new Error('background analytics error'))
      expect(() => scheduleBackgroundTask(rejected)).not.toThrow()
      await Promise.resolve()
    })
  })

  describe('createRateLimitResponse', () => {
    it('returns HTTP 429 JSON with Retry-After and X-RateLimit headers', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'))

      const response = createRateLimitResponse({
        limit: 60,
        remaining: 0,
        reset: Date.now() + 12_300,
      })

      expect(response.status).toBe(429)
      expect(response.headers.get('Retry-After')).toBe('13')
      expect(response.headers.get('X-RateLimit-Limit')).toBe('60')
      expect(response.headers.get('X-RateLimit-Remaining')).toBe('0')
      expect(await response.json()).toEqual({ error: 'Too Many Requests' })
    })

    it('clamps Retry-After to at least 1 second', () => {
      const response = createRateLimitResponse({
        limit: 10,
        remaining: 0,
        reset: 0,
      })
      expect(response.headers.get('Retry-After')).toBe('1')
    })
  })

  describe('offline bounded fallback policies (Redis unset)', () => {
    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
    })

    it('enforces analytics 60 req / 60s fixed window fallback and resets after 60s', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'))

      for (let i = 0; i < 60; i++) {
        const res = await checkRateLimit('analytics', '203.0.113.10')
        expect(res.success).toBe(true)
      }

      const blocked = await checkRateLimit('analytics', '203.0.113.10')
      expect(blocked.success).toBe(false)
      expect(blocked.remaining).toBe(0)

      vi.advanceTimersByTime(60_000)
      const afterReset = await checkRateLimit('analytics', '203.0.113.10')
      expect(afterReset.success).toBe(true)
    })

    it('enforces dual sliding windows (5 / 10m and 20 / 24h) for generate when Redis is unset', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'))

      for (let batch = 0; batch < 4; batch++) {
        for (let i = 0; i < 5; i++) {
          const allowed = await checkRateLimit('generate', 'tenant-1')
          expect(allowed.success).toBe(true)
        }
        const blockedBy10m = await checkRateLimit('generate', 'tenant-1')
        expect(blockedBy10m.success).toBe(false)

        vi.advanceTimersByTime(10 * 60_000 + 1)
      }

      // 20 requests consumed over ~40m; 21st within 24h must still be blocked by 24h cap
      const blockedBy24h = await checkRateLimit('generate', 'tenant-1')
      expect(blockedBy24h.success).toBe(false)

      vi.advanceTimersByTime(24 * 60 * 60_000 + 1)
      const allowedNextDay = await checkRateLimit('generate', 'tenant-1')
      expect(allowedNextDay.success).toBe(true)
    })

    it('sweeps expired entries before evicting oldest entries at MAX_FALLBACK_ENTRIES', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'))

      // Fill one expired entry, then advance past its window
      expect((await checkRateLimit('checkout', 'expired-tenant')).success).toBe(true)
      vi.advanceTimersByTime(61_000)

      // Saturate active tenant ('active-victim') up to checkout limit (10)
      for (let i = 0; i < 10; i++) {
        expect((await checkRateLimit('checkout', 'active-victim')).success).toBe(true)
      }
      expect((await checkRateLimit('checkout', 'active-victim')).success).toBe(false)

      // Add MAX_FALLBACK_ENTRIES - 1 more active keys; expired-tenant is swept so active-victim stays blocked
      for (let i = 0; i < MAX_FALLBACK_ENTRIES - 1; i++) {
        await checkRateLimit('checkout', `tenant-${i}`)
      }
      expect((await checkRateLimit('checkout', 'active-victim')).success).toBe(false)

      // Add one more key while active-victim is oldest active -> forces eviction of oldest active
      // First touch active-victim's neighbors? Wait: let's insert a fresh victim, fill MAX_FALLBACK_ENTRIES new keys so fresh victim is oldest and gets evicted
      for (let i = 0; i < 10; i++) {
        expect((await checkRateLimit('checkout', 'evict-me')).success).toBe(true)
      }
      expect((await checkRateLimit('checkout', 'evict-me')).success).toBe(false)

      for (let i = 0; i < MAX_FALLBACK_ENTRIES; i++) {
        await checkRateLimit('checkout', `overflow-${i}`)
      }
      expect((await checkRateLimit('checkout', 'evict-me')).success).toBe(true)
    }, 20_000)
  })

  describe('redis-backed mode and outage fallbacks', () => {
    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token')
    })

    it('fails open for analytics, checkout, checkoutVerify, and storage on Redis 5xx', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 }),
      )

      for (const policy of ['analytics', 'checkout', 'checkoutVerify', 'storage'] as const) {
        const res = await checkRateLimit(policy, 'id-500')
        expect(res.success).toBe(true)
      }
    })

    it('falls back to 15 req / 60s for onboardingLookup and 60 req / 60s for slugAvailability on Redis error', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify({ error: 'Redis unavailable' }), { status: 503 }),
      )

      for (let i = 0; i < 15; i++) {
        const res = await checkRateLimit('onboardingLookup', 'user-1')
        expect(res.success).toBe(true)
      }
      const blocked = await checkRateLimit('onboardingLookup', 'user-1')
      expect(blocked.success).toBe(false)

      for (let i = 0; i < 60; i++) {
        const res = await checkRateLimit('slugAvailability', 'user-slug-1')
        expect(res.success).toBe(true)
      }
      const blockedSlug = await checkRateLimit('slugAvailability', 'user-slug-1')
      expect(blockedSlug.success).toBe(false)
    })

    it('enforces strict 2 req / 60s per-isolate fallback for generate on Redis error or timeout', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify({ error: 'Redis outage' }), { status: 500 }),
      )

      expect((await checkRateLimit('generate', 'tenant-outage')).success).toBe(true)
      expect((await checkRateLimit('generate', 'tenant-outage')).success).toBe(true)
      const third = await checkRateLimit('generate', 'tenant-outage')
      expect(third.success).toBe(false)
    })

    it('triggers strict 2 req / 60s fallback for generate when Ratelimit times out (>1000ms)', async () => {
      vi.useFakeTimers()
      vi.spyOn(globalThis, 'fetch').mockImplementation(
        () => new Promise(() => {}), // Never resolves -> triggers Ratelimit 1000ms timeout
      )

      for (let i = 0; i < 2; i++) {
        const p = checkRateLimit('generate', 'tenant-timeout')
        await vi.advanceTimersByTimeAsync(1_050)
        expect((await p).success).toBe(true)
      }

      const p3 = checkRateLimit('generate', 'tenant-timeout')
      await vi.advanceTimersByTimeAsync(1_050)
      const res3 = await p3
      expect(res3.success).toBe(false)
    })

    it('bounds ephemeralCaches for analytics and slugAvailability at MAX_FALLBACK_ENTRIES under >10,000 rotating IPs', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'))
      for (const policy of ['analytics', 'slugAvailability'] as const) {
        const blockedBody =
          policy === 'analytics'
            ? JSON.stringify([{ result: [61, 60] }])
            : JSON.stringify([{ result: [-1, 60] }])
        resetRateLimitFallbackForTests()
        let expectedFetchCalls = 0
        const fetchSpy = vi
          .spyOn(globalThis, 'fetch')
          .mockImplementation(async () => new Response(blockedBody, { status: 200 }))

        // 1. Block 'ip-victim' -> stored in ephemeralCaches[policy]
        const first = await checkRateLimit(policy, 'ip-victim')
        expectedFetchCalls += 1
        expect(first.success).toBe(false)
        expect(first.reason).toBeUndefined()
        expect(fetchSpy).toHaveBeenCalledTimes(expectedFetchCalls)

        // 2. Second request for 'ip-victim' hits ephemeralCache without calling Redis
        const cached = await checkRateLimit(policy, 'ip-victim')
        expect(cached.success).toBe(false)
        expect(cached.reason).toBe('cacheBlock')
        expect(fetchSpy).toHaveBeenCalledTimes(expectedFetchCalls)

        // 3. Rotate MAX_FALLBACK_ENTRIES unique IPs (>10,000 total entries) -> evicts 'ip-victim'
        for (let i = 0; i < MAX_FALLBACK_ENTRIES; i++) {
          const res = await checkRateLimit(policy, `ip-rotate-${i}`)
          expectedFetchCalls += 1
          expect(res.success).toBe(false)
        }
        expect(fetchSpy).toHaveBeenCalledTimes(expectedFetchCalls)

        // 4. 'ip-victim' was evicted from bounded ephemeralCache so it must query Redis again
        const afterEviction = await checkRateLimit(policy, 'ip-victim')
        expectedFetchCalls += 1
        expect(afterEviction.success).toBe(false)
        expect(afterEviction.reason).toBeUndefined()
        expect(fetchSpy).toHaveBeenCalledTimes(expectedFetchCalls)

        // 5. Advance past 60s window so prior entries expire; new rotating entries sweep expired ones first
        vi.advanceTimersByTime(60_001)
        const activeVictim = await checkRateLimit(policy, 'ip-active-victim')
        expectedFetchCalls += 1
        expect(activeVictim.success).toBe(false)

        for (let i = 0; i < MAX_FALLBACK_ENTRIES - 1; i++) {
          await checkRateLimit(policy, `ip-fresh-${i}`)
          expectedFetchCalls += 1
        }
        const stillCached = await checkRateLimit(policy, 'ip-active-victim')
        expect(stillCached.success).toBe(false)
        expect(stillCached.reason).toBe('cacheBlock')
        expect(fetchSpy).toHaveBeenCalledTimes(expectedFetchCalls)

        fetchSpy.mockRestore()
      }
    }, 20_000)
  })

  describe('createRedisTtlCache', () => {
    interface SampleEntry {
      label: string
      status: 'ok'
    }

    const isSampleEntry = (value: unknown): value is SampleEntry =>
      typeof value === 'object' &&
      value !== null &&
      'status' in value &&
      value.status === 'ok' &&
      'label' in value &&
      typeof value.label === 'string'

    it('stores, expires, evicts oldest entry beyond maxFallbackEntries, and resets in offline fallback mode', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-04T00:00:00.000Z'))
      vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')

      const cache = createRedisTtlCache<SampleEntry>({
        keyPrefix: 'sample:cache:',
        maxFallbackEntries: 2,
        ttlSeconds: 60,
        validate: isSampleEntry,
      })

      await cache.set('a', { label: 'A', status: 'ok' })
      await cache.set('b', { label: 'B', status: 'ok' })
      expect(await cache.get('a')).toEqual({ label: 'A', status: 'ok' })

      // Updating 'a' refreshes its recency; adding 'c' evicts 'b'
      await cache.set('a', { label: 'A2', status: 'ok' })
      await cache.set('c', { label: 'C', status: 'ok' })
      expect(await cache.get('b')).toBeNull()
      expect(await cache.get('a')).toEqual({ label: 'A2', status: 'ok' })
      expect(await cache.get('c')).toEqual({ label: 'C', status: 'ok' })

      vi.advanceTimersByTime(60_000)
      expect(await cache.get('a')).toBeNull()

      await cache.set('d', { label: 'D', status: 'ok' })
      cache.clearFallback()
      expect(await cache.get('d')).toBeNull()

      await cache.set('e', { label: 'E', status: 'ok' })
      resetRedisClientForTests()
      expect(await cache.get('e')).toBeNull()
    })

    it('uses Redis with prefix, TTL ex, and validator, degrading to fallback on Redis errors', async () => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token')

      const cache = createRedisTtlCache<SampleEntry>({
        keyPrefix: 'sample:cache:',
        maxFallbackEntries: 5,
        ttlSeconds: 900,
        validate: isSampleEntry,
      })

      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(JSON.stringify([{ result: 'OK' }]), { status: 200 }))
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify([{ result: JSON.stringify({ label: 'Hit', status: 'ok' }) }]),
            {
              status: 200,
            },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify([{ result: JSON.stringify({ status: 'corrupt' }) }]), {
            status: 200,
          }),
        )
        .mockResolvedValue(new Response(JSON.stringify({ error: 'Redis down' }), { status: 503 }))

      await cache.set('k1', { label: 'Hit', status: 'ok' })
      const setCallBody = JSON.parse(
        String(fetchSpy.mock.calls[0]?.[1]?.body ?? '[]'),
      ) as unknown[][]
      expect(setCallBody[0]?.slice(0, 2)).toEqual(['set', 'sample:cache:k1'])
      expect(setCallBody[0]).toContain(900)

      expect(await cache.get('k1')).toEqual({ label: 'Hit', status: 'ok' })
      expect(await cache.get('corrupt')).toBeNull()

      await cache.set('k2', { label: 'OutageFallback', status: 'ok' })
      expect(await cache.get('k2')).toEqual({ label: 'OutageFallback', status: 'ok' })
    })
  })
})
