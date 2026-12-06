import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  canonicalizeClientIp,
  getTrustedClientIp,
  getTrustedProxyConfig,
  normalizeIpForRateLimit,
} from './client-ip'

vi.mock('server-only', () => ({}))

describe('Client IP extraction and normalization', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe('canonicalizeClientIp', () => {
    it('strips ports from IPv4 and bracketed IPv6 addresses', () => {
      expect(canonicalizeClientIp('203.0.113.50:44321')).toBe('203.0.113.50')
      expect(canonicalizeClientIp('[2001:db8::1]:443')).toBe('2001:db8::1')
      expect(canonicalizeClientIp('[::1]:8080')).toBe('::1')
      expect(canonicalizeClientIp(' [2001:0db8::0001] ')).toBe('2001:db8::1')
    })

    it('unwraps ::ffff: IPv4-mapped IPv6 addresses in dotted and hex tail forms', () => {
      expect(canonicalizeClientIp('::ffff:192.0.2.1')).toBe('192.0.2.1')
      expect(canonicalizeClientIp('[::ffff:192.0.2.1]:8443')).toBe('192.0.2.1')
      expect(canonicalizeClientIp('::ffff:c000:0201')).toBe('192.0.2.1')
      expect(canonicalizeClientIp('0:0:0:0:0:FFFF:c000:201')).toBe('192.0.2.1')
    })

    it('canonicalizes IPv6 addresses using RFC 5952 compression', () => {
      expect(canonicalizeClientIp('2001:0DB8:0000:0000:0001:0000:0000:0001')).toBe(
        '2001:db8::1:0:0:1',
      )
      expect(canonicalizeClientIp('0000:0000:0000:0000:0000:0000:0000:0001')).toBe('::1')
    })

    it('returns null for empty or malformed IP strings', () => {
      expect(canonicalizeClientIp('')).toBeNull()
      expect(canonicalizeClientIp('spoofed')).toBeNull()
      expect(canonicalizeClientIp('999.0.0.1')).toBeNull()
      expect(canonicalizeClientIp('1.2.3.4:70000')).toBeNull()
      expect(canonicalizeClientIp('2001:db8:::1')).toBeNull()
    })
  })

  describe('normalizeIpForRateLimit', () => {
    it('keeps IPv4 addresses unchanged and unwraps ::ffff: addresses', () => {
      expect(normalizeIpForRateLimit('192.0.2.1')).toBe('192.0.2.1')
      expect(normalizeIpForRateLimit('::ffff:192.0.2.1')).toBe('192.0.2.1')
    })

    it('masks IPv6 addresses to /64 subnets', () => {
      expect(normalizeIpForRateLimit('2001:db8:abcd:ef01:1111:2222:3333:4444')).toBe(
        '2001:db8:abcd:ef01::/64',
      )
      expect(normalizeIpForRateLimit('2001:db8:abcd:ef01:ffff:ffff:ffff:ffff')).toBe(
        '2001:db8:abcd:ef01::/64',
      )
      expect(normalizeIpForRateLimit('2001:0db8::1')).toBe('2001:db8::/64')
    })
  })

  describe('getTrustedClientIp', () => {
    it('falls back to 127.0.0.1 when no valid IP headers exist', () => {
      expect(getTrustedClientIp(new Headers())).toEqual({
        rateLimitIp: '127.0.0.1',
        rawIp: '127.0.0.1',
      })
      expect(getTrustedClientIp(new Headers({ 'x-forwarded-for': 'not-an-ip' }))).toEqual({
        rateLimitIp: '127.0.0.1',
        rawIp: '127.0.0.1',
      })
    })

    it('follows header trust order: TRUSTED_PROXY_HEADER > x-vercel-forwarded-for > x-real-ip > x-forwarded-for', () => {
      vi.stubEnv('TRUSTED_PROXY_HEADER', 'cf-connecting-ip')
      const withCustom = new Headers({
        'cf-connecting-ip': '198.51.100.10',
        'x-forwarded-for': '203.0.113.40',
        'x-real-ip': '203.0.113.30',
        'x-vercel-forwarded-for': '203.0.113.20',
      })
      expect(getTrustedClientIp(withCustom)).toEqual({
        rateLimitIp: '198.51.100.10',
        rawIp: '198.51.100.10',
      })

      vi.unstubAllEnvs()
      const withVercel = new Headers({
        'x-forwarded-for': '203.0.113.40',
        'x-real-ip': '203.0.113.30',
        'x-vercel-forwarded-for': '203.0.113.20',
      })
      expect(getTrustedClientIp(withVercel)).toEqual({
        rateLimitIp: '203.0.113.20',
        rawIp: '203.0.113.20',
      })

      const withRealIp = new Headers({
        'x-forwarded-for': '203.0.113.40',
        'x-real-ip': '203.0.113.30',
      })
      expect(getTrustedClientIp(withRealIp)).toEqual({
        rateLimitIp: '203.0.113.30',
        rawIp: '203.0.113.30',
      })
    })

    it('resists leftmost x-forwarded-for spoofing when TRUSTED_PROXIES is unset', () => {
      expect(getTrustedClientIp(new Headers({ 'x-forwarded-for': '1.1.1.1' }))).toEqual({
        rateLimitIp: '1.1.1.1',
        rawIp: '1.1.1.1',
      })

      expect(
        getTrustedClientIp(new Headers({ 'x-forwarded-for': 'spoofed, 203.0.113.50' })),
      ).toEqual({
        rateLimitIp: '203.0.113.50',
        rawIp: '203.0.113.50',
      })

      expect(
        getTrustedClientIp(new Headers({ 'x-forwarded-for': '198.51.100.1, 203.0.113.50' })),
      ).toEqual({
        rateLimitIp: '203.0.113.50',
        rawIp: '203.0.113.50',
      })
    })

    it('walks x-forwarded-for right-to-left skipping TRUSTED_PROXIES IPs and CIDRs', () => {
      vi.stubEnv('TRUSTED_PROXIES', '10.0.0.0/8, 172.16.0.0/12, 2001:db8:ff::/48')

      expect(
        getTrustedClientIp(
          new Headers({
            'x-forwarded-for': '198.51.100.1, 203.0.113.50, 10.0.0.5, 172.16.1.2',
          }),
        ),
      ).toEqual({
        rateLimitIp: '203.0.113.50',
        rawIp: '203.0.113.50',
      })

      expect(
        getTrustedClientIp(
          new Headers({
            'x-forwarded-for': '2001:db8:1:2::cafe, ::ffff:10.0.0.9, 2001:db8:ff::1',
          }),
        ),
      ).toEqual({
        rateLimitIp: '2001:db8:1:2::/64',
        rawIp: '2001:db8:1:2::cafe',
      })

      expect(
        getTrustedClientIp(
          new Headers({
            'x-forwarded-for': '10.0.0.2, 10.0.0.1',
          }),
        ),
      ).toEqual({
        rateLimitIp: '127.0.0.1',
        rawIp: '127.0.0.1',
      })
    })

    it('masks IPv6 to /64 for rateLimitIp while preserving canonical rawIp', () => {
      const hostA = getTrustedClientIp(new Headers({ 'x-real-ip': '[2001:db8:1234:5678::1]:443' }))
      const hostB = getTrustedClientIp(new Headers({ 'x-real-ip': '2001:db8:1234:5678:abcd::99' }))

      expect(hostA).toEqual({
        rateLimitIp: '2001:db8:1234:5678::/64',
        rawIp: '2001:db8:1234:5678::1',
      })
      expect(hostB).toEqual({
        rateLimitIp: '2001:db8:1234:5678::/64',
        rawIp: '2001:db8:1234:5678:abcd::99',
      })
      expect(hostA.rateLimitIp).toBe(hostB.rateLimitIp)
      expect(hostA.rawIp).not.toBe(hostB.rawIp)
    })
  })

  describe('getTrustedProxyConfig', () => {
    it('returns default headers and empty trustedProxies when env vars are unset', () => {
      vi.stubEnv('TRUSTED_PROXIES', '')
      vi.stubEnv('TRUSTED_PROXY_HEADER', '')
      expect(getTrustedProxyConfig()).toEqual({
        ipAddressHeaders: ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'],
        ipv6Subnet: 64,
        trustedProxies: [],
      })
    })

    it('prepends TRUSTED_PROXY_HEADER and parses TRUSTED_PROXIES', () => {
      vi.stubEnv('TRUSTED_PROXY_HEADER', 'CF-Connecting-IP')
      vi.stubEnv('TRUSTED_PROXIES', '10.0.0.0/8, 192.168.1.10')
      expect(getTrustedProxyConfig()).toEqual({
        ipv6Subnet: 64,
        trustedProxies: ['10.0.0.0/8', '192.168.1.10'],
        ipAddressHeaders: [
          'cf-connecting-ip',
          'x-vercel-forwarded-for',
          'x-real-ip',
          'x-forwarded-for',
        ],
      })
    })
  })
})
