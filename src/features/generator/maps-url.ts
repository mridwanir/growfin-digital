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

export type MapsUrlErrorCode = 'INVALID_INPUT' | 'UNSUPPORTED_HOST'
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

  const queryFtid = url.searchParams.get('ftid')?.trim() ?? ''
  const validQueryFtid = /^0x[0-9a-f]+:0x[0-9a-f]+$/i.test(queryFtid) ? queryFtid : null
  const ftidMatch = rawTarget.match(/(?:!|%21)1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/)
  const ftid = validQueryFtid || ftidMatch?.[1] || null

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
