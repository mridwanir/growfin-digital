import 'server-only'

const DEFAULT_RETRY_METHODS = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'] as const
const DEFAULT_RETRY_STATUS_CODES = [408, 409, 429, 500, 502, 503, 504] as const

export class HttpTimeoutError extends Error {
  constructor(message = 'HTTP request timed out', options?: ErrorOptions) {
    super(message, options)
    this.name = 'HttpTimeoutError'
  }
}

export class HttpUpstreamError extends Error {
  readonly bodyText: string
  readonly headers: Headers
  readonly status: number
  readonly url: string

  constructor(
    params: { bodyText: string; headers: Headers; message?: string; status: number; url: string },
    options?: ErrorOptions,
  ) {
    super(params.message ?? `Upstream HTTP error (${params.status})`, options)
    this.name = 'HttpUpstreamError'
    this.status = params.status
    this.bodyText = params.bodyText
    this.headers = params.headers
    this.url = params.url
  }
}

export interface ResilientFetchOptions {
  baseDelayMs?: number
  fetchFn?: typeof fetch
  maxDelayMs?: number
  maxRetries?: number
  perAttemptTimeoutMs?: number
  retryMethods?: readonly string[]
  retryStatusCodes?: readonly number[]
  totalTimeoutMs?: number
}

export interface JsonSchemaParser<T> {
  parse: (data: unknown) => T
}

export interface ResilientJsonFetchOptions<T> extends ResilientFetchOptions {
  schema: JsonSchemaParser<T>
}

function isTimeoutError(error: unknown): boolean {
  return (
    (error instanceof Error ||
      (typeof DOMException !== 'undefined' && error instanceof DOMException)) &&
    error.name === 'TimeoutError'
  )
}

function parseExplicitRetryDelayMs(headers: Headers, maxDelayMs: number): number | null {
  const msHeader = headers.get('retry-after-ms')
  if (msHeader !== null) {
    const parsedMs = Number(msHeader.trim())
    if (Number.isFinite(parsedMs) && parsedMs >= 0) {
      return Math.min(maxDelayMs, parsedMs)
    }
  }
  const retryAfter = headers.get('retry-after')
  if (retryAfter !== null) {
    const trimmed = retryAfter.trim()
    if (trimmed !== '' && Number.isFinite(Number(trimmed))) {
      return Math.min(maxDelayMs, Math.max(0, Number(trimmed) * 1000))
    }
    const targetMs = Date.parse(trimmed)
    if (Number.isFinite(targetMs)) {
      return Math.min(maxDelayMs, Math.max(0, targetMs - Date.now()))
    }
  }
  return null
}

function computeJitterDelayMs(attempt: number, baseDelayMs: number, maxDelayMs: number): number {
  return Math.random() * Math.min(maxDelayMs, baseDelayMs * 2 ** attempt)
}

function resolveRetryPlan(params: {
  attempt: number
  baseDelayMs: number
  canRetryMethod: boolean
  deadlineAt: number
  maxDelayMs: number
  maxRetries: number
  response: Response
  retryStatuses: Set<number>
  stopSignal: AbortSignal
}): { delayMs: number; shouldRetry: boolean } {
  const { attempt, baseDelayMs, canRetryMethod, deadlineAt, maxDelayMs, maxRetries, response } =
    params
  const headerFlag = response.headers.get('x-should-retry')?.trim().toLowerCase()
  const statusRetryable =
    headerFlag === 'true' || (headerFlag !== 'false' && params.retryStatuses.has(response.status))
  const eligible =
    canRetryMethod && attempt < maxRetries && statusRetryable && !params.stopSignal.aborted
  if (!eligible) {
    return { delayMs: 0, shouldRetry: false }
  }
  const explicitDelayMs = parseExplicitRetryDelayMs(response.headers, maxDelayMs)
  const delayMs = explicitDelayMs ?? computeJitterDelayMs(attempt, baseDelayMs, maxDelayMs)
  const remainingMs = deadlineAt - Date.now()
  if (remainingMs <= 0 || (explicitDelayMs !== null && explicitDelayMs > remainingMs)) {
    return { delayMs: 0, shouldRetry: false }
  }
  return { delayMs: Math.min(delayMs, remainingMs), shouldRetry: true }
}

function sleepWithSignals(
  delayMs: number,
  totalSignal: AbortSignal,
  callerSignal?: AbortSignal,
): Promise<void> {
  if (totalSignal.aborted) {
    return Promise.reject(
      new HttpTimeoutError('HTTP total timeout exceeded', { cause: totalSignal.reason }),
    )
  }
  if (callerSignal?.aborted) {
    return Promise.reject(callerSignal.reason)
  }
  if (delayMs <= 0) {
    return Promise.resolve()
  }
  const { promise, reject, resolve } = Promise.withResolvers<void>()
  const stopSignal = callerSignal ? AbortSignal.any([totalSignal, callerSignal]) : totalSignal
  const listenerCleanup = new AbortController()
  const timer = setTimeout(() => {
    listenerCleanup.abort()
    resolve()
  }, delayMs)
  stopSignal.addEventListener(
    'abort',
    () => {
      clearTimeout(timer)
      reject(
        totalSignal.aborted
          ? new HttpTimeoutError('HTTP total timeout exceeded', { cause: totalSignal.reason })
          : callerSignal?.reason,
      )
    },
    { once: true, signal: listenerCleanup.signal },
  )
  return promise
}

async function handleAttemptFailure(params: {
  attempt: number
  attemptSignal: AbortSignal
  baseDelayMs: number
  callerSignal?: AbortSignal
  canRetryMethod: boolean
  deadlineAt: number
  error: unknown
  maxDelayMs: number
  maxRetries: number
  totalSignal: AbortSignal
}): Promise<void> {
  const { attempt, attemptSignal, callerSignal, deadlineAt, error, maxRetries, totalSignal } =
    params
  if (callerSignal?.aborted) {
    throw error
  }
  const timedOut = totalSignal.aborted || attemptSignal.aborted || isTimeoutError(error)
  if (totalSignal.aborted || !params.canRetryMethod || attempt >= maxRetries) {
    throw timedOut ? new HttpTimeoutError('HTTP request timed out', { cause: error }) : error
  }
  const remainingMs = deadlineAt - Date.now()
  if (remainingMs <= 0) {
    throw new HttpTimeoutError('HTTP total timeout exceeded', { cause: error })
  }
  const delayMs = computeJitterDelayMs(attempt, params.baseDelayMs, params.maxDelayMs)
  await sleepWithSignals(Math.min(delayMs, remainingMs), totalSignal, callerSignal)
}

export async function fetchWithResilience(
  url: string,
  init?: RequestInit,
  options?: ResilientFetchOptions,
): Promise<Response> {
  const fetchImpl = options?.fetchFn ?? globalThis.fetch
  const perAttemptTimeoutMs = options?.perAttemptTimeoutMs ?? 10_000
  const totalTimeoutMs = options?.totalTimeoutMs ?? 20_000
  const maxRetries = options?.maxRetries ?? 2
  const baseDelayMs = options?.baseDelayMs ?? 250
  const maxDelayMs = options?.maxDelayMs ?? 5_000
  const method = (init?.method ?? 'GET').toUpperCase()
  const retryMethods = new Set(
    (options?.retryMethods ?? DEFAULT_RETRY_METHODS).map(m => m.toUpperCase()),
  )
  const retryStatuses = new Set(options?.retryStatusCodes ?? DEFAULT_RETRY_STATUS_CODES)
  const canRetryMethod = retryMethods.has(method)
  const callerSignal = init?.signal ?? undefined
  const totalSignal = AbortSignal.timeout(totalTimeoutMs)
  const stopSignal = callerSignal ? AbortSignal.any([totalSignal, callerSignal]) : totalSignal
  const deadlineAt = Date.now() + totalTimeoutMs

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (callerSignal?.aborted) {
      throw callerSignal.reason
    }
    if (totalSignal.aborted || Date.now() >= deadlineAt) {
      throw new HttpTimeoutError('HTTP total timeout exceeded', { cause: totalSignal.reason })
    }
    const attemptSignal = AbortSignal.timeout(perAttemptTimeoutMs)
    const signal = AbortSignal.any([attemptSignal, stopSignal])
    let response: Response
    try {
      response = await fetchImpl(url, { ...init, signal })
    } catch (error) {
      await handleAttemptFailure({
        attempt,
        attemptSignal,
        baseDelayMs,
        callerSignal,
        canRetryMethod,
        deadlineAt,
        error,
        maxDelayMs,
        maxRetries,
        totalSignal,
      })
      continue
    }

    if (response.ok) {
      return response
    }

    const plan = resolveRetryPlan({
      attempt,
      baseDelayMs,
      canRetryMethod,
      deadlineAt,
      maxDelayMs,
      maxRetries,
      response,
      retryStatuses,
      stopSignal,
    })

    if (!plan.shouldRetry) {
      const bodyText = await response.text().catch(() => '')
      await response.body?.cancel().catch(() => {})
      throw new HttpUpstreamError({
        bodyText,
        headers: response.headers,
        status: response.status,
        url,
      })
    }

    await response.body?.cancel().catch(() => {})
    await sleepWithSignals(plan.delayMs, totalSignal, callerSignal)
  }

  throw new HttpTimeoutError('HTTP request timed out')
}

export async function fetchJsonWithResilience<T>(
  url: string,
  init: RequestInit | undefined,
  options: ResilientJsonFetchOptions<T>,
): Promise<T> {
  const response = await fetchWithResilience(url, init, options)
  const rawJson: unknown = await response.json()
  return options.schema.parse(rawJson)
}
