import { Redis } from '@upstash/redis'

import { env } from '@/lib/env'

import 'server-only'

const REDIS_COMMAND_TIMEOUT_MS = 1_000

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

export function resetRedisClientForTests(): void {
  cachedStandardClient = null
  cachedRawClient = null
  cachedSignature = null
}
