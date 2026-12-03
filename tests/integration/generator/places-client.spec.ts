import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import {
  fetchPlaceDetails,
  lookupGoogleMapsBusiness,
  MAPSTOOLS_RESOLVE_URLS_ENDPOINT,
  PLACES_API_BASE_URL,
  resolvePlaceIdViaMapsTools,
  searchPlaceCandidates,
} from '@/features/generator/places-client'
import { ENTERPRISE_PLACE_FIELD_MASK } from '@/features/generator/places-mapper'
import { env } from '@/lib/env'

import { server } from '../setup'

const PLACES_DETAILS_URL_PATTERN = /^https:\/\/places\.googleapis\.com\/v1\/places\/([^/?]+)$/

describe('places-client — fetchPlaceDetails', () => {
  it('calls Enterprise Place Details with languageCode id/en, regionCode=ID, API key, and exact field mask', async () => {
    const capturedRequests: Array<{
      apiKey: string | null
      fieldMask: string | null
      languageCode: string | null
      placeId: string
      regionCode: string | null
    }> = []

    server.use(
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params, request }) => {
        const url = new URL(request.url)
        const placeId = decodeURIComponent(String(params[0] ?? ''))
        capturedRequests.push({
          apiKey: request.headers.get('X-Goog-Api-Key'),
          fieldMask: request.headers.get('X-Goog-FieldMask'),
          languageCode: url.searchParams.get('languageCode'),
          placeId,
          regionCode: url.searchParams.get('regionCode'),
        })

        return HttpResponse.json({
          id: placeId,
          businessStatus: 'OPERATIONAL',
          formattedAddress: 'Jl. Braga No. 12, Bandung',
          googleMapsUri: 'https://maps.google.com/?cid=1001',
          internationalPhoneNumber: '+62 812-3456-7890',
          nationalPhoneNumber: '0812-3456-7890',
          primaryType: 'coffee_roastery',
          types: ['coffee_roastery', 'coffee_shop', 'cafe', 'food'],
          addressComponents: [
            { longText: 'Kota Bandung', types: ['administrative_area_level_2', 'political'] },
          ],
          displayName: {
            languageCode: url.searchParams.get('languageCode') ?? 'id',
            text: 'Roast Craft Studio',
          },
        })
      }),
    )

    const idResult = await fetchPlaceDetails('ChIJplaceId_123')
    const enResult = await fetchPlaceDetails('ChIJplaceId_456', { locale: 'en' })

    expect(capturedRequests).toEqual([
      {
        apiKey: env.GOOGLE_MAPS_API_KEY,
        fieldMask: ENTERPRISE_PLACE_FIELD_MASK,
        languageCode: 'id',
        placeId: 'ChIJplaceId_123',
        regionCode: 'ID',
      },
      {
        apiKey: env.GOOGLE_MAPS_API_KEY,
        fieldMask: ENTERPRISE_PLACE_FIELD_MASK,
        languageCode: 'en',
        placeId: 'ChIJplaceId_456',
        regionCode: 'ID',
      },
    ])
    expect(idResult.profile.name).toBe('Roast Craft Studio')
    expect(idResult.profile.classification).toMatchObject({
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      transactionIntent: 'direct_order',
    })
    expect(idResult.warnings).toEqual([])
    expect(enResult.profile.googlePlaceId).toBe('ChIJplaceId_456')
  })

  it('follows movedPlaceId once on CLOSED_PERMANENTLY and stops after a single hop', async () => {
    const requestedIds: string[] = []

    server.use(
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) => {
        const placeId = decodeURIComponent(String(params[0] ?? ''))
        requestedIds.push(placeId)

        if (placeId === 'ChIJoldPlace') {
          return HttpResponse.json({
            id: 'ChIJoldPlace',
            businessStatus: 'CLOSED_PERMANENTLY',
            displayName: { text: 'Kopi Lama' },
            movedPlaceId: 'places/ChIJmovedOnce',
            primaryType: 'coffee_shop',
            types: ['coffee_shop'],
          })
        }

        if (placeId === 'ChIJmovedOnce') {
          return HttpResponse.json({
            id: 'ChIJmovedOnce',
            businessStatus: 'CLOSED_PERMANENTLY',
            displayName: { text: 'Kopi Baru' },
            formattedAddress: 'Jl. Kemang Raya No. 8',
            googleMapsUri: 'https://maps.google.com/?cid=2002',
            movedPlaceId: 'ChIJshouldNeverFollowTwice',
            nationalPhoneNumber: '0812-0000-1111',
            primaryType: 'coffee_shop',
            types: ['coffee_shop', 'cafe'],
          })
        }

        return HttpResponse.json({ error: { message: 'Unexpected second hop' } }, { status: 500 })
      }),
    )

    const result = await fetchPlaceDetails('ChIJoldPlace')

    expect(requestedIds).toEqual(['ChIJoldPlace', 'ChIJmovedOnce'])
    expect(result.movedFromPlaceId).toBe('ChIJoldPlace')
    expect(result.profile.movedFromPlaceId).toBe('ChIJoldPlace')
    expect(result.profile.googlePlaceId).toBe('ChIJmovedOnce')
    expect(result.profile.name).toBe('Kopi Baru')
    expect(result.warnings.map(warning => warning.code)).toEqual([
      'MOVED_PLACE',
      'CLOSED_PERMANENTLY',
    ])
  })

  it('flags CLOSED_TEMPORARILY, landline phone, and non-merchant listings with non-blocking warnings', async () => {
    server.use(
      http.get(PLACES_DETAILS_URL_PATTERN, () =>
        HttpResponse.json({
          id: 'ChIJtempClosed',
          businessStatus: 'CLOSED_TEMPORARILY',
          displayName: { text: 'Taman Kota' },
          formattedAddress: 'Jl. Sudirman',
          nationalPhoneNumber: '(021) 555-1234',
          primaryType: 'park',
          types: ['park', 'point_of_interest'],
        }),
      ),
    )

    const result = await fetchPlaceDetails('ChIJtempClosed')

    expect(result.profile.businessStatus).toBe('CLOSED_TEMPORARILY')
    expect(result.profile.landlineNotice).toBe('(021) 555-1234')
    expect(result.profile.mobilePhone).toBe('')
    expect(result.profile.classification.isUnclassifiedNonMerchant).toBe(true)
    expect(result.warnings.map(warning => warning.code)).toEqual([
      'CLOSED_TEMPORARILY',
      'UNCLASSIFIED_NON_MERCHANT',
      'LANDLINE_PHONE_DETECTED',
    ])
  })
})

const TEXT_SEARCH_ENDPOINT = `${PLACES_API_BASE_URL}/places:searchText`

describe('places-client — resolvePlaceIdViaMapsTools & searchPlaceCandidates', () => {
  it('calls $0 ResolveMapsUrls and strips places/ prefix from resolved entity', async () => {
    let capturedKey: string | null = null
    let capturedBody: unknown = null

    server.use(
      http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, async ({ request }) => {
        capturedKey = request.headers.get('X-Goog-Api-Key')
        capturedBody = await request.json()
        return HttpResponse.json({
          entities: [{ place: 'places/ChIJresolvedByMapsTools' }],
        })
      }),
    )

    const placeId = await resolvePlaceIdViaMapsTools(
      'https://www.google.com/maps/place/Kopi/@-6.2,106.8,17z/data=!1s0x2e69:0x5378',
    )

    expect(capturedKey).toBe(env.GOOGLE_MAPS_API_KEY)
    expect(capturedBody).toEqual({
      urls: ['https://www.google.com/maps/place/Kopi/@-6.2,106.8,17z/data=!1s0x2e69:0x5378'],
    })
    expect(placeId).toBe('ChIJresolvedByMapsTools')
  })

  it('returns up to 3 candidates from searchPlaceCandidates with Pro field mask and 500m bias', async () => {
    let capturedFieldMask: string | null = null
    let capturedBody: Record<string, unknown> | null = null

    server.use(
      http.post(TEXT_SEARCH_ENDPOINT, async ({ request }) => {
        capturedFieldMask = request.headers.get('X-Goog-FieldMask')
        capturedBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          places: [
            {
              id: 'ChIJcand1',
              displayName: { text: 'Kopi Kenangan Sudirman' },
              formattedAddress: 'Jl. Jend. Sudirman No. 1',
            },
            {
              id: 'ChIJcand2',
              displayName: { text: 'Kopi Kenangan Thamrin' },
              formattedAddress: 'Jl. M.H. Thamrin No. 2',
            },
            {
              id: 'ChIJcand3',
              displayName: { text: 'Kopi Kenangan Kuningan' },
              formattedAddress: 'Jl. H.R. Rasuna Said No. 3',
            },
            {
              id: 'ChIJcand4',
              displayName: { text: 'Extra Candidate 4' },
              formattedAddress: 'Should be sliced',
            },
          ],
        })
      }),
    )

    const candidates = await searchPlaceCandidates('Kopi Kenangan', {
      coordinates: { lat: -6.2, lng: 106.8 },
      locale: 'en',
    })

    expect(capturedFieldMask).toBe('places.id,places.displayName,places.formattedAddress')
    expect(capturedBody).toEqual({
      languageCode: 'en',
      pageSize: 3,
      regionCode: 'ID',
      textQuery: 'Kopi Kenangan',
      locationBias: {
        circle: {
          center: { latitude: -6.2, longitude: 106.8 },
          radius: 500,
        },
      },
    })
    expect(candidates).toHaveLength(3)
    expect(candidates[0]).toEqual({
      id: 'ChIJcand1',
      name: 'Kopi Kenangan Sudirman',
      address: 'Jl. Jend. Sudirman No. 1',
    })
  })
})

describe('places-client — lookupGoogleMapsBusiness pipeline', () => {
  it('resolves direct ChIJ Place ID and query_place_id URL directly via Enterprise Place Details ($0 lookup calls)', async () => {
    let resolveCalls = 0
    let searchCalls = 0

    server.use(
      http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () => {
        resolveCalls += 1
        return HttpResponse.json({ entities: [] })
      }),
      http.post(TEXT_SEARCH_ENDPOINT, () => {
        searchCalls += 1
        return HttpResponse.json({ places: [] })
      }),
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) =>
        HttpResponse.json({
          id: decodeURIComponent(String(params[0] ?? '')),
          displayName: { text: 'Warung Nusantara' },
          formattedAddress: 'Jl. Merdeka No. 10',
          primaryType: 'indonesian_restaurant',
          types: ['indonesian_restaurant', 'restaurant'],
        }),
      ),
    )

    const directResult = await lookupGoogleMapsBusiness('ChIJgUbEo8cfqokR5lP9_Wh_DaM')
    const paramResult = await lookupGoogleMapsBusiness(
      'https://www.google.com/maps/search/?api=1&query=Warung&query_place_id=ChIJparamPlace999',
    )

    expect(resolveCalls).toBe(0)
    expect(searchCalls).toBe(0)
    expect(directResult.status).toBe('resolved')
    expect(paramResult).toMatchObject({
      status: 'resolved',
      profile: {
        googlePlaceId: 'ChIJparamPlace999',
      },
    })
  })

  it('resolves FTID URL via $0 ResolveMapsUrls first, logs 403 JSON error, and falls back to $0 ID-only Text Search (200m bias)', async () => {
    const ftidUrl =
      'https://www.google.com/maps/place/Kopi+Nusantara/@-6.2297,106.8295,17z/data=!3m1!4b1!4m6!3m5!1s0x2e69f3e945e34b4d:0x537894c6f1a2b3c4!8m2!3d-6.229728!4d106.829541'

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let textSearchFieldMask: string | null = null
    let textSearchBody: Record<string, unknown> | null = null

    try {
      server.use(
        http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () =>
          HttpResponse.json(
            { error: { code: 403, message: 'API disabled', status: 'PERMISSION_DENIED' } },
            { status: 403 },
          ),
        ),
        http.post(TEXT_SEARCH_ENDPOINT, async ({ request }) => {
          textSearchFieldMask = request.headers.get('X-Goog-FieldMask')
          textSearchBody = (await request.json()) as Record<string, unknown>
          return HttpResponse.json({
            places: [{ id: 'ChIJfromIdOnlySearch' }],
          })
        }),
        http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) =>
          HttpResponse.json({
            id: decodeURIComponent(String(params[0] ?? '')),
            displayName: { text: 'Kopi Nusantara' },
            primaryType: 'coffee_shop',
            types: ['coffee_shop'],
          }),
        ),
      )

      const result = await lookupGoogleMapsBusiness(ftidUrl)

      expect(textSearchFieldMask).toBe('places.id')
      expect(textSearchBody).toEqual({
        languageCode: 'id',
        pageSize: 1,
        regionCode: 'ID',
        textQuery: 'Kopi Nusantara',
        locationBias: {
          circle: {
            center: { latitude: -6.229728, longitude: 106.829541 },
            radius: 200,
          },
        },
      })
      expect(result).toMatchObject({
        status: 'resolved',
        profile: {
          googlePlaceId: 'ChIJfromIdOnlySearch',
        },
      })
      const loggedText = errorSpy.mock.calls.map(call => call.join(' ')).join('\n')
      expect(loggedText).toContain('API disabled')
      expect(loggedText).toContain('PERMISSION_DENIED')
      expect(loggedText).not.toContain(env.GOOGLE_MAPS_API_KEY)
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('routes maps.app.goo.gl, goo.gl/maps, g.page, ?cid=, and &ftid= links directly to resolveMapsUrls first', async () => {
    const resolvedRequests: string[] = []

    server.use(
      http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, async ({ request }) => {
        const body = (await request.json()) as { urls?: string[] }
        const targetUrl = body.urls?.[0] ?? ''
        resolvedRequests.push(targetUrl)
        return HttpResponse.json({
          entities: [{ place: 'places/ChIJdirectResolve123' }],
        })
      }),
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) =>
        HttpResponse.json({
          id: decodeURIComponent(String(params[0] ?? '')),
          displayName: { text: 'Bakmi GM' },
          primaryType: 'noodle_shop',
          types: ['noodle_shop', 'restaurant'],
        }),
      ),
    )

    const shortLinkResult = await lookupGoogleMapsBusiness('https://maps.app.goo.gl/AbCdEf')
    const gPageResult = await lookupGoogleMapsBusiness('https://g.page/bakmi-gm')
    const cidResult = await lookupGoogleMapsBusiness(
      'https://maps.google.com/?cid=6014720534821581764',
    )
    const queryFtidResult = await lookupGoogleMapsBusiness(
      'https://maps.google.com/?q=Bakmi+GM&ftid=0x2e69f3e945e34b4d:0x537894c6f1a2b3c4',
    )

    expect(resolvedRequests).toEqual([
      'https://maps.app.goo.gl/AbCdEf',
      'https://g.page/bakmi-gm',
      'https://maps.google.com/?cid=6014720534821581764',
      'https://maps.google.com/?q=Bakmi+GM&ftid=0x2e69f3e945e34b4d:0x537894c6f1a2b3c4',
    ])
    expect(shortLinkResult).toMatchObject({
      profile: { name: 'Bakmi GM', googlePlaceId: 'ChIJdirectResolve123' },
      status: 'resolved',
    })
    expect(gPageResult.status).toBe('resolved')
    expect(cidResult.status).toBe('resolved')
    expect(queryFtidResult.status).toBe('resolved')
  })

  it('performs a single-item retry when resolveMapsUrls returns gRPC code 13 INTERNAL', async () => {
    let attempts = 0

    server.use(
      http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () => {
        attempts += 1
        if (attempts === 1) {
          return HttpResponse.json({
            failedRequests: {
              '0': { code: 13, message: 'Internal backend error', status: 'INTERNAL' },
            },
          })
        }
        return HttpResponse.json({
          entities: [{ place: 'places/ChIJrecoveredGrpc13' }],
        })
      }),
    )

    const placeId = await resolvePlaceIdViaMapsTools('https://maps.app.goo.gl/RetryGrpc13')
    expect(attempts).toBe(2)
    expect(placeId).toBe('ChIJrecoveredGrpc13')
  })

  it('returns NOT_FOUND when resolveMapsUrls rejects an unsupported URL with INVALID_ARGUMENT and UPSTREAM_ERROR on short-link 403/5xx', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    try {
      let invalidArgAttempts = 0
      server.use(
        http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () => {
          invalidArgAttempts += 1
          return HttpResponse.json({
            failedRequests: {
              '0': { code: 3, message: 'Unsupported legacy URL', status: 'INVALID_ARGUMENT' },
            },
          })
        }),
      )

      const invalidArgResult = await lookupGoogleMapsBusiness(
        'https://goo.gl/maps/LegacyUnsupported',
      )
      expect(invalidArgAttempts).toBe(1)
      expect(invalidArgResult).toMatchObject({
        code: 'NOT_FOUND',
        status: 'error',
      })

      server.use(
        http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () =>
          HttpResponse.json(
            { error: { code: 400, message: 'Invalid URL argument', status: 'INVALID_ARGUMENT' } },
            { status: 400 },
          ),
        ),
      )
      expect(await lookupGoogleMapsBusiness('https://maps.google.com/?cid=99999')).toMatchObject({
        code: 'NOT_FOUND',
        status: 'error',
      })

      server.use(
        http.post(MAPSTOOLS_RESOLVE_URLS_ENDPOINT, () =>
          HttpResponse.json(
            {
              error: { code: 403, message: 'MapsTools API disabled', status: 'PERMISSION_DENIED' },
            },
            { status: 403 },
          ),
        ),
      )
      const shortLink403 = await lookupGoogleMapsBusiness('https://maps.app.goo.gl/Short403')
      expect(shortLink403).toMatchObject({
        code: 'UPSTREAM_ERROR',
        status: 'error',
      })
      const loggedText = errorSpy.mock.calls.map(call => call.join(' ')).join('\n')
      expect(loggedText).toContain('MapsTools API disabled')
      expect(loggedText).not.toContain(env.GOOGLE_MAPS_API_KEY)
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('returns up to 3 candidates for generic /maps/search/ and coordinate-only URLs', async () => {
    server.use(
      http.post(TEXT_SEARCH_ENDPOINT, () =>
        HttpResponse.json({
          places: [
            { id: 'ChIJ_A', displayName: { text: 'Spot A' }, formattedAddress: 'Addr A' },
            { id: 'ChIJ_B', displayName: { text: 'Spot B' }, formattedAddress: 'Addr B' },
          ],
        }),
      ),
    )

    const searchResult = await lookupGoogleMapsBusiness(
      'https://www.google.com/maps/search/Coffee+Shop/@-6.2,106.8,15z',
    )
    expect(searchResult).toEqual({
      status: 'candidates',
      candidates: [
        { id: 'ChIJ_A', name: 'Spot A', address: 'Addr A' },
        { id: 'ChIJ_B', name: 'Spot B', address: 'Addr B' },
      ],
    })

    const coordResult = await lookupGoogleMapsBusiness(
      'https://maps.google.com/?q=-6.2297,106.8295',
    )
    expect(coordResult.status).toBe('candidates')
  })

  it('falls back once via $0 Text Search when Place Details returns 404 before returning NOT_FOUND', async () => {
    let textSearchAttempts = 0
    let detailsAttempts = 0

    server.use(
      http.get(PLACES_DETAILS_URL_PATTERN, ({ params }) => {
        detailsAttempts += 1
        const id = decodeURIComponent(String(params[0] ?? ''))
        if (id === 'ChIJstalePlaceId') {
          return HttpResponse.json({ error: { status: 'NOT_FOUND' } }, { status: 404 })
        }
        return HttpResponse.json({
          id,
          displayName: { text: 'Sate Khas Senayan' },
          primaryType: 'indonesian_restaurant',
          types: ['indonesian_restaurant'],
        })
      }),
      http.post(TEXT_SEARCH_ENDPOINT, () => {
        textSearchAttempts += 1
        return HttpResponse.json({ places: [{ id: 'ChIJrecoveredPlaceId' }] })
      }),
    )

    const recovered = await lookupGoogleMapsBusiness(
      'https://www.google.com/maps/place/Sate+Khas+Senayan/@-6.2,106.8,17z/data=!1sChIJstalePlaceId!3d-6.21!4d106.81',
    )
    expect(detailsAttempts).toBe(2)
    expect(textSearchAttempts).toBe(1)
    expect(recovered).toMatchObject({
      status: 'resolved',
      profile: {
        googlePlaceId: 'ChIJrecoveredPlaceId',
      },
    })

    // When fallback also returns 404, returns NOT_FOUND error without throwing
    server.use(
      http.get(PLACES_DETAILS_URL_PATTERN, () =>
        HttpResponse.json({ error: { status: 'NOT_FOUND' } }, { status: 404 }),
      ),
      http.post(TEXT_SEARCH_ENDPOINT, () => HttpResponse.json({ places: [] })),
    )

    const notFound = await lookupGoogleMapsBusiness('ChIJmissingForever')
    expect(notFound).toMatchObject({
      code: 'NOT_FOUND',
      status: 'error',
    })
  })

  it('handles 429, 403, 5xx, timeout, and SSRF/validation errors gracefully without throwing', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    try {
      expect(await lookupGoogleMapsBusiness('not a url')).toMatchObject({
        code: 'INVALID_INPUT',
        status: 'error',
      })
      expect(await lookupGoogleMapsBusiness('https://evil.com/maps/place/Test')).toMatchObject({
        code: 'UNSUPPORTED_HOST',
        status: 'error',
      })

      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, () =>
          HttpResponse.json({ error: { message: 'Quota exceeded' } }, { status: 429 }),
        ),
      )
      expect(await lookupGoogleMapsBusiness('ChIJrateLimited')).toMatchObject({
        code: 'RATE_LIMITED',
        status: 'error',
      })

      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, () =>
          HttpResponse.json({ error: { message: 'Forbidden' } }, { status: 403 }),
        ),
      )
      expect(await lookupGoogleMapsBusiness('ChIJforbiddenKey')).toMatchObject({
        code: 'UPSTREAM_ERROR',
        status: 'error',
      })

      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, () =>
          HttpResponse.json({ error: { message: 'Backend down' } }, { status: 503 }),
        ),
      )
      expect(await lookupGoogleMapsBusiness('ChIJserverError')).toMatchObject({
        code: 'UPSTREAM_ERROR',
        status: 'error',
      })

      server.use(
        http.get(PLACES_DETAILS_URL_PATTERN, async () => {
          await delay(200)
          return HttpResponse.json({ id: 'ChIJlate' })
        }),
      )
      const timedOutFetch = ((input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.timeout(20),
        })) as typeof fetch

      expect(
        await lookupGoogleMapsBusiness('ChIJslowResponse', { fetchFn: timedOutFetch }),
      ).toMatchObject({
        code: 'TIMEOUT',
        status: 'error',
      })

      expect(errorSpy).toHaveBeenCalled()
      const loggedPayloads = errorSpy.mock.calls.map(call => call.join(' '))
      for (const line of loggedPayloads) {
        expect(line).not.toContain(env.GOOGLE_MAPS_API_KEY)
      }
    } finally {
      errorSpy.mockRestore()
    }
  })
})
