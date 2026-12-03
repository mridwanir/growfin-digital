import { describe, expect, it, vi } from 'vitest'

import { getSessionCookieDomain } from './server'

vi.mock('server-only', () => ({}))

describe('Session Cookie Domain Configuration', () => {
  it('returns .meracikweb.id in production to support cross-subdomain sessions', () => {
    expect(getSessionCookieDomain('production', 'meracikweb.id')).toBe('.meracikweb.id')
    expect(getSessionCookieDomain('production', '.meracikweb.id')).toBe('.meracikweb.id')
  })

  it('returns undefined in production for loopback hosts and empty domains', () => {
    expect(getSessionCookieDomain('production', 'localhost')).toBeUndefined()
    expect(getSessionCookieDomain('production', 'localhost:3000')).toBeUndefined()
    expect(getSessionCookieDomain('production', 'foo.localhost')).toBeUndefined()
    expect(getSessionCookieDomain('production', '127.0.0.1')).toBeUndefined()
    expect(getSessionCookieDomain('production', '127.0.0.1:3000')).toBeUndefined()
    expect(getSessionCookieDomain('production', '[::1]')).toBeUndefined()
    expect(getSessionCookieDomain('production', '[::1]:3000')).toBeUndefined()
    expect(getSessionCookieDomain('production', '::1')).toBeUndefined()
    expect(getSessionCookieDomain('production', '')).toBeUndefined()
  })

  it('returns localhost in development to support local cross-subdomain sessions', () => {
    expect(getSessionCookieDomain('development', 'meracikweb.id')).toBe('localhost')
  })

  it('returns undefined in test environment', () => {
    expect(getSessionCookieDomain('test', 'meracikweb.id')).toBeUndefined()
  })
})
