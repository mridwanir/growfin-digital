import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { trackEvent } from './client'
import {
  CHECKOUT_FUNNEL_STEPS,
  ANALYTICS_RANGES as INDEX_ANALYTICS_RANGES,
  resolveAnalyticsRange as indexResolveAnalyticsRange,
} from './index'
import { ANALYTICS_RANGES, resolveAnalyticsRange } from './types'

interface WindowMock {
  location: {
    pathname: string
    search: string
  }
}

interface CustomGlobal {
  fetch: typeof globalThis.fetch
  window?: WindowMock
}

const customGlobal = globalThis as unknown as CustomGlobal

describe('Analytics client utilities (trackEvent)', () => {
  const originalFetch = globalThis.fetch
  const originalWindow = customGlobal.window

  beforeEach(() => {
    vi.restoreAllMocks()
    customGlobal.window = {
      location: {
        pathname: '/site/test-slug',
        search: '',
      },
    }
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    customGlobal.window = originalWindow
  })

  it('extracts slug from /site/<slug> path and ignores other paths', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    customGlobal.window = {
      location: {
        pathname: '/other/path',
        search: '',
      },
    }

    trackEvent('page_view')
    expect(fetchMock).not.toHaveBeenCalled()

    customGlobal.window = {
      location: {
        pathname: '/site/my-cool-store',
        search: '',
      },
    }

    trackEvent('page_view')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).slug).toBe('my-cool-store')
  })

  it('fires a POST request to /api/analytics/track with slug, event, and metadata', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock

    trackEvent('page_view', { key: 'value' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/analytics/track')
    expect(options.method).toBe('POST')
    expect(options.keepalive).toBe(true)
    expect(JSON.parse(options.body)).toEqual({
      event: 'page_view',
      metadata: { key: 'value' },
      slug: 'test-slug',
    })
  })

  it('forwards UTM params as query parameters on page_view event', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    customGlobal.window = {
      location: {
        pathname: '/site/test-slug',
        search: '?utm_source=twitter&utm_medium=social&utm_campaign=launch&other=ignore',
      },
    }

    trackEvent('page_view')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url] = fetchMock.mock.calls[0]
    expect(url).toContain('utm_source=twitter')
    expect(url).toContain('utm_medium=social')
    expect(url).toContain('utm_campaign=launch')
    expect(url).not.toContain('other=ignore')
  })

  it('does not append UTM query parameters for non-page_view events', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    customGlobal.window = {
      location: {
        pathname: '/site/test-slug',
        search: '?utm_source=twitter',
      },
    }

    trackEvent('checkout_start')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/analytics/track')
  })

  it('silently catches network errors without throwing', () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Network error'))
    globalThis.fetch = fetchMock

    expect(() => {
      trackEvent('checkout_complete')
    }).not.toThrow()
  })
  it('uses explicit tenantSlug on root paths (subdomains and custom domains)', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    customGlobal.window = {
      location: {
        pathname: '/',
        search: '',
      },
    }

    trackEvent('page_view', undefined, 'kopi-senja')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      event: 'page_view',
      metadata: undefined,
      slug: 'kopi-senja',
    })
  })

  it('falls back to /site/<slug> pathname when explicit tenantSlug is omitted or blank', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    customGlobal.window = {
      location: {
        pathname: '/site/fallback-store',
        search: '',
      },
    }

    trackEvent('checkout_start', undefined, '   ')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).slug).toBe('fallback-store')
  })

  it('suppresses tracking on /preview/* paths even when explicit tenantSlug is provided', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    customGlobal.window = {
      location: {
        pathname: '/preview/kopi-senja',
        search: '?utm_source=editor',
      },
    }

    trackEvent('page_view', undefined, 'kopi-senja')
    trackEvent('product_click', { categoryId: null, productId: 'prod-1' }, 'kopi-senja')
    trackEvent('cart_add', { categoryId: null, productId: 'prod-1', quantity: 1 }, 'kopi-senja')
    trackEvent('checkout_start', undefined, 'kopi-senja')

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends product_click, cart_add, and checkout_complete payloads with explicit tenantSlug', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    globalThis.fetch = fetchMock
    customGlobal.window = {
      location: {
        pathname: '/',
        search: '',
      },
    }

    const productId = '11111111-1111-4111-8111-111111111111'
    const categoryId = '22222222-2222-4222-8222-222222222222'

    trackEvent('product_click', { categoryId, productId }, 'kopi-senja')
    trackEvent('cart_add', { categoryId: null, productId, quantity: 2 }, 'kopi-senja')
    trackEvent(
      'checkout_complete',
      {
        fulfillmentMode: 'TAKEAWAY',
        itemCount: 2,
        items: [{ productId, quantity: 2 }],
        transactionIntent: 'appointment_booking',
      },
      'kopi-senja',
    )

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      event: 'product_click',
      metadata: { categoryId, productId },
      slug: 'kopi-senja',
    })
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      event: 'cart_add',
      metadata: { categoryId: null, productId, quantity: 2 },
      slug: 'kopi-senja',
    })
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
      event: 'checkout_complete',
      slug: 'kopi-senja',
      metadata: {
        fulfillmentMode: 'TAKEAWAY',
        itemCount: 2,
        items: [{ productId, quantity: 2 }],
        transactionIntent: 'appointment_booking',
      },
    })
  })
})

describe('Analytics range resolution (resolveAnalyticsRange)', () => {
  it('exposes supported analytics ranges and defaults invalid or missing values to 30d', () => {
    expect(ANALYTICS_RANGES).toEqual(['today', '7d', '30d'])
    expect(resolveAnalyticsRange()).toBe('30d')
    expect(resolveAnalyticsRange(null)).toBe('30d')
    expect(resolveAnalyticsRange('')).toBe('30d')
    expect(resolveAnalyticsRange('90d')).toBe('30d')
  })

  it('accepts valid range values and re-exports range/funnel helpers from analytics index', () => {
    expect(resolveAnalyticsRange('today')).toBe('today')
    expect(resolveAnalyticsRange('7d')).toBe('7d')
    expect(resolveAnalyticsRange('30d')).toBe('30d')
    expect(resolveAnalyticsRange(' 7d ')).toBe('7d')
    expect(INDEX_ANALYTICS_RANGES).toEqual(['today', '7d', '30d'])
    expect(indexResolveAnalyticsRange('7d')).toBe('7d')
    expect(CHECKOUT_FUNNEL_STEPS).toEqual([
      'storefront_views',
      'product_clicks',
      'tray_additions',
      'checkout_starts',
      'whatsapp_dispatches',
    ])
  })
})
