import { Redis } from '@upstash/redis'

import { BoundedTtlMap } from '@/lib/bounded-map'
import { getServerEnvString } from '@/lib/server-env'

import 'server-only'

const REDIS_COMMAND_TIMEOUT_MS = 1_000
const DEFAULT_MAX_FALLBACK_CACHE_ENTRIES = 500

export interface RedisTtlCache<T> {
  clearFallback: () => void
  get: (key: string) => Promise<T | null>
  set: (key: string, value: T) => Promise<void>
}

export interface CreateRedisTtlCacheOptions<T> {
  keyPrefix: string
  maxFallbackEntries?: number
  ttlSeconds: number
  validate: (value: unknown) => value is T
}

const fallbackCacheClearers = new Set<() => void>()
let cachedStandardClient: Redis | null = null
let cachedRawClient: Redis | null = null
let cachedSignature: string | null = null

function getRedisCredentials(): { token: string; url: string } | null {
  const url = getServerEnvString('UPSTASH_REDIS_REST_URL')
  const token = getServerEnvString('UPSTASH_REDIS_REST_TOKEN')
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
  const fallbackMap = new BoundedTtlMap<T>(maxFallbackEntries)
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
          return options.validate(cached) ? cached : null
        } catch {
          // Degrade cleanly to per-isolate fallback cache on Redis outage
        }
      }

      return fallbackMap.get(key)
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

      fallbackMap.set(key, value, ttlMs)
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
