import { describe, expect, it } from 'vitest'

import {
  extractPlaceHints,
  GOOGLE_MAPS_ALLOWED_HOSTS,
  isAllowedGoogleMapsUrl,
  isBlockedIpAddress,
  MapsUrlError,
  parseGoogleMapsInput,
} from './maps-url'

describe('GOOGLE_MAPS_ALLOWED_HOSTS & isAllowedGoogleMapsUrl', () => {
  it('exposes the allowlisted Google Maps hostnames', () => {
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('maps.app.goo.gl')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('goo.gl')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('g.page')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('maps.google.com')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('maps.google.co.id')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('www.google.com')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('google.com')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('www.google.co.id')
    expect(GOOGLE_MAPS_ALLOWED_HOSTS).toContain('google.co.id')
  })

  it.each([
    'https://maps.app.goo.gl/AbCdEf123456',
    'https://goo.gl/maps/XyZ987654',
    'https://g.page/kopi-nusantara',
    'https://g.page/r/CdE123/review',
    'https://maps.google.com/?cid=6014720534821581764',
    'https://maps.google.co.id/?q=-6.2297,106.8295',
    'https://www.google.com/maps/place/Kopi+Nusantara/@-6.2297,106.8295,17z',
    'https://google.com/maps?cid=12345',
    'https://www.google.co.id/maps/search/Kopi/@-6.2,106.8,15z',
    'https://google.co.id/maps/place/Warung+Makan',
    'https://MAPS.GOOGLE.COM/maps/place/UpperCaseHost',
  ])('accepts allowlisted HTTPS URL %s', raw => {
    expect(isAllowedGoogleMapsUrl(new URL(raw))).toBe(true)
  })

  it.each([
    'http://maps.google.com/?cid=123',
    'http://maps.app.goo.gl/AbCd',
    'https://user:pass@maps.google.com/?cid=123',
    'https://user@maps.google.com/?cid=123',
    'https://maps.google.com:8443/?cid=123',
    'https://maps.google.com:80/?cid=123',
    'https://goo.gl/AbCdEf',
    'https://goo.gl/maps',
    'https://www.google.com/search?q=kopi',
    'https://www.google.com/maps-evil/place',
    'https://google.co.id/url?q=https://evil.com',
    'https://maps.google.com.evil.com/maps/place/Test',
    'https://evil.com/maps',
    'https://127.0.0.1/maps',
    'https://169.254.169.254/latest/meta-data/',
  ])('rejects disallowed URL %s', raw => {
    expect(isAllowedGoogleMapsUrl(new URL(raw))).toBe(false)
  })
})

describe('parseGoogleMapsInput', () => {
  it('accepts raw ChIJ and GhIJ Place IDs', () => {
    const chij = parseGoogleMapsInput('  ChIJgUbEo8cfqokR5lP9_Wh_DaM  ')
    expect(chij).toEqual({
      kind: 'place_id',
      normalizedInput: 'ChIJgUbEo8cfqokR5lP9_Wh_DaM',
      placeId: 'ChIJgUbEo8cfqokR5lP9_Wh_DaM',
    })

    const ghij = parseGoogleMapsInput('GhIJQWDl0CIeQUARxks3icF9U8A')
    expect(ghij).toEqual({
      kind: 'place_id',
      normalizedInput: 'GhIJQWDl0CIeQUARxks3icF9U8A',
      placeId: 'GhIJQWDl0CIeQUARxks3icF9U8A',
    })
  })

  it('accepts valid allowlisted Google Maps URLs and returns normalized URL and hints', () => {
    const parsed = parseGoogleMapsInput('  https://maps.app.goo.gl/AbCdEf123456  ')
    expect(parsed).toMatchObject({
      kind: 'url',
      normalizedInput: 'https://maps.app.goo.gl/AbCdEf123456',
    })
    if (parsed.kind !== 'url') {
      throw new Error('Expected parsed.kind to be url')
    }
    expect(parsed.url.hostname).toBe('maps.app.goo.gl')
    expect(parsed.hints).toBeDefined()
  })

  it('throws MapsUrlError INVALID_INPUT for empty or malformed inputs', () => {
    expect(() => parseGoogleMapsInput('')).toThrowError(MapsUrlError)
    expect(() => parseGoogleMapsInput('   ')).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    )
    expect(() => parseGoogleMapsInput('not a valid maps link')).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    )
    expect(() => parseGoogleMapsInput('ChIJ')).toThrowError(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    )
  })

  it('rejects non-HTTPS, credentials, custom ports, and unsupported hosts', () => {
    expect(() => parseGoogleMapsInput('http://maps.google.com/?cid=123')).toThrowError(MapsUrlError)
    expect(() => parseGoogleMapsInput('javascript:alert(1)')).toThrowError(MapsUrlError)
    expect(() => parseGoogleMapsInput('https://user:pass@maps.google.com/?cid=123')).toThrowError(
      MapsUrlError,
    )
    expect(() => parseGoogleMapsInput('https://maps.google.com:8443/?cid=123')).toThrowError(
      MapsUrlError,
    )
    expect(() => parseGoogleMapsInput('https://evil.com/maps')).toThrowError(
      expect.objectContaining({ code: 'UNSUPPORTED_HOST' }),
    )
    expect(() => parseGoogleMapsInput('https://www.google.com/search?q=coffee')).toThrowError(
      expect.objectContaining({ code: 'UNSUPPORTED_HOST' }),
    )
  })
})

describe('extractPlaceHints', () => {
  it('extracts query_place_id and destination_place_id from Universal Maps URLs', () => {
    const queryUrl = new URL(
      'https://www.google.com/maps/search/?api=1&query=Kopi+Nusantara&query_place_id=ChIJgUbEo8cfqokR5lP9_Wh_DaM',
    )
    expect(extractPlaceHints(queryUrl)).toEqual({
      cid: null,
      coordinates: null,
      ftid: null,
      isSearchOrCoordinateOnly: false,
      placeId: 'ChIJgUbEo8cfqokR5lP9_Wh_DaM',
      placeName: null,
      searchQuery: 'Kopi Nusantara',
    })

    const dirUrl = new URL(
      'https://www.google.com/maps/dir/?api=1&destination=Warung+Sari&destination_place_id=GhIJQWDl0CIeQUARxks3icF9U8A',
    )
    expect(extractPlaceHints(dirUrl).placeId).toBe('GhIJQWDl0CIeQUARxks3icF9U8A')
    expect(extractPlaceHints(dirUrl).isSearchOrCoordinateOnly).toBe(false)
  })

  it('extracts q=place_id:... without treating it as a search query', () => {
    const url = new URL('https://www.google.com/maps/place/?q=place_id:ChIJj61dQgK6j4AR4GeTYWZsKWw')
    expect(extractPlaceHints(url)).toEqual({
      cid: null,
      coordinates: null,
      ftid: null,
      isSearchOrCoordinateOnly: false,
      placeId: 'ChIJj61dQgK6j4AR4GeTYWZsKWw',
      placeName: null,
      searchQuery: null,
    })
  })

  it('extracts !1sChIJ/GhIJ Place ID, placeName, and prioritizes !3d!4d over @lat,lng', () => {
    const url = new URL(
      'https://www.google.com/maps/place/Kopi+Nusantara+%26+Roastery/@-6.2000,106.8000,17z/data=!3m1!4b1!4m6!3m5!1sChIJj61dQgK6j4AR4GeTYWZsKWw!8m2!3d-6.229728!4d106.829541',
    )
    expect(extractPlaceHints(url)).toEqual({
      cid: null,
      coordinates: { lat: -6.229728, lng: 106.829541 },
      ftid: null,
      isSearchOrCoordinateOnly: false,
      placeId: 'ChIJj61dQgK6j4AR4GeTYWZsKWw',
      placeName: 'Kopi Nusantara & Roastery',
      searchQuery: null,
    })
  })

  it('extracts hex FTID and falls back to @lat,lng when !3d!4d is absent', () => {
    const url = new URL(
      'https://www.google.com/maps/place/Warung+Mbah+Jingkrak/@-7.7956,110.3695,17z/data=!3m1!4b1!4m6!3m5!1s0x2e69f3e945e34b4d:0x537894c6f1a2b3c4!16s%2Fg%2F11c',
    )
    expect(extractPlaceHints(url)).toEqual({
      cid: null,
      coordinates: { lat: -7.7956, lng: 110.3695 },
      ftid: '0x2e69f3e945e34b4d:0x537894c6f1a2b3c4',
      isSearchOrCoordinateOnly: false,
      placeId: null,
      placeName: 'Warung Mbah Jingkrak',
      searchQuery: null,
    })
  })

  it('extracts decimal CID from ?cid=...', () => {
    const url = new URL('https://maps.google.com/?cid=6014720534821581764')
    expect(extractPlaceHints(url)).toEqual({
      cid: '6014720534821581764',
      coordinates: null,
      ftid: null,
      isSearchOrCoordinateOnly: false,
      placeId: null,
      placeName: null,
      searchQuery: null,
    })
  })

  it('flags /maps/search/... and coordinate-only URLs with isSearchOrCoordinateOnly', () => {
    const searchUrl = new URL('https://www.google.com/maps/search/Kopi+Kenangan/@-6.2,106.8,15z')
    expect(extractPlaceHints(searchUrl)).toEqual({
      cid: null,
      coordinates: { lat: -6.2, lng: 106.8 },
      ftid: null,
      isSearchOrCoordinateOnly: true,
      placeId: null,
      placeName: null,
      searchQuery: 'Kopi Kenangan',
    })

    const coordUrl = new URL('https://maps.google.com/?q=-6.2297,106.8295')
    expect(extractPlaceHints(coordUrl)).toEqual({
      cid: null,
      coordinates: { lat: -6.2297, lng: 106.8295 },
      ftid: null,
      isSearchOrCoordinateOnly: true,
      placeId: null,
      placeName: null,
      searchQuery: null,
    })

    const shortenerUrl = new URL('https://maps.app.goo.gl/AbCdEf123456')
    expect(extractPlaceHints(shortenerUrl).isSearchOrCoordinateOnly).toBe(false)
  })
})

describe('isBlockedIpAddress', () => {
  it.each([
    // RFC1918
    '10.0.0.1',
    '10.255.255.254',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.0.1',
    '192.168.1.254',
    // Loopback
    '127.0.0.1',
    '127.255.255.254',
    '::1',
    '0:0:0:0:0:0:0:1',
    // Unspecified
    '0.0.0.0',
    '0.10.0.1',
    '::',
    // Link-local & IMDS
    '169.254.0.1',
    '169.254.169.254',
    'fe80::1',
    'febf:ffff::1',
    'fe80::1%eth0',
    // CGNAT
    '100.64.0.1',
    '100.127.255.254',
    // Multicast
    '224.0.0.1',
    '239.255.255.250',
    'ff00::1',
    'ff02::1',
    // Reserved & documentation
    '192.0.0.1',
    '192.0.2.1',
    '192.88.99.1',
    '198.18.0.1',
    '198.51.100.1',
    '203.0.113.1',
    '240.0.0.1',
    '255.255.255.255',
    '2001:db8::1',
    '100::1',
    // ULA
    'fc00::1',
    'fd12:3456:789a::1',
    // IPv4-mapped IPv6 (both dotted-decimal and hex)
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:10.0.0.1',
    '::ffff:0a00:0001',
    '::ffff:169.254.169.254',
    '::ffff:a9fe:a9fe',
    '::ffff:192.168.1.1',
    '::ffff:172.16.0.1',
    '0:0:0:0:0:ffff:7f00:1',
    // NAT64
    '64:ff9b::127.0.0.1',
    '64:ff9b::7f00:1',
    '64:ff9b::10.0.0.1',
    '64:ff9b::169.254.169.254',
    '64:ff9b:1::10.0.0.1',
    '64:ff9b:1::1',
    // Malformed / unparseable fails closed
    'not-an-ip',
    '',
  ])('blocks private/reserved/special IP %s', ip => {
    expect(isBlockedIpAddress(ip)).toBe(true)
  })

  it.each([
    '8.8.8.8',
    '142.250.190.78',
    '172.15.255.255',
    '172.32.0.1',
    '100.63.255.255',
    '100.128.0.1',
    '1.1.1.1',
    '2606:4700:4700::1111',
    '2001:4860:4860::8888',
    '::ffff:8.8.8.8',
    '::ffff:0808:0808',
  ])('allows public IP %s', ip => {
    expect(isBlockedIpAddress(ip)).toBe(false)
  })
})
