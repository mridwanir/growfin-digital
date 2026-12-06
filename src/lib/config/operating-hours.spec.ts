import { describe, expect, it } from 'vitest'

import {
  buildOperatingHoursPayload,
  hasStructuredWeeklySchedules,
  isWeekday,
  resolveWeeklySchedules,
  summarizeOperatingHours,
  WEEKDAY_KEYS,
} from './operating-hours'

describe('operating-hours config', () => {
  it('detects structured weekly schedules and fills missing days with canonical defaults', () => {
    expect(hasStructuredWeeklySchedules(null)).toBe(false)
    expect(hasStructuredWeeklySchedules({})).toBe(false)
    expect(hasStructuredWeeklySchedules({ raw: 'Mon-Fri 09:00-17:00' })).toBe(false)
    expect(hasStructuredWeeklySchedules({ isOpen: false })).toBe(false)

    const resolved = resolveWeeklySchedules(null)
    expect(resolved).toHaveLength(7)
    expect(resolved.map(item => item.day)).toEqual([...WEEKDAY_KEYS])
    expect(resolved[0]).toEqual({
      close: '21:00',
      day: 'monday',
      isClosed: false,
      open: '08:00',
    })
  })

  it('resolves canonical schedules preserving isClosed and open/close times', () => {
    const hours = {
      isOpen: true,
      schedules: [
        { close: '17:00', day: 'monday' as const, isClosed: false, open: '09:00' },
        { close: '', day: 'sunday' as const, isClosed: true, open: '' },
      ],
    }

    expect(hasStructuredWeeklySchedules(hours)).toBe(true)

    const resolved = resolveWeeklySchedules(hours)
    expect(resolved.find(row => row.day === 'monday')).toEqual({
      close: '17:00',
      day: 'monday',
      isClosed: false,
      open: '09:00',
    })
    expect(resolved.find(row => row.day === 'tuesday')).toEqual({
      close: '21:00',
      day: 'tuesday',
      isClosed: false,
      open: '08:00',
    })
    expect(resolved.find(row => row.day === 'sunday')).toEqual({
      close: '',
      day: 'sunday',
      isClosed: true,
      open: '',
    })
  })

  it('validates canonical weekday keys without Indonesian aliases', () => {
    expect(isWeekday('monday')).toBe(true)
    expect(isWeekday('sunday')).toBe(true)
    expect(isWeekday('senin')).toBe(false)
    expect(isWeekday('Senin')).toBe(false)
  })

  it('builds canonical OperatingHours payloads and summarizes schedules with raw fallback', () => {
    const schedules = resolveWeeklySchedules(null)
    const payload = buildOperatingHoursPayload(schedules, {
      isOpen: true,
      raw: 'Senin - Minggu: 08:00 - 21:00',
    })

    expect(payload.isOpen).toBe(true)
    expect(payload.raw).toBe('Senin - Minggu: 08:00 - 21:00')
    expect(payload.schedules).toHaveLength(7)
    expect(payload.schedules?.[0]).toEqual({
      close: '21:00',
      day: 'monday',
      isClosed: false,
      open: '08:00',
    })

    expect(summarizeOperatingHours(payload)).toBe('08:00 - 21:00')
    expect(
      summarizeOperatingHours({
        raw: 'Mon-Fri 09:00-17:00',
        schedules: [{ close: '', day: 'monday', isClosed: true, open: '' }],
      }),
    ).toBe('Mon-Fri 09:00-17:00')
    expect(summarizeOperatingHours({})).toBe('')
  })
})
