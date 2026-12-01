import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'

import { PageViewTracker } from './page-view-tracker'

describe('PageViewTracker', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sends page_view event with explicit tenantSlug via fetch on mount', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }))

    await render(<PageViewTracker tenantSlug="kopi-senja" />)

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    const [endpoint, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(endpoint).toMatch(/^\/api\/analytics\/track/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      event: 'page_view',
      slug: 'kopi-senja',
    })
  })
})
