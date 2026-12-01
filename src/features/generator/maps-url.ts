import type dns from 'node:dns'
import type { Agent as UndiciAgent } from 'undici'

export const GOOGLE_MAPS_ALLOWED_HOSTS = [
  'maps.app.goo.gl',
  'goo.gl',
  'g.page',
  'maps.google.com',
  'maps.google.co.id',
  'www.google.com',
  'google.com',
  'www.google.co.id',
  'google.co.id',
] as const
const HOST_ALLOWLIST: Record<string, 'any' | 'maps' | 'maps-slash'> = {
  'g.page': 'any',
  'goo.gl': 'maps-slash',
  'google.co.id': 'maps',
  'google.com': 'maps',
  'maps.app.goo.gl': 'any',
  'maps.google.co.id': 'any',
  'maps.google.com': 'any',
  'www.google.co.id': 'maps',
  'www.google.com': 'maps',
}
const RAW_PLACE_ID_REGEX = /^(?:ChIJ|GhIJ)[\w-]{6,}$/

export type MapsUrlErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_HOST'
  | 'SSRF_BLOCKED'
  | 'REDIRECT_LIMIT'
  | 'TIMEOUT'
  | 'UNRESOLVED_SHORT_LINK'

export class MapsUrlError extends Error {
  readonly code: MapsUrlErrorCode

  constructor(code: MapsUrlErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'MapsUrlError'
    this.code = code
  }
}

export interface PlaceCoordinates {
  lat: number
  lng: number
}

export interface PlaceHints {
  cid: string | null
  coordinates: PlaceCoordinates | null
  ftid: string | null
  isSearchOrCoordinateOnly: boolean
  placeId: string | null
  placeName: string | null
  searchQuery: string | null
}

export type ParsedGoogleMapsInput =
  | {
      kind: 'place_id'
      normalizedInput: string
      placeId: string
    }
  | {
      hints: PlaceHints
      kind: 'url'
      normalizedInput: string
      url: URL
    }

const COORD_PAIR_REGEX = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/

function decodeSegment(raw: string): string | null {
  const spaced = raw.replace(/\+/g, ' ')
  try {
    const decoded = decodeURIComponent(spaced).trim()
    return decoded || null
  } catch {
    const trimmed = spaced.trim()
    return trimmed || null
  }
}

function parseCoordinatePair(latRaw: string, lngRaw: string): PlaceCoordinates | null {
  const lat = Number(latRaw)
  const lng = Number(lngRaw)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null
  }
  return { lat, lng }
}

export function isAllowedGoogleMapsUrl(url: URL): boolean {
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') {
    return false
  }

  const rule = HOST_ALLOWLIST[url.hostname.toLowerCase()]
  if (!rule) {
    return false
  }
  if (rule === 'maps-slash') {
    return url.pathname.startsWith('/maps/')
  }
  if (rule === 'maps') {
    return url.pathname === '/maps' || url.pathname.startsWith('/maps/')
  }
  return true
}

export function extractPlaceHints(url: URL): PlaceHints {
  const rawTarget = `${url.pathname}${url.search}`
  const qParam = url.searchParams.get('q')?.trim() ?? ''
  const queryParam = url.searchParams.get('query')?.trim() ?? ''
  const llParam = url.searchParams.get('ll')?.trim() ?? ''

  const qPlaceIdMatch = qParam.match(/^place_id:(\S+)$/i)
  const dataPlaceIdMatch = rawTarget.match(/(?:!|%21)1s((?:ChIJ|GhIJ)[\w-]+)/)

  const placeId =
    url.searchParams.get('query_place_id')?.trim() ||
    url.searchParams.get('destination_place_id')?.trim() ||
    qPlaceIdMatch?.[1] ||
    dataPlaceIdMatch?.[1] ||
    null

  const ftidMatch = rawTarget.match(/(?:!|%21)1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/)
  const ftid = ftidMatch?.[1] ?? null

  const rawCid = url.searchParams.get('cid')?.trim() ?? ''
  const cid = /^\d+$/.test(rawCid) ? rawCid : null

  const placePathMatch = url.pathname.match(/\/maps\/place\/([^/]+)/)
  const rawPlaceSegment = placePathMatch?.[1]
  const placeName =
    rawPlaceSegment && !rawPlaceSegment.startsWith('@') && !rawPlaceSegment.startsWith('data=')
      ? decodeSegment(rawPlaceSegment)
      : null

  const pinnedCoordsMatch = rawTarget.match(
    /(?:!|%21)3d(-?\d+(?:\.\d+)?)(?:!|%21)4d(-?\d+(?:\.\d+)?)/,
  )
  const cameraCoordsMatch = url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)
  const queryCoordsMatch =
    qParam.match(COORD_PAIR_REGEX) ??
    llParam.match(COORD_PAIR_REGEX) ??
    queryParam.match(COORD_PAIR_REGEX)

  const coordinates =
    (pinnedCoordsMatch ? parseCoordinatePair(pinnedCoordsMatch[1], pinnedCoordsMatch[2]) : null) ??
    (cameraCoordsMatch ? parseCoordinatePair(cameraCoordsMatch[1], cameraCoordsMatch[2]) : null) ??
    (queryCoordsMatch ? parseCoordinatePair(queryCoordsMatch[1], queryCoordsMatch[2]) : null)

  const searchPathMatch = url.pathname.match(/\/maps\/search\/([^/]+)/)
  const rawSearchSegment = searchPathMatch?.[1]
  let searchQuery: string | null = null
  if (
    rawSearchSegment &&
    !rawSearchSegment.startsWith('@') &&
    !rawSearchSegment.startsWith('data=')
  ) {
    searchQuery = decodeSegment(rawSearchSegment)
  } else if (qParam && !qPlaceIdMatch && !COORD_PAIR_REGEX.test(qParam)) {
    searchQuery = qParam
  } else if (queryParam && !COORD_PAIR_REGEX.test(queryParam)) {
    searchQuery = queryParam
  }

  const isSearchOrCoordinateOnly =
    !placeId &&
    !ftid &&
    !cid &&
    !placeName &&
    (url.pathname.startsWith('/maps/search') || searchQuery !== null || coordinates !== null)

  return {
    cid,
    coordinates,
    ftid,
    isSearchOrCoordinateOnly,
    placeId,
    placeName,
    searchQuery,
  }
}

export function parseGoogleMapsInput(rawInput: string): ParsedGoogleMapsInput {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    throw new MapsUrlError('INVALID_INPUT', 'Google Maps link or Place ID is required')
  }

  if (RAW_PLACE_ID_REGEX.test(trimmed)) {
    return {
      kind: 'place_id',
      normalizedInput: trimmed,
      placeId: trimmed,
    }
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch (error) {
    throw new MapsUrlError('INVALID_INPUT', 'Invalid Google Maps URL format', { cause: error })
  }

  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') {
    throw new MapsUrlError(
      'INVALID_INPUT',
      'Google Maps links must use HTTPS without embedded credentials or custom ports',
    )
  }

  if (!isAllowedGoogleMapsUrl(url)) {
    throw new MapsUrlError(
      'UNSUPPORTED_HOST',
      `Unsupported Google Maps URL host or path: ${url.hostname}`,
    )
  }

  return {
    hints: extractPlaceHints(url),
    kind: 'url',
    normalizedInput: url.toString(),
    url,
  }
}

const IPV4_PART_REGEX = /^(?:0|[1-9]\d{0,2})$/
const IPV6_HEXTET_REGEX = /^[0-9a-f]{1,4}$/i

function parseIpv4Int(ip: string): number | null {
  const parts = ip.split('.')
  if (parts.length !== 4) {
    return null
  }
  let result = 0
  for (const part of parts) {
    if (!IPV4_PART_REGEX.test(part)) {
      return null
    }
    const num = Number(part)
    if (num > 255) {
      return null
    }
    result = (result << 8) | num
  }
  return result >>> 0
}

function isBlockedIpv4Int(ip: number): boolean {
  const firstOctet = (ip >>> 24) & 0xff
  if (firstOctet === 0 || firstOctet === 10 || firstOctet === 127) {
    return true
  }
  if ((ip & 0xffc00000) >>> 0 === 0x64400000) {
    return true // 100.64.0.0/10 CGNAT
  }
  if ((ip & 0xffff0000) >>> 0 === 0xa9fe0000) {
    return true // 169.254.0.0/16 link-local & IMDS
  }
  if ((ip & 0xfff00000) >>> 0 === 0xac100000) {
    return true // 172.16.0.0/12 RFC1918
  }
  if ((ip & 0xffffff00) >>> 0 === 0xc0000000 || (ip & 0xffffff00) >>> 0 === 0xc0000200) {
    return true // 192.0.0.0/24, 192.0.2.0/24 TEST-NET-1
  }
  if ((ip & 0xffffff00) >>> 0 === 0xc0586300) {
    return true // 192.88.99.0/24 6to4 relay
  }
  if ((ip & 0xffff0000) >>> 0 === 0xc0a80000) {
    return true // 192.168.0.0/16 RFC1918
  }
  if ((ip & 0xfffe0000) >>> 0 === 0xc6120000) {
    return true // 198.18.0.0/15 benchmarking
  }
  if ((ip & 0xffffff00) >>> 0 === 0xc6336400 || (ip & 0xffffff00) >>> 0 === 0xcb007100) {
    return true // 198.51.100.0/24 TEST-NET-2, 203.0.113.0/24 TEST-NET-3
  }
  if ((ip & 0xe0000000) >>> 0 === 0xe0000000) {
    return true // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved & broadcast
  }
  return false
}

function parseIpv6SegmentList(segment: string): number[] | null {
  if (segment === '') {
    return []
  }
  const parts = segment.split(':')
  const hextets: number[] = []
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (part.includes('.')) {
      if (i !== parts.length - 1) {
        return null
      }
      const ipv4 = parseIpv4Int(part)
      if (ipv4 === null) {
        return null
      }
      hextets.push((ipv4 >>> 16) & 0xffff, ipv4 & 0xffff)
    } else if (IPV6_HEXTET_REGEX.test(part)) {
      hextets.push(Number.parseInt(part, 16))
    } else {
      return null
    }
  }
  return hextets
}

function parseIpv6Hextets(ip: string): number[] | null {
  const doubleColonIndex = ip.indexOf('::')
  if (doubleColonIndex === -1) {
    const hextets = parseIpv6SegmentList(ip)
    return hextets && hextets.length === 8 ? hextets : null
  }

  if (ip.includes('::', doubleColonIndex + 2)) {
    return null
  }

  const left = parseIpv6SegmentList(ip.slice(0, doubleColonIndex))
  const right = parseIpv6SegmentList(ip.slice(doubleColonIndex + 2))
  if (!left || !right) {
    return null
  }

  const missing = 8 - (left.length + right.length)
  if (missing < 1) {
    return null
  }

  return [...left, ...Array.from<number>({ length: missing }).fill(0), ...right]
}

function isBlockedIpv6Hextets(h: number[]): boolean {
  const isTopZero96 = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0
  if (isTopZero96 && h[5] === 0) {
    return true // ::/96 (unspecified ::, loopback ::1, deprecated IPv4-compatible)
  }
  if (isTopZero96 && h[5] === 0xffff) {
    return isBlockedIpv4Int(((h[6] << 16) | h[7]) >>> 0) // ::ffff:0:0/96 IPv4-mapped IPv6
  }

  const isNat64WellKnown =
    h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0
  const isNat64Local = h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0x0001
  if (isNat64WellKnown || isNat64Local) {
    return true
  }

  const isSpecialPrefix =
    (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) || // 100::/64 discard-only
    (h[0] === 0x2001 && h[1] === 0x0002 && h[2] === 0) || // 2001:2::/48 benchmarking
    (h[0] === 0x2001 && h[1] === 0x0db8) || // 2001:db8::/32 documentation
    h[0] === 0x2002 // 2002::/16 6to4 deprecated
  if (isSpecialPrefix) {
    return true
  }

  const isLocalOrMulticast =
    (h[0] & 0xfe00) === 0xfc00 || // fc00::/7 ULA
    (h[0] & 0xffc0) === 0xfe80 || // fe80::/10 link-local
    (h[0] & 0xffc0) === 0xfec0 || // fec0::/10 site-local
    (h[0] & 0xff00) === 0xff00 // ff00::/8 multicast
  return isLocalOrMulticast
}

export function isBlockedIpAddress(ip: string): boolean {
  const trimmed = ip.trim()
  if (!trimmed) {
    return true
  }

  const normalized =
    trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed.slice(1, -1) : trimmed

  const ipv4Int = parseIpv4Int(normalized)
  if (ipv4Int !== null) {
    return isBlockedIpv4Int(ipv4Int)
  }

  if (normalized.includes('%')) {
    return true
  }

  const hextets = parseIpv6Hextets(normalized)
  if (!hextets) {
    return true
  }

  return isBlockedIpv6Hextets(hextets)
}

const DEFAULT_MAX_REDIRECTS = 5
const DEFAULT_HOP_TIMEOUT_MS = 3000
const DEFAULT_TOTAL_TIMEOUT_MS = 8000

const SHORTENER_HOSTS: Record<string, true> = {
  'g.page': true,
  'goo.gl': true,
  'maps.app.goo.gl': true,
}

const REDIRECT_STATUS_CODES: Record<number, true> = {
  301: true,
  302: true,
  303: true,
  307: true,
  308: true,
}

export interface ExpandMapsUrlOptions {
  fetchFn?: typeof fetch
  hopTimeoutMs?: number
  lookup?: typeof dns.lookup
  maxRedirects?: number
  totalTimeoutMs?: number
}

function createPinnedLookup(baseLookup: typeof dns.lookup) {
  return (
    hostname: string,
    optionsOrCallback:
      | number
      | dns.LookupOptions
      | ((
          err: NodeJS.ErrnoException | null,
          address: string | dns.LookupAddress[],
          family?: number,
        ) => void),
    maybeCallback?: (
      err: NodeJS.ErrnoException | null,
      address: string | dns.LookupAddress[],
      family?: number,
    ) => void,
  ): void => {
    const callback = typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback
    if (!callback) {
      return
    }

    const normalizedOptions: dns.LookupOptions =
      typeof optionsOrCallback === 'number'
        ? { family: optionsOrCallback }
        : typeof optionsOrCallback === 'object' && optionsOrCallback !== null
          ? optionsOrCallback
          : {}

    const bareHostname =
      hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname
    const isIpLiteral = /^[\d.]+$/.test(bareHostname) || bareHostname.includes(':')
    if (isIpLiteral && isBlockedIpAddress(bareHostname)) {
      callback(new MapsUrlError('SSRF_BLOCKED', `Blocked IP address literal: ${hostname}`), '')
      return
    }

    const handleLookupResult = (
      err: NodeJS.ErrnoException | null,
      addressOrList: string | dns.LookupAddress[],
      family?: number,
    ): void => {
      if (err) {
        callback(err, '')
        return
      }

      if (Array.isArray(addressOrList)) {
        const blockedEntry = addressOrList.find(entry => isBlockedIpAddress(entry.address))
        if (addressOrList.length === 0 || blockedEntry) {
          const detail = blockedEntry
            ? `Blocked private or reserved IP address (${blockedEntry.address}) for ${hostname}`
            : `DNS lookup returned no addresses for ${hostname}`
          callback(new MapsUrlError('SSRF_BLOCKED', detail), '')
          return
        }
        if (normalizedOptions.all) {
          callback(null, addressOrList)
        } else {
          callback(null, addressOrList[0].address, addressOrList[0].family)
        }
        return
      }

      if (typeof addressOrList !== 'string' || isBlockedIpAddress(addressOrList)) {
        callback(
          new MapsUrlError(
            'SSRF_BLOCKED',
            `Blocked private or reserved IP address (${String(addressOrList)}) for ${hostname}`,
          ),
          '',
        )
        return
      }

      const resolvedFamily = family ?? (addressOrList.includes(':') ? 6 : 4)
      if (normalizedOptions.all) {
        callback(null, [{ address: addressOrList, family: resolvedFamily }])
      } else {
        callback(null, addressOrList, resolvedFamily)
      }
    }

    ;(
      baseLookup as (
        host: string,
        opts: dns.LookupOptions,
        cb: (
          err: NodeJS.ErrnoException | null,
          address: string | dns.LookupAddress[],
          family?: number,
        ) => void,
      ) => void
    )(hostname, normalizedOptions, handleLookupResult)
  }
}

function unwrapFetchError(error: unknown, timedOut: boolean): MapsUrlError {
  if (error instanceof MapsUrlError) {
    return error
  }
  if (error instanceof Error && error.cause instanceof MapsUrlError) {
    return error.cause
  }
  if (
    timedOut ||
    (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'))
  ) {
    return new MapsUrlError('TIMEOUT', 'Timed out while expanding Google Maps link', {
      cause: error,
    })
  }
  return new MapsUrlError('UNRESOLVED_SHORT_LINK', 'Failed to resolve Google Maps link', {
    cause: error,
  })
}

function validateRedirectTarget(nextUrl: URL): void {
  if (isAllowedGoogleMapsUrl(nextUrl)) {
    return
  }
  const bareHost =
    nextUrl.hostname.startsWith('[') && nextUrl.hostname.endsWith(']')
      ? nextUrl.hostname.slice(1, -1)
      : nextUrl.hostname
  const isIpLiteral = /^[\d.]+$/.test(bareHost) || bareHost.includes(':')
  if (isIpLiteral && isBlockedIpAddress(bareHost)) {
    throw new MapsUrlError(
      'SSRF_BLOCKED',
      `Redirect target points to blocked IP: ${nextUrl.hostname}`,
    )
  }
  if (
    nextUrl.protocol !== 'https:' ||
    nextUrl.username !== '' ||
    nextUrl.password !== '' ||
    nextUrl.port !== ''
  ) {
    throw new MapsUrlError(
      'UNSUPPORTED_HOST',
      `Disallowed redirect target protocol, credentials, or port: ${nextUrl.toString()}`,
    )
  }
  throw new MapsUrlError(
    'UNSUPPORTED_HOST',
    `Redirect target host or path is not allowlisted: ${nextUrl.hostname}`,
  )
}

interface ExpandHopResponse {
  body: { cancel: () => Promise<void> } | null
  headers: { get: (name: string) => string | null }
  status: number
}

async function sendExpandHop(
  targetUrl: URL,
  method: 'HEAD' | 'GET',
  hopTimeoutMs: number,
  totalSignal: AbortSignal,
  agent: UndiciAgent,
  fetchFn?: typeof fetch,
): Promise<ExpandHopResponse> {
  const hopSignal = AbortSignal.timeout(hopTimeoutMs)
  const signal = AbortSignal.any([hopSignal, totalSignal])
  try {
    const init = {
      credentials: 'omit' as const,
      dispatcher: agent,
      method,
      redirect: 'manual' as const,
      signal,
    }
    const response = fetchFn
      ? await fetchFn(targetUrl.toString(), init as RequestInit)
      : // Loaded dynamically inside expandMapsUrlSafely so pure parser helpers stay runtime-agnostic.
        await (await import('undici')).fetch(targetUrl.toString(), init)
    await response.body?.cancel()
    return response
  } catch (error) {
    throw unwrapFetchError(error, hopSignal.aborted || totalSignal.aborted)
  }
}

function resolveRedirectUrl(
  currentUrl: URL,
  status: number,
  locationHeader: string | null,
  redirects: number,
  maxRedirects: number,
): URL {
  if (!locationHeader) {
    throw new MapsUrlError(
      'UNRESOLVED_SHORT_LINK',
      `Redirect status ${status} missing Location header`,
    )
  }
  if (redirects >= maxRedirects) {
    throw new MapsUrlError(
      'REDIRECT_LIMIT',
      `Exceeded maximum of ${maxRedirects} redirects while expanding Google Maps link`,
    )
  }

  let nextUrl: URL
  try {
    nextUrl = new URL(locationHeader, currentUrl)
  } catch (error) {
    throw new MapsUrlError('INVALID_INPUT', 'Malformed redirect Location URL', {
      cause: error,
    })
  }

  validateRedirectTarget(nextUrl)
  return nextUrl
}

async function fetchHopWithFallback(
  targetUrl: URL,
  hopTimeoutMs: number,
  totalSignal: AbortSignal,
  agent: UndiciAgent,
  fetchFn?: typeof fetch,
): Promise<ExpandHopResponse> {
  const headResponse = await sendExpandHop(
    targetUrl,
    'HEAD',
    hopTimeoutMs,
    totalSignal,
    agent,
    fetchFn,
  )
  if (headResponse.status !== 405) {
    return headResponse
  }
  return sendExpandHop(targetUrl, 'GET', hopTimeoutMs, totalSignal, agent, fetchFn)
}

function isResolvedPlaceUrl(nextUrl: URL): boolean {
  if (!nextUrl.pathname.startsWith('/maps/place/')) {
    return false
  }
  const hints = extractPlaceHints(nextUrl)
  return Boolean(hints.placeId || hints.ftid || hints.coordinates)
}
function buildGooGlSiRetryUrl(
  currentUrl: URL,
  status: number,
  locationHeader: string | null,
  usedRetry: boolean,
): URL | null {
  if (
    currentUrl.hostname.toLowerCase() !== 'goo.gl' ||
    usedRetry ||
    currentUrl.searchParams.has('si')
  ) {
    return null
  }
  if (status !== 404 && !(status === 200 && !locationHeader)) {
    return null
  }
  const retryUrl = new URL(currentUrl.toString())
  retryUrl.searchParams.set('si', '1')
  return retryUrl
}

function assertTerminalMapsResponse(currentUrl: URL, status: number): URL {
  const host = currentUrl.hostname.toLowerCase()
  if (SHORTENER_HOSTS[host]) {
    throw new MapsUrlError(
      'UNRESOLVED_SHORT_LINK',
      `Short link ${currentUrl.hostname} did not redirect (HTTP ${status})`,
    )
  }
  if (status >= 400) {
    throw new MapsUrlError('UNRESOLVED_SHORT_LINK', `Maps URL returned HTTP ${status}`)
  }
  return currentUrl
}

export async function expandMapsUrlSafely(url: URL, options?: ExpandMapsUrlOptions): Promise<URL> {
  if (!isAllowedGoogleMapsUrl(url)) {
    throw new MapsUrlError(
      'UNSUPPORTED_HOST',
      `Unsupported Google Maps URL host or path: ${url.hostname}`,
    )
  }

  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS
  const hopTimeoutMs = options?.hopTimeoutMs ?? DEFAULT_HOP_TIMEOUT_MS
  const totalTimeoutMs = options?.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS

  // Dynamic imports keep parser/validator helpers free of Node/undici runtime imports in shared bundles.
  const [{ Agent }, dnsModule] = await Promise.all([
    import('undici'),
    options?.lookup ? Promise.resolve(null) : import('node:dns'),
  ])

  const baseLookup = options?.lookup ?? dnsModule!.lookup
  const agent = new Agent({
    connect: {
      lookup: createPinnedLookup(baseLookup),
    },
  })

  const totalSignal = AbortSignal.timeout(totalTimeoutMs)
  let currentUrl = new URL(url.toString())
  let redirects = 0
  let usedGooGlSiRetry = false

  try {
    while (true) {
      if (totalSignal.aborted) {
        throw new MapsUrlError('TIMEOUT', 'Maps URL expansion exceeded total timeout')
      }

      const response = await fetchHopWithFallback(
        currentUrl,
        hopTimeoutMs,
        totalSignal,
        agent,
        options?.fetchFn,
      )
      const locationHeader = response.headers.get('location')
      if (REDIRECT_STATUS_CODES[response.status]) {
        const nextUrl = resolveRedirectUrl(
          currentUrl,
          response.status,
          locationHeader,
          redirects,
          maxRedirects,
        )
        if (isResolvedPlaceUrl(nextUrl)) {
          return nextUrl
        }
        redirects += 1
        usedGooGlSiRetry = false
        currentUrl = nextUrl
        continue
      }

      const retryUrl = buildGooGlSiRetryUrl(
        currentUrl,
        response.status,
        locationHeader,
        usedGooGlSiRetry,
      )
      if (retryUrl) {
        currentUrl = retryUrl
        usedGooGlSiRetry = true
        continue
      }

      return assertTerminalMapsResponse(currentUrl, response.status)
    }
  } finally {
    await agent.close()
  }
}
