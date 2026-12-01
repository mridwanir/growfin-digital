import { describe, expect, it } from 'vitest'

import {
  buildOperatingHoursPayload,
  hasStructuredWeeklySchedules,
  normalizeWeeklySchedules,
  WEEKDAY_KEYS,
} from './operating-hours'

describe('operating-hours config', () => {
  it('normalizes missing hours into Monday-Sunday defaults and detects absence', () => {
    expect(hasStructuredWeeklySchedules(null)).toBe(false)
    expect(hasStructuredWeeklySchedules({ raw: 'Mon-Fri 09:00-17:00' })).toBe(false)

    const normalized = normalizeWeeklySchedules(null)
    expect(normalized).toHaveLength(7)
    expect(normalized.map(item => item.day)).toEqual([...WEEKDAY_KEYS])
    expect(normalized[0]).toEqual({
      close: '21:00',
      closed: false,
      day: 'monday',
      open: '08:00',
    })
  })

  it('normalizes Indonesian weekday aliases, closed days, and Google Places schedules', () => {
    const hours = {
      thursday: { close: '20:00', isOpen: false, open: '10:00' },
      schedules: [
        { close: '17:00', closed: false, day: 'Senin', open: '09:00' },
        { close: '', closed: true, day: 'Minggu', open: '' },
      ],
    }

    expect(hasStructuredWeeklySchedules(hours)).toBe(true)

    const normalized = normalizeWeeklySchedules(hours)
    expect(normalized.find(row => row.day === 'monday')).toEqual({
      close: '17:00',
      closed: false,
      day: 'monday',
      open: '09:00',
    })
    expect(normalized.find(row => row.day === 'thursday')).toEqual({
      close: '20:00',
      closed: true,
      day: 'thursday',
      open: '10:00',
    })
    expect(normalized.find(row => row.day === 'sunday')).toEqual({
      close: '21:00',
      closed: true,
      day: 'sunday',
      open: '08:00',
    })
  })

  it('builds OperatingHours payloads preserving optional raw text', () => {
    const schedules = normalizeWeeklySchedules(null)
    const payload = buildOperatingHoursPayload(schedules, {
      isOpen: true,
      raw: 'Senin - Minggu: 08:00 - 21:00',
    })

    expect(payload.isOpen).toBe(true)
    expect(payload.raw).toBe('Senin - Minggu: 08:00 - 21:00')
    expect(payload.schedules).toHaveLength(7)
  })
})
