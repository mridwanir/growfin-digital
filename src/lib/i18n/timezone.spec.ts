import { describe, expect, it } from 'vitest'

import {
  DEFAULT_TIME_ZONE,
  formatDateStampInTimeZone,
  getTimeZoneAbbreviation,
  getTimeZoneDisplayLabel,
  getZonedDateParts,
  getZonedWindowBounds,
  INDONESIAN_TIME_ZONES,
  isIndonesianTimeZone,
  resolveDefaultTimeZoneForLocation,
  resolveIndonesianTimeZone,
  TIME_ZONE_LABELS,
} from './timezone'

describe('Indonesian timezone utilities', () => {
  it('defines canonical Indonesian IANA timezones and WIB/WITA/WIT labels', () => {
    expect(INDONESIAN_TIME_ZONES).toEqual(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'])
    expect(DEFAULT_TIME_ZONE).toBe('Asia/Jakarta')
    expect(TIME_ZONE_LABELS['Asia/Jakarta'].abbr).toBe('WIB')
    expect(TIME_ZONE_LABELS['Asia/Makassar'].abbr).toBe('WITA')
    expect(TIME_ZONE_LABELS['Asia/Jayapura'].abbr).toBe('WIT')

    expect(isIndonesianTimeZone('Asia/Jakarta')).toBe(true)
    expect(isIndonesianTimeZone('Asia/Makassar')).toBe(true)
    expect(isIndonesianTimeZone('Asia/Jayapura')).toBe(true)
    expect(isIndonesianTimeZone('Asia/Pontianak')).toBe(false)
    expect(isIndonesianTimeZone('UTC')).toBe(false)
    expect(isIndonesianTimeZone(null)).toBe(false)

    expect(resolveIndonesianTimeZone('Asia/Makassar')).toBe('Asia/Makassar')
    expect(resolveIndonesianTimeZone('invalid')).toBe('Asia/Jakarta')
    expect(getTimeZoneAbbreviation('Asia/Jayapura')).toBe('WIT')
    expect(getTimeZoneDisplayLabel('Asia/Makassar', 'id')).toBe('Waktu Indonesia Tengah (WITA)')
    expect(getTimeZoneDisplayLabel('Asia/Makassar', 'en')).toBe('Central Indonesia Time (WITA)')
  })

  it('extracts 24-hour zoned date parts (hourCycle h23) and YYYY-MM-DD stamps across WIB, WITA, and WIT', () => {
    // 2026-11-30 15:30:00 UTC:
    // - WIB  (UTC+7): 2026-11-30 22:30:00
    // - WITA (UTC+8): 2026-11-30 23:30:00
    // - WIT  (UTC+9): 2026-12-01 00:30:00 (midnight hour must be 0, never 24)
    const instant = new Date('2026-11-30T15:30:00.000Z')

    expect(getZonedDateParts(instant, 'Asia/Jakarta')).toEqual({
      day: 30,
      hour: 22,
      minute: 30,
      month: 11,
      second: 0,
      year: 2026,
    })
    expect(getZonedDateParts(instant, 'Asia/Makassar')).toEqual({
      day: 30,
      hour: 23,
      minute: 30,
      month: 11,
      second: 0,
      year: 2026,
    })
    expect(getZonedDateParts(instant, 'Asia/Jayapura')).toEqual({
      day: 1,
      hour: 0,
      minute: 30,
      month: 12,
      second: 0,
      year: 2026,
    })

    expect(formatDateStampInTimeZone(instant, 'Asia/Jakarta')).toBe('2026-11-30')
    expect(formatDateStampInTimeZone(instant, 'Asia/Makassar')).toBe('2026-11-30')
    expect(formatDateStampInTimeZone(instant, 'Asia/Jayapura')).toBe('2026-12-01')

    // Exact WITA midnight: 2026-11-30 16:00:00 UTC == 2026-12-01 00:00:00 WITA
    const witaMidnight = new Date('2026-11-30T16:00:00.000Z')
    expect(getZonedDateParts(witaMidnight, 'Asia/Makassar').hour).toBe(0)
    expect(formatDateStampInTimeZone(witaMidnight, 'Asia/Makassar')).toBe('2026-12-01')
    expect(formatDateStampInTimeZone(witaMidnight, 'Asia/Jakarta')).toBe('2026-11-30')
  })

  it('computes today, 7d, and 30d window bounds aligned to local midnight in WIB, WITA, and WIT', () => {
    // 2026-11-30 16:30:00 UTC:
    // - WIB  (UTC+7): 2026-11-30 23:30 (still Nov 30; midnight was 2026-11-29T17:00:00Z)
    // - WITA (UTC+8): 2026-12-01 00:30 (already Dec 1; midnight was 2026-11-30T16:00:00Z)
    // - WIT  (UTC+9): 2026-12-01 01:30 (already Dec 1; midnight was 2026-11-30T15:00:00Z)
    const now = new Date('2026-11-30T16:30:00.000Z')

    const wibToday = getZonedWindowBounds('today', 'Asia/Jakarta', now)
    expect(wibToday.currentStart.toISOString()).toBe('2026-11-29T17:00:00.000Z')
    expect(wibToday.previousStart.toISOString()).toBe('2026-11-28T17:00:00.000Z')
    expect(wibToday.currentEnd.toISOString()).toBe('2026-11-30T16:30:00.000Z')
    expect(wibToday.bucketKeys).toHaveLength(24)
    expect(wibToday.bucketKeys[0]).toBe('00:00')
    expect(wibToday.bucketKeys[23]).toBe('23:00')

    const witaToday = getZonedWindowBounds('today', 'Asia/Makassar', now)
    expect(witaToday.currentStart.toISOString()).toBe('2026-11-30T16:00:00.000Z')
    expect(witaToday.previousStart.toISOString()).toBe('2026-11-29T16:00:00.000Z')
    expect(witaToday.previousEnd.toISOString()).toBe('2026-11-30T16:00:00.000Z')

    const witToday = getZonedWindowBounds('today', 'Asia/Jayapura', now)
    expect(witToday.currentStart.toISOString()).toBe('2026-11-30T15:00:00.000Z')
    expect(witToday.previousStart.toISOString()).toBe('2026-11-29T15:00:00.000Z')

    const wita7d = getZonedWindowBounds('7d', 'Asia/Makassar', now)
    expect(wita7d.currentStart.toISOString()).toBe('2026-11-24T16:00:00.000Z')
    expect(wita7d.previousStart.toISOString()).toBe('2026-11-17T16:00:00.000Z')
    expect(wita7d.bucketKeys).toEqual([
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ])

    const wit30d = getZonedWindowBounds('30d', 'Asia/Jayapura', now)
    expect(wit30d.bucketKeys).toHaveLength(30)
    expect(wit30d.bucketKeys[0]).toBe('2026-11-02')
    expect(wit30d.bucketKeys[29]).toBe('2026-12-01')
    expect(wit30d.currentStart.toISOString()).toBe('2026-11-01T15:00:00.000Z')
  })

  it('infers default Indonesian timezone from city and province names', () => {
    expect(resolveDefaultTimeZoneForLocation({ city: 'Kota Denpasar' })).toBe('Asia/Makassar')
    expect(
      resolveDefaultTimeZoneForLocation({ address: 'Sulawesi Selatan', city: 'Makassar' }),
    ).toBe('Asia/Makassar')
    expect(resolveDefaultTimeZoneForLocation({ city: 'Balikpapan' })).toBe('Asia/Makassar')
    expect(resolveDefaultTimeZoneForLocation({ city: 'Kota Jayapura' })).toBe('Asia/Jayapura')
    expect(resolveDefaultTimeZoneForLocation({ address: 'Maluku', city: 'Ambon' })).toBe(
      'Asia/Jayapura',
    )
    expect(resolveDefaultTimeZoneForLocation({ city: 'Jakarta Selatan' })).toBe('Asia/Jakarta')
    expect(resolveDefaultTimeZoneForLocation({ city: 'Pontianak' })).toBe('Asia/Jakarta')
    expect(resolveDefaultTimeZoneForLocation({})).toBe('Asia/Jakarta')
  })
})
