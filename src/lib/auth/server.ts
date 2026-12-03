import type { Redis } from '@upstash/redis'
import type { SecondaryStorage } from 'better-auth'

import type { AppLocale } from '@/lib/i18n/locales'

import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { organization } from 'better-auth/plugins'
import { desc, eq } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'

import { db } from '@/db'
import * as authSchema from '@/db/schema/auth'
import {
  DEFAULT_BASE_DOMAIN,
  extractHostnameWithoutPort,
  isLoopbackHost,
} from '@/lib/config/routing'
import { sendPasswordResetEmail, sendVerificationEmail } from '@/lib/email/auth'
import { env } from '@/lib/env'
import { getTrustedProxyConfig } from '@/lib/http/client-ip'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  NEXT_LOCALE_COOKIE,
  resolveSupportedLocale,
} from '@/lib/i18n/locales'
import { getRawRedisClient, isRedisConfigured } from '@/lib/redis'

import 'server-only'

const BETTER_AUTH_KEY_PREFIX = 'better-auth:'
const MAX_AUTH_FALLBACK_ENTRIES = 10_000

interface LocalCounterEntry {
  count: number
  resetAt: number
}

const authRateLimitFallback = new Map<string, LocalCounterEntry>()

function pruneExpiredFallbackCounters(incomingKey: string, now: number): void {
  if (
    authRateLimitFallback.has(incomingKey) ||
    authRateLimitFallback.size < MAX_AUTH_FALLBACK_ENTRIES
  ) {
    return
  }

  for (const [key, entry] of authRateLimitFallback) {
    if (now >= entry.resetAt) {
      authRateLimitFallback.delete(key)
    }
  }

  while (authRateLimitFallback.size >= MAX_AUTH_FALLBACK_ENTRIES) {
    const oldestKey = authRateLimitFallback.keys().next().value
    if (oldestKey === undefined) break
    authRateLimitFallback.delete(oldestKey)
  }
}

function incrementLocalAuthCounter(prefixedKey: string, ttlSeconds: number): number {
  const now = Date.now()
  pruneExpiredFallbackCounters(prefixedKey, now)

  const existing = authRateLimitFallback.get(prefixedKey)
  if (existing && now < existing.resetAt) {
    existing.count += 1
    return existing.count
  }

  authRateLimitFallback.set(prefixedKey, {
    count: 1,
    resetAt: now + ttlSeconds * 1_000,
  })
  return 1
}

function formatSecondaryStorageValue(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null
  }
  return typeof value === 'string' ? value : JSON.stringify(value)
}

export function createUpstashSecondaryStorage(redisClient?: Redis | null): SecondaryStorage {
  const resolveRedis = (): Redis | null =>
    redisClient === undefined ? getRawRedisClient() : redisClient

  return {
    delete: async key => {
      const prefixed = `${BETTER_AUTH_KEY_PREFIX}${key}`
      const redis = resolveRedis()
      if (!redis) return
      try {
        await redis.del(prefixed)
      } catch (error) {
        console.warn('[Better Auth SecondaryStorage] delete failed:', error)
      }
    },
    get: async key => {
      const prefixed = `${BETTER_AUTH_KEY_PREFIX}${key}`
      const redis = resolveRedis()
      if (!redis) return null
      try {
        const value = await redis.get<unknown>(prefixed)
        return formatSecondaryStorageValue(value)
      } catch (error) {
        console.warn('[Better Auth SecondaryStorage] get failed:', error)
        return null
      }
    },
    getAndDelete: async key => {
      const prefixed = `${BETTER_AUTH_KEY_PREFIX}${key}`
      const redis = resolveRedis()
      if (!redis) return null
      try {
        const value = await redis.getdel<unknown>(prefixed)
        return formatSecondaryStorageValue(value)
      } catch (error) {
        console.warn('[Better Auth SecondaryStorage] getAndDelete failed:', error)
        return null
      }
    },
    increment: async (key, ttl) => {
      const prefixed = `${BETTER_AUTH_KEY_PREFIX}${key}`
      const safeTtl = Math.max(1, Math.ceil(ttl))
      const redis = resolveRedis()
      if (!redis) {
        return incrementLocalAuthCounter(prefixed, safeTtl)
      }
      try {
        const results = await redis
          .multi()
          .incr(prefixed)
          .expire(prefixed, safeTtl, 'NX')
          .exec<[number, number]>()
        const count = Number(results[0])
        if (!Number.isFinite(count)) {
          throw new TypeError('Unexpected Redis increment result')
        }
        return count
      } catch (error) {
        console.warn('[Better Auth SecondaryStorage] increment failed, using fallback:', error)
        return incrementLocalAuthCounter(prefixed, safeTtl)
      }
    },
    set: async (key, value, ttl) => {
      const prefixed = `${BETTER_AUTH_KEY_PREFIX}${key}`
      const redis = resolveRedis()
      if (!redis) return
      try {
        if (ttl !== undefined) {
          if (ttl <= 0) {
            await redis.del(prefixed)
            return
          }
          await redis.set(prefixed, value, { ex: Math.ceil(ttl) })
          return
        }
        await redis.set(prefixed, value)
      } catch (error) {
        console.warn('[Better Auth SecondaryStorage] set failed:', error)
      }
    },
  }
}

export function resetAuthSecondaryStorageFallbackForTests(): void {
  authRateLimitFallback.clear()
}

function buildTrustedOrigins(): string[] {
  const origins = new Set<string>()
  const betterAuthUrl =
    env.BETTER_AUTH_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000'

  try {
    const parsed = new URL(betterAuthUrl)
    origins.add(parsed.origin)
    const parsedHost = extractHostnameWithoutPort(parsed.hostname)
    if (process.env.NODE_ENV !== 'production' && parsedHost && isLoopbackHost(parsedHost)) {
      origins.add('http://localhost:3000')
    }
  } catch {
    if (process.env.NODE_ENV !== 'production') {
      origins.add('http://localhost:3000')
    }
  }

  const rawBaseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN
  const baseHost = extractHostnameWithoutPort(rawBaseDomain)?.replace(/^\./, '')
  if (baseHost && !isLoopbackHost(baseHost)) {
    origins.add(`https://${baseHost}`)
    origins.add(`https://www.${baseHost}`)
  }

  return [...origins]
}

function readCookieFromHeader(
  cookieHeader: string | null | undefined,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim()
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex === -1) continue
    if (trimmed.slice(0, eqIndex) === name) {
      const rawValue = trimmed.slice(eqIndex + 1)
      try {
        return decodeURIComponent(rawValue)
      } catch {
        return rawValue
      }
    }
  }
  return undefined
}

async function resolveAuthEmailLocale(request?: Request): Promise<AppLocale> {
  const headerLocale = readCookieFromHeader(request?.headers.get('cookie'), NEXT_LOCALE_COOKIE)
  if (headerLocale !== undefined) {
    return isSupportedLocale(headerLocale) ? headerLocale : DEFAULT_LOCALE
  }
  try {
    const cookieStore = await cookies()
    return resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch {
    return DEFAULT_LOCALE
  }
}

/**
 * Computes the cookie domain for session persistence. In production, sets
 * `.${env.NEXT_PUBLIC_BASE_DOMAIN}` (e.g. `.meracikweb.id`) to allow cross-subdomain sharing while
 * guarding loopback hosts. In development, returns localhost to support local cross-subdomain
 * sessions.
 */
export function getSessionCookieDomain(
  nodeEnv: string = process.env.NODE_ENV || 'development',
  baseDomain?: string,
): string | undefined {
  if (nodeEnv === 'development') return 'localhost'
  if (nodeEnv !== 'production') return undefined

  const rawDomain = baseDomain ?? env.NEXT_PUBLIC_BASE_DOMAIN
  if (!rawDomain) return undefined

  const host = extractHostnameWithoutPort(rawDomain)
  if (!host || isLoopbackHost(host)) {
    return undefined
  }

  return host.startsWith('.') ? host : `.${host}`
}

const isTestEnv = process.env.NODE_ENV === 'test'
const googleClientId = env.GOOGLE_CLIENT_ID || (isTestEnv ? 'test_google_client_id' : undefined)
const googleClientSecret =
  env.GOOGLE_CLIENT_SECRET || (isTestEnv ? 'test_google_client_secret' : undefined)

export function createAuthServer(options?: {
  rateLimitEnabled?: boolean
  secondaryStorage?: SecondaryStorage
}) {
  const cookieDomain = getSessionCookieDomain()
  const proxyConfig = getTrustedProxyConfig()
  const redisConfigured = Boolean(options?.secondaryStorage) || isRedisConfigured()
  const isProductionEnv = (process.env.NODE_ENV ?? env.NODE_ENV) === 'production'
  const rateLimitEnabled = options?.rateLimitEnabled ?? isProductionEnv

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000',
    trustedOrigins: buildTrustedOrigins(),
    advanced: {
      crossSubDomainCookies: cookieDomain ? { domain: cookieDomain, enabled: true } : undefined,
      defaultCookieAttributes: cookieDomain ? { domain: cookieDomain } : undefined,
      ipAddress: {
        ipAddressHeaders: proxyConfig.ipAddressHeaders,
        ipv6Subnet: proxyConfig.ipv6Subnet,
        ...(proxyConfig.trustedProxies.length > 0
          ? { trustedProxies: proxyConfig.trustedProxies }
          : {}),
      },
    },
    ...(redisConfigured
      ? {
          secondaryStorage: options?.secondaryStorage ?? createUpstashSecondaryStorage(),
          rateLimit: {
            enabled: rateLimitEnabled,
            storage: 'secondary-storage' as const,
          },
        }
      : {}),
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        account: authSchema.account,
        invitation: authSchema.invitation,
        member: authSchema.member,
        organization: authSchema.organization,
        session: authSchema.session,
        user: authSchema.user,
        verification: authSchema.verification,
      },
    }),
    databaseHooks: {
      session: {
        create: {
          before: async session => {
            if (
              typeof session.activeOrganizationId === 'string' &&
              session.activeOrganizationId.length > 0
            ) {
              return
            }
            if (typeof session.userId !== 'string' || session.userId.length === 0) {
              return { data: { activeOrganizationId: null } }
            }

            const [newestTenant] = await db
              .select({ id: authSchema.organization.id })
              .from(authSchema.organization)
              .innerJoin(
                authSchema.member,
                eq(authSchema.member.organizationId, authSchema.organization.id),
              )
              .where(eq(authSchema.member.userId, session.userId))
              .orderBy(desc(authSchema.organization.createdAt))
              .limit(1)

            return {
              data: {
                activeOrganizationId: newestTenant?.id ?? null,
              },
            }
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      sendResetPassword: async ({ user, url }, request) => {
        const locale = await resolveAuthEmailLocale(request)
        await sendPasswordResetEmail({
          actionUrl: url,
          locale,
          to: user.email,
        })
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendVerificationEmail: async ({ user, url }, request) => {
        const locale = await resolveAuthEmailLocale(request)
        await sendVerificationEmail({
          actionUrl: url,
          locale,
          to: user.email,
        })
      },
    },
    plugins: [
      organization({
        schema: {
          organization: {
            additionalFields: {
              address: { type: 'string', required: false },
              businessType: { type: 'string', required: false },
              category: { type: 'string', required: false },
              city: { type: 'string', required: false },
              customDomain: { type: 'string', required: false },
              defaultLocale: { type: 'string', defaultValue: 'id', required: false },
              domainActiveUntil: { type: 'date', required: false },
              googleMapsUrl: { type: 'string', required: false },
              googlePlaceId: { type: 'string', required: false },
              googlePlaceTypes: { type: 'json', required: false },
              operatingHours: { type: 'json', required: false },
              packageTier: { type: 'string', required: false },
              phone: { type: 'string', required: false },
              siteActiveUntil: { type: 'date', required: false },
              status: { type: 'string', defaultValue: 'draft', required: false },
              transactionIntent: { type: 'string', defaultValue: 'direct_order', required: false },
            },
          },
        },
      }),
    ],
    secret: isTestEnv
      ? env.BETTER_AUTH_SECRET || 'test_better_auth_secret_at_least_32_characters_long'
      : env.BETTER_AUTH_SECRET,
    socialProviders: {
      google: {
        clientId: googleClientId ?? '',
        clientSecret: googleClientSecret ?? '',
        enabled: Boolean(googleClientId && googleClientSecret),
      },
    },
  })
}

const baseAuth = createAuthServer()
export interface SessionPayload {
  session: {
    id: string
    activeOrganizationId?: string | null
    createdAt: Date
    expiresAt: Date
    ipAddress?: string | null
    token: string
    updatedAt: Date
    userAgent?: string | null
    userId: string
  }
  user: {
    id: string
    name: string
    createdAt: Date
    email: string
    emailVerified: boolean
    image?: string | null
    role?: string | null
    updatedAt: Date
  }
}

export interface SessionResult {
  data: SessionPayload | null
  error: null
}

const getSessionFromHeaders = async (customHeaders?: Headers): Promise<SessionResult> => {
  try {
    const reqHeaders = customHeaders ?? (await headers())
    const session = await baseAuth.api.getSession({ headers: reqHeaders })
    if (!session) {
      return { data: null, error: null }
    }
    return {
      error: null,
      data: {
        session: session.session as unknown as typeof authSchema.session.$inferSelect,
        user: session.user as unknown as typeof authSchema.user.$inferSelect,
      },
    }
  } catch {
    return { data: null, error: null }
  }
}

export interface BetterAuthServer {
  api: typeof baseAuth.api
  handler: typeof baseAuth.handler
  options: typeof baseAuth.options
  getSession: (customHeaders?: Headers) => Promise<SessionResult>
}

export const auth: BetterAuthServer = Object.assign(baseAuth, {
  getSession: getSessionFromHeaders,
})

function hasSessionCookie(reqHeaders: Headers): boolean {
  const cookieHeader = reqHeaders.get('cookie')
  return Boolean(
    readCookieFromHeader(cookieHeader, 'better-auth.session_token') ||
    readCookieFromHeader(cookieHeader, '__Secure-better-auth.session_token'),
  )
}

/**
 * Persists the active Tenant ID on the current Better Auth session. Uses
 * `auth.api.setActiveOrganization` when session cookies are present in request headers, and falls
 * back to Better Auth's `internalAdapter.updateSession` when mocked test sessions lack HTTP cookie
 * headers.
 */
export async function setActiveTenantForSession(
  sessionPayload: SessionPayload,
  tenantId: string | null,
  customHeaders?: Headers,
): Promise<void> {
  let reqHeaders: Headers
  if (customHeaders) {
    reqHeaders = customHeaders
  } else {
    try {
      reqHeaders = await headers()
    } catch {
      reqHeaders = new Headers()
    }
  }

  if (hasSessionCookie(reqHeaders)) {
    await baseAuth.api.setActiveOrganization({
      body: { organizationId: tenantId },
      headers: reqHeaders,
    })
    return
  }

  if (sessionPayload.session?.token) {
    const ctx = await baseAuth.$context
    await ctx.internalAdapter.updateSession(sessionPayload.session.token, {
      activeOrganizationId: tenantId,
      updatedAt: new Date(),
    })
  }
}

/**
 * Per-request cached helper to retrieve the authenticated session in React Server Components,
 * Server Actions, or Route Handlers.
 */
export const getSession = cache(async (customHeaders?: Headers): Promise<SessionResult> => {
  return auth.getSession(customHeaders)
})
/**
 * Server guard ensuring the request is authenticated. Redirects unauthenticated requests to
 * `/login`.
 */
export const requireAuth = cache(async (customHeaders?: Headers) => {
  const { data: session } = await getSession(customHeaders)
  if (!session?.user) {
    redirect('/login')
  }
  return session
})
