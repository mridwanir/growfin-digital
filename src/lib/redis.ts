import { Redis } from '@upstash/redis'

import { env } from '@/lib/env'

import 'server-only'

const REDIS_COMMAND_TIMEOUT_MS = 1_000
const DEFAULT_MAX_FALLBACK_CACHE_ENTRIES = 500

interface FallbackCacheEntry<T> {
  expiresAt: number
  value: T
}

export interface RedisTtlCache<T> {
  clearFallback: () => void
  get: (key: string) => Promise<T | null>
  set: (key: string, value: T) => Promise<void>
}

export interface CreateRedisTtlCacheOptions<T> {
  keyPrefix: string
  maxFallbackEntries?: number
  ttlSeconds: number
  validate?: (value: unknown) => value is T
}

const fallbackCacheClearers = new Set<() => void>()
let cachedStandardClient: Redis | null = null
let cachedRawClient: Redis | null = null
let cachedSignature: string | null = null

function getEnvString(
  key: 'UPSTASH_REDIS_REST_URL' | 'UPSTASH_REDIS_REST_TOKEN',
): string | undefined {
  if (process.env.NODE_ENV === 'test') {
    const val = process.env[key]?.trim()
    return val ? val : undefined
  }
  return env[key]?.trim() || undefined
}

function getRedisCredentials(): { token: string; url: string } | null {
  const url = getEnvString('UPSTASH_REDIS_REST_URL')
  const token = getEnvString('UPSTASH_REDIS_REST_TOKEN')
  if (!url || !token) return null
  return { token, url }
}

function syncCachedClients(url: string, token: string): void {
  const signature = `${url}\0${token}`
  if (cachedSignature !== signature) {
    cachedStandardClient = null
    cachedRawClient = null
    cachedSignature = signature
  }
}

function createRedisInstance(url: string, token: string, automaticDeserialization: boolean): Redis {
  return new Redis({
    automaticDeserialization,
    token,
    url,
    retry: {
      retries: 1,
      backoff: () => 100,
    },
    signal: () => AbortSignal.timeout(REDIS_COMMAND_TIMEOUT_MS),
  })
}

export function isRedisConfigured(): boolean {
  return getRedisCredentials() !== null
}

export function getRedisClient(): Redis | null {
  const creds = getRedisCredentials()
  if (!creds) return null

  syncCachedClients(creds.url, creds.token)
  if (!cachedStandardClient) {
    cachedStandardClient = createRedisInstance(creds.url, creds.token, true)
  }
  return cachedStandardClient
}

export function getRawRedisClient(): Redis | null {
  const creds = getRedisCredentials()
  if (!creds) return null

  syncCachedClients(creds.url, creds.token)
  if (!cachedRawClient) {
    cachedRawClient = createRedisInstance(creds.url, creds.token, false)
  }
  return cachedRawClient
}

export function createRedisTtlCache<T>(options: CreateRedisTtlCacheOptions<T>): RedisTtlCache<T> {
  const maxFallbackEntries = options.maxFallbackEntries ?? DEFAULT_MAX_FALLBACK_CACHE_ENTRIES
  const ttlMs = options.ttlSeconds * 1_000
  const fallbackMap = new Map<string, FallbackCacheEntry<T>>()
  const clearFallback = (): void => {
    fallbackMap.clear()
  }
  fallbackCacheClearers.add(clearFallback)

  return {
    clearFallback,
    async get(key: string): Promise<T | null> {
      const redis = getRedisClient()
      if (redis) {
        try {
          const cached = await redis.get<unknown>(`${options.keyPrefix}${key}`)
          if (cached === null || cached === undefined) {
            return null
          }
          if (options.validate) {
            return options.validate(cached) ? cached : null
          }
          return cached as T
        } catch {
          // Degrade cleanly to per-isolate fallback cache on Redis outage
        }
      }

      const now = Date.now()
      const entry = fallbackMap.get(key)
      if (!entry) {
        return null
      }
      if (entry.expiresAt <= now) {
        fallbackMap.delete(key)
        return null
      }
      return entry.value
    },
    async set(key: string, value: T): Promise<void> {
      const redis = getRedisClient()
      if (redis) {
        try {
          await redis.set(`${options.keyPrefix}${key}`, value, {
            ex: options.ttlSeconds,
          })
          return
        } catch {
          // Degrade cleanly to per-isolate fallback cache on Redis outage
        }
      }

      const now = Date.now()
      if (fallbackMap.has(key)) {
        fallbackMap.delete(key)
      } else if (fallbackMap.size >= maxFallbackEntries) {
        for (const [entryKey, entry] of fallbackMap) {
          if (entry.expiresAt <= now) {
            fallbackMap.delete(entryKey)
          }
        }
        if (fallbackMap.size >= maxFallbackEntries) {
          const oldestKey = fallbackMap.keys().next().value
          if (oldestKey !== undefined) {
            fallbackMap.delete(oldestKey)
          }
        }
      }

      fallbackMap.set(key, {
        expiresAt: now + ttlMs,
        value,
      })
    },
  }
}

export function resetRedisClientForTests(): void {
  cachedStandardClient = null
  cachedRawClient = null
  cachedSignature = null
  for (const clearFallback of fallbackCacheClearers) {
    clearFallback()
  }
}
