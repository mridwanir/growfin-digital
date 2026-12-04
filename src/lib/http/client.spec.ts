import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import {
  fetchJsonWithResilience,
  fetchWithResilience,
  HttpTimeoutError,
  HttpUpstreamError,
} from './client'

vi.mock('server-only', () => ({}))

describe('shared resilient HTTP fetch client', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('invokes fetch with (urlString, RequestInit) and parses JSON via fetchJsonWithResilience', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    )

    const payload = await fetchJsonWithResilience(
      'https://api.example.test/v1/items',
      {
        headers: { Authorization: 'Bearer secret' },
        method: 'GET',
      },
      { schema: z.object({ ok: z.boolean() }) },
    )

    expect(payload).toEqual({ ok: true })
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.example.test/v1/items',
      expect.objectContaining({
        headers: { Authorization: 'Bearer secret' },
        method: 'GET',
        signal: expect.any(AbortSignal),
      }),
    )
    expect(typeof fetchSpy.mock.calls[0]?.[0]).toBe('string')
  })

  it('validates parsed JSON through options.schema and rejects invalid payloads', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: 'not-a-boolean' }), { status: 200 }))

    await expect(
      fetchJsonWithResilience(
        'https://api.example.test/v1/invalid-shape',
        { method: 'GET' },
        { fetchFn, maxRetries: 0, schema: z.object({ ok: z.boolean() }) },
      ),
    ).rejects.toThrow()
  })

  it('throws HttpUpstreamError with diagnostics and cancels body on terminal non-OK response', async () => {
    const rawResponse = new Response('{"error":"bad gateway"}', {
      headers: { 'x-request-id': 'req-42' },
      status: 502,
    })

    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(rawResponse)

    await expect(
      fetchWithResilience(
        'https://api.example.test/v1/fail',
        { method: 'GET' },
        { fetchFn, maxRetries: 0 },
      ),
    ).rejects.toMatchObject({
      name: 'HttpUpstreamError',
      bodyText: '{"error":"bad gateway"}',
      status: 502,
      url: 'https://api.example.test/v1/fail',
    })

    const caught = await fetchWithResilience(
      'https://api.example.test/v1/fail',
      { method: 'GET' },
      {
        maxRetries: 0,
        fetchFn: vi.fn<typeof fetch>().mockResolvedValueOnce(
          new Response('upstream failure', {
            headers: { 'x-trace': 'trace-1' },
            status: 503,
          }),
        ),
      },
    ).catch((error: unknown) => error)

    expect(caught).toBeInstanceOf(HttpUpstreamError)
    expect((caught as HttpUpstreamError).headers.get('x-trace')).toBe('trace-1')
    expect((caught as HttpUpstreamError).bodyText).toBe('upstream failure')
  })

  it('does not retry POST requests by default even when upstream returns 503', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('service unavailable', { status: 503 }))

    await expect(
      fetchWithResilience(
        'https://api.example.test/v1/orders',
        { body: '{}', method: 'POST' },
        { fetchFn, maxRetries: 2 },
      ),
    ).rejects.toBeInstanceOf(HttpUpstreamError)

    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('retries POST only when POST is explicitly included in retryMethods', async () => {
    const retriedBodyCancel = vi.fn().mockResolvedValue(undefined)
    const firstResponse = new Response('rate limited', { status: 429 })
    if (firstResponse.body) {
      vi.spyOn(firstResponse.body, 'cancel').mockImplementation(retriedBodyCancel)
    }

    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(firstResponse)
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'ok' }), { status: 200 }))

    vi.spyOn(Math, 'random').mockReturnValue(0.5)

    const promise = fetchJsonWithResilience(
      'https://api.example.test/v1/idempotent-post',
      { body: '{}', method: 'POST' },
      {
        baseDelayMs: 100,
        fetchFn,
        maxDelayMs: 1000,
        maxRetries: 2,
        retryMethods: ['POST'],
        schema: z.object({ id: z.string() }),
      },
    )

    await vi.advanceTimersByTimeAsync(50)
    await expect(promise).resolves.toEqual({ id: 'ok' })
    expect(fetchFn).toHaveBeenCalledTimes(2)
    expect(retriedBodyCancel).toHaveBeenCalledTimes(1)
  })

  it('uses full-jitter exponential backoff across retryable status codes and transient network errors', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)

    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('network reset'))
      .mockResolvedValueOnce(new Response('timeout', { status: 408 }))
      .mockResolvedValueOnce(new Response('conflict', { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ recovered: true }), { status: 200 }))

    const promise = fetchJsonWithResilience(
      'https://api.example.test/v1/status',
      { method: 'GET' },
      {
        baseDelayMs: 100,
        fetchFn,
        maxDelayMs: 5000,
        maxRetries: 3,
        schema: z.object({ recovered: z.boolean() }),
      },
    )

    // Attempt 0 fails -> jitter = 0.5 * (100 * 2^0) = 50ms
    await vi.advanceTimersByTimeAsync(49)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchFn).toHaveBeenCalledTimes(2)

    // Attempt 1 fails (408) -> jitter = 0.5 * (100 * 2^1) = 100ms
    await vi.advanceTimersByTimeAsync(99)
    expect(fetchFn).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchFn).toHaveBeenCalledTimes(3)

    // Attempt 2 fails (409) -> jitter = 0.5 * (100 * 2^2) = 200ms
    await vi.advanceTimersByTimeAsync(199)
    expect(fetchFn).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(1)

    await expect(promise).resolves.toEqual({ recovered: true })
    expect(fetchFn).toHaveBeenCalledTimes(4)
  })

  it('honors x-should-retry true and false precedence', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)

    // x-should-retry: true forces retry even on HTTP 418 for retryable method
    const forceRetryFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('teapot', { headers: { 'x-should-retry': 'true' }, status: 418 }),
      )
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))

    const forcedPromise = fetchWithResilience(
      'https://api.example.test/v1/force',
      { method: 'GET' },
      { baseDelayMs: 10, fetchFn: forceRetryFn, maxRetries: 1 },
    )
    await vi.advanceTimersByTimeAsync(0)
    const forcedRes = await forcedPromise
    expect(forcedRes.status).toBe(200)
    expect(forceRetryFn).toHaveBeenCalledTimes(2)

    // x-should-retry: false suppresses retry even on HTTP 503
    const suppressRetryFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('down', { headers: { 'x-should-retry': 'false' }, status: 503 }),
      )

    await expect(
      fetchWithResilience(
        'https://api.example.test/v1/suppress',
        { method: 'GET' },
        { fetchFn: suppressRetryFn, maxRetries: 2 },
      ),
    ).rejects.toBeInstanceOf(HttpUpstreamError)
    expect(suppressRetryFn).toHaveBeenCalledTimes(1)
  })

  it('honors retry-after-ms and Retry-After (seconds and HTTP-date) capped by maxDelayMs and remaining budget', async () => {
    // 1. retry-after-ms capped by maxDelayMs
    const retryAfterMsFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('slow down', { headers: { 'retry-after-ms': '9000' }, status: 429 }),
      )
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))

    const msPromise = fetchWithResilience(
      'https://api.example.test/v1/ra-ms',
      { method: 'GET' },
      { fetchFn: retryAfterMsFn, maxDelayMs: 500, maxRetries: 1, totalTimeoutMs: 5000 },
    )

    await vi.advanceTimersByTimeAsync(499)
    expect(retryAfterMsFn).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect((await msPromise).status).toBe(200)
    expect(retryAfterMsFn).toHaveBeenCalledTimes(2)

    // 2. Retry-After in seconds
    const retryAfterSecFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('slow down', { headers: { 'Retry-After': '1' }, status: 503 }),
      )
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))

    const secPromise = fetchWithResilience(
      'https://api.example.test/v1/ra-sec',
      { method: 'GET' },
      { fetchFn: retryAfterSecFn, maxDelayMs: 5000, maxRetries: 1, totalTimeoutMs: 5000 },
    )
    await vi.advanceTimersByTimeAsync(999)
    expect(retryAfterSecFn).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect((await secPromise).status).toBe(200)

    // 3. Retry-After as HTTP-date
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'))
    const retryAfterDateFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('slow down', {
          headers: { 'Retry-After': 'Fri, 04 Dec 2026 12:00:02 GMT' },
          status: 429,
        }),
      )
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))

    const datePromise = fetchWithResilience(
      'https://api.example.test/v1/ra-date',
      { method: 'GET' },
      { fetchFn: retryAfterDateFn, maxDelayMs: 5000, maxRetries: 1, totalTimeoutMs: 5000 },
    )
    await vi.advanceTimersByTimeAsync(1999)
    expect(retryAfterDateFn).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect((await datePromise).status).toBe(200)

    // 4. Retry-After exceeding remaining totalTimeoutMs fails immediately without sleeping past deadline
    const overBudgetFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('retry later', { headers: { 'Retry-After': '10' }, status: 429 }),
      )

    await expect(
      fetchWithResilience(
        'https://api.example.test/v1/over-budget',
        { method: 'GET' },
        { fetchFn: overBudgetFn, maxDelayMs: 5000, maxRetries: 1, totalTimeoutMs: 1000 },
      ),
    ).rejects.toBeInstanceOf(HttpUpstreamError)
    expect(overBudgetFn).toHaveBeenCalledTimes(1)
  })

  it('retries per-attempt TimeoutError when total deadline permits and aborts immediately on total timeout or caller abort', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)

    // 1. Per-attempt timeout retries and succeeds
    const perAttemptFn = vi.fn<typeof fetch>((_url, init) => {
      if (perAttemptFn.mock.calls.length === 1) {
        const { promise, reject } = Promise.withResolvers<Response>()
        init?.signal?.addEventListener(
          'abort',
          () => {
            reject(init.signal?.reason ?? new DOMException('Timed out', 'TimeoutError'))
          },
          { once: true },
        )
        return promise
      }
      return Promise.resolve(new Response('ok', { status: 200 }))
    })

    const perAttemptPromise = fetchWithResilience(
      'https://api.example.test/v1/slow-once',
      { method: 'GET' },
      {
        baseDelayMs: 10,
        fetchFn: perAttemptFn,
        maxRetries: 1,
        perAttemptTimeoutMs: 50,
        totalTimeoutMs: 500,
      },
    )

    await vi.advanceTimersByTimeAsync(60)
    const okRes = await perAttemptPromise
    expect(okRes.status).toBe(200)
    expect(perAttemptFn).toHaveBeenCalledTimes(2)

    // 2. Total timeout cancels immediately and throws HttpTimeoutError
    const alwaysHangFn = vi.fn<typeof fetch>((_url, init) => {
      const { promise, reject } = Promise.withResolvers<Response>()
      init?.signal?.addEventListener(
        'abort',
        () => {
          reject(init.signal?.reason ?? new DOMException('Timed out', 'TimeoutError'))
        },
        { once: true },
      )
      return promise
    })

    const totalTimeoutPromise = fetchWithResilience(
      'https://api.example.test/v1/always-hang',
      { method: 'GET' },
      {
        baseDelayMs: 10,
        fetchFn: alwaysHangFn,
        maxRetries: 3,
        perAttemptTimeoutMs: 40,
        totalTimeoutMs: 70,
      },
    ).catch((error: unknown) => error)

    await vi.advanceTimersByTimeAsync(80)
    expect(await totalTimeoutPromise).toBeInstanceOf(HttpTimeoutError)

    // 3. Caller AbortSignal cancels immediately without retrying
    const callerController = new AbortController()
    const callerAbortFn = vi.fn<typeof fetch>((_url, init) => {
      const { promise, reject } = Promise.withResolvers<Response>()
      init?.signal?.addEventListener(
        'abort',
        () => {
          reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'))
        },
        { once: true },
      )
      return promise
    })

    const callerAbortPromise = fetchWithResilience(
      'https://api.example.test/v1/caller-abort',
      { method: 'GET', signal: callerController.signal },
      {
        fetchFn: callerAbortFn,
        maxRetries: 2,
        perAttemptTimeoutMs: 1000,
        totalTimeoutMs: 5000,
      },
    ).catch((error: unknown) => error)

    callerController.abort(new DOMException('Caller cancelled', 'AbortError'))
    expect(await callerAbortPromise).toBeInstanceOf(DOMException)
    expect(callerAbortFn).toHaveBeenCalledTimes(1)
  })
})
