import { describe, expect, it } from 'vitest'

import { createLocaleFormatter, formatCurrency } from './format'

describe('formatCurrency', () => {
  it('formats positive integers with dot-separated IDR grouping', () => {
    expect(formatCurrency(0)).toBe('Rp 0')
    expect(formatCurrency(25000)).toBe('Rp 25.000')
    expect(formatCurrency(299000)).toBe('Rp 299.000')
    expect(formatCurrency(1500000)).toBe('Rp 1.500.000')
  })

  it('formats negative integers and rounds fractional amounts', () => {
    expect(formatCurrency(-25000)).toBe('-Rp 25.000')
    expect(formatCurrency(25000.4)).toBe('Rp 25.000')
    expect(formatCurrency(25000.6)).toBe('Rp 25.001')
    expect(formatCurrency(-5000.6)).toBe('-Rp 5.001')
    expect(formatCurrency(-0.1)).toBe('Rp 0')
  })

  it('returns Rp 0 for non-finite inputs', () => {
    expect(formatCurrency(Number.NaN)).toBe('Rp 0')
    expect(formatCurrency(Number.POSITIVE_INFINITY)).toBe('Rp 0')
    expect(formatCurrency(Number.NEGATIVE_INFINITY)).toBe('Rp 0')
  })
})

describe('createLocaleFormatter', () => {
  it('formats dates in Asia/Jakarta (WIB) across id and en locales', () => {
    // 2026-03-15T17:30:00Z == 2026-03-16 00:30 WIB (UTC+7)
    const utcInstant = new Date('2026-03-15T17:30:00.000Z')

    const idFormatter = createLocaleFormatter('id')
    const enFormatter = createLocaleFormatter('en')

    const idDate = idFormatter.dateTime(utcInstant, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    const enDate = enFormatter.dateTime(utcInstant, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

    expect(idDate).toContain('16')
    expect(idDate).toContain('Maret')
    expect(idDate).toContain('2026')

    expect(enDate).toContain('16')
    expect(enDate).toContain('March')
    expect(enDate).toContain('2026')
  })

  it('formats counts and percentages according to locale', () => {
    const idFormatter = createLocaleFormatter('id')
    const enFormatter = createLocaleFormatter('en')

    expect(idFormatter.number(1250)).toBe('1.250')
    expect(enFormatter.number(1250)).toBe('1,250')

    expect(idFormatter.number(0.25, { style: 'percent' })).toBe('25%')
    expect(enFormatter.number(0.25, { style: 'percent' })).toBe('25%')
  })

  it('formats WIB time in Asia/Jakarta for both id and en', () => {
    const utcInstant = new Date('2026-03-15T17:30:00.000Z')

    const idTime = createLocaleFormatter('id').dateTime(utcInstant, {
      hour: '2-digit',
      hour12: false,
      minute: '2-digit',
    })
    const enTime = createLocaleFormatter('en').dateTime(utcInstant, {
      hour: '2-digit',
      hour12: false,
      minute: '2-digit',
    })

    expect(idTime).toMatch(/00[.:]30/)
    expect(enTime).toMatch(/00[.:]30/)
  })

  it('formats dates and times in Asia/Makassar (WITA) and Asia/Jayapura (WIT) when timeZone is passed', () => {
    // 2026-03-15T15:30:00Z:
    // - Asia/Jakarta  (UTC+7): 2026-03-15 22:30
    // - Asia/Makassar (UTC+8): 2026-03-15 23:30
    // - Asia/Jayapura (UTC+9): 2026-03-16 00:30
    const utcInstant = new Date('2026-03-15T15:30:00.000Z')

    const witaTime = createLocaleFormatter('en', 'Asia/Makassar').dateTime(utcInstant, {
      day: 'numeric',
      hour: '2-digit',
      hour12: false,
      minute: '2-digit',
      month: 'short',
    })
    const witTime = createLocaleFormatter('en', 'Asia/Jayapura').dateTime(utcInstant, {
      day: 'numeric',
      hour: '2-digit',
      hour12: false,
      minute: '2-digit',
      month: 'short',
    })

    expect(witaTime).toContain('Mar 15')
    expect(witaTime).toMatch(/23[.:]30/)
    expect(witTime).toContain('Mar 16')
    expect(witTime).toMatch(/00[.:]30/)
  })
})
