import { delay, http, HttpResponse } from 'msw'
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  POST as resolveMapsLinkHandler,
  maxDuration as resolveMapsLinkMaxDuration,
} from '@/app/api/onboarding/resolve-maps-link/route'
import { GET as slugAvailabilityHandler } from '@/app/api/onboarding/slug-availability/route'
import {
  MAPSTOOLS_RESOLVE_URLS_ENDPOINT,
  ONBOARDING_LOOKUP_RATE_LIMIT_MAX,
  PLACES_API_BASE_URL,
  resetOnboardingLookupStateForTests,
} from '@/features/generator/server'
import { auth } from '@/lib/auth/server'
import { RESERVED_SLUGS } from '@/lib/config/routing'
import { resetRedisClientForTests } from '@/lib/redis'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'
import { server } from '../setup'

const PLACES_DETAILS_URL_PATTERN = /^https:\/\/places\.googleapis\.com\/v1\/places\/([^/?]+)$/
const TEXT_SEARCH_ENDPOINT = `${PLACES_API_BASE_URL}/places:searchText`

describe('Onboarding Slug Availability API (GET /api/onboarding/slug-availability)', () => {
  const cleanups: Array<() => Promise<void>> = []

  afterEach(async () => {
    vi.restoreAllMocks()
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop()
      if (cleanup) {
        await cleanup()
      }
    }
  })

  it('returns 401 JSON when unauthenticated', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const request = new NextRequest(
      'http://localhost:3000/api/onboarding/slug-availability?slug=kopi-senja',
      { method: 'GET' },
    )
    const response = await slugAvailabilityHandler(request)

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Unauthorized' })
  })

  it('returns available: false with reason invalid for empty, malformed, or overlong slugs', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ userId: `slug-invalid-user-${Date.now()}` }),
    )

    for (const rawSlug of ['', '   ', 'INVALID SLUG', '-leading-hyphen', 'a'.repeat(51)]) {
      const url = new URL('http://localhost:3000/api/onboarding/slug-availability')
      url.searchParams.set('slug', rawSlug)
      const response = await slugAvailabilityHandler(new NextRequest(url, { method: 'GET' }))

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        available: false,
        reason: 'invalid',
        slug: rawSlug.trim().toLowerCase(),
      })
    }
  })

  it('rejects all RESERVED_SLUGS with available: false and reason reserved', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ userId: `slug-reserved-user-${Date.now()}` }),
    )

    for (const reserved of RESERVED_SLUGS) {
      const request = new NextRequest(
        `http://localhost:3000/api/onboarding/slug-availability?slug=${encodeURIComponent(reserved.toUpperCase())}`,
        { method: 'GET' },
      )
      const response = await slugAvailabilityHandler(request)

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        available: false,
        reason: 'reserved',
        slug: reserved,
      })
    }
  })

  it('checks organization.slug in PostgreSQL for taken vs fresh valid slugs', async () => {
    const takenSlug = `taken-slug-${Date.now()}`
    const freshSlug = `fresh-slug-${Date.now()}`
    const fixture = await createTestTenant({
      name: 'Taken Slug Tenant',
      slug: takenSlug,
      userId: `slug-owner-${Date.now()}`,
    })
    cleanups.push(fixture.cleanup)

    // Authenticated onboarding user with zero tenants can check slug availability
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ userId: `onboarding-new-user-${Date.now()}` }),
    )

    const takenResponse = await slugAvailabilityHandler(
      new NextRequest(
        `http://localhost:3000/api/onboarding/slug-availability?slug=${encodeURIComponent(` ${takenSlug.toUpperCase()} `)}`,
        { method: 'GET' },
      ),
    )
    expect(takenResponse.status).toBe(200)
    expect(await takenResponse.json()).toEqual({
      available: false,
      reason: 'taken',
      slug: takenSlug,
    })

    const freshResponse = await slugAvailabilityHandler(
      new NextRequest(
        `http://localhost:3000/api/onboarding/slug-availability?slug=${encodeURIComponent(freshSlug)}`,
        { method: 'GET' },
      ),
    )
    expect(freshResponse.status).toBe(200)
    expect(await freshResponse.json()).toEqual({
      available: true,
      reason: null,
      slug: freshSlug,
    })
  })
})

describe('Onboarding Resolve Maps Link API (POST /api/onboarding/resolve-maps-link)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    resetRedisClientForTests()
    resetOnboardingLookupStateForTests()
  })
  it('returns 401 JSON when unauthenticated without invoking Google Places API', async () => {
    let placesCalled = false
    server.use(
      http.get(PLACES_DETAILS_URL_PATTERN, () => {
        placesCalled = true
        return HttpResponse.json({})
      }),
    )
    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(createUnauthenticatedSession())

    const request = new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
      body: JSON.stringify({ placeId: 'ChIJunauth123' }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    const response = await resolveMapsLinkHandler(request)

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Unauthorized' })
    expect(placesCalled).toBe(false)
  })

  it('returns 400 JSON on invalid JSON, empty input, http:// URLs, or non-Google Maps hosts', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ userId: `maps-validation-user-${Date.now()}` }),
    )

    const invalidJsonResponse = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: '{bad-json',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(invalidJsonResponse.status).toBe(400)
    expect(await invalidJsonResponse.json()).toEqual({ error: 'Invalid JSON request body' })

    const emptyInputResponse = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ input: '   ' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(emptyInputResponse.status).toBe(400)
    const emptyBody = await emptyInputResponse.json()
    expect(emptyBody.error).toBeDefined()
    expect(emptyBody.fieldErrors?.input).toBeDefined()

    const httpUrlResponse = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ url: 'http://maps.google.com/?cid=1001' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(httpUrlResponse.status).toBe(400)
    expect(await httpUrlResponse.json()).toMatchObject({
      code: 'INVALID_INPUT',
      fallbackToManual: true,
      status: 'error',
    })

    const nonGoogleHostResponse = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ url: 'https://evil.example/maps/place/Kopi' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(nonGoogleHostResponse.status).toBe(400)
    expect(await nonGoogleHostResponse.json()).toMatchObject({
      code: 'UNSUPPORTED_HOST',
      fallbackToManual: true,
      status: 'error',
    })
  })

  it('deduplicates repeated URL and raw googlePlaceId lookups per session and locale via cache', async () => {
    const userId = `cache-user-${Date.now()}`
    const sessionA = createMerchantSession({ userId })
    const sessionB = createMerchantSession({ userId })
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(sessionA)

    let resolveCalls = 0
    let detailsCalls = 0
    const capturedLanguages: Array<string | null> = []

    server.use(
      http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () => {
        resolveCalls += 1
        return HttpResponse.json({
          entities: [{ place: 'places/ChIJcachedCafe123' }],
        })
      }),
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params, request }) => {
        detailsCalls += 1
        const reqUrl = new URL(request.url)
        capturedLanguages.push(reqUrl.searchParams.get('languageCode'))
        const placeId = decodeURIComponent(String(params[0] ?? ''))
        return HttpResponse.json({
          id: placeId,
          businessStatus: 'OPERATIONAL',
          displayName: { text: 'Kopi Cache Studio' },
          formattedAddress: 'Jl. Kemang No. 10, Jakarta Selatan',
          googleMapsUri: 'https://maps.google.com/?cid=8888',
          nationalPhoneNumber: '0812-9999-0000',
          primaryType: 'coffee_shop',
          types: ['coffee_shop', 'cafe'],
        })
      }),
    )

    const ftidUrl =
      'https://www.google.com/maps/place/Kopi+Cache/@-6.26,106.81,17z/data=!3m1!4b1!4m6!3m5!1s0x2e69f3e945e34b4d:0x537894c6f1a2b3c4!8m2!3d-6.26!4d106.81'

    const firstRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ url: ftidUrl }),
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: 'NEXT_LOCALE=en',
        },
      }),
    )
    expect(firstRes.status).toBe(200)
    const firstBody = await firstRes.json()
    expect(firstBody).toMatchObject({
      cached: false,
      status: 'resolved',
      warnings: [],
      profile: {
        name: 'Kopi Cache Studio',
        googlePlaceId: 'ChIJcachedCafe123',
      },
    })
    expect(resolveCalls).toBe(1)
    expect(detailsCalls).toBe(1)
    expect(capturedLanguages).toEqual(['en'])

    const secondRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ input: ftidUrl, locale: 'en' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(secondRes.status).toBe(200)
    expect(await secondRes.json()).toMatchObject({
      cached: true,
      profile: { googlePlaceId: 'ChIJcachedCafe123' },
      status: 'resolved',
    })
    expect(resolveCalls).toBe(1)
    expect(detailsCalls).toBe(1)

    const thirdRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ locale: 'en', placeId: 'ChIJcachedCafe123' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(thirdRes.status).toBe(200)
    expect(await thirdRes.json()).toMatchObject({
      cached: true,
      profile: { googlePlaceId: 'ChIJcachedCafe123' },
      status: 'resolved',
    })
    expect(resolveCalls).toBe(1)
    expect(detailsCalls).toBe(1)

    vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(sessionB)
    const otherSessionRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJcachedCafe123' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(otherSessionRes.status).toBe(200)
    expect(await otherSessionRes.json()).toMatchObject({
      cached: false,
      status: 'resolved',
    })
    expect(detailsCalls).toBe(2)
    expect(capturedLanguages).toEqual(['en', 'id'])
  })

  it('returns candidates for generic search URLs and caches repeated lookups', async () => {
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(
      createMerchantSession({ userId: `candidates-user-${Date.now()}` }),
    )

    let searchCalls = 0
    server.use(
      http.post(TEXT_SEARCH_ENDPOINT, () => {
        searchCalls += 1
        return HttpResponse.json({
          places: [
            {
              id: 'ChIJcandA',
              displayName: { text: 'Kopi Kenangan Sudirman' },
              formattedAddress: 'Jl. Jend. Sudirman No. 1',
            },
            {
              id: 'ChIJcandB',
              displayName: { text: 'Kopi Kenangan Thamrin' },
              formattedAddress: 'Jl. M.H. Thamrin No. 2',
            },
          ],
        })
      }),
    )

    const searchUrl = 'https://www.google.com/maps/search/?api=1&query=Kopi+Kenangan'

    const firstRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ url: searchUrl }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(firstRes.status).toBe(200)
    expect(await firstRes.json()).toEqual({
      cached: false,
      status: 'candidates',
      candidates: [
        { id: 'ChIJcandA', name: 'Kopi Kenangan Sudirman', address: 'Jl. Jend. Sudirman No. 1' },
        { id: 'ChIJcandB', name: 'Kopi Kenangan Thamrin', address: 'Jl. M.H. Thamrin No. 2' },
      ],
    })

    const secondRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ url: searchUrl }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(secondRes.status).toBe(200)
    expect(await secondRes.json()).toMatchObject({
      cached: true,
      status: 'candidates',
    })
    expect(searchCalls).toBe(1)
  })

  it('enforces per-user rate limit with 429 fallbackToManual without calling Google Places', async () => {
    const userId = `ratelimit-user-${Date.now()}`
    const session = createMerchantSession({ userId })
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(session)

    let detailsCalls = 0
    server.use(
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) => {
        detailsCalls += 1
        const placeId = decodeURIComponent(String(params[0] ?? ''))
        return HttpResponse.json({
          id: placeId,
          displayName: { text: `Place ${placeId}` },
          primaryType: 'cafe',
          types: ['cafe'],
        })
      }),
    )

    for (let i = 0; i < ONBOARDING_LOOKUP_RATE_LIMIT_MAX; i += 1) {
      const res = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: `ChIJrateLimitItem${i}` }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res.status).toBe(200)
    }
    expect(detailsCalls).toBe(ONBOARDING_LOOKUP_RATE_LIMIT_MAX)

    const throttledRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJrateLimitOverflow' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(throttledRes.status).toBe(429)
    expect(Number(throttledRes.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    expect(await throttledRes.json()).toMatchObject({
      code: 'RATE_LIMITED',
      fallbackToManual: true,
      status: 'error',
    })
    expect(detailsCalls).toBe(ONBOARDING_LOOKUP_RATE_LIMIT_MAX)
    const cachedRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJrateLimitItem0' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(cachedRes.status).toBe(200)
    expect(await cachedRes.json()).toMatchObject({
      cached: true,
      status: 'resolved',
    })
  })

  it('returns non-blocking fallbackToManual on NOT_FOUND and upstream 429/403/5xx/timeout without caching failures', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const session = createMerchantSession({ userId: `upstream-err-user-${Date.now()}` })
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(session)

    try {
      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, () =>
          HttpResponse.json({ error: { status: 'NOT_FOUND' } }, { status: 404 }),
        ),
      )
      const notFoundRes = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJmissingPlace1' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(notFoundRes.status).toBe(404)
      expect(await notFoundRes.json()).toMatchObject({
        code: 'NOT_FOUND',
        fallbackToManual: true,
        status: 'error',
      })

      let attempts429 = 0
      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, () => {
          attempts429 += 1
          if (attempts429 <= 3) {
            return HttpResponse.json({ error: { message: 'Quota exceeded' } }, { status: 429 })
          }
          return HttpResponse.json({
            id: 'ChIJretryAfter429',
            displayName: { text: 'Recovered After 429' },
            primaryType: 'cafe',
            types: ['cafe'],
          })
        }),
      )
      const res429 = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJretryAfter429' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res429.status).toBe(429)
      expect(await res429.json()).toMatchObject({
        code: 'RATE_LIMITED',
        fallbackToManual: true,
        status: 'error',
      })

      const retryAfter429 = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJretryAfter429' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(retryAfter429.status).toBe(200)
      expect(await retryAfter429.json()).toMatchObject({
        cached: false,
        profile: { name: 'Recovered After 429' },
        status: 'resolved',
      })

      let attempts403 = 0
      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, () => {
          attempts403 += 1
          return HttpResponse.json({ error: { message: 'Forbidden' } }, { status: 403 })
        }),
      )
      const res403 = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJforbiddenPlace' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res403.status).toBe(502)
      expect(await res403.json()).toMatchObject({
        code: 'UPSTREAM_ERROR',
        fallbackToManual: true,
        status: 'error',
      })
      await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJforbiddenPlace' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(attempts403).toBe(2)

      let attempts503 = 0
      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, () => {
          attempts503 += 1
          return HttpResponse.json({ error: { message: 'Service unavailable' } }, { status: 503 })
        }),
      )
      const res503 = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJserverDownPlace' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res503.status).toBe(502)
      expect(await res503.json()).toMatchObject({
        code: 'UPSTREAM_ERROR',
        fallbackToManual: true,
        status: 'error',
      })
      await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJserverDownPlace' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(attempts503).toBe(6)

      let timeoutAttempts = 0
      const origAbortTimeout = AbortSignal.timeout.bind(AbortSignal)
      vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => origAbortTimeout(20))
      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, async () => {
          timeoutAttempts += 1
          if (timeoutAttempts === 1) {
            await delay(200)
          }
          return HttpResponse.json({
            id: 'ChIJtimeoutPlace',
            displayName: { text: 'Recovered After Timeout' },
            primaryType: 'cafe',
            types: ['cafe'],
          })
        }),
      )
      const resTimeout = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJtimeoutPlace' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(resTimeout.status).toBe(504)
      expect(await resTimeout.json()).toMatchObject({
        code: 'TIMEOUT',
        fallbackToManual: true,
        status: 'error',
      })

      const retryAfterTimeout = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: 'ChIJtimeoutPlace' }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(retryAfterTimeout.status).toBe(200)
      expect(await retryAfterTimeout.json()).toMatchObject({
        cached: false,
        profile: { name: 'Recovered After Timeout' },
        status: 'resolved',
      })
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('uses Upstash Redis for 15-minute lookup caching (ex: 900) and 15/60s sliding-window rate limiting with Retry-After', async () => {
    expect(resolveMapsLinkMaxDuration).toBe(30)

    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token')
    resetRedisClientForTests()

    const userId = `redis-user-${Date.now()}`
    const session = createMerchantSession({ userId })
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(session)

    const redisStore = new Map<string, string>()
    const setTtls: Array<{ key: string; ttl: number | null }> = []
    const slidingCounters = new Map<string, number>()
    let detailsCalls = 0

    server.use(
      http.post(/^https:\/\/example\.upstash\.io(?:\/.*)?$/, async ({ request }) => {
        const payload = (await request.json()) as unknown[]
        const executeCommand = (command: unknown[]): { result: unknown } => {
          const op = String(command[0] ?? '').toLowerCase()

          if (op === 'get') {
            const key = String(command[1] ?? '')
            return { result: redisStore.get(key) ?? null }
          }

          if (op === 'set') {
            const key = String(command[1] ?? '')
            const rawVal = command[2]
            const stored = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal)
            redisStore.set(key, stored)
            const exIndex = command.findIndex(part => String(part).toUpperCase() === 'EX')
            const ttl = exIndex !== -1 ? Number(command[exIndex + 1]) : null
            setTtls.push({ key, ttl })
            return { result: 'OK' }
          }

          if (op === 'evalsha' || op === 'eval') {
            const numKeys = Number(command[2] ?? 0)
            const currentKey = String(command[3] ?? '')
            const tokens = Number(command[3 + numKeys] ?? ONBOARDING_LOOKUP_RATE_LIMIT_MAX)
            const used = slidingCounters.get(currentKey) ?? 0
            if (used >= tokens) {
              return { result: [-1, tokens] }
            }
            const nextUsed = used + 1
            slidingCounters.set(currentKey, nextUsed)
            return { result: [tokens - nextUsed, tokens] }
          }

          return { result: null }
        }

        if (Array.isArray(payload[0])) {
          return HttpResponse.json((payload as unknown[][]).map(command => executeCommand(command)))
        }

        return HttpResponse.json(executeCommand(payload))
      }),
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) => {
        detailsCalls += 1
        const placeId = decodeURIComponent(String(params[0] ?? ''))
        return HttpResponse.json({
          id: placeId,
          displayName: { text: `Redis Place ${placeId}` },
          primaryType: 'cafe',
          types: ['cafe'],
        })
      }),
    )

    // 1. Cache miss -> Places API called -> written to Redis with ex: 900
    const missRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJredisCache0' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(missRes.status).toBe(200)
    expect(await missRes.json()).toMatchObject({
      cached: false,
      profile: { googlePlaceId: 'ChIJredisCache0' },
      status: 'resolved',
    })
    expect(detailsCalls).toBe(1)
    expect(setTtls.length).toBeGreaterThanOrEqual(1)
    for (const entry of setTtls) {
      expect(entry.key).toContain('onboarding:lookup:')
      expect(entry.ttl).toBe(900)
    }

    // 2. Clear isolate fallback state; second request still hits Redis cache
    resetOnboardingLookupStateForTests()
    const hitRes = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJredisCache0' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(hitRes.status).toBe(200)
    expect(await hitRes.json()).toMatchObject({
      cached: true,
      profile: { googlePlaceId: 'ChIJredisCache0' },
      status: 'resolved',
    })
    expect(detailsCalls).toBe(1)

    // 3. Exhaust remaining 14 uncached requests in 15/60s Redis sliding window
    for (let i = 1; i < ONBOARDING_LOOKUP_RATE_LIMIT_MAX; i += 1) {
      const res = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: `ChIJredisCache${i}` }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res.status).toBe(200)
    }

    const throttled = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJredisOverflow' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(throttled.status).toBe(429)
    expect(Number(throttled.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    expect(await throttled.json()).toMatchObject({
      code: 'RATE_LIMITED',
      fallbackToManual: true,
      status: 'error',
    })
    expect(detailsCalls).toBe(ONBOARDING_LOOKUP_RATE_LIMIT_MAX)
  })

  it('falls back to 15/60s per-isolate rate limit and bounded local cache on Upstash outage', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token')
    resetRedisClientForTests()

    const userId = `redis-outage-user-${Date.now()}`
    const session = createMerchantSession({ userId })
    vi.spyOn(auth.api, 'getSession').mockResolvedValue(session)

    let detailsCalls = 0
    server.use(
      http.post(/^https:\/\/example\.upstash\.io(?:\/.*)?$/, () =>
        HttpResponse.json({ error: 'Upstash unavailable' }, { status: 503 }),
      ),
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) => {
        detailsCalls += 1
        const placeId = decodeURIComponent(String(params[0] ?? ''))
        return HttpResponse.json({
          id: placeId,
          displayName: { text: `Fallback Place ${placeId}` },
          primaryType: 'cafe',
          types: ['cafe'],
        })
      }),
    )

    for (let i = 0; i < ONBOARDING_LOOKUP_RATE_LIMIT_MAX; i += 1) {
      const res = await resolveMapsLinkHandler(
        new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
          body: JSON.stringify({ placeId: `ChIJoutageItem${i}` }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      expect(res.status).toBe(200)
    }
    expect(detailsCalls).toBe(ONBOARDING_LOOKUP_RATE_LIMIT_MAX)

    const throttled = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJoutageOverflow' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(throttled.status).toBe(429)
    expect(Number(throttled.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    expect(await throttled.json()).toMatchObject({
      code: 'RATE_LIMITED',
      fallbackToManual: true,
      status: 'error',
    })

    const cachedHit = await resolveMapsLinkHandler(
      new NextRequest('http://localhost:3000/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ placeId: 'ChIJoutageItem0' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    expect(cachedHit.status).toBe(200)
    expect(await cachedHit.json()).toMatchObject({
      cached: true,
      status: 'resolved',
    })
    expect(detailsCalls).toBe(ONBOARDING_LOOKUP_RATE_LIMIT_MAX)
  })
})
