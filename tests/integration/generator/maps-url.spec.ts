import type dns from 'node:dns'
import type { Mock } from 'vitest'

import { Agent } from 'undici'
import { describe, expect, it, vi } from 'vitest'

import { expandMapsUrlSafely, MapsUrlError } from '@/features/generator/maps-url'

function createSingleAddressLookup(ip: string, family: 4 | 6): typeof dns.lookup {
  const lookupImpl = (
    _hostname: string,
    optionsOrCallback: unknown,
    maybeCallback?: unknown,
  ): void => {
    const callback = (
      typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback
    ) as (err: NodeJS.ErrnoException | null, address: string, family: number) => void
    const opts =
      typeof optionsOrCallback === 'object' && optionsOrCallback !== null
        ? (optionsOrCallback as dns.LookupOptions)
        : undefined
    if (opts?.all) {
      const allCallback = callback as unknown as (
        err: NodeJS.ErrnoException | null,
        addresses: dns.LookupAddress[],
      ) => void
      allCallback(null, [{ address: ip, family }])
      return
    }
    callback(null, ip, family)
  }
  return lookupImpl as typeof dns.lookup
}

describe('expandMapsUrlSafely — SSRF DNS lookup pinning', () => {
  it.each([
    { family: 4 as const, ip: '127.0.0.1', label: 'IPv4 loopback' },
    { family: 4 as const, ip: '10.0.0.1', label: 'RFC1918 10.0.0.0/8' },
    { family: 4 as const, ip: '172.16.0.1', label: 'RFC1918 172.16.0.0/12' },
    { family: 4 as const, ip: '192.168.1.1', label: 'RFC1918 192.168.0.0/16' },
    { family: 4 as const, ip: '169.254.169.254', label: 'AWS/GCP IMDS link-local' },
    { family: 6 as const, ip: '::1', label: 'IPv6 loopback' },
    { family: 6 as const, ip: 'fc00::1', label: 'IPv6 ULA' },
    { family: 6 as const, ip: 'fe80::1', label: 'IPv6 link-local' },
    { family: 6 as const, ip: '::ffff:127.0.0.1', label: 'IPv4-mapped IPv6 dotted' },
    { family: 6 as const, ip: '::ffff:7f00:1', label: 'IPv4-mapped IPv6 hex' },
    { family: 6 as const, ip: '64:ff9b::10.0.0.1', label: 'NAT64 well-known' },
    { family: 6 as const, ip: '64:ff9b:1::1', label: 'NAT64 local-use' },
  ])('blocks DNS resolution to $label ($ip) at socket lookup time', async ({ family, ip }) => {
    const lookup = createSingleAddressLookup(ip, family)
    const target = new URL('https://maps.app.goo.gl/AbCdEf123456')

    await expect(expandMapsUrlSafely(target, { lookup })).rejects.toMatchObject({
      name: 'MapsUrlError',
      code: 'SSRF_BLOCKED',
    })
  })

  it('blocks dual-stack DNS responses containing any private IP alongside a public IP', async () => {
    const mixedLookup = ((
      _hostname: string,
      optionsOrCallback: unknown,
      maybeCallback?: unknown,
    ): void => {
      const callback = (
        typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback
      ) as (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void
      callback(null, [
        { address: '142.250.190.78', family: 4 },
        { address: '::ffff:169.254.169.254', family: 6 },
      ])
    }) as typeof dns.lookup

    await expect(
      expandMapsUrlSafely(new URL('https://maps.app.goo.gl/AbCdEf123456'), {
        lookup: mixedLookup,
      }),
    ).rejects.toBeInstanceOf(MapsUrlError)
  })

  it('adapts single-address lookup doubles even when undici requests all: true', async () => {
    const legacySingleAddressOnlyLookup = ((
      _hostname: string,
      _optionsOrCallback: unknown,
      maybeCallback?: unknown,
    ): void => {
      const callback = (
        typeof _optionsOrCallback === 'function' ? _optionsOrCallback : maybeCallback
      ) as (err: NodeJS.ErrnoException | null, address: string, family: number) => void
      callback(null, '127.0.0.1', 4)
    }) as typeof dns.lookup

    await expect(
      expandMapsUrlSafely(new URL('https://maps.app.goo.gl/AbCdEf123456'), {
        lookup: legacySingleAddressOnlyLookup,
      }),
    ).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
    })
  })
})

function createTrackedResponse(
  status: number,
  headers?: Record<string, string>,
): { cancelSpy: Mock; response: Response } {
  const cancelSpy = vi.fn(async () => undefined)
  const body = new ReadableStream({
    cancel: cancelSpy,
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2, 3]))
    },
  })
  const response = new Response(body, { headers, status })
  return { cancelSpy, response }
}

describe('expandMapsUrlSafely — redirect handling, fallbacks, and timeouts', () => {
  it('passes redirect manual, credentials omit, undici Agent dispatcher, cancels body, and stops early on /maps/place/...', async () => {
    const cancelSpies: Mock[] = []
    const seenCalls: Array<{
      credentials: RequestCredentials | undefined
      dispatcher: unknown
      method: string | undefined
      redirect: RequestRedirect | undefined
      url: string
    }> = []

    const fetchFn: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      const initWithDispatcher = init as RequestInit & { dispatcher?: unknown }
      seenCalls.push({
        credentials: init?.credentials,
        dispatcher: initWithDispatcher?.dispatcher,
        method: init?.method,
        redirect: init?.redirect,
        url,
      })

      if (url === 'https://maps.app.goo.gl/AbCdEf') {
        const tracked = createTrackedResponse(302, {
          location: 'https://maps.google.com/?cid=6014720534821581764',
        })
        cancelSpies.push(tracked.cancelSpy)
        return tracked.response
      }

      const tracked = createTrackedResponse(302, {
        location:
          'https://www.google.com/maps/place/Kopi+Nusantara/@-6.2297,106.8295,17z/data=!1s0x2e69f3e945e34b4d:0x537894c6f1a2b3c4!8m2!3d-6.229728!4d106.829541',
      })
      cancelSpies.push(tracked.cancelSpy)
      return tracked.response
    }

    const result = await expandMapsUrlSafely(new URL('https://maps.app.goo.gl/AbCdEf'), {
      fetchFn,
      lookup: createSingleAddressLookup('142.250.190.78', 4),
    })

    expect(result.pathname).toContain('/maps/place/Kopi+Nusantara')
    expect(seenCalls).toHaveLength(2)
    for (const call of seenCalls) {
      expect(call.method).toBe('HEAD')
      expect(call.redirect).toBe('manual')
      expect(call.credentials).toBe('omit')
      expect(call.dispatcher).toBeInstanceOf(Agent)
    }
    for (const spy of cancelSpies) {
      expect(spy).toHaveBeenCalledTimes(1)
    }
  })

  it('resolves relative redirect Location against current hop URL', async () => {
    const fetchFn: typeof fetch = async input => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url === 'https://www.google.com/maps?cid=123') {
        return new Response(null, {
          status: 302,
          headers: {
            location: '/maps/place/Toko+Kopi/@-6.2,106.8,17z/data=!1sChIJgUbEo8cfqokR5lP9_Wh_DaM',
          },
        })
      }
      throw new Error(`Unexpected extra fetch to ${url}`)
    }

    const result = await expandMapsUrlSafely(new URL('https://www.google.com/maps?cid=123'), {
      fetchFn,
      lookup: createSingleAddressLookup('142.250.190.78', 4),
    })

    expect(result.toString()).toBe(
      'https://www.google.com/maps/place/Toko+Kopi/@-6.2,106.8,17z/data=!1sChIJgUbEo8cfqokR5lP9_Wh_DaM',
    )
  })

  it.each([
    { expectedCode: 'UNSUPPORTED_HOST', location: 'https://evil.com/maps/place/Test' },
    { expectedCode: 'UNSUPPORTED_HOST', location: 'http://www.google.com/maps/place/Test' },
    {
      expectedCode: 'UNSUPPORTED_HOST',
      location: 'https://user:pass@www.google.com/maps/place/Test',
    },
    { expectedCode: 'UNSUPPORTED_HOST', location: 'https://www.google.com/search?q=kopi' },
    { expectedCode: 'SSRF_BLOCKED', location: 'https://169.254.169.254/latest/meta-data/' },
    { expectedCode: 'SSRF_BLOCKED', location: 'https://127.0.0.1/maps' },
    { expectedCode: 'SSRF_BLOCKED', location: 'https://[::1]/maps' },
  ])(
    'rejects disallowed redirect Location $location with $expectedCode',
    async ({ expectedCode, location }) => {
      const fetchFn: typeof fetch = async () =>
        new Response(null, {
          headers: { location },
          status: 302,
        })

      await expect(
        expandMapsUrlSafely(new URL('https://maps.app.goo.gl/AbCdEf'), {
          fetchFn,
          lookup: createSingleAddressLookup('142.250.190.78', 4),
        }),
      ).rejects.toMatchObject({
        name: 'MapsUrlError',
        code: expectedCode,
      })
    },
  )

  it('allows up to 5 redirects and rejects a 6th redirect with REDIRECT_LIMIT', async () => {
    const makeHopChain = (redirectCount: number): typeof fetch => {
      let index = 0
      return async () => {
        index += 1
        if (index <= redirectCount) {
          return new Response(null, {
            headers: { location: `https://maps.google.com/?cid=${index}` },
            status: 302,
          })
        }
        return new Response(null, { status: 200 })
      }
    }

    const okResult = await expandMapsUrlSafely(new URL('https://maps.app.goo.gl/Start'), {
      fetchFn: makeHopChain(5),
      lookup: createSingleAddressLookup('142.250.190.78', 4),
    })
    expect(okResult.toString()).toBe('https://maps.google.com/?cid=5')

    await expect(
      expandMapsUrlSafely(new URL('https://maps.app.goo.gl/Start'), {
        fetchFn: makeHopChain(6),
        lookup: createSingleAddressLookup('142.250.190.78', 4),
      }),
    ).rejects.toMatchObject({
      name: 'MapsUrlError',
      code: 'REDIRECT_LIMIT',
    })
  })

  it('falls back from HEAD to GET when server returns 405 Method Not Allowed', async () => {
    const methods: Array<string | undefined> = []
    const fetchFn: typeof fetch = async (_input, init) => {
      methods.push(init?.method)
      if (init?.method === 'HEAD') {
        return new Response(null, { status: 405 })
      }
      return new Response(null, {
        status: 302,
        headers: {
          location:
            'https://www.google.com/maps/place/Kopi/@-6.2,106.8,17z/data=!1sChIJgUbEo8cfqokR5lP9_Wh_DaM',
        },
      })
    }

    const result = await expandMapsUrlSafely(new URL('https://g.page/kopi-nusantara'), {
      fetchFn,
      lookup: createSingleAddressLookup('142.250.190.78', 4),
    })

    expect(methods).toEqual(['HEAD', 'GET'])
    expect(result.pathname).toContain('/maps/place/Kopi')
  })

  it('retries legacy goo.gl links once with ?si=1 on 404 or 200 interstitial and fails if still unresolved', async () => {
    const requestedUrls: string[] = []
    const fetchOn404: typeof fetch = async input => {
      const url = typeof input === 'string' ? input : input.toString()
      requestedUrls.push(url)
      if (!url.includes('si=1')) {
        return new Response(null, { status: 404 })
      }
      return new Response(null, {
        status: 302,
        headers: {
          location:
            'https://www.google.com/maps/place/Legacy+Place/@-6.2,106.8,17z/data=!1sChIJgUbEo8cfqokR5lP9_Wh_DaM',
        },
      })
    }

    const resolvedFrom404 = await expandMapsUrlSafely(new URL('https://goo.gl/maps/XyZ987'), {
      fetchFn: fetchOn404,
      lookup: createSingleAddressLookup('142.250.190.78', 4),
    })
    expect(requestedUrls).toEqual(['https://goo.gl/maps/XyZ987', 'https://goo.gl/maps/XyZ987?si=1'])
    expect(resolvedFrom404.pathname).toContain('/maps/place/Legacy+Place')

    const interstitialUrls: string[] = []
    const fetchOn200Interstitial: typeof fetch = async input => {
      const url = typeof input === 'string' ? input : input.toString()
      interstitialUrls.push(url)
      if (!url.includes('si=1')) {
        return new Response('<html>interstitial</html>', { status: 200 })
      }
      return new Response('<html>still dead</html>', { status: 200 })
    }

    await expect(
      expandMapsUrlSafely(new URL('https://goo.gl/maps/DeadLink'), {
        fetchFn: fetchOn200Interstitial,
        lookup: createSingleAddressLookup('142.250.190.78', 4),
      }),
    ).rejects.toMatchObject({
      name: 'MapsUrlError',
      code: 'UNRESOLVED_SHORT_LINK',
    })
    expect(interstitialUrls).toEqual([
      'https://goo.gl/maps/DeadLink',
      'https://goo.gl/maps/DeadLink?si=1',
    ])
  })

  it('enforces per-hop and total timeout bounds with MapsUrlError TIMEOUT', async () => {
    const hangingFetch: typeof fetch = (_input, init) => {
      const { promise, reject } = Promise.withResolvers<Response>()
      init?.signal?.addEventListener('abort', () => {
        reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'))
      })
      return promise
    }
    await expect(
      expandMapsUrlSafely(new URL('https://maps.app.goo.gl/SlowHop'), {
        fetchFn: hangingFetch,
        hopTimeoutMs: 25,
        lookup: createSingleAddressLookup('142.250.190.78', 4),
        totalTimeoutMs: 500,
      }),
    ).rejects.toMatchObject({
      name: 'MapsUrlError',
      code: 'TIMEOUT',
    })

    let hopIndex = 0
    const slowMultiHopFetch: typeof fetch = (_input, init) => {
      const { promise, resolve, reject } = Promise.withResolvers<Response>()
      hopIndex += 1
      const current = hopIndex
      const timer = setTimeout(() => {
        resolve(
          new Response(null, {
            headers: { location: `https://maps.google.com/?cid=${current}` },
            status: 302,
          }),
        )
      }, 30)
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'))
      })
      return promise
    }
    await expect(
      expandMapsUrlSafely(new URL('https://maps.app.goo.gl/SlowTotal'), {
        fetchFn: slowMultiHopFetch,
        hopTimeoutMs: 200,
        lookup: createSingleAddressLookup('142.250.190.78', 4),
        totalTimeoutMs: 50,
      }),
    ).rejects.toMatchObject({
      name: 'MapsUrlError',
      code: 'TIMEOUT',
    })
  })
})
