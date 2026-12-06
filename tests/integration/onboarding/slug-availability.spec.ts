import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as slugAvailabilityHandler } from '@/app/api/onboarding/slug-availability/route'
import { resetRateLimitFallbackForTests } from '@/lib/rate-limit'
import { resetRedisClientForTests } from '@/lib/redis'

import { server } from '../setup'

describe('Onboarding Slug Availability Rate Limiting (GET /api/onboarding/slug-availability)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    resetRedisClientForTests()
    resetRateLimitFallbackForTests()
  })

  it('enforces 60 req / 60s per IP and isolates separate IPs in offline fallback mode', async () => {
    const ipA = '203.0.113.10'
    const ipB = '203.0.113.11'

    for (let i = 0; i < 60; i++) {
      const res = await slugAvailabilityHandler(
        new NextRequest(
          'http://localhost:3000/api/onboarding/slug-availability?slug=kopi-nusantara',
          { headers: { 'x-forwarded-for': ipA } },
        ),
      )
      expect(res.status).toBe(200)
    }

    const blockedRes = await slugAvailabilityHandler(
      new NextRequest(
        'http://localhost:3000/api/onboarding/slug-availability?slug=kopi-nusantara',
        { headers: { 'x-forwarded-for': ipA } },
      ),
    )
    expect(blockedRes.status).toBe(429)
    expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    expect(await blockedRes.json()).toEqual({ error: 'Too Many Requests' })

    const otherIpRes = await slugAvailabilityHandler(
      new NextRequest(
        'http://localhost:3000/api/onboarding/slug-availability?slug=kopi-nusantara',
        { headers: { 'x-forwarded-for': ipB } },
      ),
    )
    expect(otherIpRes.status).toBe(200)
  })

  describe('msw-mocked Upstash Redis mode', () => {
    const UPSTASH_URL = 'https://mock-slug-redis.upstash.io'
    const UPSTASH_TOKEN = 'mock-slug-upstash-token'

    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)
    })

    it('enforces 60 req / 60s slidingWindow per IP via Upstash REST and emits Retry-After on 429', async () => {
      const ipA = '198.51.100.21'
      const ipB = '198.51.100.22'
      const slidingCounters = new Map<string, number>()

      server.use(
        http.post(`${UPSTASH_URL}/pipeline`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(`Bearer ${UPSTASH_TOKEN}`)
          const commands = (await request.json()) as Array<Array<string | number>>
          const results = commands.map(cmd => {
            const op = String(cmd[0] ?? '').toLowerCase()
            if (op === 'evalsha' || op === 'eval') {
              const numKeys = Number(cmd[2] ?? 0)
              const key = String(cmd[3] ?? 'default')
              const limit = Number(cmd[3 + numKeys] ?? 60)
              const used = slidingCounters.get(key) ?? 0
              if (used >= limit) {
                return { result: [-1, limit] }
              }
              const nextUsed = used + 1
              slidingCounters.set(key, nextUsed)
              return { result: [limit - nextUsed, limit] }
            }
            return { result: null }
          })
          return HttpResponse.json(results)
        }),
      )

      for (let i = 0; i < 60; i++) {
        const res = await slugAvailabilityHandler(
          new NextRequest(
            'http://localhost:3000/api/onboarding/slug-availability?slug=kedai-kopi',
            {
              headers: { 'x-forwarded-for': ipA },
            },
          ),
        )
        expect(res.status).toBe(200)
      }

      const blockedRes = await slugAvailabilityHandler(
        new NextRequest('http://localhost:3000/api/onboarding/slug-availability?slug=kedai-kopi', {
          headers: { 'x-forwarded-for': ipA },
        }),
      )
      expect(blockedRes.status).toBe(429)
      expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
      expect([...slidingCounters.keys()].some(key => key.includes(ipA))).toBe(true)

      const otherIpRes = await slugAvailabilityHandler(
        new NextRequest('http://localhost:3000/api/onboarding/slug-availability?slug=kedai-kopi', {
          headers: { 'x-forwarded-for': ipB },
        }),
      )
      expect(otherIpRes.status).toBe(200)
    })

    it('falls back to 60 req / 60s local sliding window 429 enforcement on Upstash REST 500 and timeout outages', async () => {
      const outageIp = '203.0.113.50'
      const timeoutIp = '203.0.113.51'
      let upstashCalled = false

      server.use(
        http.post(`${UPSTASH_URL}/*`, () => {
          upstashCalled = true
          return HttpResponse.json({ error: 'Upstash 500' }, { status: 500 })
        }),
      )

      for (let i = 0; i < 60; i++) {
        const res = await slugAvailabilityHandler(
          new NextRequest(
            'http://localhost:3000/api/onboarding/slug-availability?slug=toko-fallback',
            { headers: { 'x-real-ip': outageIp } },
          ),
        )
        expect(res.status).toBe(200)
      }
      expect(upstashCalled).toBe(true)

      const blockedOutageRes = await slugAvailabilityHandler(
        new NextRequest(
          'http://localhost:3000/api/onboarding/slug-availability?slug=toko-fallback',
          { headers: { 'x-real-ip': outageIp } },
        ),
      )
      expect(blockedOutageRes.status).toBe(429)
      expect(Number(blockedOutageRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
      expect(await blockedOutageRes.json()).toEqual({ error: 'Too Many Requests' })

      upstashCalled = false
      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          upstashCalled = true
          await delay(1_250)
          return HttpResponse.json([{ result: [59, 60] }])
        }),
      )

      const resTimeout = await slugAvailabilityHandler(
        new NextRequest(
          'http://localhost:3000/api/onboarding/slug-availability?slug=toko-fallback-timeout',
          { headers: { 'x-real-ip': timeoutIp } },
        ),
      )
      expect(resTimeout.status).toBe(200)
      expect(upstashCalled).toBe(true)
    })
  })
})
