import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

import { getZonedWindowBounds } from '@/lib/i18n/timezone'

import {
  computePeriodDeltaPercent,
  computeVisitorHash,
  normalizeAcquisitionChannel,
  parseAcquisition,
} from './server'

vi.mock('server-only', () => ({}))

describe('Analytics feature slice - server unit logic', () => {
  describe('computeVisitorHash', () => {
    it('generates deterministic SHA-256 hash for identical visitor inputs', () => {
      const hash1 = computeVisitorHash('192.168.1.1', 'Mozilla/5.0', 'tenant-123')
      const hash2 = computeVisitorHash('192.168.1.1', 'Mozilla/5.0', 'tenant-123')
      expect(hash1).toBe(hash2)
      expect(hash1).toHaveLength(64)
    })

    it('generates distinct hashes for different IPs, user agents, or tenants', () => {
      const baseHash = computeVisitorHash('192.168.1.1', 'Mozilla/5.0', 'tenant-123')
      const differentIp = computeVisitorHash('192.168.1.2', 'Mozilla/5.0', 'tenant-123')
      const differentUa = computeVisitorHash('192.168.1.1', 'Chrome/120.0', 'tenant-123')
      const differentTenant = computeVisitorHash('192.168.1.1', 'Mozilla/5.0', 'tenant-456')

      expect(baseHash).not.toBe(differentIp)
      expect(baseHash).not.toBe(differentUa)
      expect(baseHash).not.toBe(differentTenant)
    })

    it('keeps Visitor Hash identical across UTC midnight (06:45 WIB vs 07:15 WIB) and rotates at local midnight per Tenant Timezone', () => {
      // 00:00 UTC == 07:00 WIB: same Indonesian WIB day (2026-12-01) before and after 00:00 UTC!
      const beforeUtcMidnightWib = new Date('2026-11-30T23:45:00.000Z') // 2026-12-01 06:45 WIB
      const afterUtcMidnightWib = new Date('2026-12-01T00:15:00.000Z') // 2026-12-01 07:15 WIB
      expect(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Jakarta', beforeUtcMidnightWib),
      ).toBe(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Jakarta', afterUtcMidnightWib),
      )

      // Rotates at 17:00 UTC (00:00 WIB)
      const beforeWibMidnight = new Date('2026-11-30T16:59:00.000Z') // 2026-11-30 23:59 WIB
      const afterWibMidnight = new Date('2026-11-30T17:01:00.000Z') // 2026-12-01 00:01 WIB
      expect(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Jakarta', beforeWibMidnight),
      ).not.toBe(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Jakarta', afterWibMidnight),
      )

      // Rotates at 16:00 UTC (00:00 WITA), NOT 17:00 UTC
      const beforeWitaMidnight = new Date('2026-11-30T15:59:00.000Z') // 2026-11-30 23:59 WITA
      const afterWitaMidnight = new Date('2026-11-30T16:01:00.000Z') // 2026-12-01 00:01 WITA
      expect(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Makassar', beforeWitaMidnight),
      ).not.toBe(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Makassar', afterWitaMidnight),
      )
      expect(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Makassar', afterWitaMidnight),
      ).toBe(computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Makassar', afterWibMidnight))

      // Rotates at 15:00 UTC (00:00 WIT)
      const beforeWitMidnight = new Date('2026-11-30T14:59:00.000Z') // 2026-11-30 23:59 WIT
      const afterWitMidnight = new Date('2026-11-30T15:01:00.000Z') // 2026-12-01 00:01 WIT
      expect(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Jayapura', beforeWitMidnight),
      ).not.toBe(
        computeVisitorHash('192.168.1.1', 'UA', 'tenant-1', 'Asia/Jayapura', afterWitMidnight),
      )
    })
  })

  describe('parseAcquisition', () => {
    it('returns null for non-page_view events', () => {
      const req = new NextRequest('http://localhost:3000/api/analytics/track?utm_source=google', {
        headers: { referer: 'https://google.com' },
      })
      expect(parseAcquisition(req, 'checkout_start')).toBeNull()
      expect(parseAcquisition(req, 'checkout_complete')).toBeNull()
    })

    it('extracts UTM parameters for page_view events', () => {
      const req = new NextRequest(
        'http://localhost:3000/api/analytics/track?utm_source=instagram&utm_medium=bio&utm_campaign=summer_sale',
      )
      const acquisition = parseAcquisition(req, 'page_view')
      expect(acquisition).toEqual({
        campaign: 'summer_sale',
        medium: 'bio',
        source: 'instagram',
      })
    })

    it('extracts external referrer and infers source when UTM source is absent', () => {
      const req = new NextRequest('http://localhost:3000/api/analytics/track', {
        headers: { referer: 'https://twitter.com/post/123' },
      })
      const acquisition = parseAcquisition(req, 'page_view')
      expect(acquisition).toEqual({
        referrer: 'https://twitter.com/post/123',
        source: 'twitter.com',
      })
    })

    it('returns null if there are no UTM params and no external referrer', () => {
      const req = new NextRequest('http://localhost:3000/api/analytics/track')
      expect(parseAcquisition(req, 'page_view')).toBeNull()
    })
  })

  describe('normalizeAcquisitionChannel', () => {
    it('maps null or empty acquisition metadata to Direct & Bookmarks', () => {
      expect(normalizeAcquisitionChannel(null)).toEqual({
        channelKey: 'direct',
        isCanonicalGroup: true,
        label: 'Direct & Bookmarks',
      })
      expect(normalizeAcquisitionChannel({})).toEqual({
        channelKey: 'direct',
        isCanonicalGroup: true,
        label: 'Direct & Bookmarks',
      })
      expect(normalizeAcquisitionChannel({ referrer: '   ', source: '' })).toEqual({
        channelKey: 'direct',
        isCanonicalGroup: true,
        label: 'Direct & Bookmarks',
      })
    })

    it('prioritizes UTM campaign over source and referrer', () => {
      expect(
        normalizeAcquisitionChannel({
          campaign: 'ramadan_promo',
          source: 'instagram',
        }),
      ).toEqual({
        channelKey: 'utm',
        isCanonicalGroup: true,
        label: 'UTM Campaigns',
      })
    })

    it('groups WhatsApp, social, and organic channels accurately', () => {
      expect(normalizeAcquisitionChannel({ referrer: 'https://wa.me/628123' })).toEqual({
        channelKey: 'whatsapp',
        isCanonicalGroup: true,
        label: 'WhatsApp & Referral',
      })
      expect(normalizeAcquisitionChannel({ source: 'l.whatsapp.com' })).toEqual({
        channelKey: 'whatsapp',
        isCanonicalGroup: true,
        label: 'WhatsApp & Referral',
      })

      for (const socialSource of [
        'instagram',
        'l.instagram.com',
        'tiktok',
        'facebook.com',
        'fb',
        'threads.net',
        'twitter.com',
        'x.com',
        't.co',
        'youtube.com',
        'youtu.be',
        'linkedin',
      ]) {
        expect(normalizeAcquisitionChannel({ source: socialSource })).toEqual({
          channelKey: 'social',
          isCanonicalGroup: true,
          label: 'Social Media',
        })
      }

      for (const organicSource of [
        'google',
        'google.co.id',
        'bing.com',
        'duckduckgo',
        'search.yahoo.com',
        'yandex.com',
      ]) {
        expect(normalizeAcquisitionChannel({ source: organicSource })).toEqual({
          channelKey: 'organic',
          isCanonicalGroup: true,
          label: 'Organic Search',
        })
      }
    })

    it('normalizes custom hostnames without false substring matches', () => {
      expect(
        normalizeAcquisitionChannel({
          referrer: 'https://www.kopiblog.id/artikel/best-roast',
        }),
      ).toEqual({
        channelKey: 'kopiblog.id',
        isCanonicalGroup: false,
        label: 'kopiblog.id',
      })

      expect(normalizeAcquisitionChannel({ source: 'box.com' })).toEqual({
        channelKey: 'box.com',
        isCanonicalGroup: false,
        label: 'box.com',
      })

      expect(normalizeAcquisitionChannel({ source: 'myfbshop.com' })).toEqual({
        channelKey: 'myfbshop.com',
        isCanonicalGroup: false,
        label: 'myfbshop.com',
      })
    })
  })

  describe('computePeriodDeltaPercent', () => {
    it('returns null when prior period has zero count', () => {
      expect(computePeriodDeltaPercent(0, 0)).toBeNull()
      expect(computePeriodDeltaPercent(12, 0)).toBeNull()
    })

    it('computes signed percentage change rounded to one decimal place', () => {
      expect(computePeriodDeltaPercent(15, 10)).toBe(50)
      expect(computePeriodDeltaPercent(5, 10)).toBe(-50)
      expect(computePeriodDeltaPercent(10, 10)).toBe(0)
      expect(computePeriodDeltaPercent(2, 3)).toBe(-33.3)
    })
  })

  describe('getZonedWindowBounds', () => {
    it('shifts calendar day boundaries at local midnight across WIB, WITA, and WIT', () => {
      const beforeWibMidnight = new Date('2026-11-30T16:59:00.000Z')
      const beforeBounds = getZonedWindowBounds('today', 'Asia/Jakarta', beforeWibMidnight)

      expect(beforeBounds.currentStart.toISOString()).toBe('2026-11-29T17:00:00.000Z')
      expect(beforeBounds.currentEnd.toISOString()).toBe('2026-11-30T16:59:00.000Z')
      expect(beforeBounds.previousStart.toISOString()).toBe('2026-11-28T17:00:00.000Z')
      expect(beforeBounds.previousEnd.toISOString()).toBe('2026-11-29T17:00:00.000Z')
      expect(beforeBounds.bucketKeys).toHaveLength(24)
      expect(beforeBounds.bucketKeys[0]).toBe('00:00')
      expect(beforeBounds.bucketKeys[23]).toBe('23:00')

      const afterWibMidnight = new Date('2026-11-30T17:01:00.000Z')
      const afterBounds = getZonedWindowBounds('today', 'Asia/Jakarta', afterWibMidnight)

      expect(afterBounds.currentStart.toISOString()).toBe('2026-11-30T17:00:00.000Z')
      expect(afterBounds.currentEnd.toISOString()).toBe('2026-11-30T17:01:00.000Z')
      expect(afterBounds.previousStart.toISOString()).toBe('2026-11-29T17:00:00.000Z')
      expect(afterBounds.previousEnd.toISOString()).toBe('2026-11-30T17:00:00.000Z')

      const witaBounds = getZonedWindowBounds(
        'today',
        'Asia/Makassar',
        new Date('2026-11-30T16:01:00.000Z'),
      )
      expect(witaBounds.currentStart.toISOString()).toBe('2026-11-30T16:00:00.000Z')

      const witBounds = getZonedWindowBounds(
        'today',
        'Asia/Jayapura',
        new Date('2026-11-30T15:01:00.000Z'),
      )
      expect(witBounds.currentStart.toISOString()).toBe('2026-11-30T15:00:00.000Z')
    })

    it('computes 7d and 30d rolling windows and zero-fill bucket keys', () => {
      const now = new Date('2026-11-30T17:01:00.000Z') // 2026-12-01 00:01 WIB

      const sevenDayBounds = getZonedWindowBounds('7d', 'Asia/Jakarta', now)
      expect(sevenDayBounds.currentStart.toISOString()).toBe('2026-11-24T17:00:00.000Z')
      expect(sevenDayBounds.previousStart.toISOString()).toBe('2026-11-17T17:00:00.000Z')
      expect(sevenDayBounds.previousEnd.toISOString()).toBe('2026-11-24T17:00:00.000Z')
      expect(sevenDayBounds.bucketKeys).toEqual([
        '2026-11-25',
        '2026-11-26',
        '2026-11-27',
        '2026-11-28',
        '2026-11-29',
        '2026-11-30',
        '2026-12-01',
      ])

      const thirtyDayBounds = getZonedWindowBounds('30d', 'Asia/Jakarta', now)
      expect(thirtyDayBounds.currentStart.toISOString()).toBe('2026-11-01T17:00:00.000Z')
      expect(thirtyDayBounds.previousStart.toISOString()).toBe('2026-10-02T17:00:00.000Z')
      expect(thirtyDayBounds.previousEnd.toISOString()).toBe('2026-11-01T17:00:00.000Z')
      expect(thirtyDayBounds.bucketKeys).toHaveLength(30)
      expect(thirtyDayBounds.bucketKeys[0]).toBe('2026-11-02')
      expect(thirtyDayBounds.bucketKeys[29]).toBe('2026-12-01')
    })
  })
})
