import type { PlaceCoordinates, PlaceHints } from './maps-url'
import type { VerifiedBusinessProfile } from './places-mapper'
import type { JsonSchemaParser } from '@/lib/http/client'
import type { AppLocale } from '@/lib/i18n/locales'

import { z } from 'zod'

import { env } from '@/lib/env'
import { fetchJsonWithResilience, HttpTimeoutError, HttpUpstreamError } from '@/lib/http/client'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { MapsUrlError, parseGoogleMapsInput } from './maps-url'
import { ENTERPRISE_PLACE_FIELD_MASK, mapGooglePlaceToProfile } from './places-mapper'

import 'server-only'

export const PLACES_API_BASE_URL = 'https://places.googleapis.com/v1'
export const MAPSTOOLS_RESOLVE_URLS_ENDPOINT = 'https://mapstools.googleapis.com/v1:resolveMapsUrls'

const PLACES_PER_ATTEMPT_TIMEOUT_MS = 8_000
const PLACES_TOTAL_TIMEOUT_MS = 16_000
const PLACES_MAX_RETRIES = 2
const PLACES_RETRY_METHODS = ['GET', 'POST'] as const

export type PlacesLookupErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_HOST'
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
const googleApiErrorPayloadSchema = z
  .object({
    error: z
      .object({
        code: z.number().optional(),
        message: z.string().optional(),
        status: z.string().optional(),
      })
      .loose()
      .optional(),
  })
  .loose()

const localizedTextSchema = z
  .object({
    languageCode: z.string().optional(),
    text: z.string().optional(),
  })
  .loose()

const openingHoursPointSchema = z
  .object({
    day: z.number(),
    hour: z.number(),
    minute: z.number(),
  })
  .loose()

const googlePlaceDetailsSchema = z
  .object({
    id: z.string().optional(),
    businessStatus: z.string().optional(),
    displayName: localizedTextSchema.optional(),
    formattedAddress: z.string().optional(),
    googleMapsUri: z.string().optional(),
    internationalPhoneNumber: z.string().optional(),
    movedPlaceId: z.string().optional(),
    nationalPhoneNumber: z.string().optional(),
    primaryType: z.string().optional(),
    primaryTypeDisplayName: localizedTextSchema.optional(),
    types: z.array(z.string()).optional(),
    addressComponents: z
      .array(
        z
          .object({
            longText: z.string().optional(),
            shortText: z.string().optional(),
            types: z.array(z.string()).optional(),
          })
          .loose(),
      )
      .optional(),
    regularOpeningHours: z
      .object({
        openNow: z.boolean().optional(),
        weekdayDescriptions: z.array(z.string()).optional(),
        periods: z
          .array(
            z
              .object({
                close: openingHoursPointSchema.optional(),
                open: openingHoursPointSchema,
              })
              .loose(),
          )
          .optional(),
      })
      .loose()
      .optional(),
  })
  .loose()

const mapsToolsResolveResponseSchema = z
  .object({
    entities: z.array(z.object({ place: z.string().optional() }).loose()).optional(),
    failedRequests: z
      .record(
        z.string(),
        z
          .object({
            code: z.number().optional(),
            message: z.string().optional(),
            status: z.string().optional(),
          })
          .loose(),
      )
      .optional(),
  })
  .loose()

const searchPlaceIdResponseSchema = z
  .object({
    places: z.array(z.object({ id: z.string().optional() }).loose()).optional(),
  })
  .loose()

const searchPlaceCandidatesResponseSchema = z
  .object({
    places: z
      .array(
        z
          .object({
            id: z.string().optional(),
            displayName: localizedTextSchema.optional(),
            formattedAddress: z.string().optional(),
          })
          .loose(),
      )
      .optional(),
  })
  .loose()

type MapsToolsResolveResponse = z.infer<typeof mapsToolsResolveResponseSchema>

function parseGoogleApiError(bodyText: string): {
  googleCode?: number
  googleMessage?: string
  googleStatus?: string
} {
  if (!bodyText) {
    return {}
  }
  try {
    const raw: unknown = JSON.parse(bodyText)
    const result = googleApiErrorPayloadSchema.safeParse(raw)
    if (!result.success || !result.data.error) {
      return {}
    }
    const { error } = result.data
    return {
      ...(error.code !== undefined ? { googleCode: error.code } : {}),
      ...(error.message?.trim() ? { googleMessage: error.message.trim() } : {}),
      ...(error.status?.trim() ? { googleStatus: error.status.trim() } : {}),
    }
  } catch {
    return {}
  }
}

function classifyGoogleUpstreamError(
  error: HttpUpstreamError,
  operation: string,
  ignoreStatusesForLogging?: readonly number[],
): PlacesApiError {
  const googleError = parseGoogleApiError(error.bodyText)
  if (error.status === 404) {
    return new PlacesApiError('NOT_FOUND', 'Place was not found on Google Maps', {
      cause: error,
      httpStatus: 404,
    })
  }
  if (error.status === 429) {
    logStructuredPlacesError(operation, 'RATE_LIMITED', {
      httpStatus: 429,
      ...googleError,
    })
    return new PlacesApiError(
      'RATE_LIMITED',
      'Google Places API rate limit reached; please enter business details manually',
      { cause: error, httpStatus: 429 },
    )
  }
  if (!ignoreStatusesForLogging?.includes(error.status)) {
    logStructuredPlacesError(operation, 'UPSTREAM_ERROR', {
      httpStatus: error.status,
      ...googleError,
    })
  }
  return new PlacesApiError('UPSTREAM_ERROR', `Google Places API returned HTTP ${error.status}`, {
    cause: error,
    httpStatus: error.status,
  })
}

function classifyGoogleFetchError(
  error: unknown,
  operation: string,
  ignoreStatusesForLogging?: readonly number[],
): PlacesApiError {
  if (error instanceof PlacesApiError) {
    return error
  }
  if (error instanceof HttpTimeoutError) {
    logStructuredPlacesError(operation, 'TIMEOUT', { message: error.message })
    return new PlacesApiError('TIMEOUT', 'Google Places API request timed out', { cause: error })
  }
  if (error instanceof HttpUpstreamError) {
    return classifyGoogleUpstreamError(error, operation, ignoreStatusesForLogging)
  }
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    logStructuredPlacesError(operation, 'TIMEOUT', { message: error.message })
    return new PlacesApiError('TIMEOUT', 'Google Places API request timed out', { cause: error })
  }

  const message = error instanceof Error ? error.message : 'Unknown network error'
  logStructuredPlacesError(operation, 'UPSTREAM_ERROR', { message })
  return new PlacesApiError('UPSTREAM_ERROR', 'Failed to reach Google Places API', {
    cause: error,
  })
}

async function fetchGoogleJson<T>(
  url: string,
  init: RequestInit,
  operation: string,
  options: {
    fetchFn?: typeof fetch
    ignoreStatusesForLogging?: readonly number[]
    schema: JsonSchemaParser<T>
    totalTimeoutMs?: number
  },
): Promise<T> {
  try {
    return await fetchJsonWithResilience(url, init, {
      fetchFn: options.fetchFn,
      maxRetries: PLACES_MAX_RETRIES,
      perAttemptTimeoutMs: PLACES_PER_ATTEMPT_TIMEOUT_MS,
      retryMethods: PLACES_RETRY_METHODS,
      schema: options.schema,
      totalTimeoutMs: options.totalTimeoutMs ?? PLACES_TOTAL_TIMEOUT_MS,
    })
  } catch (error) {
    throw classifyGoogleFetchError(error, operation, options.ignoreStatusesForLogging)
  }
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

  const payload = await fetchGoogleJson(
    url.toString(),
    {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': ENTERPRISE_PLACE_FIELD_MASK,
      },
    },
    'fetchPlaceDetails',
    { fetchFn: fetchImpl, schema: googlePlaceDetailsSchema },
  )

  if (!payload.id || !payload.id.trim()) {
    throw new PlacesApiError('NOT_FOUND', 'Google Places API returned an empty place payload')
  }

  return mapGooglePlaceToProfile({ ...payload, id: payload.id })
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

async function executeMapsToolsResolveAttempt(
  requestInit: RequestInit,
  remainingBudgetMs: number,
  fetchFn?: typeof fetch,
): Promise<MapsToolsResolveResponse | null> {
  if (remainingBudgetMs <= 0) {
    throw new PlacesApiError('TIMEOUT', 'Google Places API request timed out')
  }
  try {
    return await fetchGoogleJson(
      MAPSTOOLS_RESOLVE_URLS_ENDPOINT,
      requestInit,
      'resolvePlaceIdViaMapsTools',
      {
        fetchFn,
        ignoreStatusesForLogging: [400],
        schema: mapsToolsResolveResponseSchema,
        totalTimeoutMs: remainingBudgetMs,
      },
    )
  } catch (error) {
    if (error instanceof PlacesApiError && error.httpStatus === 400) {
      return null
    }
    throw error
  }
}

export async function resolvePlaceIdViaMapsTools(
  mapsUrl: string,
  options?: { fetchFn?: typeof fetch },
): Promise<string | null> {
  const deadlineAt = Date.now() + PLACES_TOTAL_TIMEOUT_MS
  const requestInit: RequestInit = {
    body: JSON.stringify({ urls: [mapsUrl] }),
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
    },
  }

  for (let itemAttempt = 0; itemAttempt < 2; itemAttempt += 1) {
    const payload = await executeMapsToolsResolveAttempt(
      requestInit,
      deadlineAt - Date.now(),
      options?.fetchFn,
    )
    if (!payload) {
      return null
    }

    const rawPlace = payload.entities?.[0]?.place?.trim()
    if (rawPlace) {
      return rawPlace.replace(/^places\//, '')
    }

    const failed = payload.failedRequests?.['0']
    if (failed?.code !== 13) {
      return null
    }
    if (itemAttempt === 1) {
      logStructuredPlacesError('resolvePlaceIdViaMapsTools', 'UPSTREAM_ERROR', {
        googleCode: failed.code,
        ...(failed.message ? { googleMessage: failed.message } : {}),
        ...(failed.status ? { googleStatus: failed.status } : {}),
      })
      throw new PlacesApiError('UPSTREAM_ERROR', 'Google MapsTools returned an internal error')
    }
  }

  return null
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

  const payload = await fetchGoogleJson(
    `${PLACES_API_BASE_URL}/places:searchText`,
    {
      body: JSON.stringify(body),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': 'places.id',
      },
    },
    'searchPlaceIdOnly',
    { fetchFn: options?.fetchFn, schema: searchPlaceIdResponseSchema },
  )

  const id = payload.places?.[0]?.id?.trim()
  return id ? id.replace(/^places\//, '') : null
}

export async function searchPlaceCandidates(
  textQuery: string,
  options?: SearchPlaceCandidatesOptions,
): Promise<PlaceCandidate[]> {
  const locale = resolveSupportedLocale(options?.locale)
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

  const payload = await fetchGoogleJson(
    `${PLACES_API_BASE_URL}/places:searchText`,
    {
      body: JSON.stringify(body),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress',
      },
    },
    'searchPlaceCandidates',
    { fetchFn: options?.fetchFn, schema: searchPlaceCandidatesResponseSchema },
  )

  return (payload.places ?? [])
    .slice(0, 3)
    .map(place => ({
      id: place.id?.trim().replace(/^places\//, '') || '',
      name: place.displayName?.text?.trim() || '',
      address: place.formattedAddress?.trim() || '',
    }))
    .filter(candidate => Boolean(candidate.id))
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

async function resolvePlaceIdForUrl(
  parsedUrl: URL,
  hints: PlaceHints,
  fallbackQuery: string | null,
  locale: AppLocale,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  if (hints.placeId) {
    return hints.placeId
  }

  let mapsToolsUpstreamError: PlacesApiError | null = null
  try {
    const resolvedId = await resolvePlaceIdViaMapsTools(parsedUrl.toString(), {
      fetchFn: fetchImpl,
    })
    if (resolvedId) {
      return resolvedId
    }
  } catch (error) {
    if (error instanceof PlacesApiError && error.code === 'UPSTREAM_ERROR') {
      mapsToolsUpstreamError = error
    } else {
      throw error
    }
  }

  if (fallbackQuery) {
    return searchPlaceIdOnly(fallbackQuery, {
      coordinates: hints.coordinates,
      fetchFn: fetchImpl,
      locale,
    })
  }

  if (mapsToolsUpstreamError) {
    throw mapsToolsUpstreamError
  }
  return null
}

async function lookupParsedUrlBusiness(
  parsedUrl: URL,
  hints: PlaceHints,
  locale: AppLocale,
  options?: LookupGoogleMapsBusinessOptions,
): Promise<LookupGoogleMapsBusinessResult> {
  const fetchImpl = options?.fetchFn ?? fetch

  if (hints.isSearchOrCoordinateOnly) {
    return resolveCandidatesForSearchUrl(hints, locale, fetchImpl)
  }

  const fallbackQuery =
    hints.placeName ??
    hints.searchQuery ??
    (hints.coordinates ? `${hints.coordinates.lat},${hints.coordinates.lng}` : null)

  const placeId = await resolvePlaceIdForUrl(parsedUrl, hints, fallbackQuery, locale, fetchImpl)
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
    return { code: error.code, message: error.message, status: 'error' }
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
