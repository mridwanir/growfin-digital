import type { Redis } from '@upstash/redis'

import type { authClient } from './client'
import type { AuthSession, AuthUser } from './server'

import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

import { resetRedisClientForTests } from '@/lib/redis'

import {
  auth,
  createAuthServer,
  createUpstashSecondaryStorage,
  getSession,
  getSessionCookieDomain,
  resetAuthSecondaryStorageFallbackForTests,
} from './server'

vi.mock('server-only', () => ({}))
describe('Session Cookie Domain Configuration', () => {
  it('returns .meracikweb.id in production to support cross-subdomain sessions', () => {
    expect(getSessionCookieDomain('production', 'meracikweb.id')).toBe('.meracikweb.id')
    expect(getSessionCookieDomain('production', '.meracikweb.id')).toBe('.meracikweb.id')
  })

  it('returns undefined in production for loopback hosts and empty domains', () => {
    expect(getSessionCookieDomain('production', 'localhost')).toBeUndefined()
    expect(getSessionCookieDomain('production', 'localhost:3000')).toBeUndefined()
    expect(getSessionCookieDomain('production', 'foo.localhost')).toBeUndefined()
    expect(getSessionCookieDomain('production', '127.0.0.1')).toBeUndefined()
    expect(getSessionCookieDomain('production', '127.0.0.1:3000')).toBeUndefined()
    expect(getSessionCookieDomain('production', '[::1]')).toBeUndefined()
    expect(getSessionCookieDomain('production', '[::1]:3000')).toBeUndefined()
    expect(getSessionCookieDomain('production', '::1')).toBeUndefined()
    expect(getSessionCookieDomain('production', '')).toBeUndefined()
  })

  it('returns localhost in development to support local cross-subdomain sessions', () => {
    expect(getSessionCookieDomain('development', 'meracikweb.id')).toBe('localhost')
  })

  it('returns undefined in test environment', () => {
    expect(getSessionCookieDomain('test', 'meracikweb.id')).toBeUndefined()
  })
})

describe('Better Auth SecondaryStorage and IP configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    resetRedisClientForTests()
    resetAuthSecondaryStorageFallbackForTests()
  })

  it('prefixes keys with better-auth: and maps get, getAndDelete, set, delete, and increment to Redis commands', async () => {
    const exec = vi.fn().mockResolvedValue([2, 1])
    const expire = vi.fn().mockReturnValue({ exec })
    const incr = vi.fn().mockReturnValue({ expire })
    const multi = vi.fn().mockReturnValue({ incr })
    const get = vi.fn().mockResolvedValue('{"session":{"id":"s1"}}')
    const getdel = vi.fn().mockResolvedValue('{"token":"t1"}')
    const set = vi.fn().mockResolvedValue('OK')
    const del = vi.fn().mockResolvedValue(1)

    const mockRedis = { del, get, getdel, multi, set } as unknown as Redis
    const storage = createUpstashSecondaryStorage(mockRedis)

    expect(await storage.get('tok-1')).toBe('{"session":{"id":"s1"}}')
    expect(get).toHaveBeenCalledWith('better-auth:tok-1')

    expect(await storage.getAndDelete('verify-1')).toBe('{"token":"t1"}')
    expect(getdel).toHaveBeenCalledWith('better-auth:verify-1')

    await storage.set('tok-1', '{"a":1}', 120)
    expect(set).toHaveBeenCalledWith('better-auth:tok-1', '{"a":1}', { ex: 120 })

    await storage.set('tok-perm', '{"b":2}')
    expect(set).toHaveBeenCalledWith('better-auth:tok-perm', '{"b":2}')

    await storage.set('tok-expired', '{"c":3}', 0)
    expect(del).toHaveBeenCalledWith('better-auth:tok-expired')

    await storage.delete('tok-1')
    expect(del).toHaveBeenCalledWith('better-auth:tok-1')

    expect(await storage.increment('127.0.0.1|/sign-in/email', 10)).toBe(2)
    expect(multi).toHaveBeenCalledTimes(1)
    expect(incr).toHaveBeenCalledWith('better-auth:127.0.0.1|/sign-in/email')
    expect(expire).toHaveBeenCalledWith('better-auth:127.0.0.1|/sign-in/email', 10, 'NX')
  })

  it('degrades gracefully on Redis errors without throwing across all SecondaryStorage methods', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const failingRedis = {
      del: vi.fn().mockRejectedValue(new Error('ECONNRESET')),
      get: vi.fn().mockRejectedValue(new Error('timeout')),
      getdel: vi.fn().mockRejectedValue(new Error('500')),
      set: vi.fn().mockRejectedValue(new Error('503')),
      multi: vi.fn().mockReturnValue({
        incr: vi.fn().mockReturnValue({
          expire: vi.fn().mockReturnValue({
            exec: vi.fn().mockRejectedValue(new Error('Redis down')),
          }),
        }),
      }),
    } as unknown as Redis

    const storage = createUpstashSecondaryStorage(failingRedis)

    await expect(storage.get('k')).resolves.toBeNull()
    await expect(storage.getAndDelete('k')).resolves.toBeNull()
    await expect(storage.set('k', 'v', 60)).resolves.toBeUndefined()
    await expect(storage.delete('k')).resolves.toBeUndefined()
    await expect(storage.increment('rate-k', 10)).resolves.toBe(1)
    await expect(storage.increment('rate-k', 10)).resolves.toBe(2)
    expect(warnSpy).toHaveBeenCalled()
  })

  it('wires advanced.ipAddress from getTrustedProxyConfig and attaches secondaryStorage only when Redis is configured', () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
    vi.stubEnv('TRUSTED_PROXIES', '')
    vi.stubEnv('TRUSTED_PROXY_HEADER', '')

    const offlineAuth = createAuthServer()
    expect(offlineAuth.options.secondaryStorage).toBeUndefined()
    expect(offlineAuth.options.rateLimit).toBeUndefined()
    expect(offlineAuth.options.advanced?.ipAddress).toEqual({
      ipAddressHeaders: ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'],
      ipv6Subnet: 64,
    })

    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://mock-redis.upstash.io')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'mock-token')
    vi.stubEnv('TRUSTED_PROXY_HEADER', 'cf-connecting-ip')
    vi.stubEnv('TRUSTED_PROXIES', '10.0.0.0/8, 192.168.1.1')

    const redisTestAuth = createAuthServer()
    expect(redisTestAuth.options.secondaryStorage).toBeDefined()
    expect(redisTestAuth.options.rateLimit).toEqual({
      enabled: false,
      storage: 'secondary-storage',
    })

    const prodAuth = createAuthServer({ rateLimitEnabled: true })
    expect(prodAuth.options.secondaryStorage).toBeDefined()
    expect(prodAuth.options.rateLimit).toEqual({
      enabled: true,
      storage: 'secondary-storage',
    })
    expect(prodAuth.options.advanced?.ipAddress).toEqual({
      ipv6Subnet: 64,
      trustedProxies: ['10.0.0.0/8', '192.168.1.1'],
      ipAddressHeaders: [
        'cf-connecting-ip',
        'x-vercel-forwarded-for',
        'x-real-ip',
        'x-forwarded-for',
      ],
    })
  })
})

describe('Better Auth native inference and exports', () => {
  it('preserves full Auth<Options> surface and exports AuthSession/AuthUser without phantom role', () => {
    expect(typeof auth.fetch).toBe('function')
    expect(auth.$context).toBeInstanceOf(Promise)
    expect(auth.$ERROR_CODES).toBeDefined()

    expectTypeOf<AuthSession>().toEqualTypeOf<typeof auth.$Infer.Session>()
    expectTypeOf<AuthUser>().toEqualTypeOf<AuthSession['user']>()
    expectTypeOf<AuthSession['session']['activeOrganizationId']>().toEqualTypeOf<
      string | null | undefined
    >()
    expectTypeOf<'role' extends keyof AuthUser ? true : false>().toEqualTypeOf<false>()
  })

  it('infers custom organization additionalFields on authClient via inferOrgAdditionalFields', () => {
    type ClientOrg = typeof authClient.$Infer.Organization
    type ClientSession = typeof authClient.$Infer.Session

    expectTypeOf<ClientSession['session']['activeOrganizationId']>().toEqualTypeOf<
      string | null | undefined
    >()
    expectTypeOf<ClientOrg>().toHaveProperty('businessType')
    expectTypeOf<ClientOrg>().toHaveProperty('transactionIntent')
    expectTypeOf<ClientOrg>().toHaveProperty('defaultLocale')
    expectTypeOf<ClientOrg>().toHaveProperty('packageTier')
    expectTypeOf<ClientOrg>().toHaveProperty('status')
  })

  it('does not attach a monkey-patched auth.getSession and returns AuthSession | null directly via auth.api.getSession', async () => {
    expect('getSession' in auth).toBe(false)

    const mockSession: AuthSession = {
      session: {
        id: 'sess-unit-1',
        activeOrganizationId: 'org-unit-1',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        ipAddress: null,
        token: 'tok-unit-1',
        updatedAt: new Date(),
        userAgent: null,
        userId: 'user-unit-1',
      },
      user: {
        id: 'user-unit-1',
        name: 'Unit Merchant',
        createdAt: new Date(),
        email: 'unit@meracikweb.id',
        emailVerified: true,
        image: null,
        updatedAt: new Date(),
      },
    }

    const apiSpy = vi.spyOn(auth.api, 'getSession').mockResolvedValueOnce(mockSession)
    const customHeaders = new Headers({ cookie: 'better-auth.session_token=unit' })
    const result = await getSession(customHeaders)

    expect(apiSpy).toHaveBeenCalledWith({ headers: customHeaders })
    expect(result).toEqual(mockSession)
    expectTypeOf(result).toEqualTypeOf<AuthSession | null>()

    apiSpy.mockResolvedValueOnce(null)
    expect(await getSession(new Headers())).toBeNull()

    apiSpy.mockRejectedValueOnce(new Error('transient session error'))
    expect(await getSession(new Headers())).toBeNull()
  })
})
