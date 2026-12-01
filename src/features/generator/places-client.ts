import type { ExpandMapsUrlOptions, PlaceCoordinates, PlaceHints } from './maps-url'
import type { GooglePlaceApiResponse, VerifiedBusinessProfile } from './places-mapper'
import type { AppLocale } from '@/lib/i18n/locales'

import { env } from '@/lib/env'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import {
  expandMapsUrlSafely,
  extractPlaceHints,
  MapsUrlError,
  parseGoogleMapsInput,
} from './maps-url'
import { ENTERPRISE_PLACE_FIELD_MASK, mapGooglePlaceToProfile } from './places-mapper'

import 'server-only'

export const PLACES_API_BASE_URL = 'https://places.googleapis.com/v1'
export const MAPSTOOLS_RESOLVE_URLS_ENDPOINT = 'https://mapstools.googleapis.com/v1:resolveMapsUrls'

const DEFAULT_PLACES_TIMEOUT_MS = 8000

export type PlacesLookupErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_HOST'
  | 'SSRF_BLOCKED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'TIMEOUT'

export type PlacesLookupWarningCode =
  | 'MOVED_PLACE'
  | 'CLOSED_PERMANENTLY'
  | 'CLOSED_TEMPORARILY'
  | 'UNCLASSIFIED_NON_MERCHANT'
  | 'LANDLINE_PHONE_DETECTED'

export interface PlacesLookupWarning {
  code: PlacesLookupWarningCode
  detail?: string
  message: string
}

export interface PlaceDetailsResult {
  movedFromPlaceId?: string
  profile: VerifiedBusinessProfile
  warnings: PlacesLookupWarning[]
}

export interface PlaceCandidate {
  address: string
  id: string
  name: string
}

export type LookupGoogleMapsBusinessResult =
  | {
      movedFromPlaceId?: string
      profile: VerifiedBusinessProfile
      status: 'resolved'
      warnings: PlacesLookupWarning[]
    }
  | {
      candidates: PlaceCandidate[]
      status: 'candidates'
    }
  | {
      code: PlacesLookupErrorCode
      message: string
      status: 'error'
    }

export interface FetchPlaceDetailsOptions {
  fetchFn?: typeof fetch
  locale?: AppLocale
}

export interface SearchPlaceCandidatesOptions {
  coordinates?: PlaceCoordinates
  fetchFn?: typeof fetch
  locale?: AppLocale
}

export interface LookupGoogleMapsBusinessOptions {
  fetchFn?: typeof fetch
  locale?: AppLocale
  lookup?: ExpandMapsUrlOptions['lookup']
}

export class PlacesApiError extends Error {
  readonly code: PlacesLookupErrorCode
  readonly httpStatus?: number

  constructor(
    code: PlacesLookupErrorCode,
    message: string,
    options?: { cause?: unknown; httpStatus?: number },
  ) {
    super(message, { cause: options?.cause })
    this.name = 'PlacesApiError'
    this.code = code
    this.httpStatus = options?.httpStatus
  }
}

function logStructuredPlacesError(
  operation: string,
  code: PlacesLookupErrorCode,
  details: Record<string, unknown>,
): void {
  console.error(
    '[places-client]',
    JSON.stringify({
      code,
      operation,
      ...details,
    }),
  )
}

function classifyHttpError(status: number, operation: string): PlacesApiError {
  if (status === 404) {
    return new PlacesApiError('NOT_FOUND', 'Place was not found on Google Maps', {
      httpStatus: status,
    })
  }
  if (status === 429) {
    logStructuredPlacesError(operation, 'RATE_LIMITED', { httpStatus: status })
    return new PlacesApiError(
      'RATE_LIMITED',
      'Google Places API rate limit reached; please enter business details manually',
      { httpStatus: status },
    )
  }

  logStructuredPlacesError(operation, 'UPSTREAM_ERROR', { httpStatus: status })
  return new PlacesApiError('UPSTREAM_ERROR', `Google Places API returned HTTP ${status}`, {
    httpStatus: status,
  })
}

function classifyNetworkError(error: unknown, operation: string): PlacesApiError {
  if (error instanceof PlacesApiError) {
    return error
  }

  const isTimeout =
    error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
  if (isTimeout) {
    logStructuredPlacesError(operation, 'TIMEOUT', { message: error.message })
    return new PlacesApiError('TIMEOUT', 'Google Places API request timed out', { cause: error })
  }

  const message = error instanceof Error ? error.message : 'Unknown network error'
  logStructuredPlacesError(operation, 'UPSTREAM_ERROR', { message })
  return new PlacesApiError('UPSTREAM_ERROR', 'Failed to reach Google Places API', {
    cause: error,
  })
}

async function fetchSinglePlaceDetails(
  placeId: string,
  locale: AppLocale,
  fetchImpl: typeof fetch,
): Promise<VerifiedBusinessProfile> {
  const cleanPlaceId = placeId.trim().replace(/^places\//, '')
  const url = new URL(`${PLACES_API_BASE_URL}/places/${encodeURIComponent(cleanPlaceId)}`)
  url.searchParams.set('languageCode', locale)
  url.searchParams.set('regionCode', 'ID')

  let response: Response
  try {
    response = await fetchImpl(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(DEFAULT_PLACES_TIMEOUT_MS),
      headers: {
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': ENTERPRISE_PLACE_FIELD_MASK,
      },
    })
  } catch (error) {
    throw classifyNetworkError(error, 'fetchPlaceDetails')
  }

  if (!response.ok) {
    await response.body?.cancel()
    throw classifyHttpError(response.status, 'fetchPlaceDetails')
  }

  const payload = (await response.json()) as GooglePlaceApiResponse
  if (!payload || typeof payload.id !== 'string' || !payload.id.trim()) {
    throw new PlacesApiError('NOT_FOUND', 'Google Places API returned an empty place payload')
  }

  return mapGooglePlaceToProfile(payload)
}

function buildProfileWarnings(
  profile: VerifiedBusinessProfile,
  movedFromPlaceId?: string,
): PlacesLookupWarning[] {
  const warnings: PlacesLookupWarning[] = []

  if (movedFromPlaceId) {
    warnings.push({
      code: 'MOVED_PLACE',
      detail: movedFromPlaceId,
      message: 'This Google Maps listing moved; loaded the active destination listing instead.',
    })
  }

  if (profile.businessStatus === 'CLOSED_PERMANENTLY') {
    warnings.push({
      code: 'CLOSED_PERMANENTLY',
      message:
        'Google Maps marks this business as permanently closed. Verify details before launching.',
    })
  } else if (profile.businessStatus === 'CLOSED_TEMPORARILY') {
    warnings.push({
      code: 'CLOSED_TEMPORARILY',
      message:
        'Google Maps marks this business as temporarily closed. Verify details before launching.',
    })
  }

  if (profile.classification.isUnclassifiedNonMerchant) {
    warnings.push({
      code: 'UNCLASSIFIED_NON_MERCHANT',
      message:
        'This place type is not a commercial category. Please choose a Business Type manually.',
    })
  }

  if (profile.landlineNotice) {
    warnings.push({
      code: 'LANDLINE_PHONE_DETECTED',
      detail: profile.landlineNotice,
      message: `Google Maps lists a landline (${profile.landlineNotice}). Enter an active mobile WhatsApp number.`,
    })
  }

  return warnings
}

export async function fetchPlaceDetails(
  placeId: string,
  options?: FetchPlaceDetailsOptions,
): Promise<PlaceDetailsResult> {
  const locale = resolveSupportedLocale(options?.locale)
  const fetchImpl = options?.fetchFn ?? fetch

  let profile = await fetchSinglePlaceDetails(placeId, locale, fetchImpl)
  let movedFromPlaceId: string | undefined

  if (
    profile.businessStatus === 'CLOSED_PERMANENTLY' &&
    profile.movedPlaceId &&
    profile.movedPlaceId !== profile.googlePlaceId
  ) {
    const originalPlaceId = profile.googlePlaceId
    try {
      const movedProfile = await fetchSinglePlaceDetails(profile.movedPlaceId, locale, fetchImpl)
      movedFromPlaceId = originalPlaceId
      profile = {
        ...movedProfile,
        movedFromPlaceId: originalPlaceId,
      }
    } catch (error) {
      if (!(error instanceof PlacesApiError) || error.code !== 'NOT_FOUND') {
        throw error
      }
    }
  }

  return {
    ...(movedFromPlaceId ? { movedFromPlaceId } : {}),
    profile,
    warnings: buildProfileWarnings(profile, movedFromPlaceId),
  }
}

const SHORTENER_HOSTS: Record<string, true> = {
  'g.page': true,
  'goo.gl': true,
  'maps.app.goo.gl': true,
}

export async function resolvePlaceIdViaMapsTools(
  expandedUrl: string,
  options?: { fetchFn?: typeof fetch },
): Promise<string | null> {
  const fetchImpl = options?.fetchFn ?? fetch
  let response: Response
  try {
    response = await fetchImpl(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, {
      body: JSON.stringify({ urls: [expandedUrl] }),
      method: 'POST',
      signal: AbortSignal.timeout(DEFAULT_PLACES_TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
      },
    })
  } catch (error) {
    classifyNetworkError(error, 'resolvePlaceIdViaMapsTools')
    return null
  }

  if (!response.ok) {
    await response.body?.cancel()
    if (response.status === 429) {
      throw classifyHttpError(429, 'resolvePlaceIdViaMapsTools')
    }
    if (response.status >= 500) {
      logStructuredPlacesError('resolvePlaceIdViaMapsTools', 'UPSTREAM_ERROR', {
        httpStatus: response.status,
      })
    }
    return null
  }

  const payload = (await response.json()) as {
    entities?: Array<{ place?: string }>
  }
  const rawPlace = payload.entities?.[0]?.place?.trim()
  return rawPlace ? rawPlace.replace(/^places\//, '') : null
}

async function searchPlaceIdOnly(
  textQuery: string,
  options?: {
    coordinates?: PlaceCoordinates | null
    fetchFn?: typeof fetch
    locale?: AppLocale
  },
): Promise<string | null> {
  const locale = resolveSupportedLocale(options?.locale)
  const fetchImpl = options?.fetchFn ?? fetch
  const body: Record<string, unknown> = {
    languageCode: locale,
    pageSize: 1,
    regionCode: 'ID',
    textQuery,
  }
  if (options?.coordinates) {
    body.locationBias = {
      circle: {
        radius: 200.0,
        center: {
          latitude: options.coordinates.lat,
          longitude: options.coordinates.lng,
        },
      },
    }
  }

  let response: Response
  try {
    response = await fetchImpl(`${PLACES_API_BASE_URL}/places:searchText`, {
      body: JSON.stringify(body),
      method: 'POST',
      signal: AbortSignal.timeout(DEFAULT_PLACES_TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': 'places.id',
      },
    })
  } catch (error) {
    throw classifyNetworkError(error, 'searchPlaceIdOnly')
  }

  if (!response.ok) {
    await response.body?.cancel()
    throw classifyHttpError(response.status, 'searchPlaceIdOnly')
  }

  const payload = (await response.json()) as { places?: Array<{ id?: string }> }
  const id = payload.places?.[0]?.id?.trim()
  return id ? id.replace(/^places\//, '') : null
}

export async function searchPlaceCandidates(
  textQuery: string,
  options?: SearchPlaceCandidatesOptions,
): Promise<PlaceCandidate[]> {
  const locale = resolveSupportedLocale(options?.locale)
  const fetchImpl = options?.fetchFn ?? fetch
  const body: Record<string, unknown> = {
    languageCode: locale,
    pageSize: 3,
    regionCode: 'ID',
    textQuery,
  }
  if (options?.coordinates) {
    body.locationBias = {
      circle: {
        radius: 500,
        center: {
          latitude: options.coordinates.lat,
          longitude: options.coordinates.lng,
        },
      },
    }
  }

  let response: Response
  try {
    response = await fetchImpl(`${PLACES_API_BASE_URL}/places:searchText`, {
      body: JSON.stringify(body),
      method: 'POST',
      signal: AbortSignal.timeout(DEFAULT_PLACES_TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress',
      },
    })
  } catch (error) {
    throw classifyNetworkError(error, 'searchPlaceCandidates')
  }

  if (!response.ok) {
    await response.body?.cancel()
    throw classifyHttpError(response.status, 'searchPlaceCandidates')
  }

  const payload = (await response.json()) as {
    places?: Array<{
      id?: string
      displayName?: { text?: string }
      formattedAddress?: string
    }>
  }

  return (payload.places ?? [])
    .slice(0, 3)
    .map(place => ({
      id: place.id?.trim().replace(/^places\//, '') || '',
      name: place.displayName?.text?.trim() || '',
      address: place.formattedAddress?.trim() || '',
    }))
    .filter(candidate => Boolean(candidate.id))
}

function mapMapsUrlErrorCode(error: MapsUrlError): PlacesLookupErrorCode {
  if (error.code === 'REDIRECT_LIMIT' || error.code === 'UNRESOLVED_SHORT_LINK') {
    return 'NOT_FOUND'
  }
  return error.code
}

async function resolveCandidatesForSearchUrl(
  hints: PlaceHints,
  locale: AppLocale,
  fetchImpl: typeof fetch,
): Promise<LookupGoogleMapsBusinessResult> {
  const candidateQuery =
    hints.searchQuery ??
    (hints.coordinates ? `${hints.coordinates.lat},${hints.coordinates.lng}` : '')
  if (!candidateQuery) {
    return {
      code: 'INVALID_INPUT',
      message: 'Google Maps search link is missing a query or coordinates',
      status: 'error',
    }
  }

  const candidates = await searchPlaceCandidates(candidateQuery, {
    coordinates: hints.coordinates ?? undefined,
    fetchFn: fetchImpl,
    locale,
  })
  if (candidates.length === 0) {
    return {
      code: 'NOT_FOUND',
      message: 'No matching business found on Google Maps',
      status: 'error',
    }
  }
  return {
    candidates,
    status: 'candidates',
  }
}

async function fetchDetailsWithNotFoundFallback(
  placeId: string,
  fallbackQuery: string | null,
  coordinates: PlaceCoordinates | null,
  locale: AppLocale,
  fetchImpl: typeof fetch,
): Promise<PlaceDetailsResult> {
  try {
    return await fetchPlaceDetails(placeId, { fetchFn: fetchImpl, locale })
  } catch (error) {
    if (!(error instanceof PlacesApiError) || error.code !== 'NOT_FOUND' || !fallbackQuery) {
      throw error
    }
    const fallbackPlaceId = await searchPlaceIdOnly(fallbackQuery, {
      coordinates,
      fetchFn: fetchImpl,
      locale,
    })
    if (!fallbackPlaceId || fallbackPlaceId === placeId) {
      throw error
    }
    return fetchPlaceDetails(fallbackPlaceId, { fetchFn: fetchImpl, locale })
  }
}

async function lookupParsedUrlBusiness(
  parsedUrl: URL,
  initialHints: PlaceHints,
  locale: AppLocale,
  options?: LookupGoogleMapsBusinessOptions,
): Promise<LookupGoogleMapsBusinessResult> {
  const fetchImpl = options?.fetchFn ?? fetch
  const hostname = parsedUrl.hostname.toLowerCase()
  const shouldExpand =
    Boolean(SHORTENER_HOSTS[hostname]) ||
    Boolean(
      initialHints.cid && !initialHints.placeId && !initialHints.ftid && !initialHints.placeName,
    )

  const targetUrl = shouldExpand
    ? await expandMapsUrlSafely(parsedUrl, {
        fetchFn: options?.fetchFn,
        lookup: options?.lookup,
      })
    : parsedUrl
  const hints = shouldExpand ? extractPlaceHints(targetUrl) : initialHints

  if (hints.isSearchOrCoordinateOnly) {
    return resolveCandidatesForSearchUrl(hints, locale, fetchImpl)
  }

  const fallbackQuery =
    hints.placeName ??
    hints.searchQuery ??
    (hints.coordinates ? `${hints.coordinates.lat},${hints.coordinates.lng}` : null)

  let placeId =
    hints.placeId ??
    (await resolvePlaceIdViaMapsTools(targetUrl.toString(), { fetchFn: fetchImpl }))

  if (!placeId && fallbackQuery) {
    placeId = await searchPlaceIdOnly(fallbackQuery, {
      coordinates: hints.coordinates,
      fetchFn: fetchImpl,
      locale,
    })
  }

  if (!placeId) {
    return {
      code: 'NOT_FOUND',
      message: 'Could not resolve a Google Place ID from this link',
      status: 'error',
    }
  }

  const details = await fetchDetailsWithNotFoundFallback(
    placeId,
    fallbackQuery,
    hints.coordinates,
    locale,
    fetchImpl,
  )
  return {
    status: 'resolved',
    ...details,
  }
}

function formatLookupError(error: unknown): LookupGoogleMapsBusinessResult {
  if (error instanceof MapsUrlError) {
    const code = mapMapsUrlErrorCode(error)
    if (code === 'SSRF_BLOCKED' || code === 'TIMEOUT') {
      logStructuredPlacesError('lookupGoogleMapsBusiness', code, { message: error.message })
    }
    return { code, message: error.message, status: 'error' }
  }
  if (error instanceof PlacesApiError) {
    return { code: error.code, message: error.message, status: 'error' }
  }

  const message = error instanceof Error ? error.message : 'Unexpected error'
  logStructuredPlacesError('lookupGoogleMapsBusiness', 'UPSTREAM_ERROR', { message })
  return {
    code: 'UPSTREAM_ERROR',
    message: 'Failed to look up Google Maps business',
    status: 'error',
  }
}

export async function lookupGoogleMapsBusiness(
  rawInput: string,
  options?: LookupGoogleMapsBusinessOptions,
): Promise<LookupGoogleMapsBusinessResult> {
  const locale = resolveSupportedLocale(options?.locale)
  const fetchImpl = options?.fetchFn ?? fetch

  try {
    const parsed = parseGoogleMapsInput(rawInput)
    if (parsed.kind === 'place_id') {
      const details = await fetchPlaceDetails(parsed.placeId, { fetchFn: fetchImpl, locale })
      return { status: 'resolved', ...details }
    }
    return await lookupParsedUrlBusiness(parsed.url, parsed.hints, locale, options)
  } catch (error) {
    return formatLookupError(error)
  }
}
