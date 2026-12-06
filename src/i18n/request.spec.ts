import { describe, expect, it, vi } from 'vitest'

import { enMessages, idMessages } from '@/lib/i18n/messages'

vi.mock('server-only', () => ({}))

vi.mock('next-intl/server', () => ({
  getRequestConfig: (fn: unknown) => fn,
}))

describe('i18n App Router config (src/i18n)', () => {
  it('configures as-needed prefix with Indonesian default and disabled locale detection', async () => {
    const { routing } = await import('./routing')

    expect(routing.locales).toEqual(['id', 'en'])
    expect(routing.defaultLocale).toBe('id')
    expect(routing.localePrefix).toBe('as-needed')
    expect(routing.localeDetection).toBe(false)
  })

  it('prefers explicit locale over requestLocale and returns matching messages', async () => {
    const { default: resolveRequestConfig } = await import('./request')

    const result = await resolveRequestConfig({
      locale: 'en',
      requestLocale: Promise.resolve('id'),
    })

    expect(result).toEqual({
      locale: 'en',
      messages: enMessages,
      timeZone: 'Asia/Jakarta',
    })
  })

  it('uses requestLocale when explicit locale is omitted', async () => {
    const { default: resolveRequestConfig } = await import('./request')

    const result = await resolveRequestConfig({
      requestLocale: Promise.resolve('en'),
    })

    expect(result).toEqual({
      locale: 'en',
      messages: enMessages,
      timeZone: 'Asia/Jakarta',
    })
  })

  it('falls back safely to defaultLocale in Node when requestLocale is undefined and root-params throws', async () => {
    const { default: resolveRequestConfig } = await import('./request')

    const result = await resolveRequestConfig({
      requestLocale: Promise.resolve(undefined),
    })

    expect(result).toEqual({
      locale: 'id',
      messages: idMessages,
      timeZone: 'Asia/Jakarta',
    })
  })

  it('falls back to defaultLocale for unsupported locales', async () => {
    const { default: resolveRequestConfig } = await import('./request')

    const result = await resolveRequestConfig({
      requestLocale: Promise.resolve('fr'),
    })

    expect(result).toEqual({
      locale: 'id',
      messages: idMessages,
      timeZone: 'Asia/Jakarta',
    })
  })

  it('resolves root-params locale when available and explicit/requestLocale are absent', async () => {
    vi.resetModules()
    vi.doMock('next/root-params', () => ({
      locale: vi.fn(async () => 'en'),
    }))

    const { default: resolveRequestConfig } = await import('./request')
    const result = await resolveRequestConfig({
      requestLocale: Promise.resolve(undefined),
    })

    expect(result).toEqual({
      locale: 'en',
      messages: enMessages,
      timeZone: 'Asia/Jakarta',
    })

    vi.doUnmock('next/root-params')
    vi.resetModules()
  })

  it('does not read the lazy requestLocale getter when root-params resolves a locale', async () => {
    vi.resetModules()
    vi.doMock('next/root-params', () => ({
      locale: vi.fn(async () => 'en'),
    }))

    const requestLocaleSpy = vi.fn(async () => 'id')
    const { default: resolveRequestConfig } = await import('./request')
    const result = await resolveRequestConfig({
      get requestLocale() {
        return requestLocaleSpy()
      },
    })

    expect(requestLocaleSpy).not.toHaveBeenCalled()
    expect(result).toEqual({
      locale: 'en',
      messages: enMessages,
      timeZone: 'Asia/Jakarta',
    })

    vi.doUnmock('next/root-params')
    vi.resetModules()
  })
})
