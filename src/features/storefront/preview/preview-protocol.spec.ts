import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  getTrustedPreviewOrigin,
  isTrustedPreviewMessage,
  resolveTrustedPreviewOrigin,
} from './preview-protocol'

describe('preview-protocol origin and source validation', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('rejects missing, empty, and opaque "null" origins in resolveTrustedPreviewOrigin', () => {
    expect(resolveTrustedPreviewOrigin(undefined)).toBeNull()
    expect(resolveTrustedPreviewOrigin(null)).toBeNull()
    expect(resolveTrustedPreviewOrigin('')).toBeNull()
    expect(resolveTrustedPreviewOrigin('null')).toBeNull()
    expect(resolveTrustedPreviewOrigin('https://app.meracikweb.id')).toBe(
      'https://app.meracikweb.id',
    )
  })

  it('returns null from getTrustedPreviewOrigin when window or window.location.origin is missing or "null"', () => {
    vi.stubGlobal('window', undefined)
    expect(getTrustedPreviewOrigin()).toBeNull()

    vi.stubGlobal('window', { location: undefined })
    expect(getTrustedPreviewOrigin()).toBeNull()

    vi.stubGlobal('window', { location: { origin: '' } })
    expect(getTrustedPreviewOrigin()).toBeNull()

    vi.stubGlobal('window', { location: { origin: 'null' } })
    expect(getTrustedPreviewOrigin()).toBeNull()

    vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } })
    expect(getTrustedPreviewOrigin()).toBe('http://localhost:3000')
  })

  it('accepts only exact same-origin events matching expectedSource', () => {
    const trustedOrigin = 'https://editor.meracikweb.id'
    const trustedSource = { id: 'trusted-peer' } as unknown as MessageEventSource
    const otherSource = { id: 'other-peer' } as unknown as MessageEventSource

    vi.stubGlobal('window', { location: { origin: trustedOrigin } })

    expect(
      isTrustedPreviewMessage({ origin: trustedOrigin, source: trustedSource }, trustedSource),
    ).toBe(true)

    expect(isTrustedPreviewMessage({ origin: '', source: trustedSource }, trustedSource)).toBe(
      false,
    )
    expect(isTrustedPreviewMessage({ origin: 'null', source: trustedSource }, trustedSource)).toBe(
      false,
    )
    expect(isTrustedPreviewMessage({ origin: '*', source: trustedSource }, trustedSource)).toBe(
      false,
    )
    expect(
      isTrustedPreviewMessage(
        { origin: 'https://evil.example', source: trustedSource },
        trustedSource,
      ),
    ).toBe(false)
    expect(
      isTrustedPreviewMessage({ origin: trustedOrigin, source: otherSource }, trustedSource),
    ).toBe(false)
    expect(isTrustedPreviewMessage({ origin: trustedOrigin, source: null }, trustedSource)).toBe(
      false,
    )
    expect(isTrustedPreviewMessage({ origin: trustedOrigin, source: trustedSource }, null)).toBe(
      false,
    )

    // Rejects even matching 'null' or empty origin when window.location.origin is opaque/missing
    vi.stubGlobal('window', { location: { origin: 'null' } })
    expect(isTrustedPreviewMessage({ origin: 'null', source: trustedSource }, trustedSource)).toBe(
      false,
    )

    vi.stubGlobal('window', { location: { origin: '' } })
    expect(isTrustedPreviewMessage({ origin: '', source: trustedSource }, trustedSource)).toBe(
      false,
    )
  })
})
