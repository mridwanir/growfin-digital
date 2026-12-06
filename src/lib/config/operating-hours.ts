import type { DailySchedule, OperatingHours, Weekday } from '@/lib/schemas/operating-hours'

import { WEEKDAY_KEYS } from '@/lib/schemas/operating-hours'

export { WEEKDAY_KEYS }
export type { DailySchedule, OperatingHours, Weekday }
export type WeekdayKey = Weekday

const WEEKDAY_KEY_SET: ReadonlySet<string> = new Set(WEEKDAY_KEYS)
const DEFAULT_OPEN_TIME = '08:00'
const DEFAULT_CLOSE_TIME = '21:00'

export function isWeekday(day: string | undefined): day is Weekday {
  return typeof day === 'string' && WEEKDAY_KEY_SET.has(day)
}

export function hasStructuredWeeklySchedules(operatingHours?: OperatingHours | null): boolean {
  return Boolean(operatingHours?.schedules && operatingHours.schedules.length > 0)
}

export function resolveWeeklySchedules(operatingHours?: OperatingHours | null): DailySchedule[] {
  const scheduleByDay = new Map<Weekday, DailySchedule>()

  if (Array.isArray(operatingHours?.schedules)) {
    for (const entry of operatingHours.schedules) {
      if (isWeekday(entry.day)) {
        scheduleByDay.set(entry.day, entry)
      }
    }
  }

  return WEEKDAY_KEYS.map(dayKey => {
    const existing = scheduleByDay.get(dayKey)
    if (existing) {
      return {
        close: existing.close,
        day: dayKey,
        isClosed: existing.isClosed,
        open: existing.open,
      }
    }

    return {
      close: DEFAULT_CLOSE_TIME,
      day: dayKey,
      isClosed: false,
      open: DEFAULT_OPEN_TIME,
    }
  })
}

export function buildOperatingHoursPayload(
  schedules: readonly DailySchedule[],
  options: { isOpen?: boolean; raw?: string } = {},
): OperatingHours {
  return {
    isOpen: options.isOpen ?? true,
    ...(options.raw ? { raw: options.raw } : {}),
    schedules: schedules.map(row => ({
      close: row.close,
      day: row.day,
      isClosed: row.isClosed,
      open: row.open,
    })),
  }
}

export function summarizeOperatingHours(operatingHours?: OperatingHours | null): string {
  const openSchedule = operatingHours?.schedules?.find(
    row => !row.isClosed && row.open.trim().length > 0 && row.close.trim().length > 0,
  )
  if (openSchedule) {
    return `${openSchedule.open} - ${openSchedule.close}`
  }

  return operatingHours?.raw?.trim() ?? ''
}
