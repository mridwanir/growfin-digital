import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET as slugAvailabilityHandler } from '@/app/api/onboarding/slug-availability/route'
import { auth } from '@/lib/auth/server'
import { resetRateLimitFallbackForTests } from '@/lib/rate-limit'
import { resetRedisClientForTests } from '@/lib/redis'

import { createMerchantSession } from '../../fixtures/session-fixture'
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

  it('enforces 60 req / 60s per userId and isolates separate users in offline fallback mode', async () => {
    const userA = `slug-user-a-${crypto.randomUUID()}`
    const userB = `slug-user-b-${crypto.randomUUID()}`

    for (let i = 0; i < 60; i++) {
      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ email: `${userA}@growfin.test`, userId: userA }),
      )
      const res = await slugAvailabilityHandler(
        new NextRequest(
          'http://localhost:3000/api/onboarding/slug-availability?slug=kopi-nusantara',
        ),
      )
      expect(res.status).toBe(200)
    }

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ email: `${userA}@growfin.test`, userId: userA }),
    )
    const blockedRes = await slugAvailabilityHandler(
      new NextRequest('http://localhost:3000/api/onboarding/slug-availability?slug=kopi-nusantara'),
    )
    expect(blockedRes.status).toBe(429)
    expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    expect(await blockedRes.json()).toEqual({ error: 'Too Many Requests' })

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
      createMerchantSession({ email: `${userB}@growfin.test`, userId: userB }),
    )
    const otherUserRes = await slugAvailabilityHandler(
      new NextRequest('http://localhost:3000/api/onboarding/slug-availability?slug=kopi-nusantara'),
    )
    expect(otherUserRes.status).toBe(200)
  })

  describe('msw-mocked Upstash Redis mode', () => {
    const UPSTASH_URL = 'https://mock-slug-redis.upstash.io'
    const UPSTASH_TOKEN = 'mock-slug-upstash-token'

    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)
    })

    it('enforces 60 req / 60s fixedWindow via Upstash REST and emits Retry-After on 429', async () => {
      const userId = `slug-redis-user-${crypto.randomUUID()}`
      const counters = new Map<string, number>()

      server.use(
        http.post(`${UPSTASH_URL}/pipeline`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(`Bearer ${UPSTASH_TOKEN}`)
          const commands = (await request.json()) as Array<Array<string | number>>
          const results = commands.map(cmd => {
            const key = String(cmd[3] ?? 'default')
            const limit = Number(cmd[4] ?? 60)
            const next = (counters.get(key) ?? 0) + 1
            counters.set(key, next)
            return { result: [next, limit] }
          })
          return HttpResponse.json(results)
        }),
      )

      for (let i = 0; i < 60; i++) {
        vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
          createMerchantSession({ email: `${userId}@growfin.test`, userId }),
        )
        const res = await slugAvailabilityHandler(
          new NextRequest('http://localhost:3000/api/onboarding/slug-availability?slug=kedai-kopi'),
        )
        expect(res.status).toBe(200)
      }

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ email: `${userId}@growfin.test`, userId }),
      )
      const blockedRes = await slugAvailabilityHandler(
        new NextRequest('http://localhost:3000/api/onboarding/slug-availability?slug=kedai-kopi'),
      )
      expect(blockedRes.status).toBe(429)
      expect(Number(blockedRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    })

    it('fails open on Upstash REST 500 and timeout errors', async () => {
      const userId = `slug-failopen-${crypto.randomUUID()}`
      let upstashCalled = false

      server.use(
        http.post(`${UPSTASH_URL}/*`, () => {
          upstashCalled = true
          return HttpResponse.json({ error: 'Upstash 500' }, { status: 500 })
        }),
      )

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ email: `${userId}@growfin.test`, userId }),
      )
      const res500 = await slugAvailabilityHandler(
        new NextRequest(
          'http://localhost:3000/api/onboarding/slug-availability?slug=toko-failopen',
        ),
      )
      expect(res500.status).toBe(200)
      expect(upstashCalled).toBe(true)

      upstashCalled = false
      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          upstashCalled = true
          await delay(1_250)
          return HttpResponse.json([{ result: [1, 60] }])
        }),
      )

      vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(
        createMerchantSession({ email: `${userId}@growfin.test`, userId }),
      )
      const resTimeout = await slugAvailabilityHandler(
        new NextRequest(
          'http://localhost:3000/api/onboarding/slug-availability?slug=toko-failopen-timeout',
        ),
      )
      expect(resTimeout.status).toBe(200)
      expect(upstashCalled).toBe(true)
    })
  })
})
