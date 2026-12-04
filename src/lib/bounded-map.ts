export const DEFAULT_MAX_BOUNDED_ENTRIES = 10_000

export interface BoundedCounterEntry {
  count: number
  resetAt: number
}

export interface BoundedFixedWindowConsumption {
  count: number
  remaining: number
  resetAt: number
  success: boolean
}

export function pruneAndBoundExpiringMap<T>(
  map: Map<string, T>,
  incomingKey: string,
  maxEntries: number,
  getExpiresAt: (entry: T) => number,
  now = Date.now(),
): void {
  if (map.has(incomingKey) || map.size < maxEntries) {
    return
  }

  for (const [key, entry] of map) {
    if (getExpiresAt(entry) <= now) {
      map.delete(key)
    }
  }

  while (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value
    if (oldestKey === undefined) break
    map.delete(oldestKey)
  }
}

export function setBoundedExpiringEntry<T>(
  map: Map<string, T>,
  key: string,
  entry: T,
  maxEntries: number,
  getExpiresAt: (entry: T) => number,
  now = Date.now(),
): void {
  if (map.has(key)) {
    map.delete(key)
  } else {
    pruneAndBoundExpiringMap(map, key, maxEntries, getExpiresAt, now)
  }
  map.set(key, entry)
}

export function incrementBoundedFixedWindow(
  map: Map<string, BoundedCounterEntry>,
  key: string,
  windowMs: number,
  maxEntries = DEFAULT_MAX_BOUNDED_ENTRIES,
  now = Date.now(),
): BoundedCounterEntry {
  pruneAndBoundExpiringMap(map, key, maxEntries, entry => entry.resetAt, now)

  const existing = map.get(key)
  if (!existing || now >= existing.resetAt) {
    const fresh: BoundedCounterEntry = { count: 1, resetAt: now + windowMs }
    map.delete(key)
    map.set(key, fresh)
    return fresh
  }

  const next: BoundedCounterEntry = { count: existing.count + 1, resetAt: existing.resetAt }
  map.delete(key)
  map.set(key, next)
  return next
}

export function consumeBoundedFixedWindow(
  map: Map<string, BoundedCounterEntry>,
  key: string,
  limit: number,
  windowMs: number,
  maxEntries = DEFAULT_MAX_BOUNDED_ENTRIES,
  now = Date.now(),
): BoundedFixedWindowConsumption {
  pruneAndBoundExpiringMap(map, key, maxEntries, entry => entry.resetAt, now)

  const existing = map.get(key)
  if (existing && now < existing.resetAt && existing.count >= limit) {
    return {
      count: existing.count,
      remaining: 0,
      resetAt: existing.resetAt,
      success: false,
    }
  }

  const next = incrementBoundedFixedWindow(map, key, windowMs, maxEntries, now)
  return {
    count: next.count,
    remaining: Math.max(0, limit - next.count),
    resetAt: next.resetAt,
    success: true,
  }
}

export class BoundedExpirationMap extends Map<string, number> {
  private readonly maxEntries: number

  constructor(maxEntries = DEFAULT_MAX_BOUNDED_ENTRIES) {
    super()
    this.maxEntries = maxEntries
  }

  override set(key: string, resetAt: number): this {
    if (this.has(key)) {
      super.delete(key)
    } else {
      pruneAndBoundExpiringMap(this, key, this.maxEntries, value => value)
    }
    return super.set(key, resetAt)
  }
}

export class BoundedTtlMap<T> {
  private readonly entries = new Map<string, { expiresAt: number; value: T }>()
  private readonly maxEntries: number

  constructor(maxEntries: number) {
    this.maxEntries = maxEntries
  }

  clear(): void {
    this.entries.clear()
  }

  get(key: string, now = Date.now()): T | null {
    const entry = this.entries.get(key)
    if (!entry) {
      return null
    }
    if (entry.expiresAt <= now) {
      this.entries.delete(key)
      return null
    }
    return entry.value
  }

  set(key: string, value: T, ttlMs: number, now = Date.now()): void {
    setBoundedExpiringEntry(
      this.entries,
      key,
      { expiresAt: now + ttlMs, value },
      this.maxEntries,
      entry => entry.expiresAt,
      now,
    )
  }
}
